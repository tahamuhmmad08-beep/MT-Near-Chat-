import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import zlib from 'node:zlib';
import { GoogleGenAI, Type } from '@google/genai';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import type {
  AttachmentItem,
  Conversation,
  GraphicDesignSpec,
  MdcatAttempt,
  SearchSource,
  UserAccount,
  UserPreferences,
} from './src/types.ts';
import { buildOnlineHtmlApp } from './src/utils/exportStandaloneHtml.ts';

interface StoredUser extends UserAccount {
  passwordHash: string;
  resetCode?: string;
  resetExpiresAt?: number;
}

interface SessionRecord {
  token: string;
  userId: string;
  createdAt: number;
}

interface GuestQuotaRecord {
  guestId: string;
  count: number;
  resetAt: number;
}

interface DatabaseState {
  users: StoredUser[];
  sessions: SessionRecord[];
  conversationsByUser: Record<string, Conversation[]>;
  designsByUser: Record<string, GraphicDesignSpec[]>;
  mdcatStatsByUser: Record<string, MdcatAttempt[]>;
  guestQuotas: GuestQuotaRecord[];
}

const PORT = 3000;
const MODEL_TEXT = 'gemini-4-hydrogen';
const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'ta-pro-ai.json');
const COOKIE_NAME = 'ta_pro_session';

const DEFAULT_PREFS: UserPreferences = {
  theme: 'dark',
  language: 'auto',
  responseStyle: 'balanced',
  voiceEnabled: false,
  webSearchDefault: false,
};

const AVATAR_COLORS = ['#059669', '#0284c7', '#4f46e5', '#0d9488', '#d97706', '#7c3aed'];

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function loadDb(): DatabaseState {
  ensureDataDir();
  if (!fs.existsSync(DB_FILE)) {
    const empty: DatabaseState = {
      users: [],
      sessions: [],
      conversationsByUser: {},
      designsByUser: {},
      mdcatStatsByUser: {},
      guestQuotas: [],
    };
    fs.writeFileSync(DB_FILE, JSON.stringify(empty, null, 2), 'utf8');
    return empty;
  }
  try {
    const raw = JSON.parse(fs.readFileSync(DB_FILE, 'utf8')) as Partial<DatabaseState>;
    return {
      users: Array.isArray(raw.users) ? raw.users : [],
      sessions: Array.isArray(raw.sessions) ? raw.sessions : [],
      conversationsByUser: raw.conversationsByUser || {},
      designsByUser: raw.designsByUser || {},
      mdcatStatsByUser: raw.mdcatStatsByUser || {},
      guestQuotas: Array.isArray(raw.guestQuotas) ? raw.guestQuotas : [],
    };
  } catch {
    return {
      users: [],
      sessions: [],
      conversationsByUser: {},
      designsByUser: {},
      mdcatStatsByUser: {},
      guestQuotas: [],
    };
  }
}

let db: DatabaseState = loadDb();
let persistTimer: ReturnType<typeof setTimeout> | null = null;

function schedulePersist(): void {
  if (persistTimer) return;
  persistTimer = setTimeout(() => {
    persistTimer = null;
    try {
      ensureDataDir();
      const tmp = `${DB_FILE}.${process.pid}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(db), 'utf8');
      fs.renameSync(tmp, DB_FILE);
    } catch (err) {
      console.error('Failed to persist TA Pro AI store:', err);
    }
  }, 150);
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const key = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${key}`;
}

function verifyPassword(password: string, stored: string): boolean {
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

function sanitizeUser(u: StoredUser): UserAccount {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    avatarColor: u.avatarColor,
    avatarImage: u.avatarImage,
    preferences: u.preferences || DEFAULT_PREFS,
    questionsAsked: u.questionsAsked || 0,
    createdAt: u.createdAt,
  };
}

function parseCookies(header: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    const v = decodeURIComponent(part.slice(idx + 1).trim());
    out[k] = v;
  }
  return out;
}

function extractToken(req: Request): string | null {
  const auth = req.headers.authorization;
  if (auth && auth.startsWith('Bearer ')) {
    return auth.slice(7).trim();
  }
  const cookies = parseCookies(req.headers.cookie);
  return cookies[COOKIE_NAME] || null;
}

function setSessionCookie(req: Request, res: Response, token: string): void {
  const isHttps =
    req.secure ||
    req.headers['x-forwarded-proto'] === 'https' ||
    (req.headers.origin?.startsWith('https://') ?? false);
  const attrs = [
    `${COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${60 * 60 * 24 * 30}`,
  ];
  if (isHttps) {
    attrs.push('SameSite=None', 'Secure', 'Partitioned');
  } else {
    attrs.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', attrs.join('; '));
}

function clearSessionCookie(req: Request, res: Response): void {
  const isHttps =
    req.secure ||
    req.headers['x-forwarded-proto'] === 'https' ||
    (req.headers.origin?.startsWith('https://') ?? false);
  const attrs = [`${COOKIE_NAME}=`, 'Path=/', 'HttpOnly', 'Max-Age=0'];
  if (isHttps) {
    attrs.push('SameSite=None', 'Secure', 'Partitioned');
  } else {
    attrs.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', attrs.join('; '));
}

interface AuthedRequest extends Request {
  authUser?: StoredUser;
  authToken?: string;
}

function attachOptionalAuth(req: AuthedRequest, _res: Response, next: NextFunction): void {
  const token = extractToken(req);
  if (token) {
    const sess = db.sessions.find((s) => s.token === token);
    if (sess) {
      const u = db.users.find((x) => x.id === sess.userId);
      if (u) {
        req.authUser = u;
        req.authToken = token;
      }
    }
  }
  next();
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  attachOptionalAuth(req, res, () => {
    if (!req.authUser) {
      res.status(401).json({ error: 'Please sign in to access your saved account data.' });
      return;
    }
    next();
  });
}

/** Extract readable UTF-8 text from a base64-encoded .docx (PKZIP containing word/document.xml) */
function extractDocxText(base64Data: string): string {
  try {
    const buf = Buffer.from(base64Data, 'base64');
    let offset = 0;
    while (offset + 30 < buf.length) {
      if (buf.readUInt32LE(offset) !== 0x04034b50) break;
      const compression = buf.readUInt16LE(offset + 8);
      const compSize = buf.readUInt32LE(offset + 18);
      const nameLen = buf.readUInt16LE(offset + 26);
      const extraLen = buf.readUInt16LE(offset + 28);
      const name = buf.subarray(offset + 30, offset + 30 + nameLen).toString('utf8');
      const dataStart = offset + 30 + nameLen + extraLen;
      const rawData = buf.subarray(dataStart, dataStart + compSize);
      if (name === 'word/document.xml') {
        const xmlBuf = compression === 8 ? zlib.inflateRawSync(rawData) : rawData;
        const xml = xmlBuf.toString('utf8');
        const text = xml
          .replace(/<w:p[^>]*>/g, '\n')
          .replace(/<[^>]+>/g, ' ')
          .replace(/\s+/g, ' ')
          .trim();
        return text.slice(0, 30000);
      }
      offset = dataStart + compSize;
    }
  } catch {
    // Fallback below
  }
  return '';
}

function buildSystemInstruction(
  mode: string,
  language: string,
  responseStyle: string
): string {
  const baseIdentity = `You are TA Pro AI ("Your Intelligent AI Assistant"), developed by Muhammad Taha Ansari.
You understand and respond fluently in English, Urdu (اردو), and Roman Urdu—automatically matching the user's language unless they ask otherwise.
Core behavior:
- Give accurate, well-structured, step-by-step answers with Markdown headings, clean tables, mathematical formulas, and syntax-tagged fenced code blocks (\`\`\`html, \`\`\`python, \`\`\`js, etc.).
- When generating complete web pages or interactive HTML projects, output a single self-contained \`\`\`html code block with embedded CSS and JS so the user can preview and download it immediately.
- Never fabricate fake web search results, fake URLs, or claim to have browsed websites unless grounded by live search tool results.
- Never claim AI-generated practice questions are official leaked past-paper questions.
- Politely decline repetitive nonsense, spam, or harmful/abusive requests without wasting output, while answering all genuine educational, creative, technical, coding, science, math, writing, and general knowledge questions thoroughly.`;

  const styleNote =
    responseStyle === 'concise'
      ? 'Keep responses clear, focused, and concise.'
      : responseStyle === 'detailed'
      ? 'Provide deep, comprehensive explanations with clear examples.'
      : 'Balance clarity, thoroughness, and readability.';

  const langNote =
    language === 'ur'
      ? 'Prefer replying in natural Urdu (اردو script) unless code or technical terms require English.'
      : language === 'roman-ur'
      ? 'Prefer replying in clear Roman Urdu.'
      : language === 'en'
      ? 'Prefer replying in clear English.'
      : 'Match the language of the user prompt (English, Urdu, or Roman Urdu).';

  const modeNote =
    mode === 'mdcat'
      ? 'MODE: MDCAT Expert Mode (PMDC syllabus for Biology, Chemistry, Physics, English, Logical Reasoning). Deliver scientific accuracy, step-by-step numerical derivations, high-yield mnemonics, and conceptual explanations.'
      : mode === 'coding'
      ? 'MODE: Coding & Web Studio. Write clean, modern, bug-free HTML5, CSS3, JavaScript, TypeScript, and Python. For HTML requests, produce complete single-file runnable HTML with clean UI.'
      : mode === 'designer'
      ? 'MODE: Graphic Design Assistant. Help craft compelling poster copy, typography layouts (Urdu & English), brand color palettes, and visual design briefs.'
      : 'MODE: General Intelligent Assistant.';

  return `${baseIdentity}\n${styleNote}\n${langNote}\n${modeNote}`;
}

function buildUserParts(text: string, attachments?: AttachmentItem[]) {
  const parts: Array<{ text?: string; inlineData?: { mimeType: string; data: string } }> = [];
  if (Array.isArray(attachments)) {
    for (const att of attachments.slice(0, 4)) {
      if (!att || !att.data) continue;
      if (att.isText) {
        parts.push({
          text: `[Attached File: ${att.name}]\n\`\`\`\n${att.data.slice(0, 30000)}\n\`\`\``,
        });
      } else if (
        att.mimeType ===
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      ) {
        const docText = extractDocxText(att.data);
        parts.push({
          text: docText
            ? `[Attached DOCX File: ${att.name}]\n${docText}`
            : `[Attached DOCX File: ${att.name} — could not extract plain text]`,
        });
      } else if (
        att.mimeType.startsWith('image/') ||
        att.mimeType === 'application/pdf'
      ) {
        parts.push({
          inlineData: {
            mimeType: att.mimeType,
            data: att.data,
          },
        });
      }
    }
  }
  parts.push({ text: text || 'Please analyze the attached file(s).' });
  return parts;
}

function extractGroundingSources(response: unknown): SearchSource[] {
  const r = response as {
    candidates?: Array<{
      groundingMetadata?: {
        groundingChunks?: Array<{ web?: { uri?: string; title?: string } }>;
      };
    }>;
  };
  const chunks = r?.candidates?.[0]?.groundingMetadata?.groundingChunks;
  if (!Array.isArray(chunks)) return [];
  const seen = new Set<string>();
  const out: SearchSource[] = [];
  for (const ch of chunks) {
    const uri = ch?.web?.uri;
    if (uri && !seen.has(uri)) {
      seen.add(uri);
      out.push({ title: ch?.web?.title || uri, uri });
    }
  }
  return out;
}

function mapGeminiError(err: unknown): { status: number; message: string } {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('GEMINI_API_KEY')) {
    return {
      status: 503,
      message: 'Server AI key is not configured yet. Admin can set GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED') || msg.includes('403')) {
    return {
      status: 403,
      message: 'The configured API key was rejected. Please verify GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) {
    return {
      status: 429,
      message: 'AI rate limit reached temporarily. Please wait a few seconds and try again.',
    };
  }
  return { status: 500, message: `AI service error: ${msg.slice(0, 220)}` };
}

async function withRetry<T>(fn: () => Promise<T>, retries = 2): Promise<T> {
  let lastErr: unknown;
  for (let i = 0; i <= retries; i++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('API_KEY_INVALID') || msg.includes('400') || msg.includes('403')) {
        throw err;
      }
      if (i < retries) {
        await new Promise((r) => setTimeout(r, 500 * (i + 1)));
      }
    }
  }
  throw lastErr;
}

async function startServer(): Promise<void> {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '12mb' }));

  // Allow downloaded online HTML client (opened via file:// or external browser) to reach public AI chat & health endpoints
  app.use('/api/ai', (req: Request, res: Response, next: NextFunction) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Guest-Id');
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      app: 'TA Pro AI',
      developer: 'Muhammad Taha Ansari',
      aiConfigured: Boolean(process.env.GEMINI_API_KEY),
    });
  });

  // --- AUTHENTICATION ROUTES ---
  app.post('/api/auth/register', (req: Request, res: Response) => {
    const name = String(req.body?.name ?? '').trim().slice(0, 48);
    const email = String(req.body?.email ?? '').trim().toLowerCase();
    const password = String(req.body?.password ?? '');

    if (!name) {
      res.status(400).json({ error: 'Please enter your full name.' });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (password.length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters.' });
      return;
    }
    if (db.users.some((u) => u.email === email)) {
      res.status(409).json({ error: 'An account with this email already exists. Please sign in.' });
      return;
    }

    const user: StoredUser = {
      id: crypto.randomUUID(),
      name,
      email,
      avatarColor: AVATAR_COLORS[db.users.length % AVATAR_COLORS.length],
      preferences: { ...DEFAULT_PREFS },
      questionsAsked: 0,
      createdAt: Date.now(),
      passwordHash: hashPassword(password),
    };
    db.users.push(user);

    const token = crypto.randomBytes(32).toString('hex');
    db.sessions.push({ token, userId: user.id, createdAt: Date.now() });
    schedulePersist();
    setSessionCookie(req, res, token);

    res.json({ token, user: sanitizeUser(user) });
  });

  app.post('/api/auth/login', (req: Request, res: Response) => {
    const email = String(req.body?.email ?? '').trim().toLowerCase();
    const password = String(req.body?.password ?? '');
    const user = db.users.find((u) => u.email === email);
    if (!user || !verifyPassword(password, user.passwordHash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const token = crypto.randomBytes(32).toString('hex');
    db.sessions.push({ token, userId: user.id, createdAt: Date.now() });
    if (db.sessions.length > 500) db.sessions = db.sessions.slice(-500);
    schedulePersist();
    setSessionCookie(req, res, token);

    res.json({ token, user: sanitizeUser(user) });
  });

  app.post('/api/auth/forgot-password', (req: Request, res: Response) => {
    const email = String(req.body?.email ?? '').trim().toLowerCase();
    const user = db.users.find((u) => u.email === email);
    if (!user) {
      res.status(404).json({ error: 'No account found with that email address.' });
      return;
    }
    const code = String(crypto.randomInt(100000, 999999));
    user.resetCode = code;
    user.resetExpiresAt = Date.now() + 15 * 60 * 1000;
    schedulePersist();
    res.json({
      ok: true,
      message: 'A 6-digit recovery code has been generated for this account.',
      demoResetCode: code,
    });
  });

  app.post('/api/auth/reset-password', (req: Request, res: Response) => {
    const email = String(req.body?.email ?? '').trim().toLowerCase();
    const code = String(req.body?.code ?? '').trim();
    const newPassword = String(req.body?.newPassword ?? '');

    const user = db.users.find((u) => u.email === email);
    if (!user || !user.resetCode || user.resetCode !== code) {
      res.status(400).json({ error: 'Invalid recovery code.' });
      return;
    }
    if (!user.resetExpiresAt || Date.now() > user.resetExpiresAt) {
      res.status(400).json({ error: 'Recovery code has expired. Please request a new one.' });
      return;
    }
    if (newPassword.length < 6) {
      res.status(400).json({ error: 'New password must be at least 6 characters.' });
      return;
    }
    user.passwordHash = hashPassword(newPassword);
    user.resetCode = undefined;
    user.resetExpiresAt = undefined;
    schedulePersist();
    res.json({ ok: true, message: 'Password updated successfully. You can now sign in.' });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res: Response) => {
    res.json({ token: req.authToken, user: sanitizeUser(req.authUser!) });
  });

  app.post('/api/auth/logout', requireAuth, (req: AuthedRequest, res: Response) => {
    db.sessions = db.sessions.filter((s) => s.token !== req.authToken);
    schedulePersist();
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  app.patch('/api/profile', requireAuth, (req: AuthedRequest, res: Response) => {
    const user = req.authUser!;
    if (typeof req.body?.name === 'string' && req.body.name.trim()) {
      user.name = req.body.name.trim().slice(0, 48);
    }
    if (
      typeof req.body?.avatarImage === 'string' &&
      (req.body.avatarImage === '' || req.body.avatarImage.startsWith('data:image/'))
    ) {
      user.avatarImage = req.body.avatarImage.slice(0, 1_500_000) || undefined;
    }
    if (req.body?.preferences && typeof req.body.preferences === 'object') {
      user.preferences = { ...user.preferences, ...req.body.preferences };
    }
    schedulePersist();
    res.json({ user: sanitizeUser(user) });
  });

  // --- SAVED DATA ROUTES (Authenticated users) ---
  app.get('/api/conversations', requireAuth, (req: AuthedRequest, res: Response) => {
    const list = db.conversationsByUser[req.authUser!.id] || [];
    res.json({ conversations: list });
  });

  app.put('/api/conversations', requireAuth, (req: AuthedRequest, res: Response) => {
    const convs = Array.isArray(req.body?.conversations)
      ? (req.body.conversations as Conversation[]).slice(0, 60)
      : [];
    db.conversationsByUser[req.authUser!.id] = convs;
    schedulePersist();
    res.json({ ok: true });
  });

  app.delete('/api/conversations', requireAuth, (req: AuthedRequest, res: Response) => {
    db.conversationsByUser[req.authUser!.id] = [];
    schedulePersist();
    res.json({ ok: true });
  });

  app.get('/api/designs', requireAuth, (req: AuthedRequest, res: Response) => {
    res.json({ designs: db.designsByUser[req.authUser!.id] || [] });
  });

  app.get('/api/mdcat/stats', requireAuth, (req: AuthedRequest, res: Response) => {
    res.json({ attempts: db.mdcatStatsByUser[req.authUser!.id] || [] });
  });

  app.post('/api/mdcat/stats', requireAuth, (req: AuthedRequest, res: Response) => {
    const attempt = req.body?.attempt as MdcatAttempt | undefined;
    if (!attempt) {
      res.status(400).json({ error: 'Missing attempt payload' });
      return;
    }
    const list = db.mdcatStatsByUser[req.authUser!.id] || [];
    list.unshift(attempt);
    db.mdcatStatsByUser[req.authUser!.id] = list.slice(0, 50);
    schedulePersist();
    res.json({ ok: true });
  });

  // Track usage gently: guarantees >= 20 questions for every friend/guest without requiring login or API keys
  function recordQuestionUsage(req: AuthedRequest): { allowed: boolean; remaining: number } {
    if (req.authUser) {
      req.authUser.questionsAsked = (req.authUser.questionsAsked || 0) + 1;
      schedulePersist();
      return { allowed: true, remaining: 999 };
    }
    const guestId = String(req.headers['x-guest-id'] || req.ip || 'guest').slice(0, 64);
    const now = Date.now();
    let rec = db.guestQuotas.find((g) => g.guestId === guestId);
    if (!rec || now > rec.resetAt) {
      rec = { guestId, count: 0, resetAt: now + 24 * 60 * 60 * 1000 };
      db.guestQuotas = [rec, ...db.guestQuotas.filter((g) => g.guestId !== guestId)].slice(0, 1000);
    }
    const DAILY_GUEST_LIMIT = 50; // Generously exceeds 20-question minimum
    if (rec.count >= DAILY_GUEST_LIMIT) {
      return { allowed: false, remaining: 0 };
    }
    rec.count += 1;
    schedulePersist();
    return { allowed: true, remaining: DAILY_GUEST_LIMIT - rec.count };
  }

  // --- AI CHAT STREAMING (SSE) ---
  app.post('/api/ai/chat/stream', attachOptionalAuth, async (req: AuthedRequest, res: Response) => {
    const quota = recordQuestionUsage(req);
    if (!quota.allowed) {
      res.status(429).json({
        error: 'Daily guest limit reached. Create a free account to continue chatting.',
      });
      return;
    }

    try {
      const ai = getGeminiClient();
      const history = Array.isArray(req.body?.history)
        ? (req.body.history as Array<{ role: string; content: string }>)
        : [];
      const message = String(req.body?.message ?? '');
      const attachments = Array.isArray(req.body?.attachments)
        ? (req.body.attachments as AttachmentItem[])
        : [];
      const mode = String(req.body?.mode ?? 'chat');
      const useSearch = Boolean(req.body?.useSearch);
      const language = String(req.body?.language ?? 'auto');
      const responseStyle = String(req.body?.responseStyle ?? 'balanced');

      const contents = [
        ...history.slice(-16).map((h) => ({
          role: h.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: h.content }],
        })),
        {
          role: 'user',
          parts: buildUserParts(message, attachments),
        },
      ];

      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');

      const stream = await withRetry(() =>
        ai.models.generateContentStream({
          model: MODEL_TEXT,
          contents,
          config: {
            systemInstruction: buildSystemInstruction(mode, language, responseStyle),
            ...(useSearch ? { tools: [{ googleSearch: {} }] } : {}),
          },
        })
      );

      let finalSources: SearchSource[] = [];
      for await (const chunk of stream) {
        if (chunk.text) {
          res.write(`data: ${JSON.stringify({ type: 'delta', text: chunk.text })}\n\n`);
        }
        const sources = extractGroundingSources(chunk);
        if (sources.length > 0) {
          finalSources = sources;
        }
      }

      res.write(
        `data: ${JSON.stringify({
          type: 'done',
          sources: finalSources,
          remaining: quota.remaining,
        })}\n\n`
      );
      res.end();
    } catch (err) {
      const mapped = mapGeminiError(err);
      if (!res.headersSent) {
        res.status(mapped.status).json({ error: mapped.message });
      } else {
        res.write(`data: ${JSON.stringify({ type: 'error', error: mapped.message })}\n\n`);
        res.end();
      }
    }
  });

  // --- AI CHAT NON-STREAMING FALLBACK (Ideal for slow 2G/3G mobile networks) ---
  app.post('/api/ai/chat', attachOptionalAuth, async (req: AuthedRequest, res: Response) => {
    const quota = recordQuestionUsage(req);
    if (!quota.allowed) {
      res.status(429).json({
        error: 'Daily guest limit reached. Create a free account to continue chatting.',
      });
      return;
    }
    try {
      const ai = getGeminiClient();
      const history = Array.isArray(req.body?.history)
        ? (req.body.history as Array<{ role: string; content: string }>)
        : [];
      const message = String(req.body?.message ?? '');
      const attachments = Array.isArray(req.body?.attachments)
        ? (req.body.attachments as AttachmentItem[])
        : [];
      const mode = String(req.body?.mode ?? 'chat');
      const useSearch = Boolean(req.body?.useSearch);
      const language = String(req.body?.language ?? 'auto');
      const responseStyle = String(req.body?.responseStyle ?? 'balanced');

      const contents = [
        ...history.slice(-16).map((h) => ({
          role: h.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: h.content }],
        })),
        {
          role: 'user',
          parts: buildUserParts(message, attachments),
        },
      ];

      const response = await withRetry(() =>
        ai.models.generateContent({
          model: MODEL_TEXT,
          contents,
          config: {
            systemInstruction: buildSystemInstruction(mode, language, responseStyle),
            ...(useSearch ? { tools: [{ googleSearch: {} }] } : {}),
          },
        })
      );

      res.json({
        text: response.text || '',
        sources: extractGroundingSources(response),
        remaining: quota.remaining,
      });
    } catch (err) {
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  // --- GRAPHIC DESIGNER AI VECTOR & POSTER GENERATOR ---
  app.post('/api/ai/design', attachOptionalAuth, async (req: AuthedRequest, res: Response) => {
    const quota = recordQuestionUsage(req);
    if (!quota.allowed) {
      res.status(429).json({ error: 'Daily guest limit reached.' });
      return;
    }

    try {
      const ai = getGeminiClient();
      const category = String(req.body?.category ?? 'Islamic Poster');
      const prompt = String(req.body?.prompt ?? '').trim();
      const dimensions = String(req.body?.dimensions ?? '1080x1080');
      const style = String(req.body?.style ?? 'Modern Luxury');
      const bgColor = String(req.body?.bgColor ?? '#064e3b');
      const textColor = String(req.body?.textColor ?? '#ffffff');
      const fontFamily = String(req.body?.fontFamily ?? 'Plus Jakarta Sans');
      const customHeading = String(req.body?.customHeading ?? '').trim();
      const customSubheading = String(req.body?.customSubheading ?? '').trim();
      const referenceImage =
        typeof req.body?.referenceImage === 'string' ? req.body.referenceImage : '';

      const [wStr, hStr] = dimensions.split('x');
      const width = Number(wStr) || 1080;
      const height = Number(hStr) || 1080;

      const designPrompt = `Create a stunning, high-craft standalone SVG graphic design (${width}x${height} viewBox="0 0 ${width} ${height}") for:
Category: ${category}
Brief / Description: ${prompt || category}
Style: ${style}
Primary Background Color: ${bgColor}
Primary Text Color: ${textColor}
Preferred Font: ${fontFamily}
Custom Heading Text: ${customHeading || 'Generate an appropriate compelling heading'}
Custom Subheading / Details: ${customSubheading || 'Generate clean supporting copy'}

SVG Craft Requirements:
- Use <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">
- Include rich layered vector geometry: radial/linear <defs> gradients, crisp geometric patterns (for Islamic posters use subtle octagonal/star arabesque vector paths), decorative borders/frames, badges, clean visual hierarchy, balanced margins, and crisp typography using font-family="${fontFamily}, 'Noto Nastaliq Urdu', sans-serif".
- Support Urdu/Arabic script cleanly with direction="rtl" when Urdu text is requested, or clean Latin typography for English.
- Ensure high contrast between text and background.
- Do NOT include external <image href="http..."> URLs or <script> tags inside the SVG.`;

      const parts: Array<{ text?: string; inlineData?: { mimeType: string; data: string } }> = [];
      if (referenceImage && referenceImage.includes(',')) {
        const [meta, b64] = referenceImage.split(',');
        const mime = meta.match(/data:(.*?);/)?.[1] || 'image/png';
        parts.push({ inlineData: { mimeType: mime, data: b64 } });
      }
      parts.push({ text: designPrompt });

      const response = await withRetry(() =>
        ai.models.generateContent({
          model: MODEL_TEXT,
          contents: { parts },
          config: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                svgMarkup: { type: Type.STRING },
                palette: { type: Type.ARRAY, items: { type: Type.STRING } },
                notes: { type: Type.STRING },
              },
              required: ['title', 'svgMarkup', 'palette', 'notes'],
            },
          },
        })
      );

      const parsed = JSON.parse((response.text ?? '{}').trim()) as {
        title?: string;
        svgMarkup?: string;
        palette?: string[];
        notes?: string;
      };

      const safeSvg = String(parsed.svgMarkup || '')
        .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
        .replace(/\son\w+="[^"]*"/gi, '');

      const spec: GraphicDesignSpec = {
        id: crypto.randomUUID(),
        title: parsed.title || category,
        category,
        dimensions,
        width,
        height,
        svgMarkup: safeSvg,
        palette: Array.isArray(parsed.palette) ? parsed.palette.slice(0, 6) : [bgColor, textColor],
        notes: parsed.notes || '',
        createdAt: Date.now(),
      };

      if (req.authUser) {
        const list = db.designsByUser[req.authUser.id] || [];
        list.unshift(spec);
        db.designsByUser[req.authUser.id] = list.slice(0, 30);
        schedulePersist();
      }

      res.json({ design: spec });
    } catch (err) {
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  // --- MDCAT EXPERT MODE ---
  app.post('/api/ai/mdcat', attachOptionalAuth, async (req: AuthedRequest, res: Response) => {
    const quota = recordQuestionUsage(req);
    if (!quota.allowed) {
      res.status(429).json({ error: 'Daily guest limit reached.' });
      return;
    }

    try {
      const ai = getGeminiClient();
      const action = String(req.body?.action ?? 'quiz'); // 'quiz' | 'notes'
      const subject = String(req.body?.subject ?? 'Biology');
      const topic = String(req.body?.topic ?? 'Cell Structure & Function');
      const difficulty = String(req.body?.difficulty ?? 'Challenging PMDC Pattern');
      const count = Math.min(20, Math.max(3, Number(req.body?.count) || 5));

      if (action === 'notes') {
        const response = await withRetry(() =>
          ai.models.generateContent({
            model: MODEL_TEXT,
            contents: `Prepare comprehensive PMDC MDCAT ${subject} revision notes & solved numerical/conceptual examples on the chapter/topic: "${topic}".
Include:
1. High-Yield Key Concepts & Definitions
2. Important Formulas / Equations / Pathways (in Markdown tables or clear blocks)
3. Common MDCAT Examiner Traps
4. 3 Worked Conceptual / Numerical Examples with Step-by-Step Solutions`,
            config: {
              systemInstruction: buildSystemInstruction('mdcat', 'auto', 'detailed'),
            },
          })
        );
        res.json({ markdown: response.text || '' });
        return;
      }

      const response = await withRetry(() =>
        ai.models.generateContent({
          model: MODEL_TEXT,
          contents: `Generate ${count} original, challenging, conceptual PMDC-syllabus-aligned MDCAT practice MCQs for:
Subject: ${subject}
Topic/Chapter: ${topic}
Difficulty: ${difficulty}

Rules:
- Each MCQ must test deep conceptual understanding or numerical calculation (never trivial recall unless high-yield).
- Never claim these are leaked or official past-paper questions; they are AI-generated practice aligned with PMDC pattern.
- Provide 4 distinct options (A-D) without prefix letters inside option strings, exact correctIndex (0-3), and a clear scientific explanation.`,
          config: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  question: { type: Type.STRING },
                  options: { type: Type.ARRAY, items: { type: Type.STRING } },
                  correctIndex: { type: Type.INTEGER },
                  explanation: { type: Type.STRING },
                },
                required: ['question', 'options', 'correctIndex', 'explanation'],
              },
            },
          },
        })
      );

      const rawList = JSON.parse((response.text ?? '[]').trim()) as Array<{
        question: string;
        options: string[];
        correctIndex: number;
        explanation: string;
      }>;

      const questions = rawList.map((q) => ({
        id: crypto.randomUUID(),
        subject,
        topic,
        difficulty,
        question: q.question,
        options: (q.options || []).slice(0, 4),
        correctIndex: Math.min(3, Math.max(0, Number(q.correctIndex) || 0)),
        explanation: q.explanation,
      }));

      res.json({ questions });
    } catch (err) {
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  // --- DIRECT ONLINE HTML DOWNLOAD ---
  const sendOnlineHtml = (req: Request, res: Response) => {
    const proto =
      req.headers['x-forwarded-proto'] === 'https' || req.secure ? 'https' : req.protocol || 'https';
    const host = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost:3000');
    const originParam = typeof req.query.origin === 'string' && req.query.origin.startsWith('http')
      ? req.query.origin
      : `${proto}://${host}`;
    const html = buildOnlineHtmlApp(originParam);
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="TA-Pro-AI.html"');
    res.send(html);
  };
  app.get('/download-html', sendOnlineHtml);
  app.get('/api/download-html', sendOnlineHtml);

  // --- PROJECT ZIP EXPORT ---
  const sendProjectZip = (_req: Request, res: Response) => {
    try {
      const rootDir = process.cwd();
      const skipDirs = new Set(['node_modules', 'dist', '.git', 'data', '.vite', 'dev-dist']);
      const skipFiles = new Set(['.env']);
      const files: { rel: string; data: Buffer }[] = [];

      const walk = (dir: string) => {
        const entries = fs.readdirSync(dir, { withFileTypes: true });
        for (const entry of entries) {
          if (entry.isDirectory()) {
            if (!skipDirs.has(entry.name)) walk(path.join(dir, entry.name));
          } else if (entry.isFile()) {
            if (skipFiles.has(entry.name) || entry.name.endsWith('.tmp')) continue;
            const fullPath = path.join(dir, entry.name);
            const relPath = path.relative(rootDir, fullPath).replace(/\\/g, '/');
            files.push({ rel: relPath, data: fs.readFileSync(fullPath) });
          }
        }
      };
      walk(rootDir);

      const crcTable = new Uint32Array(256);
      for (let n = 0; n < 256; n++) {
        let c = n;
        for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
        crcTable[n] = c >>> 0;
      }
      const crc32 = (buf: Buffer): number => {
        let c = 0xffffffff;
        for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
        return (c ^ 0xffffffff) >>> 0;
      };

      const localChunks: Buffer[] = [];
      const centralChunks: Buffer[] = [];
      let offset = 0;

      for (const f of files) {
        const nameBuf = Buffer.from(f.rel, 'utf8');
        const crc = crc32(f.data);
        const compressed = zlib.deflateRawSync(f.data);

        const lh = Buffer.alloc(30);
        lh.writeUInt32LE(0x04034b50, 0);
        lh.writeUInt16LE(20, 4);
        lh.writeUInt16LE(0x0800, 6);
        lh.writeUInt16LE(8, 8);
        lh.writeUInt32LE(crc, 14);
        lh.writeUInt32LE(compressed.length, 18);
        lh.writeUInt32LE(f.data.length, 22);
        lh.writeUInt16LE(nameBuf.length, 26);
        localChunks.push(lh, nameBuf, compressed);

        const ch = Buffer.alloc(46);
        ch.writeUInt32LE(0x02014b50, 0);
        ch.writeUInt16LE(20, 4);
        ch.writeUInt16LE(20, 6);
        ch.writeUInt16LE(0x0800, 8);
        ch.writeUInt16LE(8, 10);
        ch.writeUInt32LE(crc, 16);
        ch.writeUInt32LE(compressed.length, 20);
        ch.writeUInt32LE(f.data.length, 24);
        ch.writeUInt16LE(nameBuf.length, 28);
        ch.writeUInt32LE(offset, 42);
        centralChunks.push(ch, nameBuf);

        offset += lh.length + nameBuf.length + compressed.length;
      }

      const cdBuf = Buffer.concat(centralChunks);
      const eocd = Buffer.alloc(22);
      eocd.writeUInt32LE(0x06054b50, 0);
      eocd.writeUInt16LE(files.length, 8);
      eocd.writeUInt16LE(files.length, 10);
      eocd.writeUInt32LE(cdBuf.length, 12);
      eocd.writeUInt32LE(offset, 16);

      const zipBuf = Buffer.concat([...localChunks, cdBuf, eocd]);
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', 'attachment; filename="TA-Pro-AI.zip"');
      res.setHeader('Content-Length', String(zipBuf.length));
      res.send(zipBuf);
    } catch {
      res.status(500).json({ error: 'Could not package project ZIP.' });
    }
  };
  app.get('/api/download-project-zip', sendProjectZip);
  app.get('/download-zip', sendProjectZip);

  const server = http.createServer(app);
  const isProd = process.env.NODE_ENV === 'production';

  if (isProd) {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.use((_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`TA Pro AI server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
