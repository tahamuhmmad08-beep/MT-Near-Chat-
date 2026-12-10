import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import { WebSocketServer, WebSocket } from 'ws';
import type {
  CallKind,
  CallRecord,
  ChatMessage,
  ContactRecord,
  StatusStory,
  TransportMode,
  UserProfile,
} from './src/types.ts';

interface StoredUser extends UserProfile {
  pinHash?: string;
}

interface SessionRecord {
  token: string;
  userId: string;
  canonicalPhone: string;
  createdAt: number;
}

interface DatabaseState {
  users: StoredUser[];
  contacts: ContactRecord[];
  messages: ChatMessage[];
  calls: CallRecord[];
  statuses: StatusStory[];
  sessions: SessionRecord[];
}

const PORT = 3000;
const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'mt-near-chat.json');
const COOKIE_NAME = 'mt_near_session';

const AVATAR_COLORS = [
  '#059669',
  '#0d9488',
  '#0284c7',
  '#2563eb',
  '#4f46e5',
  '#d97706',
  '#dc2626',
  '#7c3aed',
];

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
      contacts: [],
      messages: [],
      calls: [],
      statuses: [],
      sessions: [],
    };
    fs.writeFileSync(DB_FILE, JSON.stringify(empty, null, 2), 'utf8');
    return empty;
  }
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<DatabaseState>;
    return {
      users: Array.isArray(parsed.users) ? parsed.users : [],
      contacts: Array.isArray(parsed.contacts) ? parsed.contacts : [],
      messages: Array.isArray(parsed.messages) ? parsed.messages : [],
      calls: Array.isArray(parsed.calls) ? parsed.calls : [],
      statuses: Array.isArray(parsed.statuses) ? parsed.statuses : [],
      sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
    };
  } catch {
    return {
      users: [],
      contacts: [],
      messages: [],
      calls: [],
      statuses: [],
      sessions: [],
    };
  }
}

let db: DatabaseState = loadDb();
let saveTimer: ReturnType<typeof setTimeout> | null = null;

function persistDbNow(): void {
  ensureDataDir();
  const tmp = `${DB_FILE}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(db), 'utf8');
  fs.renameSync(tmp, DB_FILE);
}

function schedulePersist(): void {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    try {
      persistDbNow();
    } catch (err) {
      console.error('Failed to persist DB:', err);
    }
  }, 150);
}

export function normalizeDisplayPhone(raw: string): string {
  const cleaned = raw.trim().replace(/[^\d+]/g, '');
  if (!cleaned) return '';
  if (cleaned.startsWith('+')) {
    return '+' + cleaned.slice(1).replace(/\+/g, '');
  }
  return cleaned.replace(/\+/g, '');
}

export function canonicalPhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length > 10) {
    return digits.slice(-10);
  }
  return digits.replace(/^0+/, '') || digits;
}

function hashPin(pin: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(pin, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPin(pin: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const derived = crypto.scryptSync(pin, salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

function generateNearbyCode(): string {
  const num = crypto.randomInt(1000, 9999);
  return `MT-${num}`;
}

function sanitizeUser(u: StoredUser, onlineSet?: Set<string>): UserProfile {
  return {
    id: u.id,
    phone: u.phone,
    canonicalPhone: u.canonicalPhone,
    name: u.name,
    about: u.about,
    avatarColor: u.avatarColor,
    avatarImage: u.avatarImage,
    nearbyCode: u.nearbyCode,
    bluetoothDeviceName: u.bluetoothDeviceName,
    nearbyDiscoverable: u.nearbyDiscoverable,
    hasPin: Boolean(u.pinHash),
    createdAt: u.createdAt,
    lastSeen: u.lastSeen,
    online: onlineSet ? onlineSet.has(u.canonicalPhone) : false,
  };
}

function parseCookies(header: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = decodeURIComponent(part.slice(idx + 1).trim());
    out[key] = val;
  }
  return out;
}

function extractTokenFromReq(req: Request): string | null {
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

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const token = extractTokenFromReq(req);
  if (!token) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  const session = db.sessions.find((s) => s.token === token);
  if (!session) {
    res.status(401).json({ error: 'Invalid or expired session' });
    return;
  }
  const user = db.users.find((u) => u.id === session.userId);
  if (!user) {
    res.status(401).json({ error: 'Account not found' });
    return;
  }
  req.authUser = user;
  req.authToken = token;
  next();
}

const activeSockets = new Map<string, Set<WebSocket>>();

function getOnlineSet(): Set<string> {
  return new Set(activeSockets.keys());
}

function sendToUser(canonical: string, payload: unknown): boolean {
  const set = activeSockets.get(canonical);
  if (!set || set.size === 0) return false;
  const serialized = JSON.stringify(payload);
  let sent = false;
  for (const ws of set) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(serialized);
      sent = true;
    }
  }
  return sent;
}

function broadcastPresence(canonical: string, online: boolean): void {
  const user = db.users.find((u) => u.canonicalPhone === canonical);
  if (!user) return;
  const payload = JSON.stringify({
    type: 'presence:update',
    canonicalPhone: canonical,
    online,
    lastSeen: user.lastSeen,
    nearbyDiscoverable: user.nearbyDiscoverable,
    bluetoothDeviceName: user.bluetoothDeviceName,
  });
  for (const [, sockets] of activeSockets) {
    for (const ws of sockets) {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(payload);
      }
    }
  }
}

function broadcastNearbyDirectory(): void {
  const onlineSet = getOnlineSet();
  const peers = db.users
    .filter((u) => u.nearbyDiscoverable && onlineSet.has(u.canonicalPhone))
    .map((u) => sanitizeUser(u, onlineSet));
  const payload = JSON.stringify({ type: 'nearby:peers', peers });
  for (const [, sockets] of activeSockets) {
    for (const ws of sockets) {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(payload);
      }
    }
  }
}

async function startServer(): Promise<void> {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '8mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, app: 'MT Near Chat', users: db.users.length });
  });

  app.post('/api/auth/register', (req: Request, res: Response) => {
    const rawPhone = String(req.body?.phone ?? '');
    const rawName = String(req.body?.name ?? '').trim();
    const rawPin = String(req.body?.pin ?? '').trim();
    const displayPhone = normalizeDisplayPhone(rawPhone);
    const canon = canonicalPhone(displayPhone);

    if (!canon || canon.length < 6) {
      res.status(400).json({ error: 'Please enter a valid phone number (at least 6 digits).' });
      return;
    }

    let user = db.users.find((u) => u.canonicalPhone === canon);
    if (user) {
      if (user.pinHash) {
        if (!rawPin || !verifyPin(rawPin, user.pinHash)) {
          res.status(401).json({
            error: 'This number already has an account. Enter the correct PIN to sign in.',
            requiresPin: true,
          });
          return;
        }
      }
      if (rawName) {
        user.name = rawName.slice(0, 48);
      }
      user.lastSeen = Date.now();
    } else {
      if (!rawName) {
        res.status(400).json({ error: 'Please enter your display name.' });
        return;
      }
      if (rawPin && (rawPin.length < 4 || rawPin.length > 8)) {
        res.status(400).json({ error: 'PIN must be 4 to 8 characters.' });
        return;
      }
      const color = AVATAR_COLORS[db.users.length % AVATAR_COLORS.length];
      let code = generateNearbyCode();
      while (db.users.some((u) => u.nearbyCode === code)) {
        code = generateNearbyCode();
      }
      user = {
        id: crypto.randomUUID(),
        phone: displayPhone,
        canonicalPhone: canon,
        name: rawName.slice(0, 48),
        about: 'Available on MT Near Chat',
        avatarColor: color,
        nearbyCode: code,
        nearbyDiscoverable: true,
        hasPin: Boolean(rawPin),
        pinHash: rawPin ? hashPin(rawPin) : undefined,
        createdAt: Date.now(),
        lastSeen: Date.now(),
      };
      db.users.push(user);
    }

    const token = crypto.randomBytes(32).toString('hex');
    db.sessions.push({
      token,
      userId: user.id,
      canonicalPhone: user.canonicalPhone,
      createdAt: Date.now(),
    });
    if (db.sessions.length > 500) {
      db.sessions = db.sessions.slice(-500);
    }
    schedulePersist();
    setSessionCookie(req, res, token);

    res.json({
      token,
      user: sanitizeUser(user, getOnlineSet()),
    });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res: Response) => {
    const user = req.authUser!;
    res.json({
      token: req.authToken,
      user: sanitizeUser(user, getOnlineSet()),
    });
  });

  app.post('/api/auth/logout', requireAuth, (req: AuthedRequest, res: Response) => {
    const token = req.authToken!;
    db.sessions = db.sessions.filter((s) => s.token !== token);
    schedulePersist();
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  app.patch('/api/profile', requireAuth, (req: AuthedRequest, res: Response) => {
    const user = req.authUser!;
    const name = typeof req.body?.name === 'string' ? req.body.name.trim().slice(0, 48) : undefined;
    const about = typeof req.body?.about === 'string' ? req.body.about.trim().slice(0, 140) : undefined;
    const avatarImage =
      typeof req.body?.avatarImage === 'string' &&
      (req.body.avatarImage === '' || req.body.avatarImage.startsWith('data:image/'))
        ? req.body.avatarImage.slice(0, 1_500_000)
        : undefined;
    const nearbyDiscoverable =
      typeof req.body?.nearbyDiscoverable === 'boolean' ? req.body.nearbyDiscoverable : undefined;
    const bluetoothDeviceName =
      typeof req.body?.bluetoothDeviceName === 'string'
        ? req.body.bluetoothDeviceName.trim().slice(0, 64)
        : undefined;
    const newPin = typeof req.body?.pin === 'string' ? req.body.pin.trim() : undefined;

    if (name) user.name = name;
    if (about !== undefined) user.about = about || 'Available on MT Near Chat';
    if (avatarImage !== undefined) user.avatarImage = avatarImage || undefined;
    if (nearbyDiscoverable !== undefined) user.nearbyDiscoverable = nearbyDiscoverable;
    if (bluetoothDeviceName !== undefined) user.bluetoothDeviceName = bluetoothDeviceName || undefined;
    if (newPin !== undefined) {
      if (newPin === '') {
        user.pinHash = undefined;
        user.hasPin = false;
      } else if (newPin.length >= 4 && newPin.length <= 8) {
        user.pinHash = hashPin(newPin);
        user.hasPin = true;
      }
    }

    user.lastSeen = Date.now();
    schedulePersist();
    broadcastNearbyDirectory();
    res.json({ user: sanitizeUser(user, getOnlineSet()) });
  });

  app.get('/api/bootstrap', requireAuth, (req: AuthedRequest, res: Response) => {
    const me = req.authUser!;
    const onlineSet = getOnlineSet();
    const myCanon = me.canonicalPhone;

    const myContacts = db.contacts
      .filter((c) => c.ownerCanonical === myCanon)
      .map((c) => {
        const peer = db.users.find((u) => u.canonicalPhone === c.contactCanonical) || null;
        return {
          ...c,
          isRegistered: Boolean(peer),
          peerProfile: peer ? sanitizeUser(peer, onlineSet) : null,
        };
      });

    const myMessages = db.messages.filter(
      (m) => m.fromCanonical === myCanon || m.toCanonical === myCanon
    );

    const peerCanonSet = new Set<string>();
    for (const m of myMessages) {
      if (m.fromCanonical !== myCanon) peerCanonSet.add(m.fromCanonical);
      if (m.toCanonical !== myCanon) peerCanonSet.add(m.toCanonical);
    }
    const extraPeers = Array.from(peerCanonSet)
      .filter((canon) => !myContacts.some((c) => c.contactCanonical === canon))
      .map((canon) => {
        const u = db.users.find((x) => x.canonicalPhone === canon);
        return u ? sanitizeUser(u, onlineSet) : null;
      })
      .filter((x): x is UserProfile => x !== null);

    const myCalls = db.calls
      .filter((c) => c.callerCanonical === myCanon || c.calleeCanonical === myCanon)
      .sort((a, b) => b.startedAt - a.startedAt)
      .slice(0, 200);

    const now = Date.now();
    db.statuses = db.statuses.filter((s) => s.expiresAt > now);

    const nearbyPeers = db.users
      .filter(
        (u) =>
          u.canonicalPhone !== myCanon &&
          u.nearbyDiscoverable &&
          onlineSet.has(u.canonicalPhone)
      )
      .map((u) => sanitizeUser(u, onlineSet));

    res.json({
      user: sanitizeUser(me, onlineSet),
      contacts: myContacts,
      extraPeers,
      messages: myMessages,
      calls: myCalls,
      statuses: db.statuses.slice().sort((a, b) => b.createdAt - a.createdAt),
      nearbyPeers,
    });
  });

  app.post('/api/contacts', requireAuth, (req: AuthedRequest, res: Response) => {
    const me = req.authUser!;
    const rawPhone = String(req.body?.phone ?? '');
    const rawName = String(req.body?.name ?? '').trim();
    const displayPhone = normalizeDisplayPhone(rawPhone);
    const canon = canonicalPhone(displayPhone);

    if (!canon || canon.length < 6) {
      res.status(400).json({ error: 'Please enter a valid contact phone number.' });
      return;
    }
    if (canon === me.canonicalPhone) {
      res.status(400).json({ error: 'You cannot add your own number as a contact.' });
      return;
    }

    const peer = db.users.find((u) => u.canonicalPhone === canon) || null;
    const contactName = rawName.slice(0, 48) || peer?.name || displayPhone;

    let existing = db.contacts.find(
      (c) => c.ownerCanonical === me.canonicalPhone && c.contactCanonical === canon
    );
    if (existing) {
      existing.contactName = contactName;
      existing.contactPhone = displayPhone;
    } else {
      existing = {
        id: crypto.randomUUID(),
        ownerCanonical: me.canonicalPhone,
        contactPhone: displayPhone,
        contactCanonical: canon,
        contactName,
        savedAt: Date.now(),
      };
      db.contacts.push(existing);
    }
    schedulePersist();

    const onlineSet = getOnlineSet();
    res.json({
      contact: {
        ...existing,
        isRegistered: Boolean(peer),
        peerProfile: peer ? sanitizeUser(peer, onlineSet) : null,
      },
    });
  });

  app.delete('/api/contacts/:canonical', requireAuth, (req: AuthedRequest, res: Response) => {
    const me = req.authUser!;
    const target = canonicalPhone(String(req.params.canonical ?? ''));
    db.contacts = db.contacts.filter(
      (c) => !(c.ownerCanonical === me.canonicalPhone && c.contactCanonical === target)
    );
    schedulePersist();
    res.json({ ok: true });
  });

  app.post('/api/nearby/connect-code', requireAuth, (req: AuthedRequest, res: Response) => {
    const me = req.authUser!;
    const code = String(req.body?.code ?? '').trim().toUpperCase();
    const peer = db.users.find(
      (u) => u.nearbyCode.toUpperCase() === code || u.canonicalPhone === canonicalPhone(code)
    );
    if (!peer) {
      res.status(404).json({ error: 'No nearby user found with that pairing code or number.' });
      return;
    }
    if (peer.canonicalPhone === me.canonicalPhone) {
      res.status(400).json({ error: 'That is your own pairing code.' });
      return;
    }

    let contact = db.contacts.find(
      (c) => c.ownerCanonical === me.canonicalPhone && c.contactCanonical === peer.canonicalPhone
    );
    if (!contact) {
      contact = {
        id: crypto.randomUUID(),
        ownerCanonical: me.canonicalPhone,
        contactPhone: peer.phone,
        contactCanonical: peer.canonicalPhone,
        contactName: peer.name,
        savedAt: Date.now(),
      };
      db.contacts.push(contact);
      schedulePersist();
    }

    const onlineSet = getOnlineSet();
    res.json({
      contact: {
        ...contact,
        isRegistered: true,
        peerProfile: sanitizeUser(peer, onlineSet),
      },
    });
  });

  app.delete('/api/messages/:peerCanonical', requireAuth, (req: AuthedRequest, res: Response) => {
    const me = req.authUser!;
    const peer = canonicalPhone(String(req.params.peerCanonical ?? ''));
    db.messages = db.messages.filter(
      (m) =>
        !(
          (m.fromCanonical === me.canonicalPhone && m.toCanonical === peer) ||
          (m.fromCanonical === peer && m.toCanonical === me.canonicalPhone)
        )
    );
    schedulePersist();
    res.json({ ok: true });
  });

  app.delete('/api/calls', requireAuth, (req: AuthedRequest, res: Response) => {
    const me = req.authUser!;
    db.calls = db.calls.filter(
      (c) => c.callerCanonical !== me.canonicalPhone && c.calleeCanonical !== me.canonicalPhone
    );
    schedulePersist();
    res.json({ ok: true });
  });

  app.post('/api/statuses', requireAuth, (req: AuthedRequest, res: Response) => {
    const me = req.authUser!;
    const type = req.body?.type === 'image' ? 'image' : 'text';
    const text = typeof req.body?.text === 'string' ? req.body.text.trim().slice(0, 300) : '';
    const mediaData =
      typeof req.body?.mediaData === 'string' && req.body.mediaData.startsWith('data:image/')
        ? req.body.mediaData.slice(0, 2_500_000)
        : undefined;
    const bgColor = typeof req.body?.bgColor === 'string' ? req.body.bgColor.slice(0, 20) : '#065f46';

    if (type === 'text' && !text) {
      res.status(400).json({ error: 'Status text cannot be empty.' });
      return;
    }
    if (type === 'image' && !mediaData) {
      res.status(400).json({ error: 'Please select an image for your status.' });
      return;
    }

    const now = Date.now();
    const story: StatusStory = {
      id: crypto.randomUUID(),
      authorCanonical: me.canonicalPhone,
      authorPhone: me.phone,
      authorName: me.name,
      authorColor: me.avatarColor,
      authorAvatar: me.avatarImage,
      type,
      text: text || undefined,
      mediaData,
      bgColor,
      createdAt: now,
      expiresAt: now + 24 * 60 * 60 * 1000,
      viewers: [me.canonicalPhone],
    };
    db.statuses.unshift(story);
    schedulePersist();

    const broadcast = JSON.stringify({ type: 'status:new', story });
    for (const [, sockets] of activeSockets) {
      for (const ws of sockets) {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(broadcast);
        }
      }
    }

    res.json({ story });
  });

  app.post('/api/statuses/:id/view', requireAuth, (req: AuthedRequest, res: Response) => {
    const me = req.authUser!;
    const story = db.statuses.find((s) => s.id === req.params.id);
    if (story && !story.viewers.includes(me.canonicalPhone)) {
      story.viewers.push(me.canonicalPhone);
      schedulePersist();
    }
    res.json({ ok: true });
  });

  app.delete('/api/statuses/:id', requireAuth, (req: AuthedRequest, res: Response) => {
    const me = req.authUser!;
    db.statuses = db.statuses.filter(
      (s) => !(s.id === req.params.id && s.authorCanonical === me.canonicalPhone)
    );
    schedulePersist();
    res.json({ ok: true });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws: WebSocket, req: http.IncomingMessage) => {
    let authedUser: StoredUser | null = null;

    const tryAuthFromCookie = () => {
      const cookies = parseCookies(req.headers.cookie);
      const token = cookies[COOKIE_NAME];
      if (!token) return null;
      const session = db.sessions.find((s) => s.token === token);
      if (!session) return null;
      return db.users.find((u) => u.id === session.userId) || null;
    };

    const attachUser = (user: StoredUser) => {
      authedUser = user;
      let set = activeSockets.get(user.canonicalPhone);
      if (!set) {
        set = new Set();
        activeSockets.set(user.canonicalPhone, set);
      }
      set.add(ws);
      user.lastSeen = Date.now();
      ws.send(JSON.stringify({ type: 'auth:ok', canonicalPhone: user.canonicalPhone }));
      broadcastPresence(user.canonicalPhone, true);
      broadcastNearbyDirectory();
    };

    const cookieUser = tryAuthFromCookie();
    if (cookieUser) {
      attachUser(cookieUser);
    }

    ws.on('message', (raw) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(raw.toString()) as Record<string, unknown>;
      } catch {
        return;
      }

      if (msg.type === 'auth') {
        const token = typeof msg.token === 'string' ? msg.token : '';
        const session = db.sessions.find((s) => s.token === token);
        const user = session ? db.users.find((u) => u.id === session.userId) : null;
        if (user && !authedUser) {
          attachUser(user);
        }
        return;
      }

      if (!authedUser) return;
      const myCanon = authedUser.canonicalPhone;

      if (msg.type === 'message:send') {
        const toCanon = canonicalPhone(String(msg.toPhone ?? msg.toCanonical ?? ''));
        if (!toCanon) return;
        const msgKind =
          msg.msgType === 'image' || msg.msgType === 'audio' ? msg.msgType : 'text';
        const text = typeof msg.text === 'string' ? msg.text.slice(0, 4000) : undefined;
        const mediaData =
          typeof msg.mediaData === 'string' &&
          (msg.mediaData.startsWith('data:image/') || msg.mediaData.startsWith('data:audio/'))
            ? msg.mediaData.slice(0, 5_000_000)
            : undefined;
        const durationSec = typeof msg.durationSec === 'number' ? msg.durationSec : undefined;
        const transport: TransportMode =
          msg.transport === 'bluetooth' || msg.transport === 'nearby'
            ? msg.transport
            : 'internet';

        if (msgKind === 'text' && (!text || !text.trim())) return;
        if ((msgKind === 'image' || msgKind === 'audio') && !mediaData) return;

        const recipient = db.users.find((u) => u.canonicalPhone === toCanon);
        const isOnline = activeSockets.has(toCanon);
        const chatMessage: ChatMessage = {
          id: typeof msg.id === 'string' ? msg.id : crypto.randomUUID(),
          fromCanonical: myCanon,
          fromPhone: authedUser.phone,
          toCanonical: toCanon,
          toPhone: recipient?.phone ?? String(msg.toPhone ?? toCanon),
          type: msgKind,
          text: text?.trim(),
          mediaData,
          durationSec,
          createdAt: Date.now(),
          status: isOnline ? 'delivered' : 'sent',
          transport,
        };

        if (!db.messages.some((m) => m.id === chatMessage.id)) {
          db.messages.push(chatMessage);
          if (db.messages.length > 5000) {
            db.messages = db.messages.slice(-5000);
          }
          schedulePersist();
        }

        sendToUser(myCanon, { type: 'message:new', message: chatMessage });
        sendToUser(toCanon, {
          type: 'message:new',
          message: chatMessage,
          senderProfile: sanitizeUser(authedUser, getOnlineSet()),
        });
        return;
      }

      if (msg.type === 'message:read') {
        const peerCanon = canonicalPhone(String(msg.peerCanonical ?? ''));
        if (!peerCanon) return;
        let updated = false;
        for (const m of db.messages) {
          if (m.fromCanonical === peerCanon && m.toCanonical === myCanon && m.status !== 'read') {
            m.status = 'read';
            updated = true;
          }
        }
        if (updated) {
          schedulePersist();
          sendToUser(peerCanon, { type: 'message:read_ack', byCanonical: myCanon });
        }
        return;
      }

      if (msg.type === 'typing') {
        const toCanon = canonicalPhone(String(msg.toCanonical ?? ''));
        if (!toCanon) return;
        sendToUser(toCanon, {
          type: 'typing',
          fromCanonical: myCanon,
          active: Boolean(msg.active),
        });
        return;
      }

      if (msg.type === 'call:offer') {
        const toCanon = canonicalPhone(String(msg.toCanonical ?? ''));
        const kind: CallKind = msg.kind === 'video' ? 'video' : 'voice';
        const callId = typeof msg.callId === 'string' ? msg.callId : crypto.randomUUID();
        const callee = db.users.find((u) => u.canonicalPhone === toCanon);

        const record: CallRecord = {
          id: callId,
          callerCanonical: myCanon,
          callerPhone: authedUser.phone,
          callerName: authedUser.name,
          calleeCanonical: toCanon,
          calleePhone: callee?.phone ?? String(msg.toPhone ?? toCanon),
          calleeName: callee?.name ?? String(msg.toName ?? toCanon),
          kind,
          status: 'ringing',
          startedAt: Date.now(),
          durationSec: 0,
          transport: msg.transport === 'nearby' ? 'nearby' : 'webrtc',
        };
        db.calls.unshift(record);
        schedulePersist();

        const delivered = sendToUser(toCanon, {
          type: 'call:offer',
          callId,
          kind,
          sdp: msg.sdp,
          fromCanonical: myCanon,
          fromPhone: authedUser.phone,
          fromName: authedUser.name,
          fromColor: authedUser.avatarColor,
          fromAvatar: authedUser.avatarImage,
          callRecord: record,
        });

        if (!delivered) {
          record.status = 'missed';
          record.endedAt = Date.now();
          schedulePersist();
          sendToUser(myCanon, {
            type: 'call:unavailable',
            callId,
            reason: 'User is offline right now',
            callRecord: record,
          });
        } else {
          sendToUser(myCanon, { type: 'call:log_update', callRecord: record });
        }
        return;
      }

      if (msg.type === 'call:answer') {
        const toCanon = canonicalPhone(String(msg.toCanonical ?? ''));
        const callId = String(msg.callId ?? '');
        const record = db.calls.find((c) => c.id === callId);
        if (record) {
          record.status = 'answered';
          record.answeredAt = Date.now();
          schedulePersist();
        }
        sendToUser(toCanon, {
          type: 'call:answer',
          callId,
          sdp: msg.sdp,
          fromCanonical: myCanon,
          callRecord: record,
        });
        if (record) {
          sendToUser(myCanon, { type: 'call:log_update', callRecord: record });
        }
        return;
      }

      if (msg.type === 'call:ice') {
        const toCanon = canonicalPhone(String(msg.toCanonical ?? ''));
        sendToUser(toCanon, {
          type: 'call:ice',
          callId: msg.callId,
          candidate: msg.candidate,
          fromCanonical: myCanon,
        });
        return;
      }

      if (msg.type === 'call:decline' || msg.type === 'call:hangup') {
        const toCanon = canonicalPhone(String(msg.toCanonical ?? ''));
        const callId = String(msg.callId ?? '');
        const record = db.calls.find((c) => c.id === callId);
        if (record) {
          const now = Date.now();
          if (msg.type === 'call:decline') {
            record.status = 'declined';
          } else if (record.status === 'ringing') {
            record.status = 'missed';
          } else if (record.status === 'answered') {
            record.status = 'ended';
            record.durationSec = Math.max(
              1,
              Math.round((now - (record.answeredAt || record.startedAt)) / 1000)
            );
          }
          record.endedAt = now;
          schedulePersist();
        }
        sendToUser(toCanon, {
          type: msg.type,
          callId,
          fromCanonical: myCanon,
          callRecord: record,
        });
        if (record) {
          sendToUser(myCanon, { type: 'call:log_update', callRecord: record });
        }
        return;
      }

      if (msg.type === 'nearby:announce') {
        authedUser.nearbyDiscoverable = Boolean(msg.discoverable);
        if (typeof msg.bluetoothDeviceName === 'string') {
          authedUser.bluetoothDeviceName = msg.bluetoothDeviceName.slice(0, 64);
        }
        schedulePersist();
        broadcastNearbyDirectory();
      }
    });

    ws.on('close', () => {
      if (!authedUser) return;
      const canon = authedUser.canonicalPhone;
      const set = activeSockets.get(canon);
      if (set) {
        set.delete(ws);
        if (set.size === 0) {
          activeSockets.delete(canon);
          authedUser.lastSeen = Date.now();
          schedulePersist();
          broadcastPresence(canon, false);
          broadcastNearbyDirectory();
        }
      }
    });
  });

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
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`MT Near Chat server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
