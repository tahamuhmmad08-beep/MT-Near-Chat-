import React, { useRef, useState } from 'react';
import {
  Camera,
  Check,
  Code2,
  Copy,
  Download,
  FileArchive,
  Globe,
  Info,
  LogIn,
  LogOut,
  Moon,
  Smartphone,
  Sun,
  Trash2,
  User,
  Volume2,
  X,
} from 'lucide-react';
import { buildOnlineHtmlApp } from '../utils/exportStandaloneHtml';
import { TA_LOGO_URL, compressImageToBase64 } from '../utils/media';
import { usePWAInstall } from '../utils/usePWAInstall';
import type { Conversation, UserAccount, UserPreferences } from '../types';

interface SettingsViewProps {
  user: UserAccount | null;
  token: string | null;
  preferences: UserPreferences;
  conversations: Conversation[];
  onUpdatePreferences: (patch: Partial<UserPreferences>) => void;
  onUpdateProfile: (patch: { name?: string; avatarImage?: string }) => Promise<void>;
  onClearHistory: () => void;
  onOpenAuth: () => void;
  onLogout: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  user,
  preferences,
  conversations,
  onUpdatePreferences,
  onUpdateProfile,
  onClearHistory,
  onOpenAuth,
  onLogout,
}) => {
  const { isInstallable, isInstalled, install } = usePWAInstall();
  const [nameInput, setNameInput] = useState(user?.name || '');
  const [avatarPreview, setAvatarPreview] = useState(user?.avatarImage || '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [showHtmlModal, setShowHtmlModal] = useState(false);
  const [copiedHtml, setCopiedHtml] = useState(false);
  const [downloadingZip, setDownloadingZip] = useState(false);

  const fileRef = useRef<HTMLInputElement | null>(null);

  const htmlSource = buildOnlineHtmlApp(
    typeof window !== 'undefined' ? window.location.origin : ''
  );

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const res = await compressImageToBase64(file, 400, 0.85);
    setAvatarPreview(res.previewUrl);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSavingProfile(true);
    try {
      await onUpdateProfile({
        name: nameInput.trim() || user.name,
        avatarImage: avatarPreview,
      });
      setFeedback('Profile updated.');
      setTimeout(() => setFeedback(''), 2200);
    } finally {
      setSavingProfile(false);
    }
  };

  const handleDownloadHtml = () => {
    const blob = new Blob([htmlSource], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'TA-Pro-AI.html';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setFeedback('Complete online HTML file TA-Pro-AI.html downloaded.');
  };

  const handleDownloadZip = async () => {
    setDownloadingZip(true);
    try {
      const res = await fetch('/api/download-project-zip', { credentials: 'include' });
      if (!res.ok) throw new Error();
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'TA-Pro-AI.zip';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setFeedback('TA-Pro-AI.zip downloaded.');
    } catch {
      setFeedback('Could not download ZIP archive.');
    } finally {
      setDownloadingZip(false);
    }
  };

  const handleInstallApp = async () => {
    if (isInstallable) {
      const outcome = await install();
      if (outcome === 'installed') {
        setFeedback('TA Pro AI installed.');
      }
      return;
    }
    handleDownloadHtml();
  };

  const handleExportConversations = () => {
    const blob = new Blob([JSON.stringify(conversations, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ta-pro-ai-chats-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setFeedback('Conversations exported.');
  };

  const handleCopyHtml = async () => {
    try {
      await navigator.clipboard.writeText(htmlSource);
      setCopiedHtml(true);
      setTimeout(() => setCopiedHtml(false), 1800);
    } catch {
      // Ignore
    }
  };

  return (
    <div className="h-full overflow-y-auto bg-slate-50 dark:bg-[#0f1117] p-4 sm:p-6">
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="flex items-center gap-3.5">
          <img
            src={TA_LOGO_URL}
            alt="TA Pro AI"
            referrerPolicy="no-referrer"
            className="w-12 h-12 rounded-2xl object-cover shadow-md"
          />
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">Settings</h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              TA Pro AI · Your Intelligent AI Assistant
            </p>
          </div>
        </div>

        {/* Account & Profile */}
        <section className="bg-white dark:bg-[#161922] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <User className="w-4 h-4 text-emerald-500" />
              Account & Profile
            </h2>
            {user ? (
              <button
                type="button"
                onClick={onLogout}
                className="h-9 px-3 rounded-xl border border-rose-500/30 text-rose-500 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                Logout
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenAuth}
                className="h-9 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5" />
                Sign In / Create Account
              </button>
            )}
          </div>

          {user ? (
            <form onSubmit={handleSaveProfile} className="space-y-4">
              <div className="flex items-center gap-4">
                <div className="relative">
                  {avatarPreview ? (
                    <img
                      src={avatarPreview}
                      alt={user.name}
                      referrerPolicy="no-referrer"
                      className="w-16 h-16 rounded-full object-cover"
                    />
                  ) : (
                    <div
                      style={{ backgroundColor: user.avatarColor }}
                      className="w-16 h-16 rounded-full flex items-center justify-center text-white font-bold text-xl"
                    >
                      {user.name.slice(0, 2).toUpperCase()}
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    aria-label="Upload profile photo"
                    className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-emerald-600 text-white flex items-center justify-center cursor-pointer"
                  >
                    <Camera className="w-3.5 h-3.5" />
                  </button>
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/*"
                    onChange={handleAvatarUpload}
                    className="hidden"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                    {user.name}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {user.email}
                  </p>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  type="text"
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  placeholder="Display Name"
                  className="flex-1 h-10 px-3.5 rounded-xl bg-slate-100 dark:bg-[#212634] text-sm text-slate-900 dark:text-white focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="h-10 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer"
                >
                  {savingProfile ? 'Saving...' : 'Save Profile'}
                </button>
              </div>
            </form>
          ) : (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              You are chatting directly in Friend / Guest mode with no API key required. Sign in or create a free account to sync conversations across sessions.
            </p>
          )}
        </section>

        {/* Chat, Language & Voice Preferences */}
        <section className="bg-white dark:bg-[#161922] border border-slate-200 dark:border-slate-800 rounded-2xl divide-y divide-slate-200 dark:divide-slate-800">
          <div className="p-4 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              {preferences.theme === 'dark' ? (
                <Moon className="w-5 h-5 text-emerald-400" />
              ) : (
                <Sun className="w-5 h-5 text-amber-500" />
              )}
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-white">Theme</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {preferences.theme === 'dark' ? 'Dark Mode' : 'Light Mode'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                onUpdatePreferences({
                  theme: preferences.theme === 'dark' ? 'light' : 'dark',
                })
              }
              className="h-9 px-4 rounded-xl bg-slate-100 dark:bg-[#212634] text-xs font-semibold cursor-pointer"
            >
              Switch to {preferences.theme === 'dark' ? 'Light' : 'Dark'}
            </button>
          </div>

          <div className="p-4 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <Globe className="w-5 h-5 text-sky-500" />
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                  Language & Response Style
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  English, Urdu (اردو), and Roman Urdu
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <select
                value={preferences.language}
                onChange={(e) =>
                  onUpdatePreferences({
                    language: e.target.value as UserPreferences['language'],
                  })
                }
                className="h-9 px-3 rounded-xl bg-slate-100 dark:bg-[#212634] text-xs font-medium"
              >
                <option value="auto">Auto Detect</option>
                <option value="en">English</option>
                <option value="ur">Urdu (اردو)</option>
                <option value="roman-ur">Roman Urdu</option>
              </select>
              <select
                value={preferences.responseStyle}
                onChange={(e) =>
                  onUpdatePreferences({
                    responseStyle: e.target.value as UserPreferences['responseStyle'],
                  })
                }
                className="h-9 px-3 rounded-xl bg-slate-100 dark:bg-[#212634] text-xs font-medium"
              >
                <option value="balanced">Balanced</option>
                <option value="concise">Concise</option>
                <option value="detailed">Detailed</option>
              </select>
            </div>
          </div>

          <div className="p-4 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <Volume2 className="w-5 h-5 text-emerald-500" />
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                  Auto Voice Read-Aloud
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Read assistant responses aloud automatically
                </p>
              </div>
            </div>
            <input
              type="checkbox"
              checked={preferences.voiceEnabled}
              onChange={(e) => onUpdatePreferences({ voiceEnabled: e.target.checked })}
              className="w-5 h-5 accent-emerald-600 cursor-pointer"
            />
          </div>
        </section>

        {/* Complete Online HTML File & App Install & Data */}
        <section className="bg-white dark:bg-[#161922] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Complete Online HTML & Project Download
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Download the complete online HTML file (TA-Pro-AI.html) connected to your hosted AI server so friends can chat without needing an API key.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={handleDownloadHtml}
              className="h-11 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              Download Complete HTML
            </button>

            <button
              type="button"
              onClick={handleInstallApp}
              disabled={isInstalled}
              className="h-11 px-4 rounded-xl bg-slate-900 dark:bg-[#212634] hover:bg-slate-800 disabled:opacity-60 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Smartphone className="w-4 h-4" />
              {isInstalled ? 'App Installed' : 'Install TA Pro AI'}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleDownloadZip}
              disabled={downloadingZip}
              className="h-9 px-3.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <FileArchive className="w-3.5 h-3.5" />
              {downloadingZip ? 'Preparing ZIP...' : 'Download Project ZIP'}
            </button>

            <button
              type="button"
              onClick={() => setShowHtmlModal(true)}
              className="h-9 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Code2 className="w-3.5 h-3.5 text-emerald-500" />
              View HTML Code
            </button>

            <button
              type="button"
              onClick={handleExportConversations}
              className="h-9 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Export Chats
            </button>

            <button
              type="button"
              onClick={onClearHistory}
              className="h-9 px-3.5 rounded-xl border border-rose-500/30 text-rose-500 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear Chat History
            </button>
          </div>

          {feedback && (
            <p className="text-xs text-emerald-600 dark:text-emerald-400">{feedback}</p>
          )}
        </section>

        {/* About TA Pro AI */}
        <section className="bg-white dark:bg-[#161922] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Info className="w-4 h-4 text-emerald-500" />
            About TA Pro AI
          </h2>
          <div className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 space-y-2 leading-relaxed">
            <p>
              <strong className="text-slate-900 dark:text-white">Application:</strong> TA Pro AI ·{' '}
              <strong className="text-slate-900 dark:text-white">Developer Name:</strong> Muhammad Taha Ansari
            </p>
            <p>
              TA Pro AI is an advanced artificial intelligence assistant developed by Muhammad Taha Ansari. Its purpose is to provide intelligent assistance, educational support, creative designing, image generation, coding help, and everyday problem-solving through modern AI technology.
            </p>
            <p>
              TA Pro AI is designed to make advanced artificial intelligence accessible, useful, and easy to use for everyone.
            </p>
          </div>
        </section>
      </div>

      {showHtmlModal && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="w-full max-w-3xl max-h-[86vh] bg-white dark:bg-[#161922] border border-slate-200 dark:border-slate-800 rounded-3xl flex flex-col overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
              <span className="text-sm font-bold text-slate-900 dark:text-white">
                TA-Pro-AI.html
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyHtml}
                  className="h-9 px-3 rounded-xl bg-slate-100 dark:bg-[#212634] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {copiedHtml ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedHtml ? 'Copied' : 'Copy'}
                </button>
                <button
                  type="button"
                  onClick={handleDownloadHtml}
                  className="h-9 px-3.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download
                </button>
                <button
                  type="button"
                  onClick={() => setShowHtmlModal(false)}
                  className="w-9 h-9 rounded-full hover:bg-slate-100 dark:hover:bg-white/10 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <pre className="flex-1 overflow-auto p-4 bg-slate-950 text-emerald-200 font-mono text-xs whitespace-pre-wrap break-all">
              {htmlSource}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
};
