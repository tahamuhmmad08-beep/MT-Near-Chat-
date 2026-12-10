import React, { useRef, useState } from 'react';
import { Eye, Image as ImageIcon, Plus, Send, Trash2, Type, X } from 'lucide-react';
import { Avatar } from './Avatar';
import { compressImageFile, formatShortDate } from '../utils/media';
import type { StatusStory, UserProfile } from '../types';

interface StatusViewProps {
  me: UserProfile;
  statuses: StatusStory[];
  onCreateStatus: (payload: {
    type: 'text' | 'image';
    text?: string;
    mediaData?: string;
    bgColor?: string;
  }) => Promise<void>;
  onViewStatus: (id: string) => void;
  onDeleteStatus: (id: string) => void;
}

const BG_SWATCHES = ['#065f46', '#0f766e', '#1e3a8a', '#7c2d12', '#581c87', '#1e293b'];

export const StatusView: React.FC<StatusViewProps> = ({
  me,
  statuses,
  onCreateStatus,
  onViewStatus,
  onDeleteStatus,
}) => {
  const [composerMode, setComposerMode] = useState<'none' | 'text' | 'image'>('none');
  const [textDraft, setTextDraft] = useState('');
  const [bgColor, setBgColor] = useState(BG_SWATCHES[0]);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [activeStory, setActiveStory] = useState<StatusStory | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const fileRef = useRef<HTMLInputElement | null>(null);

  const myStatuses = statuses.filter((s) => s.authorCanonical === me.canonicalPhone);
  const peerStatuses = statuses.filter((s) => s.authorCanonical !== me.canonicalPhone);

  const handlePickImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const dataUrl = await compressImageFile(file, 1080, 0.84);
    setImagePreview(dataUrl);
    setComposerMode('image');
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      if (composerMode === 'text' && textDraft.trim()) {
        await onCreateStatus({ type: 'text', text: textDraft.trim(), bgColor });
      } else if (composerMode === 'image' && imagePreview) {
        await onCreateStatus({
          type: 'image',
          mediaData: imagePreview,
          text: textDraft.trim() || undefined,
        });
      }
      setComposerMode('none');
      setTextDraft('');
      setImagePreview(null);
    } finally {
      setSubmitting(false);
    }
  };

  const openStory = (story: StatusStory) => {
    setActiveStory(story);
    onViewStatus(story.id);
  };

  return (
    <div className="h-full overflow-y-auto bg-slate-50 dark:bg-[#111b21] p-4 sm:p-6">
      <div className="max-w-2xl mx-auto space-y-6">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">Status Updates</h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Share 24-hour text or photo updates with your MT Near Chat network
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setComposerMode('text');
                setImagePreview(null);
              }}
              className="h-10 px-3.5 rounded-xl bg-white dark:bg-[#202c33] border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-[#2a3942] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Type className="w-4 h-4 text-emerald-500" />
              Text Status
            </button>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="h-10 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-medium text-white inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ImageIcon className="w-4 h-4" />
              Photo Status
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              onChange={handlePickImage}
              className="hidden"
            />
          </div>
        </div>

        {/* My Status Summary */}
        <section className="bg-white dark:bg-[#202c33] border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="relative">
                <Avatar
                  name={me.name}
                  color={me.avatarColor}
                  image={me.avatarImage}
                  size="lg"
                />
                <button
                  type="button"
                  onClick={() => setComposerMode('text')}
                  aria-label="Add status"
                  className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-emerald-600 text-white flex items-center justify-center ring-2 ring-white dark:ring-[#202c33] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">My Status</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {myStatuses.length > 0
                    ? `${myStatuses.length} active update${myStatuses.length > 1 ? 's' : ''}`
                    : 'Tap Text Status or Photo Status to post'}
                </p>
              </div>
            </div>
          </div>

          {myStatuses.length > 0 && (
            <div className="mt-4 pt-3 border-t border-slate-200 dark:border-slate-700/60 space-y-2">
              {myStatuses.map((s) => (
                <div
                  key={s.id}
                  className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-slate-50 dark:bg-[#111b21]"
                >
                  <button
                    type="button"
                    onClick={() => openStory(s)}
                    className="flex items-center gap-3 min-w-0 text-left flex-1 cursor-pointer"
                  >
                    {s.type === 'image' && s.mediaData ? (
                      <img
                        src={s.mediaData}
                        alt="Status thumbnail"
                        referrerPolicy="no-referrer"
                        className="w-11 h-11 rounded-xl object-cover shrink-0"
                      />
                    ) : (
                      <div
                        style={{ backgroundColor: s.bgColor }}
                        className="w-11 h-11 rounded-xl flex items-center justify-center text-white text-xs font-semibold shrink-0"
                      >
                        Aa
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                        {s.text || 'Photo update'}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        {formatShortDate(s.createdAt)} · {s.viewers.length} views
                      </p>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteStatus(s.id)}
                    aria-label="Delete status"
                    className="min-w-[40px] min-h-[40px] rounded-xl text-rose-500 hover:bg-rose-500/10 flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Recent Updates */}
        <section>
          <h2 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-3 px-1">
            Recent Updates
          </h2>
          {peerStatuses.length === 0 ? (
            <div className="bg-white dark:bg-[#202c33] border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center text-sm text-slate-500 dark:text-slate-400">
              No status updates from contacts yet.
            </div>
          ) : (
            <div className="space-y-2">
              {peerStatuses.map((s) => {
                const seen = s.viewers.includes(me.canonicalPhone);
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => openStory(s)}
                    className="w-full flex items-center gap-3.5 p-3.5 rounded-2xl bg-white dark:bg-[#202c33] border border-slate-200 dark:border-slate-800 hover:border-emerald-500/50 transition-colors text-left cursor-pointer"
                  >
                    <div
                      className={`p-0.5 rounded-full ${
                        seen
                          ? 'ring-2 ring-slate-300 dark:ring-slate-600'
                          : 'ring-2 ring-emerald-500'
                      }`}
                    >
                      <Avatar
                        name={s.authorName}
                        color={s.authorColor}
                        image={s.authorAvatar}
                        size="md"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {s.authorName}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {formatShortDate(s.createdAt)} · {s.text || 'Photo update'}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Status Composer Modal */}
      {composerMode !== 'none' && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <form
            onSubmit={handlePublish}
            className="w-full max-w-md bg-white dark:bg-[#111b21] border border-slate-200 dark:border-slate-800 rounded-3xl overflow-hidden shadow-2xl"
          >
            <div className="px-5 py-4 flex items-center justify-between border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                {composerMode === 'image' ? 'Post Photo Status' : 'Post Text Status'}
              </h3>
              <button
                type="button"
                onClick={() => setComposerMode('none')}
                className="w-9 h-9 rounded-full hover:bg-slate-100 dark:hover:bg-white/10 flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {composerMode === 'image' && imagePreview ? (
              <div className="bg-black flex items-center justify-center max-h-72 overflow-hidden">
                <img
                  src={imagePreview}
                  alt="Preview"
                  referrerPolicy="no-referrer"
                  className="max-h-72 object-contain"
                />
              </div>
            ) : (
              <div
                style={{ backgroundColor: bgColor }}
                className="p-6 min-h-[190px] flex flex-col justify-between"
              >
                <textarea
                  value={textDraft}
                  onChange={(e) => setTextDraft(e.target.value)}
                  placeholder="Write your status update..."
                  maxLength={300}
                  rows={4}
                  className="w-full bg-transparent text-white placeholder:text-white/60 text-lg font-medium text-center focus:outline-none resize-none my-auto"
                />
                <div className="flex items-center justify-center gap-2 pt-3">
                  {BG_SWATCHES.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setBgColor(c)}
                      style={{ backgroundColor: c }}
                      className={`w-7 h-7 rounded-full border-2 cursor-pointer ${
                        bgColor === c ? 'border-white scale-110' : 'border-white/40'
                      }`}
                    />
                  ))}
                </div>
              </div>
            )}

            <div className="p-4 space-y-3">
              {composerMode === 'image' && (
                <input
                  type="text"
                  value={textDraft}
                  onChange={(e) => setTextDraft(e.target.value)}
                  placeholder="Add a caption (optional)"
                  maxLength={200}
                  className="w-full h-11 px-4 rounded-xl bg-slate-100 dark:bg-[#202c33] text-sm text-slate-900 dark:text-white focus:outline-none"
                />
              )}
              <button
                type="submit"
                disabled={submitting || (composerMode === 'text' && !textDraft.trim())}
                className="w-full h-11 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
              >
                <Send className="w-4 h-4" />
                {submitting ? 'Posting...' : 'Publish Status'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Fullscreen Story Viewer */}
      {activeStory && (
        <div
          style={{
            backgroundColor: activeStory.type === 'text' ? activeStory.bgColor : '#000000',
          }}
          className="fixed inset-0 z-50 flex flex-col justify-between text-white p-5"
        >
          <div className="flex items-center justify-between bg-black/30 rounded-2xl px-4 py-3">
            <div className="flex items-center gap-3">
              <Avatar
                name={activeStory.authorName}
                color={activeStory.authorColor}
                image={activeStory.authorAvatar}
                size="sm"
              />
              <div>
                <p className="text-sm font-semibold">{activeStory.authorName}</p>
                <p className="text-xs text-white/75 tabular-nums">
                  {formatShortDate(activeStory.createdAt)}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setActiveStory(null)}
              className="w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="flex-1 flex flex-col items-center justify-center my-4 overflow-hidden">
            {activeStory.type === 'image' && activeStory.mediaData ? (
              <img
                src={activeStory.mediaData}
                alt="Status story"
                referrerPolicy="no-referrer"
                className="max-h-[72vh] max-w-full rounded-2xl object-contain"
              />
            ) : (
              <p className="text-2xl sm:text-3xl font-semibold text-center max-w-xl leading-relaxed px-4">
                {activeStory.text}
              </p>
            )}
          </div>

          <div className="text-center space-y-2 pb-4">
            {activeStory.type === 'image' && activeStory.text && (
              <p className="text-base bg-black/50 inline-block px-4 py-2 rounded-xl">
                {activeStory.text}
              </p>
            )}
            <div className="flex items-center justify-center gap-1.5 text-xs text-white/80 tabular-nums">
              <Eye className="w-4 h-4" />
              <span>{activeStory.viewers.length} views</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
