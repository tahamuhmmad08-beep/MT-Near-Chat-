import React, { useState } from 'react';
import {
  Phone,
  PhoneIncoming,
  PhoneMissed,
  PhoneOutgoing,
  Trash2,
  Video,
} from 'lucide-react';
import { Avatar } from './Avatar';
import { formatDuration, formatShortDate } from '../utils/media';
import type { CallKind, CallRecord, UserProfile } from '../types';

interface CallsViewProps {
  me: UserProfile;
  calls: CallRecord[];
  onRedial: (peerCanonical: string, peerPhone: string, peerName: string, kind: CallKind) => void;
  onClearCalls: () => void;
}

export const CallsView: React.FC<CallsViewProps> = ({
  me,
  calls,
  onRedial,
  onClearCalls,
}) => {
  const [filter, setFilter] = useState<'all' | 'missed'>('all');

  const filtered = calls.filter((c) => {
    if (filter === 'missed') {
      return c.status === 'missed' || c.status === 'declined';
    }
    return true;
  });

  return (
    <div className="h-full overflow-y-auto bg-slate-50 dark:bg-[#111b21] p-4 sm:p-6">
      <div className="max-w-2xl mx-auto space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">Call History</h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
              {calls.length} recorded voice and video calls
            </p>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1 p-1 bg-slate-200 dark:bg-[#202c33] rounded-xl">
              <button
                type="button"
                onClick={() => setFilter('all')}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                  filter === 'all'
                    ? 'bg-white dark:bg-[#2a3942] text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                All
              </button>
              <button
                type="button"
                onClick={() => setFilter('missed')}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                  filter === 'missed'
                    ? 'bg-white dark:bg-[#2a3942] text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Missed
              </button>
            </div>

            {calls.length > 0 && (
              <button
                type="button"
                onClick={onClearCalls}
                className="h-9 px-3 rounded-xl text-xs font-medium text-rose-500 hover:bg-rose-500/10 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Clear
              </button>
            )}
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="bg-white dark:bg-[#202c33] border border-slate-200 dark:border-slate-800 rounded-2xl p-10 text-center text-sm text-slate-500 dark:text-slate-400">
            {filter === 'missed'
              ? 'No missed calls.'
              : 'No call history yet. Open any contact to start a voice or video call.'}
          </div>
        ) : (
          <div className="bg-white dark:bg-[#202c33] border border-slate-200 dark:border-slate-800 rounded-2xl divide-y divide-slate-200 dark:divide-slate-800">
            {filtered.map((c) => {
              const outgoing = c.callerCanonical === me.canonicalPhone;
              const peerCanonical = outgoing ? c.calleeCanonical : c.callerCanonical;
              const peerName = outgoing ? c.calleeName : c.callerName;
              const peerPhone = outgoing ? c.calleePhone : c.callerPhone;
              const isMissed = c.status === 'missed' || c.status === 'declined';

              return (
                <div
                  key={c.id}
                  className="p-3.5 sm:px-4 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar name={peerName || peerPhone} size="md" />
                    <div className="min-w-0">
                      <p
                        className={`text-sm font-semibold truncate ${
                          isMissed
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-slate-900 dark:text-white'
                        }`}
                      >
                        {peerName || peerPhone}
                      </p>
                      <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                        {isMissed ? (
                          <PhoneMissed className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                        ) : outgoing ? (
                          <PhoneOutgoing className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                        ) : (
                          <PhoneIncoming className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                        )}
                        <span className="capitalize">{c.kind}</span>
                        <span aria-hidden="true">·</span>
                        <span>{formatShortDate(c.startedAt)}</span>
                        {c.durationSec > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{formatDuration(c.durationSec)}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onRedial(peerCanonical, peerPhone, peerName, 'voice')}
                      aria-label={`Voice call ${peerName}`}
                      className="min-w-[44px] min-h-[44px] rounded-full hover:bg-slate-100 dark:hover:bg-white/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center cursor-pointer"
                    >
                      <Phone className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onRedial(peerCanonical, peerPhone, peerName, 'video')}
                      aria-label={`Video call ${peerName}`}
                      className="min-w-[44px] min-h-[44px] rounded-full hover:bg-slate-100 dark:hover:bg-white/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center cursor-pointer"
                    >
                      <Video className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
