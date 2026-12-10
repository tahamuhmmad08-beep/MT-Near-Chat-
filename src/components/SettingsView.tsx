import React, { useMemo, useState } from 'react';
import {
  Check,
  Code2,
  Copy,
  Download,
  Moon,
  Radio,
  Share2,
  Smartphone,
  Sun,
  X,
} from 'lucide-react';
import { buildStandaloneHtml } from '../utils/exportStandaloneHtml';
import { usePWAInstall } from '../utils/usePWAInstall';
import { APP_ICON_URL } from '../utils/media';
import type { UserProfile } from '../types';

interface SettingsViewProps {
  me: UserProfile;
  theme: 'dark' | 'light';
  contactsCount: number;
  messagesCount: number;
  callsCount: number;
  onToggleTheme: () => void;
  onToggleDiscoverable: (val: boolean) => Promise<void>;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  me,
  theme,
  contactsCount,
  messagesCount,
  callsCount,
  onToggleTheme,
  onToggleDiscoverable,
}) => {
  const { isInstallable, isInstalled, install } = usePWAInstall();
  const [installFeedback, setInstallFeedback] = useState('');
  const [downloadedFeedback, setDownloadedFeedback] = useState(false);
  const [showHtmlModal, setShowHtmlModal] = useState(false);
  const [copiedHtml, setCopiedHtml] = useState(false);

  const htmlSource = useMemo(() => buildStandaloneHtml(me), [me]);

  const handleDownloadHtml = () => {
    const blob = new Blob([htmlSource], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'MT-Near-Chat.html';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setDownloadedFeedback(true);
    setTimeout(() => setDownloadedFeedback(false), 2500);
  };

  const handleInstallApp = async () => {
    setInstallFeedback('');
    if (isInstallable) {
      const result = await install();
      if (result === 'installed') {
        setInstallFeedback('MT Near Chat has been installed.');
      }
      return;
    }
    // Fallback: download the standalone HTML app package directly when native install prompt is not exposed
    handleDownloadHtml();
    setInstallFeedback(
      'Standalone app file MT-Near-Chat.html downloaded so you can open or share it directly.'
    );
  };

  const handleCopyHtml = async () => {
    try {
      await navigator.clipboard.writeText(htmlSource);
      setCopiedHtml(true);
      setTimeout(() => setCopiedHtml(false), 2000);
    } catch {
      // Ignore clipboard error
    }
  };

  const handleShareApp = async () => {
    const text = `Join me on MT Near Chat!\nSave my number: ${me.phone}\nNearby Code: ${me.nearbyCode}\nLink: ${window.location.origin}`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'MT Near Chat',
          text,
          url: window.location.origin,
        });
        return;
      } catch {
        // Fallback to copy
      }
    }
    try {
      await navigator.clipboard.writeText(text);
      setInstallFeedback('App link and your phone number copied to share.');
    } catch {
      // Ignore
    }
  };

  return (
    <div className="h-full overflow-y-auto bg-slate-50 dark:bg-[#111b21] p-4 sm:p-6">
      <div className="max-w-2xl mx-auto space-y-6">
        <div className="flex items-center gap-3.5">
          <img
            src={APP_ICON_URL}
            alt="MT Near Chat"
            referrerPolicy="no-referrer"
            className="w-12 h-12 rounded-2xl object-cover shadow-md"
          />
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">Settings</h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              MT Near Chat · {contactsCount} contacts · {messagesCount} messages · {callsCount} calls
            </p>
          </div>
        </div>

        {/* App Install & Complete HTML Package */}
        <section className="bg-white dark:bg-[#202c33] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              App Download & Standalone HTML Package
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Install MT Near Chat on your device or download the complete, self-contained HTML application file to keep and share.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={handleInstallApp}
              disabled={isInstalled}
              className="h-12 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Smartphone className="w-4 h-4" />
              {isInstalled ? 'App Installed' : 'Install MT Near Chat'}
            </button>

            <button
              type="button"
              onClick={handleDownloadHtml}
              className="h-12 px-4 rounded-xl bg-slate-900 dark:bg-[#2a3942] hover:bg-slate-800 dark:hover:bg-[#34454f] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              {downloadedFeedback ? (
                <Check className="w-4 h-4 text-emerald-400" />
              ) : (
                <Download className="w-4 h-4" />
              )}
              {downloadedFeedback ? 'Downloaded MT-Near-Chat.html' : 'Download Complete HTML'}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => setShowHtmlModal(true)}
              className="h-10 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/5 inline-flex items-center gap-2 cursor-pointer"
            >
              <Code2 className="w-4 h-4 text-emerald-500" />
              Open Complete HTML File
            </button>

            <button
              type="button"
              onClick={handleShareApp}
              className="h-10 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/5 inline-flex items-center gap-2 cursor-pointer"
            >
              <Share2 className="w-4 h-4 text-sky-500" />
              Share App & My Number
            </button>
          </div>

          {installFeedback && (
            <p className="text-xs text-emerald-600 dark:text-emerald-400">{installFeedback}</p>
          )}
        </section>

        {/* Preferences */}
        <section className="bg-white dark:bg-[#202c33] border border-slate-200 dark:border-slate-800 rounded-2xl divide-y divide-slate-200 dark:divide-slate-800">
          <div className="p-4 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              {theme === 'dark' ? (
                <Moon className="w-5 h-5 text-emerald-400" />
              ) : (
                <Sun className="w-5 h-5 text-amber-500" />
              )}
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                  App Appearance
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Current theme: {theme === 'dark' ? 'Dark Mode' : 'Light Mode'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onToggleTheme}
              className="h-10 px-4 rounded-xl bg-slate-100 dark:bg-[#2a3942] text-xs font-semibold text-slate-800 dark:text-white cursor-pointer"
            >
              Switch to {theme === 'dark' ? 'Light' : 'Dark'}
            </button>
          </div>

          <div className="p-4 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <Radio className="w-5 h-5 text-emerald-500" />
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                  Nearby Radar Visibility
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Allow nearby users to discover your pairing code ({me.nearbyCode})
                </p>
              </div>
            </div>
            <input
              type="checkbox"
              checked={me.nearbyDiscoverable}
              onChange={(e) => onToggleDiscoverable(e.target.checked)}
              className="w-5 h-5 accent-emerald-600 cursor-pointer"
            />
          </div>
        </section>
      </div>

      {/* Complete HTML File Viewer Modal */}
      {showHtmlModal && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="w-full max-w-3xl max-h-[88vh] bg-white dark:bg-[#111b21] border border-slate-200 dark:border-slate-800 rounded-3xl flex flex-col overflow-hidden shadow-2xl">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                  MT-Near-Chat.html
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Complete standalone HTML application file
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyHtml}
                  className="h-9 px-3 rounded-xl bg-slate-100 dark:bg-[#202c33] text-xs font-medium text-slate-800 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {copiedHtml ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedHtml ? 'Copied' : 'Copy HTML'}
                </button>
                <button
                  type="button"
                  onClick={handleDownloadHtml}
                  className="h-9 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download
                </button>
                <button
                  type="button"
                  onClick={() => setShowHtmlModal(false)}
                  className="w-9 h-9 rounded-full hover:bg-slate-100 dark:hover:bg-white/10 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-auto p-4 bg-slate-950 text-emerald-200 font-mono text-xs leading-relaxed">
              <pre className="whitespace-pre-wrap break-all">{htmlSource}</pre>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
