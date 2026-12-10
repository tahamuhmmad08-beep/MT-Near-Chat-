import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bluetooth,
  Camera,
  Check,
  CheckCheck,
  Download,
  Image as ImageIcon,
  Mic,
  MoreVertical,
  Phone,
  Send,
  Square,
  Trash2,
  UserPlus,
  Video,
  X,
} from 'lucide-react';
import { Avatar } from './Avatar';
import {
  CHAT_WALLPAPER_URL,
  blobToDataUrl,
  compressImageFile,
  formatClockTime,
  formatDuration,
} from '../utils/media';
import type { CallKind, ChatMessage, TransportMode, UserProfile } from '../types';

interface ChatThreadProps {
  me: UserProfile;
  peerCanonical: string;
  peerName: string;
  peerPhone: string;
  peerProfile: UserProfile | null;
  isSavedContact: boolean;
  messages: ChatMessage[];
  peerTyping: boolean;
  onBack: () => void;
  onSendMessage: (payload: {
    msgType: 'text' | 'image' | 'audio';
    text?: string;
    mediaData?: string;
    durationSec?: number;
    transport?: TransportMode;
  }) => void;
  onTyping: (active: boolean) => void;
  onStartCall: (kind: CallKind) => void;
  onClearChat: () => void;
  onSaveContact: () => void;
}

export const ChatThread: React.FC<ChatThreadProps> = ({
  me,
  peerName,
  peerPhone,
  peerProfile,
  isSavedContact,
  messages,
  peerTyping,
  onBack,
  onSendMessage,
  onTyping,
  onStartCall,
  onClearChat,
  onSaveContact,
}) => {
  const [draft, setDraft] = useState('');
  const [transport, setTransport] = useState<TransportMode>('internet');
  const [menuOpen, setMenuOpen] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recordSec, setRecordSec] = useState(0);
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);
  const [mediaError, setMediaError] = useState('');

  const bottomRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recordChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const recordStartRef = useRef<number>(0);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, peerTyping]);

  useEffect(() => {
    return () => {
      if (recordTimerRef.current) clearInterval(recordTimerRef.current);
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        recorderRef.current.stop();
      }
    };
  }, []);

  const handleTextChange = (val: string) => {
    setDraft(val);
    onTyping(val.trim().length > 0);
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => {
      onTyping(false);
    }, 1500);
  };

  const handleSendText = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed) return;
    onSendMessage({ msgType: 'text', text: trimmed, transport });
    setDraft('');
    onTyping(false);
  };

  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setMediaError('');
    try {
      const dataUrl = await compressImageFile(file, 1200, 0.82);
      onSendMessage({ msgType: 'image', mediaData: dataUrl, transport });
    } catch {
      setMediaError('Could not process that photo.');
    }
  };

  const startVoiceRecord = async () => {
    setMediaError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : MediaRecorder.isTypeSupported('audio/mp4')
        ? 'audio/mp4'
        : '';
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      recordChunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) recordChunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        if (recordTimerRef.current) {
          clearInterval(recordTimerRef.current);
          recordTimerRef.current = null;
        }
        const chunks = recordChunksRef.current;
        if (chunks.length === 0) return;
        const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
        const dur = Math.max(1, Math.round((Date.now() - recordStartRef.current) / 1000));
        try {
          const dataUrl = await blobToDataUrl(blob);
          onSendMessage({
            msgType: 'audio',
            mediaData: dataUrl,
            durationSec: dur,
            transport,
          });
        } catch {
          setMediaError('Failed to save voice note.');
        }
      };

      recorderRef.current = recorder;
      recordStartRef.current = Date.now();
      setRecordSec(0);
      setRecording(true);
      recorder.start();
      recordTimerRef.current = setInterval(() => {
        setRecordSec(Math.round((Date.now() - recordStartRef.current) / 1000));
      }, 400);
    } catch {
      setMediaError('Microphone permission is required for voice messages.');
    }
  };

  const stopVoiceRecord = (send: boolean) => {
    if (!send) {
      recordChunksRef.current = [];
    }
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
    setRecording(false);
    setRecordSec(0);
  };

  const statusSubtitle = peerTyping
    ? 'typing...'
    : peerProfile?.online
    ? peerProfile.bluetoothDeviceName
      ? `Online · BT: ${peerProfile.bluetoothDeviceName}`
      : 'Online'
    : peerProfile?.lastSeen
    ? `Last seen ${formatClockTime(peerProfile.lastSeen)}`
    : peerPhone;

  return (
    <div className="flex flex-col h-full bg-slate-100 dark:bg-[#0b141a] relative">
      {/* Header */}
      <header className="h-16 px-3 sm:px-4 bg-white dark:bg-[#202c33] border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0 z-20">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to chats"
            className="lg:hidden min-w-[44px] min-h-[44px] -ml-1.5 flex items-center justify-center rounded-full text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <Avatar
            name={peerName}
            color={peerProfile?.avatarColor}
            image={peerProfile?.avatarImage}
            online={Boolean(peerProfile?.online)}
            size="md"
          />
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-white truncate">
              {peerName}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              {statusSubtitle}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0 relative">
          {!isSavedContact && (
            <button
              type="button"
              onClick={onSaveContact}
              title="Save number to contacts"
              className="min-w-[44px] min-h-[44px] px-2.5 rounded-xl text-xs font-medium text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/10 flex items-center gap-1.5 cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              <span className="hidden sm:inline">Save</span>
            </button>
          )}
          <button
            type="button"
            onClick={() =>
              setTransport((prev) =>
                prev === 'internet' ? 'nearby' : prev === 'nearby' ? 'bluetooth' : 'internet'
              )
            }
            title="Switch connection mode"
            className={`min-h-[40px] px-2.5 rounded-xl text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer ${
              transport !== 'internet'
                ? 'bg-emerald-600/15 text-emerald-600 dark:text-emerald-400'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10'
            }`}
          >
            <Bluetooth className="w-4 h-4" />
            <span className="hidden md:inline capitalize">{transport}</span>
          </button>

          <button
            type="button"
            onClick={() => onStartCall('voice')}
            aria-label="Voice call"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
          >
            <Phone className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => onStartCall('video')}
            aria-label="Video call"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
          >
            <Video className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            aria-label="Chat options"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
          >
            <MoreVertical className="w-5 h-5" />
          </button>

          {menuOpen && (
            <div className="absolute right-0 top-12 w-48 bg-white dark:bg-[#233138] border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl py-1.5 z-30">
              <div className="px-3.5 py-2 text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-700/60">
                {peerPhone}
              </div>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onClearChat();
                }}
                className="w-full px-3.5 py-2.5 text-left text-sm text-rose-600 dark:text-rose-400 hover:bg-slate-100 dark:hover:bg-white/5 flex items-center gap-2 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                Clear chat history
              </button>
            </div>
          )}
        </div>
      </header>

      {/* Messages Canvas */}
      <div className="flex-1 overflow-y-auto relative px-3 sm:px-6 py-4 space-y-2.5">
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 opacity-0 dark:opacity-[0.14] bg-cover bg-bottom"
          style={{ backgroundImage: `url(${CHAT_WALLPAPER_URL})` }}
        />
        <div className="relative z-10 space-y-2 max-w-3xl mx-auto">
          {messages.length === 0 ? (
            <div className="py-12 text-center">
              <div className="inline-block rounded-2xl bg-white/90 dark:bg-[#182229] border border-slate-200 dark:border-slate-800 px-5 py-3.5 text-xs text-slate-600 dark:text-slate-400">
                Say salam to <span className="font-semibold text-slate-900 dark:text-white">{peerName}</span>. Messages, voice notes, and photos stay in your chat history.
              </div>
            </div>
          ) : (
            messages.map((m) => {
              const mine = m.fromCanonical === me.canonicalPhone;
              return (
                <div
                  key={m.id}
                  className={`flex ${mine ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[82%] sm:max-w-[70%] rounded-2xl px-3.5 py-2 shadow-sm ${
                      mine
                        ? 'bg-emerald-600 text-white rounded-br-sm dark:bg-[#005c4b]'
                        : 'bg-white text-slate-900 rounded-bl-sm dark:bg-[#202c33] dark:text-slate-100'
                    }`}
                  >
                    {m.type === 'image' && m.mediaData && (
                      <button
                        type="button"
                        onClick={() => setLightboxImage(m.mediaData!)}
                        className="block mb-1.5 rounded-xl overflow-hidden cursor-pointer"
                      >
                        <img
                          src={m.mediaData}
                          alt="Shared photo"
                          referrerPolicy="no-referrer"
                          className="max-h-72 w-auto object-cover rounded-xl"
                        />
                      </button>
                    )}

                    {m.type === 'audio' && m.mediaData && (
                      <div className="flex items-center gap-2 py-1 min-w-[210px]">
                        <audio controls src={m.mediaData} className="h-9 max-w-[230px]" />
                        {typeof m.durationSec === 'number' && (
                          <span className="text-[11px] font-mono tabular-nums opacity-80">
                            {formatDuration(m.durationSec)}
                          </span>
                        )}
                      </div>
                    )}

                    {m.text && (
                      <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">
                        {m.text}
                      </p>
                    )}

                    <div
                      className={`mt-1 flex items-center justify-end gap-1.5 text-[11px] tabular-nums ${
                        mine ? 'text-emerald-100/80' : 'text-slate-400'
                      }`}
                    >
                      {m.transport !== 'internet' && (
                        <span className="capitalize">{m.transport} ·</span>
                      )}
                      <span>{formatClockTime(m.createdAt)}</span>
                      {mine && (
                        m.status === 'read' ? (
                          <CheckCheck className="w-3.5 h-3.5 text-sky-300" />
                        ) : m.status === 'delivered' ? (
                          <CheckCheck className="w-3.5 h-3.5" />
                        ) : (
                          <Check className="w-3.5 h-3.5" />
                        )
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
          <div ref={bottomRef} />
        </div>
      </div>

      {mediaError && (
        <div className="px-4 py-2 bg-rose-500/15 text-rose-500 text-xs text-center">
          {mediaError}
        </div>
      )}

      {/* Composer */}
      <footer className="px-3 sm:px-4 py-2.5 bg-white dark:bg-[#202c33] border-t border-slate-200 dark:border-slate-800 shrink-0">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handlePhotoSelect}
          className="hidden"
        />
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={handlePhotoSelect}
          className="hidden"
        />

        {recording ? (
          <div className="flex items-center justify-between gap-3 h-11 px-2">
            <button
              type="button"
              onClick={() => stopVoiceRecord(false)}
              className="min-w-[44px] min-h-[44px] rounded-full text-rose-500 hover:bg-rose-500/10 flex items-center justify-center cursor-pointer"
              aria-label="Cancel voice recording"
            >
              <X className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm font-medium text-rose-500 tabular-nums">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
              <span>Recording voice note · {formatDuration(recordSec)}</span>
            </div>
            <button
              type="button"
              onClick={() => stopVoiceRecord(true)}
              className="min-w-[44px] min-h-[44px] rounded-full bg-emerald-600 hover:bg-emerald-500 text-white flex items-center justify-center cursor-pointer"
              aria-label="Send voice note"
            >
              <Square className="w-4 h-4 fill-current" />
            </button>
          </div>
        ) : (
          <form onSubmit={handleSendText} className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              aria-label="Send picture"
              className="min-w-[44px] min-h-[44px] rounded-full text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 flex items-center justify-center shrink-0 cursor-pointer"
            >
              <ImageIcon className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => cameraInputRef.current?.click()}
              aria-label="Take photo"
              className="hidden sm:flex min-w-[44px] min-h-[44px] rounded-full text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 items-center justify-center shrink-0 cursor-pointer"
            >
              <Camera className="w-5 h-5" />
            </button>

            <input
              type="text"
              value={draft}
              onChange={(e) => handleTextChange(e.target.value)}
              placeholder="Type a message"
              className="flex-1 h-11 px-4 rounded-2xl bg-slate-100 dark:bg-[#2a3942] text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />

            {draft.trim() ? (
              <button
                type="submit"
                aria-label="Send message"
                className="min-w-[44px] min-h-[44px] rounded-full bg-emerald-600 hover:bg-emerald-500 text-white flex items-center justify-center shrink-0 cursor-pointer"
              >
                <Send className="w-5 h-5" />
              </button>
            ) : (
              <button
                type="button"
                onClick={startVoiceRecord}
                aria-label="Record voice message"
                className="min-w-[44px] min-h-[44px] rounded-full bg-emerald-600 hover:bg-emerald-500 text-white flex items-center justify-center shrink-0 cursor-pointer"
              >
                <Mic className="w-5 h-5" />
              </button>
            )}
          </form>
        )}
      </footer>

      {/* Image Lightbox */}
      {lightboxImage && (
        <div
          className="fixed inset-0 z-50 bg-black/90 flex flex-col items-center justify-center p-4"
          onClick={() => setLightboxImage(null)}
        >
          <div
            className="w-full max-w-3xl flex items-center justify-end gap-3 mb-3"
            onClick={(e) => e.stopPropagation()}
          >
            <a
              href={lightboxImage}
              download={`mt-near-photo-${Date.now()}.jpg`}
              className="h-10 px-4 rounded-xl bg-white/15 hover:bg-white/25 text-white text-sm font-medium inline-flex items-center gap-2"
            >
              <Download className="w-4 h-4" />
              Save Photo
            </a>
            <button
              type="button"
              onClick={() => setLightboxImage(null)}
              className="w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <img
            src={lightboxImage}
            alt="Full preview"
            referrerPolicy="no-referrer"
            className="max-h-[82vh] max-w-full rounded-2xl object-contain"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
};
