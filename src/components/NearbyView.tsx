import React, { useState } from 'react';
import {
  Bluetooth,
  Check,
  Copy,
  Link2,
  MessageSquare,
  Phone,
  Radio,
  Share2,
  UserPlus,
  Video,
} from 'lucide-react';
import { Avatar } from './Avatar';
import type { CallKind, UserProfile } from '../types';

interface NearbyViewProps {
  me: UserProfile;
  nearbyPeers: UserProfile[];
  onConnectByCode: (codeOrPhone: string) => Promise<void>;
  onToggleDiscoverable: (val: boolean) => Promise<void>;
  onSaveBluetoothName: (deviceName: string) => Promise<void>;
  onOpenChatWithPeer: (peer: UserProfile) => void;
  onStartCallWithPeer: (peer: UserProfile, kind: CallKind) => void;
}

export const NearbyView: React.FC<NearbyViewProps> = ({
  me,
  nearbyPeers,
  onConnectByCode,
  onToggleDiscoverable,
  onSaveBluetoothName,
  onOpenChatWithPeer,
  onStartCallWithPeer,
}) => {
  const [codeInput, setCodeInput] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [copied, setCopied] = useState(false);
  const [scanningBt, setScanningBt] = useState(false);
  const [connecting, setConnecting] = useState(false);

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(`${me.nearbyCode} (${me.phone})`);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleShareInvite = async () => {
    const shareText = `Join me on MT Near Chat!\nMy Number: ${me.phone}\nNearby Code: ${me.nearbyCode}\nOpen: ${window.location.origin}`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'MT Near Chat Invite',
          text: shareText,
          url: window.location.origin,
        });
        return;
      } catch {
        // Fallback to copy
      }
    }
    try {
      await navigator.clipboard.writeText(shareText);
      setStatusMsg('Invite link and your phone number copied to clipboard.');
    } catch {
      setErrorMsg('Could not copy invite.');
    }
  };

  const handleBluetoothScan = async () => {
    setErrorMsg('');
    setStatusMsg('');
    const nav = navigator as unknown as {
      bluetooth?: {
        requestDevice: (opts: { acceptAllDevices: boolean }) => Promise<{ name?: string; id: string }>;
      };
    };

    if (!nav.bluetooth) {
      setErrorMsg(
        'Web Bluetooth hardware scanning is not supported in this browser. Use the Nearby Pairing Code or Phone Number connect below to link phones instantly.'
      );
      return;
    }

    setScanningBt(true);
    try {
      const device = await nav.bluetooth.requestDevice({ acceptAllDevices: true });
      const label = device.name || `BT-${device.id.slice(0, 6)}`;
      await onSaveBluetoothName(label);
      setStatusMsg(`Paired Bluetooth device: ${label}. Nearby contacts can see your Bluetooth link.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (!msg.toLowerCase().includes('cancel')) {
        setErrorMsg('Bluetooth scan cancelled or permission denied.');
      }
    } finally {
      setScanningBt(false);
    }
  };

  const handleCodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setStatusMsg('');
    if (!codeInput.trim()) return;
    setConnecting(true);
    try {
      await onConnectByCode(codeInput.trim());
      setCodeInput('');
      setStatusMsg('Connected and saved to your contacts.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not connect.');
    } finally {
      setConnecting(false);
    }
  };

  return (
    <div className="h-full overflow-y-auto bg-slate-50 dark:bg-[#111b21] p-4 sm:p-6">
      <div className="max-w-2xl mx-auto space-y-6">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">
            Bluetooth & Nearby Connect
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Pair Bluetooth devices, share your pairing code, or connect directly with nearby MT Near Chat users for chat, voice, and video calls.
          </p>
        </div>

        {/* My Pairing Card */}
        <section className="bg-white dark:bg-[#202c33] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Your Nearby Pairing Code
              </p>
              <div className="flex items-center gap-3 mt-1">
                <span className="text-2xl font-bold font-mono tabular-nums tracking-wider text-emerald-600 dark:text-emerald-400">
                  {me.nearbyCode}
                </span>
                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="h-9 px-3 rounded-lg bg-slate-100 dark:bg-[#2a3942] text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? 'Copied' : 'Copy'}
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={handleShareInvite}
              className="h-11 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <Share2 className="w-4 h-4" />
              Share App & Number
            </button>
          </div>

          <div className="pt-3 border-t border-slate-200 dark:border-slate-700/60 flex flex-wrap items-center justify-between gap-3">
            <label className="flex items-center gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={me.nearbyDiscoverable}
                onChange={(e) => onToggleDiscoverable(e.target.checked)}
                className="w-4 h-4 accent-emerald-600"
              />
              <span className="text-sm text-slate-700 dark:text-slate-200">
                Make my profile visible on Nearby Radar
              </span>
            </label>

            <button
              type="button"
              onClick={handleBluetoothScan}
              disabled={scanningBt}
              className="h-10 px-4 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <Bluetooth className="w-4 h-4" />
              {scanningBt ? 'Scanning...' : 'Scan Bluetooth Devices'}
            </button>
          </div>

          {me.bluetoothDeviceName && (
            <div className="text-xs text-emerald-600 dark:text-emerald-400 flex items-center gap-2">
              <Bluetooth className="w-3.5 h-3.5" />
              <span>Linked Bluetooth hardware: {me.bluetoothDeviceName}</span>
            </div>
          )}
        </section>

        {/* Connect via Pairing Code / Phone */}
        <section className="bg-white dark:bg-[#202c33] border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">
            Pair with Pairing Code or Phone Number
          </h2>
          <form onSubmit={handleCodeSubmit} className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Link2 className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={codeInput}
                onChange={(e) => setCodeInput(e.target.value)}
                placeholder="Enter MT-XXXX or phone number"
                className="w-full h-11 pl-10 pr-4 rounded-xl bg-slate-100 dark:bg-[#2a3942] text-sm font-mono text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
            <button
              type="submit"
              disabled={connecting || !codeInput.trim()}
              className="h-11 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              {connecting ? 'Pairing...' : 'Connect'}
            </button>
          </form>

          {statusMsg && (
            <p className="mt-3 text-xs text-emerald-600 dark:text-emerald-400">{statusMsg}</p>
          )}
          {errorMsg && (
            <p className="mt-3 text-xs text-amber-600 dark:text-amber-400">{errorMsg}</p>
          )}
        </section>

        {/* Nearby Radar Peers */}
        <section>
          <div className="flex items-center justify-between mb-3 px-1">
            <h2 className="text-xs font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <Radio className="w-3.5 h-3.5 text-emerald-500" />
              Active Nearby Users ({nearbyPeers.length})
            </h2>
          </div>

          {nearbyPeers.length === 0 ? (
            <div className="bg-white dark:bg-[#202c33] border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center text-sm text-slate-500 dark:text-slate-400">
              No other discoverable users are online right now. Share your app link & number so friends can join and appear here!
            </div>
          ) : (
            <div className="space-y-2.5">
              {nearbyPeers.map((peer) => (
                <div
                  key={peer.id}
                  className="bg-white dark:bg-[#202c33] border border-slate-200 dark:border-slate-800 rounded-2xl p-3.5 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar
                      name={peer.name}
                      color={peer.avatarColor}
                      image={peer.avatarImage}
                      online={Boolean(peer.online)}
                      size="md"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {peer.name}
                      </p>
                      <p className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 truncate">
                        {peer.phone} · {peer.nearbyCode}
                        {peer.bluetoothDeviceName ? ` · BT: ${peer.bluetoothDeviceName}` : ''}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onOpenChatWithPeer(peer)}
                      aria-label={`Chat with ${peer.name}`}
                      className="min-w-[44px] min-h-[44px] rounded-xl bg-emerald-600/15 hover:bg-emerald-600/25 text-emerald-600 dark:text-emerald-400 flex items-center justify-center cursor-pointer"
                    >
                      <MessageSquare className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onStartCallWithPeer(peer, 'voice')}
                      aria-label={`Voice call ${peer.name}`}
                      className="min-w-[44px] min-h-[44px] rounded-xl hover:bg-slate-100 dark:hover:bg-white/10 text-slate-700 dark:text-slate-200 flex items-center justify-center cursor-pointer"
                    >
                      <Phone className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onStartCallWithPeer(peer, 'video')}
                      aria-label={`Video call ${peer.name}`}
                      className="min-w-[44px] min-h-[44px] rounded-xl hover:bg-slate-100 dark:hover:bg-white/10 text-slate-700 dark:text-slate-200 flex items-center justify-center cursor-pointer"
                    >
                      <Video className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
