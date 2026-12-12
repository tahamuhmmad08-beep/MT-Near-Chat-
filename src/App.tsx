import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Code2,
  Copy,
  Download,
  FileArchive,
  FileText,
  Globe,
  GraduationCap,
  LogIn,
  Menu,
  MessageSquare,
  Mic,
  MicOff,
  Moon,
  Palette,
  PanelLeft,
  Paperclip,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Send,
  Settings as SettingsIcon,
  Smartphone,
  Square,
  Sun,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { AuthModal } from './components/AuthModal';
import { Avatar } from './components/Avatar';
import { DesignerView } from './components/DesignerView';
import { HtmlPreviewModal } from './components/HtmlPreviewModal';
import { MarkdownRenderer } from './components/MarkdownRenderer';
import { MdcatView } from './components/MdcatView';
import { SettingsView } from './components/SettingsView';
import type {
  AppMode,
  AttachmentItem,
  ChatMessage,
  Conversation,
  MdcatAttempt,
  UserAccount,
  UserPreferences,
} from './types';
import { buildOnlineHtmlApp } from './utils/exportStandaloneHtml';
import {
  TA_LOGO_URL,
  readAttachmentFile,
  speakText,
  stopSpeaking,
  streamOrFetchChat,
} from './utils/media';
import { usePWAInstall } from './utils/usePWAInstall';

interface BrowserSpeechRecognitionEvent {
  results: ArrayLike<ArrayLike<{ transcript: string }>>;
}

interface BrowserSpeechRecognition {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((e: BrowserSpeechRecognitionEvent) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => BrowserSpeechRecognition;

const DEFAULT_PREFS: UserPreferences = {
  theme: 'dark',
  language: 'auto',
  responseStyle: 'balanced',
  voiceEnabled: false,
  webSearchDefault: false,
};

const CHAT_STARTERS = [
  {
    title: 'Explain Difficult Concept',
    prompt: 'Explain cellular respiration and ATP yield step by step in simple terms.',
    mode: 'chat' as AppMode,
  },
  {
    title: 'Urdu / English Assistant',
    prompt: 'Translate this into polished professional English and Urdu: "ہم جلد ہی ایک نیا تعلیمی پروگرام شروع کر رہے ہیں۔"',
    mode: 'chat' as AppMode,
  },
  {
    title: 'Build Complete HTML Page',
    prompt: 'Create a complete responsive modern portfolio website in a single HTML file with dark and light mode toggle.',
    mode: 'coding' as AppMode,
  },
  {
    title: 'Professional Email & CV',
    prompt: 'Write a clean professional CV summary and formal cover email for a junior software developer.',
    mode: 'chat' as AppMode,
  },
];

const CODING_STARTERS = [
  {
    title: 'Modern Landing Page (HTML)',
    prompt: 'Build a complete modern SaaS landing page in one clean HTML file with Tailwind-style responsive layout and interactive pricing toggle.',
    mode: 'coding' as AppMode,
  },
  {
    title: 'Interactive Quiz App (HTML)',
    prompt: 'Create a complete interactive quiz web app in one HTML file with timer, score summary, and dark mode.',
    mode: 'coding' as AppMode,
  },
  {
    title: 'Python Data Script',
    prompt: 'Write a clean Python script that reads a CSV file, cleans missing values, and exports summary statistics.',
    mode: 'coding' as AppMode,
  },
  {
    title: 'Debug & Fix Code',
    prompt: 'Explain common async/await race conditions in JavaScript and show how to fix them cleanly with AbortController.',
    mode: 'coding' as AppMode,
  },
];

function loadLocal<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function App() {
  const [showWelcome, setShowWelcome] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem('ta_pro_welcomed') !== '1';
    } catch {
      return true;
    }
  });

  const [token, setToken] = useState<string | null>(() => {
    try {
      return localStorage.getItem('ta_pro_token');
    } catch {
      return null;
    }
  });
  const [user, setUser] = useState<UserAccount | null>(null);
  const [preferences, setPreferences] = useState<UserPreferences>(() =>
    loadLocal('ta_pro_prefs', DEFAULT_PREFS)
  );
  const [conversations, setConversations] = useState<Conversation[]>(() =>
    loadLocal('ta_pro_convs', [])
  );
  const [mdcatAttempts, setMdcatAttempts] = useState<MdcatAttempt[]>(() =>
    loadLocal('ta_pro_mdcat', [])
  );

  const [activeConvId, setActiveConvId] = useState<string | null>(() => {
    const list = loadLocal<Conversation[]>('ta_pro_convs', []);
    return list[0]?.id || null;
  });
  const [activeView, setActiveView] = useState<AppMode | 'settings'>('chat');
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(true);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState('');

  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState('');

  const [input, setInput] = useState('');
  const [attachments, setAttachments] = useState<AttachmentItem[]>([]);
  const [useWebSearch, setUseWebSearch] = useState<boolean>(preferences.webSearchDefault);
  const [isStreaming, setIsStreaming] = useState(false);
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);
  const [isListening, setIsListening] = useState(false);

  const [showAuthModal, setShowAuthModal] = useState(false);
  const [previewHtmlCode, setPreviewHtmlCode] = useState<string | null>(null);
  const [toastError, setToastError] = useState('');

  const abortRef = useRef<AbortController | null>(null);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  // Sync theme class on document root
  useEffect(() => {
    const root = document.documentElement;
    if (preferences.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem('ta_pro_prefs', JSON.stringify(preferences));
    } catch {
      // Ignore storage limits
    }
  }, [preferences]);

  // Persist local conversations & MDCAT attempts
  useEffect(() => {
    try {
      localStorage.setItem('ta_pro_convs', JSON.stringify(conversations.slice(0, 50)));
    } catch {
      // Ignore storage limits
    }
  }, [conversations]);

  useEffect(() => {
    try {
      localStorage.setItem('ta_pro_mdcat', JSON.stringify(mdcatAttempts.slice(0, 50)));
    } catch {
      // Ignore
    }
  }, [mdcatAttempts]);

  // Hydrate authenticated session on startup
  useEffect(() => {
    let cancelled = false;
    async function hydrateAuth() {
      try {
        const headers: Record<string, string> = {};
        if (token) headers.Authorization = `Bearer ${token}`;
        const res = await fetch('/api/auth/me', { headers, credentials: 'include' });
        if (!res.ok) {
          if (token) {
            localStorage.removeItem('ta_pro_token');
            if (!cancelled) setToken(null);
          }
          return;
        }
        const data = (await res.json()) as { token?: string; user?: UserAccount };
        if (!cancelled && data.user) {
          setUser(data.user);
          if (data.token) {
            setToken(data.token);
            localStorage.setItem('ta_pro_token', data.token);
          }
          if (data.user.preferences) {
            setPreferences(data.user.preferences);
          }
          // Load saved conversations & mdcat stats
          const authHdr: Record<string, string> = data.token
            ? { Authorization: `Bearer ${data.token}` }
            : {};
          const [convRes, mdcatRes] = await Promise.all([
            fetch('/api/conversations', { headers: authHdr, credentials: 'include' }),
            fetch('/api/mdcat/stats', { headers: authHdr, credentials: 'include' }),
          ]);
          if (convRes.ok) {
            const cj = (await convRes.json()) as { conversations?: Conversation[] };
            if (!cancelled && Array.isArray(cj.conversations) && cj.conversations.length > 0) {
              setConversations(cj.conversations);
              setActiveConvId((prev) => prev || cj.conversations![0].id);
            }
          }
          if (mdcatRes.ok) {
            const mj = (await mdcatRes.json()) as { attempts?: MdcatAttempt[] };
            if (!cancelled && Array.isArray(mj.attempts) && mj.attempts.length > 0) {
              setMdcatAttempts(mj.attempts);
            }
          }
        }
      } catch {
        // Offline / guest fallback silently allowed
      }
    }
    hydrateAuth();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const syncConversationsToServer = useCallback(
    async (nextConvs: Conversation[]) => {
      if (!user) return;
      try {
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (token) headers.Authorization = `Bearer ${token}`;
        await fetch('/api/conversations', {
          method: 'PUT',
          headers,
          credentials: 'include',
          body: JSON.stringify({
            conversations: nextConvs.slice(0, 50).map((c) => ({
              ...c,
              messages: c.messages.map((m) => ({
                ...m,
                // Strip heavy raw data from synced copy to stay well below payload cap
                attachments: m.attachments?.map((a) => ({
                  ...a,
                  data: a.isText ? a.data.slice(0, 12000) : '',
                  previewUrl: undefined,
                })),
              })),
            })),
          }),
        });
      } catch {
        // Local copy remains intact
      }
    },
    [token, user]
  );

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeConvId) || null,
    [conversations, activeConvId]
  );

  const filteredConversations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        c.messages.some((m) => m.content.toLowerCase().includes(q))
    );
  }, [conversations, searchQuery]);

  // Auto-scroll messages when streaming or adding messages
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeConversation?.messages.length, isStreaming]);

  // Auto-resize composer textarea
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
  }, [input]);

  const dismissWelcome = () => {
    setShowWelcome(false);
    try {
      sessionStorage.setItem('ta_pro_welcomed', '1');
    } catch {
      // Ignore
    }
  };

  const handleNewChat = (mode: AppMode = 'chat') => {
    stopStreaming();
    setActiveConvId(null);
    setActiveView(mode);
    setInput('');
    setAttachments([]);
    setEditingMsgId(null);
    setMobileDrawerOpen(false);
  };

  const handleSelectConversation = (conv: Conversation) => {
    stopStreaming();
    setActiveConvId(conv.id);
    setActiveView(conv.mode === 'coding' ? 'coding' : 'chat');
    setEditingMsgId(null);
    setMobileDrawerOpen(false);
  };

  const handleDeleteConversation = (id: string) => {
    const next = conversations.filter((c) => c.id !== id);
    setConversations(next);
    if (activeConvId === id) {
      setActiveConvId(next[0]?.id || null);
    }
    syncConversationsToServer(next);
  };

  const handleRenameSubmit = (id: string) => {
    const clean = renameText.trim();
    if (clean) {
      const next = conversations.map((c) => (c.id === id ? { ...c, title: clean } : c));
      setConversations(next);
      syncConversationsToServer(next);
    }
    setRenamingId(null);
  };

  const stopStreaming = () => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    setIsStreaming(false);
  };

  const handleFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;
    setToastError('');
    for (const file of files.slice(0, 4)) {
      if (file.size > 8 * 1024 * 1024) {
        setToastError(`${file.name} exceeds 8 MB limit.`);
        continue;
      }
      try {
        const item = await readAttachmentFile(file);
        setAttachments((prev) => [...prev, item].slice(0, 4));
      } catch {
        setToastError(`Could not read ${file.name}.`);
      }
    }
  };

  const toggleVoiceInput = () => {
    if (isListening && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListening(false);
      return;
    }
    const win = window as unknown as {
      SpeechRecognition?: SpeechRecognitionCtor;
      webkitSpeechRecognition?: SpeechRecognitionCtor;
    };
    const Ctor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!Ctor) {
      setToastError('Voice recognition is not supported in this browser.');
      return;
    }
    const rec = new Ctor();
    rec.lang = preferences.language === 'ur' ? 'ur-PK' : 'en-US';
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onresult = (ev) => {
      const spoken = ev.results?.[0]?.[0]?.transcript || '';
      if (spoken) {
        setInput((prev) => (prev ? `${prev} ${spoken}` : spoken));
      }
    };
    rec.onerror = () => setIsListening(false);
    rec.onend = () => setIsListening(false);
    recognitionRef.current = rec;
    setIsListening(true);
    rec.start();
  };

  const runChatTurn = async (opts: {
    convId: string;
    mode: AppMode;
    priorMessages: ChatMessage[];
    userMessage: ChatMessage;
  }) => {
    const assistantMsgId = crypto.randomUUID();
    const initialAssistant: ChatMessage = {
      id: assistantMsgId,
      role: 'assistant',
      content: '',
      createdAt: Date.now(),
    };

    const withBoth = [...opts.priorMessages, opts.userMessage, initialAssistant];
    setConversations((prev) => {
      const exists = prev.some((c) => c.id === opts.convId);
      const updatedConv: Conversation = exists
        ? {
            ...prev.find((c) => c.id === opts.convId)!,
            messages: withBoth,
            updatedAt: Date.now(),
          }
        : {
            id: opts.convId,
            title:
              opts.userMessage.content.trim().slice(0, 42) ||
              opts.userMessage.attachments?.[0]?.name ||
              'New Chat',
            mode: opts.mode,
            messages: withBoth,
            createdAt: Date.now(),
            updatedAt: Date.now(),
          };
      const rest = prev.filter((c) => c.id !== opts.convId);
      return [updatedConv, ...rest];
    });
    setActiveConvId(opts.convId);

    const controller = new AbortController();
    abortRef.current = controller;
    setIsStreaming(true);

    let fullText = '';
    let finalSources: ChatMessage['sources'] = [];

    try {
      await streamOrFetchChat({
        token,
        history: opts.priorMessages.map((m) => ({ role: m.role, content: m.content })),
        message: opts.userMessage.content,
        attachments: opts.userMessage.attachments || [],
        mode: opts.mode,
        useSearch: useWebSearch,
        language: preferences.language,
        responseStyle: preferences.responseStyle,
        signal: controller.signal,
        onDelta: (chunk) => {
          fullText += chunk;
          setConversations((prev) =>
            prev.map((c) =>
              c.id === opts.convId
                ? {
                    ...c,
                    messages: c.messages.map((m) =>
                      m.id === assistantMsgId ? { ...m, content: fullText } : m
                    ),
                    updatedAt: Date.now(),
                  }
                : c
            )
          );
        },
        onDone: (sources) => {
          finalSources = sources;
          setConversations((prev) => {
            const next = prev.map((c) =>
              c.id === opts.convId
                ? {
                    ...c,
                    messages: c.messages.map((m) =>
                      m.id === assistantMsgId
                        ? {
                            ...m,
                            content: fullText || 'No response received.',
                            sources: finalSources,
                          }
                        : m
                    ),
                    updatedAt: Date.now(),
                  }
                : c
            );
            syncConversationsToServer(next);
            return next;
          });
          if (preferences.voiceEnabled && fullText) {
            speakText(fullText);
          }
        },
      });
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        const message = err instanceof Error ? err.message : 'Unable to connect to TA Pro AI.';
        setConversations((prev) => {
          const next = prev.map((c) =>
            c.id === opts.convId
              ? {
                  ...c,
                  messages: c.messages.map((m) =>
                    m.id === assistantMsgId
                      ? { ...m, content: fullText || message, error: !fullText }
                      : m
                  ),
                }
              : c
          );
          syncConversationsToServer(next);
          return next;
        });
      }
    } finally {
      abortRef.current = null;
      setIsStreaming(false);
    }
  };

  const handleSend = async (overridePrompt?: string, overrideMode?: AppMode) => {
    if (isStreaming) return;
    const text = (overridePrompt !== undefined ? overridePrompt : input).trim();
    if (!text && attachments.length === 0) return;

    setToastError('');
    const currentMode: AppMode =
      overrideMode || (activeView === 'coding' ? 'coding' : 'chat');

    if (overrideMode) {
      setActiveView(overrideMode);
    }

    let convId = activeConversation?.id || crypto.randomUUID();
    let priorMessages = activeConversation ? [...activeConversation.messages] : [];

    // Handle editing an earlier user message
    if (editingMsgId && activeConversation) {
      const idx = priorMessages.findIndex((m) => m.id === editingMsgId);
      if (idx !== -1) {
        priorMessages = priorMessages.slice(0, idx);
      }
      setEditingMsgId(null);
    }

    const userMsg: ChatMessage = {
      id: crypto.randomUUID(),
      role: 'user',
      content: text,
      createdAt: Date.now(),
      attachments: attachments.length > 0 ? [...attachments] : undefined,
    };

    if (overridePrompt === undefined) {
      setInput('');
      setAttachments([]);
    }

    await runChatTurn({
      convId,
      mode: currentMode,
      priorMessages,
      userMessage: userMsg,
    });
  };

  const handleRegenerate = async (assistantIndex: number) => {
    if (!activeConversation || isStreaming) return;
    const msgs = activeConversation.messages;
    // Find nearest user prompt before assistantIndex
    let userIdx = assistantIndex - 1;
    while (userIdx >= 0 && msgs[userIdx].role !== 'user') {
      userIdx--;
    }
    if (userIdx < 0) return;

    const priorMessages = msgs.slice(0, userIdx);
    const userMessage = msgs[userIdx];
    await runChatTurn({
      convId: activeConversation.id,
      mode: activeConversation.mode || 'chat',
      priorMessages,
      userMessage,
    });
  };

  const handleStartEdit = (msg: ChatMessage) => {
    setEditingMsgId(msg.id);
    setInput(msg.content);
    textareaRef.current?.focus();
  };

  const handleCopyMessage = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedMsgId(id);
      setTimeout(() => setCopiedMsgId(null), 1600);
    } catch {
      // Ignore
    }
  };

  const handleSpeakMessage = (id: string, text: string) => {
    if (speakingMsgId === id) {
      stopSpeaking();
      setSpeakingMsgId(null);
      return;
    }
    if (speakText(text)) {
      setSpeakingMsgId(id);
    }
  };

  const handleUpdatePreferences = async (patch: Partial<UserPreferences>) => {
    const next = { ...preferences, ...patch };
    setPreferences(next);
    if (patch.webSearchDefault !== undefined) {
      setUseWebSearch(patch.webSearchDefault);
    }
    if (user) {
      try {
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (token) headers.Authorization = `Bearer ${token}`;
        await fetch('/api/profile', {
          method: 'PATCH',
          headers,
          credentials: 'include',
          body: JSON.stringify({ preferences: next }),
        });
      } catch {
        // Keep local preference
      }
    }
  };

  const handleUpdateProfile = async (patch: { name?: string; avatarImage?: string }) => {
    if (!user) return;
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch('/api/profile', {
      method: 'PATCH',
      headers,
      credentials: 'include',
      body: JSON.stringify(patch),
    });
    if (res.ok) {
      const data = (await res.json()) as { user: UserAccount };
      setUser(data.user);
    }
  };

  const handleClearHistory = async () => {
    setConversations([]);
    setActiveConvId(null);
    localStorage.removeItem('ta_pro_convs');
    if (user) {
      try {
        const headers: Record<string, string> = {};
        if (token) headers.Authorization = `Bearer ${token}`;
        await fetch('/api/conversations', {
          method: 'DELETE',
          headers,
          credentials: 'include',
        });
      } catch {
        // Ignore
      }
    }
  };

  const handleAuthSuccess = async (newToken: string, loggedUser: UserAccount) => {
    setToken(newToken);
    setUser(loggedUser);
    localStorage.setItem('ta_pro_token', newToken);
    setShowAuthModal(false);
    if (loggedUser.preferences) {
      setPreferences(loggedUser.preferences);
    }
    // Fetch existing user conversations or upload current guest chats
    try {
      const headers = { Authorization: `Bearer ${newToken}` };
      const res = await fetch('/api/conversations', { headers, credentials: 'include' });
      if (res.ok) {
        const data = (await res.json()) as { conversations?: Conversation[] };
        if (Array.isArray(data.conversations) && data.conversations.length > 0) {
          setConversations(data.conversations);
          setActiveConvId(data.conversations[0].id);
        } else if (conversations.length > 0) {
          await fetch('/api/conversations', {
            method: 'PUT',
            headers: { ...headers, 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({ conversations }),
          });
        }
      }
    } catch {
      // Ignore
    }
  };

  const handleLogout = async () => {
    try {
      const headers: Record<string, string> = {};
      if (token) headers.Authorization = `Bearer ${token}`;
      await fetch('/api/auth/logout', { method: 'POST', headers, credentials: 'include' });
    } catch {
      // Ignore
    }
    localStorage.removeItem('ta_pro_token');
    setToken(null);
    setUser(null);
  };

  const handleRecordMdcatAttempt = async (attempt: MdcatAttempt) => {
    setMdcatAttempts((prev) => [attempt, ...prev].slice(0, 50));
    if (user) {
      try {
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (token) headers.Authorization = `Bearer ${token}`;
        await fetch('/api/mdcat/stats', {
          method: 'POST',
          headers,
          credentials: 'include',
          body: JSON.stringify({ attempt }),
        });
      } catch {
        // Kept locally
      }
    }
  };

  const { isInstallable, isInstalled, install } = usePWAInstall();

  const handleDownloadHtmlFile = () => {
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const htmlSource = buildOnlineHtmlApp(origin);
    const blob = new Blob([htmlSource], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'TA-Pro-AI.html';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleDownloadAppZip = () => {
    const a = document.createElement('a');
    a.href = '/api/download-project-zip';
    a.download = 'TA-Pro-AI.zip';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  // First-open Welcome Screen with TA Pro AI logo + Welcome heading
  if (showWelcome) {
    return (
      <div className="min-h-dvh bg-[#0b0e14] text-white flex items-center justify-center p-6">
        <div className="max-w-md w-full text-center space-y-6">
          <div className="mx-auto w-28 h-28 rounded-3xl overflow-hidden shadow-2xl ring-1 ring-white/15">
            <img
              src={TA_LOGO_URL}
              alt="TA Pro AI Logo"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>

          <div className="space-y-2">
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight">
              Welcome to TA Pro AI
            </h1>
            <p className="text-sm text-emerald-400 font-medium">
              Your Intelligent AI Assistant
            </p>
            <p className="text-xs text-slate-400 pt-1">
              Developed by Muhammad Taha Ansari
            </p>
          </div>

          <p className="text-sm text-slate-300 leading-relaxed">
            Ask questions in English, Urdu, or Roman Urdu, design custom posters & logos, practice PMDC MDCAT tests, analyze files, and build live HTML projects.
          </p>

          <div className="space-y-3 pt-2">
            <button
              type="button"
              onClick={dismissWelcome}
              className="w-full h-12 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-sm transition-colors cursor-pointer"
            >
              Start Chatting
            </button>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={handleDownloadHtmlFile}
                className="h-11 px-3 rounded-2xl bg-white/10 hover:bg-white/15 border border-white/15 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Download className="w-4 h-4 text-emerald-400" />
                Download HTML
              </button>
              <button
                type="button"
                onClick={isInstallable && !isInstalled ? () => { void install(); } : handleDownloadAppZip}
                className="h-11 px-3 rounded-2xl bg-white/10 hover:bg-white/15 border border-white/15 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {isInstallable && !isInstalled ? (
                  <>
                    <Smartphone className="w-4 h-4 text-sky-400" />
                    Install App
                  </>
                ) : (
                  <>
                    <FileArchive className="w-4 h-4 text-sky-400" />
                    Download ZIP
                  </>
                )}
              </button>
            </div>

            {!user && (
              <button
                type="button"
                onClick={() => {
                  dismissWelcome();
                  setShowAuthModal(true);
                }}
                className="w-full h-11 rounded-2xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200 font-medium text-sm transition-colors cursor-pointer"
              >
                Sign In or Create Account
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  const isChatMode = activeView === 'chat' || activeView === 'coding';
  const currentStarters = activeView === 'coding' ? CODING_STARTERS : CHAT_STARTERS;

  const sidebarContent = (
    <div className="flex flex-col h-full bg-slate-100 dark:bg-[#11141c] border-r border-slate-200 dark:border-slate-800/80 text-slate-800 dark:text-slate-100">
      {/* Brand + New Chat */}
      <div className="p-3.5 space-y-3 border-b border-slate-200 dark:border-slate-800/80">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src={TA_LOGO_URL}
              alt="TA Pro AI"
              referrerPolicy="no-referrer"
              className="w-8 h-8 rounded-xl object-cover shrink-0"
            />
            <div className="min-w-0">
              <div className="text-sm font-bold truncate">TA Pro AI</div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                by Muhammad Taha Ansari
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileDrawerOpen(false)}
            aria-label="Close sidebar"
            className="lg:hidden w-8 h-8 rounded-lg hover:bg-slate-200 dark:hover:bg-white/10 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <button
          type="button"
          onClick={() => handleNewChat(activeView === 'coding' ? 'coding' : 'chat')}
          className="w-full h-10 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          New Chat
        </button>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search conversations..."
            className="w-full h-9 pl-8 pr-3 rounded-xl bg-white dark:bg-[#191d28] border border-slate-200 dark:border-slate-800 text-xs focus:outline-none focus:ring-1 focus:ring-emerald-500"
          />
        </div>
      </div>

      {/* Mode Switcher */}
      <div className="p-2.5 grid grid-cols-2 gap-1.5 border-b border-slate-200 dark:border-slate-800/80">
        {(
          [
            { id: 'chat', label: 'AI Chat', Icon: MessageSquare },
            { id: 'coding', label: 'Code Studio', Icon: Code2 },
            { id: 'designer', label: 'Designer', Icon: Palette },
            { id: 'mdcat', label: 'MDCAT', Icon: GraduationCap },
          ] as const
        ).map(({ id, label, Icon }) => {
          const active = activeView === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => {
                setActiveView(id);
                setMobileDrawerOpen(false);
              }}
              className={`h-9 px-2.5 rounded-xl text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer ${
                active
                  ? 'bg-emerald-600/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                  : 'hover:bg-slate-200/70 dark:hover:bg-white/5 text-slate-600 dark:text-slate-300'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{label}</span>
            </button>
          );
        })}
      </div>

      {/* Conversation History */}
      <div className="flex-1 overflow-y-auto p-2 space-y-1">
        {filteredConversations.length === 0 ? (
          <p className="text-xs text-slate-400 px-3 py-6 text-center">
            {searchQuery ? 'No matching chats' : 'Your chat history appears here'}
          </p>
        ) : (
          filteredConversations.map((conv) => {
            const selected = conv.id === activeConvId && isChatMode;
            return (
              <div
                key={conv.id}
                className={`group rounded-xl px-2.5 py-2 flex items-center gap-2 transition-colors ${
                  selected
                    ? 'bg-white dark:bg-[#1e2330] shadow-xs'
                    : 'hover:bg-slate-200/60 dark:hover:bg-white/5'
                }`}
              >
                {renamingId === conv.id ? (
                  <input
                    type="text"
                    value={renameText}
                    autoFocus
                    onChange={(e) => setRenameText(e.target.value)}
                    onBlur={() => handleRenameSubmit(conv.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleRenameSubmit(conv.id);
                      if (e.key === 'Escape') setRenamingId(null);
                    }}
                    className="flex-1 h-7 px-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs focus:outline-none"
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => handleSelectConversation(conv)}
                    className="flex-1 text-left min-w-0 cursor-pointer"
                  >
                    <p className="text-xs font-medium truncate">{conv.title}</p>
                    <p className="text-[10px] text-slate-400 truncate">
                      {conv.messages.length} msgs · {conv.mode === 'coding' ? 'Code' : 'Chat'}
                    </p>
                  </button>
                )}

                <div className="flex items-center gap-0.5 opacity-80 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                  <button
                    type="button"
                    onClick={() => {
                      setRenamingId(conv.id);
                      setRenameText(conv.title);
                    }}
                    aria-label="Rename conversation"
                    className="w-6 h-6 rounded-md hover:bg-slate-200 dark:hover:bg-white/10 flex items-center justify-center cursor-pointer"
                  >
                    <Pencil className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteConversation(conv.id)}
                    aria-label="Delete conversation"
                    className="w-6 h-6 rounded-md hover:bg-rose-500/20 text-rose-500 flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Bottom Profile & Settings */}
      <div className="p-3 border-t border-slate-200 dark:border-slate-800/80 space-y-1.5">
        {user ? (
          <div className="flex items-center gap-2.5 px-2 py-1.5">
            <Avatar
              name={user.name}
              color={user.avatarColor}
              image={user.avatarImage}
              size="sm"
            />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold truncate">{user.name}</p>
              <p className="text-[10px] text-slate-400 truncate">{user.email}</p>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => {
              setShowAuthModal(true);
              setMobileDrawerOpen(false);
            }}
            className="w-full h-9 px-3 rounded-xl bg-white dark:bg-[#191d28] border border-slate-200 dark:border-slate-800 text-xs font-medium flex items-center gap-2 hover:border-emerald-500/40 cursor-pointer"
          >
            <LogIn className="w-3.5 h-3.5 text-emerald-500" />
            Sign In / Create Account
          </button>
        )}

        <button
          type="button"
          onClick={() => {
            setActiveView('settings');
            setMobileDrawerOpen(false);
          }}
          className={`w-full h-9 px-3 rounded-xl text-xs font-medium flex items-center gap-2 cursor-pointer ${
            activeView === 'settings'
              ? 'bg-emerald-600/15 text-emerald-600 dark:text-emerald-300'
              : 'hover:bg-slate-200/70 dark:hover:bg-white/5 text-slate-600 dark:text-slate-300'
          }`}
        >
          <SettingsIcon className="w-3.5 h-3.5" />
          Settings & Online HTML
        </button>
      </div>
    </div>
  );

  const viewTitle =
    activeView === 'designer'
      ? 'AI Graphic Designer'
      : activeView === 'mdcat'
      ? 'MDCAT Expert Mode'
      : activeView === 'coding'
      ? 'Code & HTML Studio'
      : activeView === 'settings'
      ? 'Settings'
      : activeConversation?.title || 'TA Pro AI';

  return (
    <div className="h-dvh w-full flex overflow-hidden bg-white dark:bg-[#0d1017] text-slate-900 dark:text-slate-100">
      {/* Desktop Sidebar */}
      {sidebarOpen && <aside className="hidden lg:block w-[272px] shrink-0">{sidebarContent}</aside>}

      {/* Mobile Drawer */}
      {mobileDrawerOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/60"
            onClick={() => setMobileDrawerOpen(false)}
          />
          <aside className="relative z-10 w-[280px] max-w-[85vw] h-full">{sidebarContent}</aside>
        </div>
      )}

      {/* Main Workspace */}
      <div className="flex-1 flex flex-col min-w-0 h-full">
        {/* Clean Minimal Top Bar */}
        <header className="h-14 px-3 sm:px-4 border-b border-slate-200 dark:border-slate-800/80 bg-white/90 dark:bg-[#0d1017]/90 backdrop-blur flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              aria-label="Open menu"
              className="lg:hidden w-9 h-9 rounded-xl hover:bg-slate-100 dark:hover:bg-white/10 flex items-center justify-center cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => setSidebarOpen((v) => !v)}
              aria-label="Toggle sidebar"
              className="hidden lg:flex w-9 h-9 rounded-xl hover:bg-slate-100 dark:hover:bg-white/10 items-center justify-center cursor-pointer"
            >
              <PanelLeft className="w-4 h-4" />
            </button>
            <h1 className="text-sm font-semibold truncate">{viewTitle}</h1>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleDownloadHtmlFile}
              title="Download Complete Online HTML (TA-Pro-AI.html)"
              className="h-8 px-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden xs:inline sm:inline">HTML</span>
            </button>

            <button
              type="button"
              onClick={isInstallable && !isInstalled ? () => { void install(); } : handleDownloadAppZip}
              title={isInstallable && !isInstalled ? 'Install TA Pro AI App' : 'Download App ZIP (TA-Pro-AI.zip)'}
              className="h-8 px-2.5 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-white/10 text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              {isInstallable && !isInstalled ? (
                <Smartphone className="w-3.5 h-3.5 text-sky-500" />
              ) : (
                <FileArchive className="w-3.5 h-3.5 text-sky-500" />
              )}
              <span className="hidden md:inline">
                {isInstallable && !isInstalled ? 'Install App' : 'App ZIP'}
              </span>
            </button>

            {isChatMode && (
              <button
                type="button"
                onClick={() => setUseWebSearch((v) => !v)}
                className={`h-8 px-2.5 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 border transition-colors cursor-pointer ${
                  useWebSearch
                    ? 'bg-emerald-600/15 border-emerald-500/40 text-emerald-600 dark:text-emerald-300'
                    : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                <Globe className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Web Search</span>
              </button>
            )}

            <button
              type="button"
              onClick={() =>
                handleUpdatePreferences({
                  theme: preferences.theme === 'dark' ? 'light' : 'dark',
                })
              }
              aria-label="Toggle theme"
              className="w-9 h-9 rounded-xl hover:bg-slate-100 dark:hover:bg-white/10 flex items-center justify-center cursor-pointer"
            >
              {preferences.theme === 'dark' ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4 text-slate-700" />
              )}
            </button>

            <button
              type="button"
              onClick={() => handleNewChat(activeView === 'coding' ? 'coding' : 'chat')}
              aria-label="New chat"
              className="w-9 h-9 rounded-xl hover:bg-slate-100 dark:hover:bg-white/10 flex items-center justify-center cursor-pointer"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Active View Body */}
        <main className="flex-1 min-h-0 flex flex-col">
          {activeView === 'designer' && <DesignerView token={token} />}

          {activeView === 'mdcat' && (
            <MdcatView
              token={token}
              attempts={mdcatAttempts}
              onRecordAttempt={handleRecordMdcatAttempt}
            />
          )}

          {activeView === 'settings' && (
            <SettingsView
              user={user}
              token={token}
              preferences={preferences}
              conversations={conversations}
              onUpdatePreferences={handleUpdatePreferences}
              onUpdateProfile={handleUpdateProfile}
              onClearHistory={handleClearHistory}
              onOpenAuth={() => setShowAuthModal(true)}
              onLogout={handleLogout}
            />
          )}

          {isChatMode && (
            <>
              {/* Messages Container */}
              <div className="flex-1 overflow-y-auto">
                {!activeConversation || activeConversation.messages.length === 0 ? (
                  <div className="min-h-full flex flex-col items-center justify-center px-4 py-10">
                    <div className="max-w-2xl w-full text-center space-y-6">
                      <img
                        src={TA_LOGO_URL}
                        alt="TA Pro AI"
                        referrerPolicy="no-referrer"
                        className="w-16 h-16 rounded-2xl mx-auto object-cover shadow-lg"
                      />
                      <div className="space-y-1.5">
                        <h2 className="text-2xl font-bold">
                          {activeView === 'coding'
                            ? 'TA Pro AI Code & HTML Studio'
                            : 'How can TA Pro AI help you today?'}
                        </h2>
                        <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                          {activeView === 'coding'
                            ? 'Generate responsive websites, preview HTML safely in a sandbox, edit code, and export.'
                            : 'Chat in English, Urdu, or Roman Urdu · Upload PDFs, DOCX, code, or images.'}
                        </p>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-left">
                        {currentStarters.map((item) => (
                          <button
                            key={item.title}
                            type="button"
                            onClick={() =>
                              handleSend(
                                item.prompt,
                                'mode' in item ? item.mode : 'coding'
                              )
                            }
                            className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#141822] hover:border-emerald-500/50 transition-colors cursor-pointer"
                          >
                            <p className="text-xs font-semibold text-slate-900 dark:text-white">
                              {item.title}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">
                              {item.prompt}
                            </p>
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="max-w-3xl mx-auto px-3 sm:px-5 py-6 space-y-6">
                    {activeConversation.messages.map((msg, idx) => {
                      const isUser = msg.role === 'user';
                      const isLastAssistant =
                        !isUser && idx === activeConversation.messages.length - 1;

                      if (isUser) {
                        return (
                          <div key={msg.id} className="flex justify-end group">
                            <div className="max-w-[85%] sm:max-w-[78%] space-y-2">
                              {msg.attachments && msg.attachments.length > 0 && (
                                <div className="flex flex-wrap justify-end gap-2">
                                  {msg.attachments.map((att) =>
                                    att.previewUrl ? (
                                      <img
                                        key={att.id}
                                        src={att.previewUrl}
                                        alt={att.name}
                                        referrerPolicy="no-referrer"
                                        className="max-h-44 rounded-xl border border-slate-200 dark:border-slate-700 object-cover"
                                      />
                                    ) : (
                                      <div
                                        key={att.id}
                                        className="px-3 py-1.5 rounded-xl bg-slate-200 dark:bg-[#1c212e] text-xs inline-flex items-center gap-1.5"
                                      >
                                        <FileText className="w-3.5 h-3.5 text-emerald-500" />
                                        <span className="truncate max-w-[180px]">{att.name}</span>
                                      </div>
                                    )
                                  )}
                                </div>
                              )}
                              <div className="rounded-2xl rounded-br-sm bg-emerald-600 text-white px-4 py-2.5 text-sm leading-relaxed whitespace-pre-wrap break-words shadow-xs">
                                {msg.content}
                              </div>
                              <div className="flex justify-end">
                                <button
                                  type="button"
                                  onClick={() => handleStartEdit(msg)}
                                  className="opacity-70 sm:opacity-0 sm:group-hover:opacity-100 text-[11px] text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Pencil className="w-3 h-3" />
                                  Edit
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      }

                      return (
                        <div key={msg.id} className="flex gap-3 items-start">
                          <img
                            src={TA_LOGO_URL}
                            alt="TA Pro AI"
                            referrerPolicy="no-referrer"
                            className="w-7 h-7 rounded-lg object-cover shrink-0 mt-1"
                          />
                          <div className="flex-1 min-w-0 space-y-2">
                            {msg.content ? (
                              <div
                                className={
                                  msg.error
                                    ? 'rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-500'
                                    : ''
                                }
                              >
                                <MarkdownRenderer
                                  content={msg.content}
                                  onPreviewHtml={(code) => setPreviewHtmlCode(code)}
                                />
                              </div>
                            ) : (
                              <div className="flex items-center gap-2 py-2 text-xs text-slate-400">
                                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                                TA Pro AI is thinking...
                              </div>
                            )}

                            {/* Verified Web Grounding Sources */}
                            {msg.sources && msg.sources.length > 0 && (
                              <div className="pt-2 border-t border-slate-200 dark:border-slate-800/80 flex flex-wrap gap-2">
                                {msg.sources.map((src, sIdx) => (
                                  <a
                                    key={sIdx}
                                    href={src.uri}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-[11px] px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-[#191e2b] border border-slate-200 dark:border-slate-800 text-emerald-600 dark:text-emerald-400 hover:underline truncate max-w-[240px]"
                                  >
                                    {src.title}
                                  </a>
                                ))}
                              </div>
                            )}

                            {/* Assistant Message Actions */}
                            {msg.content && !(isStreaming && isLastAssistant) && (
                              <div className="flex flex-wrap items-center gap-1 pt-1 text-slate-400">
                                <button
                                  type="button"
                                  onClick={() => handleCopyMessage(msg.id, msg.content)}
                                  className="h-7 px-2 rounded-lg hover:bg-slate-100 dark:hover:bg-white/5 text-[11px] inline-flex items-center gap-1 cursor-pointer"
                                >
                                  {copiedMsgId === msg.id ? (
                                    <Check className="w-3.5 h-3.5 text-emerald-500" />
                                  ) : (
                                    <Copy className="w-3.5 h-3.5" />
                                  )}
                                  {copiedMsgId === msg.id ? 'Copied' : 'Copy'}
                                </button>

                                <button
                                  type="button"
                                  onClick={() => handleSpeakMessage(msg.id, msg.content)}
                                  className="h-7 px-2 rounded-lg hover:bg-slate-100 dark:hover:bg-white/5 text-[11px] inline-flex items-center gap-1 cursor-pointer"
                                >
                                  {speakingMsgId === msg.id ? (
                                    <VolumeX className="w-3.5 h-3.5 text-rose-500" />
                                  ) : (
                                    <Volume2 className="w-3.5 h-3.5" />
                                  )}
                                  {speakingMsgId === msg.id ? 'Stop Audio' : 'Listen'}
                                </button>

                                <button
                                  type="button"
                                  onClick={() => handleRegenerate(idx)}
                                  disabled={isStreaming}
                                  className="h-7 px-2 rounded-lg hover:bg-slate-100 dark:hover:bg-white/5 text-[11px] inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <RefreshCw className="w-3.5 h-3.5" />
                                  Regenerate
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                    <div ref={messagesEndRef} />
                  </div>
                )}
              </div>

              {/* Composer Area */}
              <div className="p-3 sm:p-4 border-t border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0d1017] shrink-0">
                <div className="max-w-3xl mx-auto space-y-2">
                  {editingMsgId && (
                    <div className="flex items-center justify-between px-3 py-1.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-600 dark:text-amber-300">
                      <span>Editing previous message (will regenerate from this point)</span>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingMsgId(null);
                          setInput('');
                        }}
                        className="font-semibold hover:underline cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  )}

                  {toastError && (
                    <div className="px-3 py-1.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-500 flex items-center justify-between">
                      <span>{toastError}</span>
                      <button
                        type="button"
                        onClick={() => setToastError('')}
                        className="cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}

                  {attachments.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {attachments.map((att) => (
                        <div
                          key={att.id}
                          className="flex items-center gap-2 pl-2 pr-1.5 py-1 rounded-xl bg-slate-100 dark:bg-[#191e2b] border border-slate-200 dark:border-slate-700 text-xs"
                        >
                          {att.previewUrl ? (
                            <img
                              src={att.previewUrl}
                              alt={att.name}
                              className="w-6 h-6 rounded object-cover"
                            />
                          ) : (
                            <FileText className="w-4 h-4 text-emerald-500" />
                          )}
                          <span className="truncate max-w-[140px]">{att.name}</span>
                          <button
                            type="button"
                            onClick={() =>
                              setAttachments((prev) => prev.filter((a) => a.id !== att.id))
                            }
                            aria-label="Remove attachment"
                            className="w-5 h-5 rounded-full hover:bg-slate-200 dark:hover:bg-white/10 flex items-center justify-center cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="flex items-end gap-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#141822] p-2">
                    <input
                      ref={fileInputRef}
                      type="file"
                      multiple
                      accept="image/*,.pdf,.docx,.txt,.md,.csv,.json,.js,.jsx,.ts,.tsx,.py,.html,.htm,.css,.sql"
                      onChange={handleFilesSelected}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      aria-label="Attach PDF, DOCX, image, or code file"
                      className="w-9 h-9 rounded-xl hover:bg-slate-200 dark:hover:bg-white/10 text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0 cursor-pointer"
                    >
                      <Paperclip className="w-4 h-4" />
                    </button>

                    <button
                      type="button"
                      onClick={toggleVoiceInput}
                      aria-label={isListening ? 'Stop voice input' : 'Start voice input'}
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 cursor-pointer ${
                        isListening
                          ? 'bg-rose-500 text-white'
                          : 'hover:bg-slate-200 dark:hover:bg-white/10 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {isListening ? (
                        <MicOff className="w-4 h-4" />
                      ) : (
                        <Mic className="w-4 h-4" />
                      )}
                    </button>

                    <textarea
                      ref={textareaRef}
                      rows={1}
                      dir="auto"
                      value={input}
                      onChange={(e) => setInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault();
                          handleSend();
                        }
                      }}
                      placeholder={
                        activeView === 'coding'
                          ? 'Describe the HTML website, Python script, or code bug...'
                          : 'Message TA Pro AI (English, Urdu, Roman Urdu)...'
                      }
                      className="flex-1 bg-transparent py-2 px-1 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 resize-none focus:outline-none max-h-[180px]"
                    />

                    {isStreaming ? (
                      <button
                        type="button"
                        onClick={stopStreaming}
                        aria-label="Stop generating"
                        className="w-9 h-9 rounded-xl bg-rose-600 hover:bg-rose-500 text-white flex items-center justify-center shrink-0 cursor-pointer"
                      >
                        <Square className="w-3.5 h-3.5 fill-current" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleSend()}
                        disabled={!input.trim() && attachments.length === 0}
                        aria-label="Send message"
                        className="w-9 h-9 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white flex items-center justify-center shrink-0 cursor-pointer"
                      >
                        <Send className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </>
          )}
        </main>
      </div>

      {showAuthModal && (
        <AuthModal onSuccess={handleAuthSuccess} onClose={() => setShowAuthModal(false)} />
      )}

      {previewHtmlCode !== null && (
        <HtmlPreviewModal
          initialCode={previewHtmlCode}
          onClose={() => setPreviewHtmlCode(null)}
        />
      )}
    </div>
  );
}

export default App;
