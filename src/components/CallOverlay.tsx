import React, { useEffect, useRef } from 'react';
import {
  Mic,
  MicOff,
  Phone,
  PhoneOff,
  Video,
  VideoOff,
  Volume2,
} from 'lucide-react';
import { Avatar } from './Avatar';
import { formatDuration } from '../utils/media';
import type { CallKind } from '../types';

export interface ActiveCallSession {
  callId: string;
  peerCanonical: string;
  peerPhone: string;
  peerName: string;
  peerColor?: string;
  peerAvatar?: string;
  kind: CallKind;
  direction: 'incoming' | 'outgoing';
  state: 'ringing' | 'connecting' | 'connected';
  startedAt: number;
  elapsedSec: number;
  muted: boolean;
  cameraOff: boolean;
}

interface CallOverlayProps {
  call: ActiveCallSession;
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  onAccept: () => void;
  onDecline: () => void;
  onHangup: () => void;
  onToggleMute: () => void;
  onToggleCamera: () => void;
}

export const CallOverlay: React.FC<CallOverlayProps> = ({
  call,
  localStream,
  remoteStream,
  onAccept,
  onDecline,
  onHangup,
  onToggleMute,
  onToggleCamera,
}) => {
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    if (localVideoRef.current && localStream) {
      localVideoRef.current.srcObject = localStream;
    }
  }, [localStream]);

  useEffect(() => {
    if (remoteVideoRef.current && remoteStream) {
      remoteVideoRef.current.srcObject = remoteStream;
    }
    if (remoteAudioRef.current && remoteStream) {
      remoteAudioRef.current.srcObject = remoteStream;
    }
  }, [remoteStream]);

  const isVideo = call.kind === 'video';
  const showRemoteVideo = isVideo && call.state === 'connected' && remoteStream;

  return (
    <div className="fixed inset-0 z-50 bg-[#0b141a] text-white flex flex-col justify-between overflow-hidden">
      {/* Remote Audio Element always mounted for voice & video calls */}
      <audio ref={remoteAudioRef} autoPlay playsInline className="hidden" />

      {/* Remote Video Background */}
      {showRemoteVideo ? (
        <video
          ref={remoteVideoRef}
          autoPlay
          playsInline
          className="absolute inset-0 w-full h-full object-cover"
        />
      ) : (
        <div className="absolute inset-0 bg-gradient-to-b from-emerald-950/60 via-[#0b141a] to-[#0b141a]" />
      )}

      {/* Top scrim for readability */}
      <div className="relative z-10 pt-10 pb-6 px-6 bg-gradient-to-b from-black/75 via-black/35 to-transparent flex flex-col items-center text-center">
        <div className="text-xs font-medium tracking-wide text-emerald-300 mb-2">
          {isVideo ? 'MT Near Video Call' : 'MT Near Voice Call'}
        </div>
        {!showRemoteVideo && (
          <div className="my-4">
            <Avatar
              name={call.peerName}
              color={call.peerColor}
              image={call.peerAvatar}
              size="xl"
            />
          </div>
        )}
        <h2 className="text-2xl font-bold tracking-tight text-white">{call.peerName}</h2>
        <p className="text-sm font-mono tabular-nums text-slate-300 mt-1">{call.peerPhone}</p>
        <p className="mt-2 text-sm font-medium text-emerald-200 tabular-nums">
          {call.state === 'ringing'
            ? call.direction === 'incoming'
              ? 'Incoming call...'
              : 'Ringing...'
            : call.state === 'connecting'
            ? 'Connecting...'
            : formatDuration(call.elapsedSec)}
        </p>
      </div>

      {/* Local PiP Video */}
      {isVideo && localStream && !call.cameraOff && (
        <div className="relative z-20 self-end mr-5 mb-4 w-28 h-40 sm:w-36 sm:h-48 rounded-2xl overflow-hidden border border-white/20 shadow-2xl bg-black">
          <video
            ref={localVideoRef}
            autoPlay
            muted
            playsInline
            className="w-full h-full object-cover -scale-x-100"
          />
        </div>
      )}

      {/* Controls Bar */}
      <div className="relative z-10 pb-10 pt-6 px-6 bg-gradient-to-t from-black/85 via-black/50 to-transparent">
        {call.direction === 'incoming' && call.state === 'ringing' ? (
          <div className="max-w-xs mx-auto flex items-center justify-around">
            <button
              type="button"
              onClick={onDecline}
              className="flex flex-col items-center gap-2 cursor-pointer"
            >
              <span className="w-16 h-16 rounded-full bg-rose-600 hover:bg-rose-500 flex items-center justify-center shadow-lg">
                <PhoneOff className="w-7 h-7 text-white" />
              </span>
              <span className="text-xs font-medium text-slate-200">Decline</span>
            </button>

            <button
              type="button"
              onClick={onAccept}
              className="flex flex-col items-center gap-2 cursor-pointer"
            >
              <span className="w-16 h-16 rounded-full bg-emerald-600 hover:bg-emerald-500 flex items-center justify-center shadow-lg">
                {isVideo ? (
                  <Video className="w-7 h-7 text-white" />
                ) : (
                  <Phone className="w-7 h-7 text-white" />
                )}
              </span>
              <span className="text-xs font-medium text-slate-200">Answer</span>
            </button>
          </div>
        ) : (
          <div className="max-w-sm mx-auto flex items-center justify-center gap-5">
            <button
              type="button"
              onClick={onToggleMute}
              aria-label={call.muted ? 'Unmute microphone' : 'Mute microphone'}
              className={`w-14 h-14 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                call.muted ? 'bg-white text-slate-900' : 'bg-white/15 hover:bg-white/25 text-white'
              }`}
            >
              {call.muted ? <MicOff className="w-6 h-6" /> : <Mic className="w-6 h-6" />}
            </button>

            {isVideo && (
              <button
                type="button"
                onClick={onToggleCamera}
                aria-label={call.cameraOff ? 'Turn camera on' : 'Turn camera off'}
                className={`w-14 h-14 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                  call.cameraOff
                    ? 'bg-white text-slate-900'
                    : 'bg-white/15 hover:bg-white/25 text-white'
                }`}
              >
                {call.cameraOff ? (
                  <VideoOff className="w-6 h-6" />
                ) : (
                  <Video className="w-6 h-6" />
                )}
              </button>
            )}

            <div className="w-14 h-14 rounded-full bg-white/15 flex items-center justify-center text-emerald-300">
              <Volume2 className="w-6 h-6" />
            </div>

            <button
              type="button"
              onClick={onHangup}
              aria-label="End call"
              className="w-16 h-14 rounded-full bg-rose-600 hover:bg-rose-500 flex items-center justify-center shadow-lg cursor-pointer"
            >
              <PhoneOff className="w-6 h-6 text-white" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
