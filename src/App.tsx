import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bluetooth,
  CircleDashed,
  MessageSquare,
  Phone,
  Search,
  Settings,
  User,
  UserPlus,
  X,
} from 'lucide-react';
import { AuthScreen } from './components/AuthScreen';
import { Avatar } from './components/Avatar';
import { CallOverlay, type ActiveCallSession } from './components/CallOverlay';
import { CallsView } from './components/CallsView';
import { ChatThread } from './components/ChatThread';
import { NearbyView } from './components/NearbyView';
import { ProfileView } from './components/ProfileView';
import { SettingsView } from './components/SettingsView';
import { StatusView } from './components/StatusView';
import {
  APP_ICON_URL,
  TonePlayer,
  canonicalPhone,
  formatShortDate,
} from './utils/media';
import type {
  CallKind,
  CallRecord,
  ChatMessage,
  ContactRecord,
  StatusStory,
  TransportMode,
  UserProfile,
} from './types';

type NavTab = 'chats' | 'status' | 'nearby' | 'calls' | 'profile' | 'settings';

const ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
];

export default function App() {
  const [authChecked, setAuthChecked] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  const [me, setMe] = useState<UserProfile | null>(null);

  const [contacts, setContacts] = useState<ContactRecord[]>([]);
  const [extraPeers, setExtraPeers] = useState<UserProfile[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [calls, setCalls] = useState<CallRecord[]>([]);
  const [statuses, setStatuses] = useState<StatusStory[]>([]);
  const [nearbyPeers, setNearbyPeers] = useState<UserProfile[]>([]);
  const [typingMap, setTypingMap] = useState<Record<string, boolean>>({});

  const [tab, setTab] = useState<NavTab>('chats');
  const [activePeerCanon, setActivePeerCanon] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [showAddContact, setShowAddContact] = useState(false);
  const [newContactName, setNewContactName] = useState('');
  const [newContactPhone, setNewContactPhone] = useState('');
  const [addContactError, setAddContactError] = useState('');

  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    try {
      return localStorage.getItem('mt_near_theme') === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  });
  const [isOnlineNet, setIsOnlineNet] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [toast, setToast] = useState<string | null>(null);

  // Calling / WebRTC refs & state
  const [activeCall, setActiveCall] = useState<ActiveCallSession | null>(null);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const tokenRef = useRef<string | null>(null);
  const meRef = useRef<UserProfile | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const pendingOfferRef = useRef<{
    callId: string;
    sdp: RTCSessionDescriptionInit;
    fromCanonical: string;
    kind: CallKind;
  } | null>(null);
  const pendingIceRef = useRef<RTCIceCandidateInit[]>([]);
  const activeCallRef = useRef<ActiveCallSession | null>(null);
  const toneRef = useRef(new TonePlayer());
  const callTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  tokenRef.current = token;
  meRef.current = me;
  activeCallRef.current = activeCall;

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 3200);
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      localStorage.setItem('mt_near_theme', theme);
    } catch {
      // Ignore storage errors
    }
  }, [theme]);

  useEffect(() => {
    const onOnline = () => setIsOnlineNet(true);
    const onOffline = () => setIsOnlineNet(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const authHeaders = useCallback(
    (extra?: Record<string, string>) => {
      const h: Record<string, string> = { ...(extra || {}) };
      if (tokenRef.current) {
        h.Authorization = `Bearer ${tokenRef.current}`;
      }
      return h;
    },
    []
  );

  const loadBootstrap = useCallback(async () => {
    const res = await fetch('/api/bootstrap', {
      headers: authHeaders(),
      credentials: 'include',
    });
    if (!res.ok) return;
    const data = await res.json();
    setMe(data.user);
    setContacts(data.contacts || []);
    setExtraPeers(data.extraPeers || []);
    setMessages(data.messages || []);
    setCalls(data.calls || []);
    setStatuses(data.statuses || []);
    setNearbyPeers(data.nearbyPeers || []);
  }, [authHeaders]);

  // Check existing session cookie on startup
  useEffect(() => {
    (async () => {
      try {
        const res = await fetch('/api/auth/me', { credentials: 'include' });
        if (res.ok) {
          const data = await res.json();
          setToken(data.token || null);
          tokenRef.current = data.token || null;
          setMe(data.user);
          await loadBootstrap();
        }
      } catch {
        // Not signed in yet
      } finally {
        setAuthChecked(true);
      }
    })();
  }, [loadBootstrap]);

  const cleanupCallMedia = useCallback(() => {
    toneRef.current.stop();
    if (callTimerRef.current) {
      clearInterval(callTimerRef.current);
      callTimerRef.current = null;
    }
    if (pcRef.current) {
      pcRef.current.onicecandidate = null;
      pcRef.current.ontrack = null;
      pcRef.current.close();
      pcRef.current = null;
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    pendingOfferRef.current = null;
    pendingIceRef.current = [];
    setLocalStream(null);
    setRemoteStream(null);
    setActiveCall(null);
  }, []);

  const startCallTimer = useCallback(() => {
    if (callTimerRef.current) clearInterval(callTimerRef.current);
    const connectedAt = Date.now();
    callTimerRef.current = setInterval(() => {
      setActiveCall((prev) =>
        prev
          ? {
              ...prev,
              elapsedSec: Math.floor((Date.now() - connectedAt) / 1000),
            }
          : null
      );
    }, 1000);
  }, []);

  const sendWs = useCallback((payload: unknown) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  }, []);

  // WebSocket lifecycle
  useEffect(() => {
    if (!me) return;
    let closedByCleanup = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    const connect = () => {
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${proto}//${window.location.host}/ws`);
      wsRef.current = ws;

      ws.onopen = () => {
        if (tokenRef.current) {
          ws.send(JSON.stringify({ type: 'auth', token: tokenRef.current }));
        }
      };

      ws.onmessage = async (event) => {
        let msg: Record<string, unknown>;
        try {
          msg = JSON.parse(String(event.data));
        } catch {
          return;
        }

        if (msg.type === 'auth:ok') {
          loadBootstrap();
          return;
        }

        if (msg.type === 'presence:update') {
          const canon = String(msg.canonicalPhone || '');
          const online = Boolean(msg.online);
          const lastSeen = Number(msg.lastSeen || Date.now());
          const bt = typeof msg.bluetoothDeviceName === 'string' ? msg.bluetoothDeviceName : undefined;
          setContacts((prev) =>
            prev.map((c) =>
              c.contactCanonical === canon && c.peerProfile
                ? {
                    ...c,
                    peerProfile: {
                      ...c.peerProfile,
                      online,
                      lastSeen,
                      bluetoothDeviceName: bt,
                    },
                  }
                : c
            )
          );
          setExtraPeers((prev) =>
            prev.map((p) =>
              p.canonicalPhone === canon
                ? { ...p, online, lastSeen, bluetoothDeviceName: bt }
                : p
            )
          );
          return;
        }

        if (msg.type === 'nearby:peers') {
          const peers = Array.isArray(msg.peers) ? (msg.peers as UserProfile[]) : [];
          const myCanon = meRef.current?.canonicalPhone;
          setNearbyPeers(peers.filter((p) => p.canonicalPhone !== myCanon));
          return;
        }

        if (msg.type === 'message:new') {
          const chatMsg = msg.message as ChatMessage;
          const senderProfile = msg.senderProfile as UserProfile | undefined;
          setMessages((prev) => {
            if (prev.some((m) => m.id === chatMsg.id)) return prev;
            return [...prev, chatMsg];
          });
          if (senderProfile) {
            setExtraPeers((prev) => {
              if (prev.some((p) => p.canonicalPhone === senderProfile.canonicalPhone)) {
                return prev.map((p) =>
                  p.canonicalPhone === senderProfile.canonicalPhone ? senderProfile : p
                );
              }
              return [...prev, senderProfile];
            });
          }
          return;
        }

        if (msg.type === 'message:read_ack') {
          const byCanon = String(msg.byCanonical || '');
          setMessages((prev) =>
            prev.map((m) =>
              m.toCanonical === byCanon && m.status !== 'read'
                ? { ...m, status: 'read' }
                : m
            )
          );
          return;
        }

        if (msg.type === 'typing') {
          const fromCanon = String(msg.fromCanonical || '');
          setTypingMap((prev) => ({ ...prev, [fromCanon]: Boolean(msg.active) }));
          return;
        }

        if (msg.type === 'status:new') {
          const story = msg.story as StatusStory;
          setStatuses((prev) => {
            if (prev.some((s) => s.id === story.id)) return prev;
            return [story, ...prev];
          });
          return;
        }

        if (msg.type === 'call:log_update') {
          const rec = msg.callRecord as CallRecord | undefined;
          if (!rec) return;
          setCalls((prev) => {
            const exists = prev.some((c) => c.id === rec.id);
            return exists
              ? prev.map((c) => (c.id === rec.id ? rec : c))
              : [rec, ...prev];
          });
          return;
        }

        if (msg.type === 'call:offer') {
          const callId = String(msg.callId || '');
          const fromCanon = String(msg.fromCanonical || '');
          const kind: CallKind = msg.kind === 'video' ? 'video' : 'voice';
          const sdp = msg.sdp as RTCSessionDescriptionInit;
          const callRecord = msg.callRecord as CallRecord | undefined;
          if (callRecord) {
            setCalls((prev) => [callRecord, ...prev.filter((c) => c.id !== callRecord.id)]);
          }

          if (activeCallRef.current) {
            sendWs({ type: 'call:decline', callId, toCanonical: fromCanon });
            return;
          }

          pendingOfferRef.current = { callId, sdp, fromCanonical: fromCanon, kind };
          pendingIceRef.current = [];
          toneRef.current.startRing('incoming');
          setActiveCall({
            callId,
            peerCanonical: fromCanon,
            peerPhone: String(msg.fromPhone || fromCanon),
            peerName: String(msg.fromName || msg.fromPhone || fromCanon),
            peerColor: typeof msg.fromColor === 'string' ? msg.fromColor : undefined,
            peerAvatar: typeof msg.fromAvatar === 'string' ? msg.fromAvatar : undefined,
            kind,
            direction: 'incoming',
            state: 'ringing',
            startedAt: Date.now(),
            elapsedSec: 0,
            muted: false,
            cameraOff: false,
          });
          return;
        }

        if (msg.type === 'call:answer') {
          const sdp = msg.sdp as RTCSessionDescriptionInit;
          const rec = msg.callRecord as CallRecord | undefined;
          if (rec) {
            setCalls((prev) => prev.map((c) => (c.id === rec.id ? rec : c)));
          }
          toneRef.current.stop();
          if (pcRef.current) {
            await pcRef.current.setRemoteDescription(new RTCSessionDescription(sdp));
            for (const cand of pendingIceRef.current) {
              await pcRef.current.addIceCandidate(new RTCIceCandidate(cand));
            }
            pendingIceRef.current = [];
            setActiveCall((prev) => (prev ? { ...prev, state: 'connected' } : null));
            startCallTimer();
          }
          return;
        }

        if (msg.type === 'call:ice') {
          const cand = msg.candidate as RTCIceCandidateInit | undefined;
          if (!cand) return;
          if (pcRef.current && pcRef.current.remoteDescription) {
            try {
              await pcRef.current.addIceCandidate(new RTCIceCandidate(cand));
            } catch {
              // Ignore stray ICE
            }
          } else {
            pendingIceRef.current.push(cand);
          }
          return;
        }

        if (
          msg.type === 'call:decline' ||
          msg.type === 'call:hangup' ||
          msg.type === 'call:unavailable'
        ) {
          const rec = msg.callRecord as CallRecord | undefined;
          if (rec) {
            setCalls((prev) => {
              const exists = prev.some((c) => c.id === rec.id);
              return exists
                ? prev.map((c) => (c.id === rec.id ? rec : c))
                : [rec, ...prev];
            });
          }
          cleanupCallMedia();
          if (msg.type === 'call:decline') showToast('Call declined.');
          else if (msg.type === 'call:unavailable')
            showToast(String(msg.reason || 'User is unavailable.'));
          else showToast('Call ended.');
        }
      };

      ws.onclose = () => {
        wsRef.current = null;
        if (!closedByCleanup && meRef.current) {
          reconnectTimer = setTimeout(connect, 2000);
        }
      };
    };

    connect();
    return () => {
      closedByCleanup = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [me?.id, cleanupCallMedia, loadBootstrap, sendWs, showToast, startCallTimer]);

  // Mark active conversation messages read
  useEffect(() => {
    if (!activePeerCanon || !me) return;
    const hasUnread = messages.some(
      (m) =>
        m.fromCanonical === activePeerCanon &&
        m.toCanonical === me.canonicalPhone &&
        m.status !== 'read'
    );
    if (hasUnread) {
      sendWs({ type: 'message:read', peerCanonical: activePeerCanon });
      setMessages((prev) =>
        prev.map((m) =>
          m.fromCanonical === activePeerCanon && m.toCanonical === me.canonicalPhone
            ? { ...m, status: 'read' }
            : m
        )
      );
    }
  }, [activePeerCanon, me, messages, sendWs]);

  const handleAuthenticated = async (newToken: string, user: UserProfile) => {
    setToken(newToken);
    tokenRef.current = newToken;
    setMe(user);
    await loadBootstrap();
  };

  const handleLogout = async () => {
    cleanupCallMedia();
    try {
      await fetch('/api/auth/logout', {
        method: 'POST',
        headers: authHeaders(),
        credentials: 'include',
      });
    } catch {
      // Ignore network failure
    }
    setToken(null);
    tokenRef.current = null;
    setMe(null);
    setContacts([]);
    setMessages([]);
    setCalls([]);
    setActivePeerCanon(null);
  };

  const handleAddContact = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddContactError('');
    try {
      const res = await fetch('/api/contacts', {
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        credentials: 'include',
        body: JSON.stringify({
          name: newContactName.trim(),
          phone: newContactPhone.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAddContactError(data.error || 'Could not save contact.');
        return;
      }
      const contact = data.contact as ContactRecord;
      setContacts((prev) => {
        const filtered = prev.filter((c) => c.contactCanonical !== contact.contactCanonical);
        return [contact, ...filtered];
      });
      setShowAddContact(false);
      setNewContactName('');
      setNewContactPhone('');
      setTab('chats');
      setActivePeerCanon(contact.contactCanonical);
    } catch {
      setAddContactError('Failed to save contact.');
    }
  };

  const handleQuickSaveContact = async (phone: string, name: string) => {
    const res = await fetch('/api/contacts', {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      credentials: 'include',
      body: JSON.stringify({ phone, name }),
    });
    if (res.ok) {
      const data = await res.json();
      const contact = data.contact as ContactRecord;
      setContacts((prev) => [
        contact,
        ...prev.filter((c) => c.contactCanonical !== contact.contactCanonical),
      ]);
      showToast(`${contact.contactName} saved to contacts.`);
    }
  };

  const startCall = async (
    peerCanon: string,
    peerPhone: string,
    peerName: string,
    kind: CallKind,
    peerColor?: string,
    peerAvatar?: string
  ) => {
    if (activeCallRef.current) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: kind === 'video',
      });
      localStreamRef.current = stream;
      setLocalStream(stream);

      const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
      pcRef.current = pc;
      const callId = crypto.randomUUID();

      stream.getTracks().forEach((track) => pc.addTrack(track, stream));

      const remote = new MediaStream();
      setRemoteStream(remote);
      pc.ontrack = (ev) => {
        ev.streams[0]?.getTracks().forEach((t) => remote.addTrack(t));
      };
      pc.onicecandidate = (ev) => {
        if (ev.candidate) {
          sendWs({
            type: 'call:ice',
            callId,
            toCanonical: peerCanon,
            candidate: ev.candidate.toJSON(),
          });
        }
      };

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);

      setActiveCall({
        callId,
        peerCanonical: peerCanon,
        peerPhone,
        peerName,
        peerColor,
        peerAvatar,
        kind,
        direction: 'outgoing',
        state: 'ringing',
        startedAt: Date.now(),
        elapsedSec: 0,
        muted: false,
        cameraOff: false,
      });
      toneRef.current.startRing('outgoing');

      sendWs({
        type: 'call:offer',
        callId,
        toCanonical: peerCanon,
        toPhone: peerPhone,
        toName: peerName,
        kind,
        sdp: offer,
      });
    } catch {
      cleanupCallMedia();
      showToast('Please allow microphone/camera permission to make a call.');
    }
  };

  const acceptIncomingCall = async () => {
    const offerInfo = pendingOfferRef.current;
    const curr = activeCallRef.current;
    if (!offerInfo || !curr) return;
    toneRef.current.stop();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: offerInfo.kind === 'video',
      });
      localStreamRef.current = stream;
      setLocalStream(stream);

      const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
      pcRef.current = pc;
      stream.getTracks().forEach((t) => pc.addTrack(t, stream));

      const remote = new MediaStream();
      setRemoteStream(remote);
      pc.ontrack = (ev) => {
        ev.streams[0]?.getTracks().forEach((t) => remote.addTrack(t));
      };
      pc.onicecandidate = (ev) => {
        if (ev.candidate) {
          sendWs({
            type: 'call:ice',
            callId: offerInfo.callId,
            toCanonical: offerInfo.fromCanonical,
            candidate: ev.candidate.toJSON(),
          });
        }
      };

      await pc.setRemoteDescription(new RTCSessionDescription(offerInfo.sdp));
      for (const cand of pendingIceRef.current) {
        await pc.addIceCandidate(new RTCIceCandidate(cand));
      }
      pendingIceRef.current = [];

      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);

      setActiveCall((prev) => (prev ? { ...prev, state: 'connected' } : null));
      startCallTimer();

      sendWs({
        type: 'call:answer',
        callId: offerInfo.callId,
        toCanonical: offerInfo.fromCanonical,
        sdp: answer,
      });
    } catch {
      sendWs({
        type: 'call:decline',
        callId: offerInfo.callId,
        toCanonical: offerInfo.fromCanonical,
      });
      cleanupCallMedia();
      showToast('Microphone/camera access is required to answer.');
    }
  };

  const declineIncomingCall = () => {
    const curr = activeCallRef.current;
    if (!curr) return;
    sendWs({
      type: 'call:decline',
      callId: curr.callId,
      toCanonical: curr.peerCanonical,
    });
    cleanupCallMedia();
  };

  const hangupActiveCall = () => {
    const curr = activeCallRef.current;
    if (!curr) return;
    sendWs({
      type: 'call:hangup',
      callId: curr.callId,
      toCanonical: curr.peerCanonical,
    });
    cleanupCallMedia();
  };

  const toggleMute = () => {
    const nextMuted = !(activeCallRef.current?.muted ?? false);
    if (localStreamRef.current) {
      localStreamRef.current.getAudioTracks().forEach((t) => {
        t.enabled = !nextMuted;
      });
    }
    setActiveCall((prev) => (prev ? { ...prev, muted: nextMuted } : null));
  };

  const toggleCamera = () => {
    const nextOff = !(activeCallRef.current?.cameraOff ?? false);
    if (localStreamRef.current) {
      localStreamRef.current.getVideoTracks().forEach((t) => {
        t.enabled = !nextOff;
      });
    }
    setActiveCall((prev) => (prev ? { ...prev, cameraOff: nextOff } : null));
  };

  const updateProfile = async (patch: Record<string, unknown>) => {
    const res = await fetch('/api/profile', {
      method: 'PATCH',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      credentials: 'include',
      body: JSON.stringify(patch),
    });
    if (res.ok) {
      const data = await res.json();
      setMe(data.user);
    }
  };

  // Build unified conversation list (saved contacts + extra message peers)
  const conversations = useMemo(() => {
    if (!me) return [];
    const map = new Map<
      string,
      {
        canonical: string;
        name: string;
        phone: string;
        profile: UserProfile | null;
        isSaved: boolean;
        lastMessage?: ChatMessage;
        unread: number;
      }
    >();

    for (const c of contacts) {
      map.set(c.contactCanonical, {
        canonical: c.contactCanonical,
        name: c.contactName,
        phone: c.contactPhone,
        profile: c.peerProfile || null,
        isSaved: true,
        unread: 0,
      });
    }

    for (const p of extraPeers) {
      if (!map.has(p.canonicalPhone)) {
        map.set(p.canonicalPhone, {
          canonical: p.canonicalPhone,
          name: p.name,
          phone: p.phone,
          profile: p,
          isSaved: false,
          unread: 0,
        });
      }
    }

    for (const m of messages) {
      const peerCanon = m.fromCanonical === me.canonicalPhone ? m.toCanonical : m.fromCanonical;
      const peerPhone = m.fromCanonical === me.canonicalPhone ? m.toPhone : m.fromPhone;
      let entry = map.get(peerCanon);
      if (!entry) {
        entry = {
          canonical: peerCanon,
          name: peerPhone,
          phone: peerPhone,
          profile: null,
          isSaved: false,
          unread: 0,
        };
        map.set(peerCanon, entry);
      }
      if (!entry.lastMessage || m.createdAt > entry.lastMessage.createdAt) {
        entry.lastMessage = m;
      }
      if (m.fromCanonical === peerCanon && m.toCanonical === me.canonicalPhone && m.status !== 'read') {
        entry.unread += 1;
      }
    }

    const q = searchQuery.trim().toLowerCase();
    return Array.from(map.values())
      .filter((item) => {
        if (!q) return true;
        return (
          item.name.toLowerCase().includes(q) ||
          item.phone.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const ta = a.lastMessage?.createdAt ?? 0;
        const tb = b.lastMessage?.createdAt ?? 0;
        return tb - ta;
      });
  }, [contacts, extraPeers, me, messages, searchQuery]);

  const activePeer = useMemo(
    () => conversations.find((c) => c.canonical === activePeerCanon) || null,
    [conversations, activePeerCanon]
  );

  const activeMessages = useMemo(() => {
    if (!me || !activePeerCanon) return [];
    return messages
      .filter(
        (m) =>
          (m.fromCanonical === me.canonicalPhone && m.toCanonical === activePeerCanon) ||
          (m.fromCanonical === activePeerCanon && m.toCanonical === me.canonicalPhone)
      )
      .sort((a, b) => a.createdAt - b.createdAt);
  }, [activePeerCanon, me, messages]);

  if (!authChecked) {
    return (
      <div className="min-h-dvh bg-[#0b141a] text-slate-300 flex items-center justify-center text-sm">
        Loading MT Near Chat...
      </div>
    );
  }

  if (!me) {
    return <AuthScreen onAuthenticated={handleAuthenticated} />;
  }

  const navItems: { id: NavTab; label: string; icon: React.ReactNode }[] = [
    { id: 'chats', label: 'Chats', icon: <MessageSquare className="w-5 h-5" /> },
    { id: 'status', label: 'Status', icon: <CircleDashed className="w-5 h-5" /> },
    { id: 'nearby', label: 'Nearby', icon: <Bluetooth className="w-5 h-5" /> },
    { id: 'calls', label: 'Calls', icon: <Phone className="w-5 h-5" /> },
    { id: 'profile', label: 'Profile', icon: <User className="w-5 h-5" /> },
    { id: 'settings', label: 'Settings', icon: <Settings className="w-5 h-5" /> },
  ];

  const showMobileThread = tab === 'chats' && Boolean(activePeer);

  return (
    <div className="h-dvh w-full bg-slate-100 dark:bg-[#0b141a] text-slate-900 dark:text-slate-100 flex flex-col lg:flex-row overflow-hidden">
      {/* Desktop Left Navigation Rail */}
      <aside className="hidden lg:flex w-[72px] bg-white dark:bg-[#202c33] border-r border-slate-200 dark:border-slate-800 flex-col items-center justify-between py-4 shrink-0">
        <div className="flex flex-col items-center gap-2 w-full px-2">
          <div className="w-11 h-11 rounded-2xl overflow-hidden shadow-md mb-3">
            <img
              src={APP_ICON_URL}
              alt="MT Near Chat"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>

          {navItems.slice(0, 4).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`w-full py-2.5 rounded-2xl flex flex-col items-center gap-1 text-[11px] font-medium transition-colors cursor-pointer ${
                tab === item.id
                  ? 'bg-emerald-600/15 text-emerald-600 dark:text-emerald-400'
                  : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/5'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}
        </div>

        <div className="flex flex-col items-center gap-2 w-full px-2">
          {navItems.slice(4).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`w-full py-2.5 rounded-2xl flex flex-col items-center gap-1 text-[11px] font-medium transition-colors cursor-pointer ${
                tab === item.id
                  ? 'bg-emerald-600/15 text-emerald-600 dark:text-emerald-400'
                  : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/5'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex min-w-0 min-h-0">
        {tab === 'chats' ? (
          <>
            {/* Chats / Contacts List Column */}
            <section
              className={`${
                showMobileThread ? 'hidden lg:flex' : 'flex'
              } w-full lg:w-[370px] xl:w-[400px] bg-white dark:bg-[#111b21] border-r border-slate-200 dark:border-slate-800 flex-col shrink-0 pb-16 lg:pb-0`}
            >
              <header className="h-16 px-4 bg-white dark:bg-[#202c33] border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  <img
                    src={APP_ICON_URL}
                    alt="MT Near Chat"
                    referrerPolicy="no-referrer"
                    className="w-9 h-9 rounded-xl object-cover lg:hidden"
                  />
                  <div className="min-w-0">
                    <h1 className="text-base font-bold text-slate-900 dark:text-white truncate">
                      MT Near Chat
                    </h1>
                    <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 truncate">
                      {me.name} · {me.phone}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setShowAddContact(true)}
                  className="h-10 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>Add Contact</span>
                </button>
              </header>

              <div className="p-3 border-b border-slate-200 dark:border-slate-800/80">
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search name or phone number..."
                    className="w-full h-10 pl-10 pr-4 rounded-xl bg-slate-100 dark:bg-[#202c33] text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              </div>

              <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/60">
                {conversations.length === 0 ? (
                  <div className="p-8 text-center space-y-3">
                    <p className="text-sm text-slate-600 dark:text-slate-400">
                      No contacts or chats yet.
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-500">
                      Save your friend&apos;s phone number and ask them to save yours ({me.phone}), or pair in the Nearby tab.
                    </p>
                    <button
                      type="button"
                      onClick={() => setShowAddContact(true)}
                      className="h-10 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <UserPlus className="w-4 h-4" />
                      Save First Number
                    </button>
                  </div>
                ) : (
                  conversations.map((item) => {
                    const isSelected = activePeerCanon === item.canonical;
                    const last = item.lastMessage;
                    const preview = typingMap[item.canonical]
                      ? 'typing...'
                      : last
                      ? last.type === 'image'
                        ? 'Photo'
                        : last.type === 'audio'
                        ? 'Voice message'
                        : last.text || ''
                      : item.phone;

                    return (
                      <button
                        key={item.canonical}
                        type="button"
                        onClick={() => setActivePeerCanon(item.canonical)}
                        className={`w-full px-4 py-3.5 flex items-center gap-3 text-left transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-emerald-500/10 dark:bg-[#2a3942]'
                            : 'hover:bg-slate-50 dark:hover:bg-[#202c33]/70'
                        }`}
                      >
                        <Avatar
                          name={item.name}
                          color={item.profile?.avatarColor}
                          image={item.profile?.avatarImage}
                          online={Boolean(item.profile?.online)}
                          size="md"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                              {item.name}
                            </p>
                            {last && (
                              <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                                {formatShortDate(last.createdAt)}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center justify-between gap-2 mt-0.5">
                            <p
                              className={`text-xs truncate ${
                                typingMap[item.canonical]
                                  ? 'text-emerald-500 font-medium'
                                  : 'text-slate-500 dark:text-slate-400'
                              }`}
                            >
                              {preview}
                            </p>
                            {item.unread > 0 && (
                              <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-emerald-600 text-white text-[11px] font-semibold tabular-nums flex items-center justify-center shrink-0">
                                {item.unread}
                              </span>
                            )}
                          </div>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </section>

            {/* Active Chat Thread */}
            <main
              className={`${
                showMobileThread ? 'flex' : 'hidden lg:flex'
              } flex-1 flex-col min-w-0 h-full`}
            >
              {activePeer ? (
                <ChatThread
                  me={me}
                  peerCanonical={activePeer.canonical}
                  peerName={activePeer.name}
                  peerPhone={activePeer.phone}
                  peerProfile={activePeer.profile}
                  isSavedContact={activePeer.isSaved}
                  messages={activeMessages}
                  peerTyping={Boolean(typingMap[activePeer.canonical])}
                  onBack={() => setActivePeerCanon(null)}
                  onSendMessage={(payload) => {
                    sendWs({
                      type: 'message:send',
                      id: crypto.randomUUID(),
                      toCanonical: activePeer.canonical,
                      toPhone: activePeer.phone,
                      msgType: payload.msgType,
                      text: payload.text,
                      mediaData: payload.mediaData,
                      durationSec: payload.durationSec,
                      transport: payload.transport || 'internet',
                    });
                  }}
                  onTyping={(active) => {
                    sendWs({
                      type: 'typing',
                      toCanonical: activePeer.canonical,
                      active,
                    });
                  }}
                  onStartCall={(kind) =>
                    startCall(
                      activePeer.canonical,
                      activePeer.phone,
                      activePeer.name,
                      kind,
                      activePeer.profile?.avatarColor,
                      activePeer.profile?.avatarImage
                    )
                  }
                  onClearChat={async () => {
                    await fetch(`/api/messages/${activePeer.canonical}`, {
                      method: 'DELETE',
                      headers: authHeaders(),
                      credentials: 'include',
                    });
                    setMessages((prev) =>
                      prev.filter(
                        (m) =>
                          !(
                            (m.fromCanonical === me.canonicalPhone &&
                              m.toCanonical === activePeer.canonical) ||
                            (m.fromCanonical === activePeer.canonical &&
                              m.toCanonical === me.canonicalPhone)
                          )
                      )
                    );
                    showToast('Chat history cleared.');
                  }}
                  onSaveContact={() => handleQuickSaveContact(activePeer.phone, activePeer.name)}
                />
              ) : (
                <div className="h-full flex flex-col items-center justify-center p-8 text-center bg-slate-50 dark:bg-[#0b141a]">
                  <div className="w-24 h-24 rounded-3xl overflow-hidden shadow-xl mb-5">
                    <img
                      src={APP_ICON_URL}
                      alt="MT Near Chat"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <h2 className="text-2xl font-bold text-slate-900 dark:text-white">
                    MT Near Chat
                  </h2>
                  <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 max-w-md">
                    Select a saved contact to start messaging, sending voice notes and photos, or making live voice and video calls.
                  </p>
                  <p className="mt-3 text-xs font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                    Your Number: {me.phone} · Nearby Code: {me.nearbyCode}
                  </p>
                </div>
              )}
            </main>
          </>
        ) : (
          <main className="flex-1 min-w-0 h-full pb-16 lg:pb-0">
            {tab === 'status' && (
              <StatusView
                me={me}
                statuses={statuses}
                onCreateStatus={async (payload) => {
                  const res = await fetch('/api/statuses', {
                    method: 'POST',
                    headers: authHeaders({ 'Content-Type': 'application/json' }),
                    credentials: 'include',
                    body: JSON.stringify(payload),
                  });
                  if (res.ok) {
                    const data = await res.json();
                    setStatuses((prev) => [
                      data.story,
                      ...prev.filter((s) => s.id !== data.story.id),
                    ]);
                  }
                }}
                onViewStatus={(id) => {
                  fetch(`/api/statuses/${id}/view`, {
                    method: 'POST',
                    headers: authHeaders(),
                    credentials: 'include',
                  }).catch(() => {});
                  setStatuses((prev) =>
                    prev.map((s) =>
                      s.id === id && !s.viewers.includes(me.canonicalPhone)
                        ? { ...s, viewers: [...s.viewers, me.canonicalPhone] }
                        : s
                    )
                  );
                }}
                onDeleteStatus={async (id) => {
                  await fetch(`/api/statuses/${id}`, {
                    method: 'DELETE',
                    headers: authHeaders(),
                    credentials: 'include',
                  });
                  setStatuses((prev) => prev.filter((s) => s.id !== id));
                }}
              />
            )}

            {tab === 'nearby' && (
              <NearbyView
                me={me}
                nearbyPeers={nearbyPeers}
                onConnectByCode={async (code) => {
                  const res = await fetch('/api/nearby/connect-code', {
                    method: 'POST',
                    headers: authHeaders({ 'Content-Type': 'application/json' }),
                    credentials: 'include',
                    body: JSON.stringify({ code }),
                  });
                  const data = await res.json();
                  if (!res.ok) {
                    throw new Error(data.error || 'Could not pair.');
                  }
                  const contact = data.contact as ContactRecord;
                  setContacts((prev) => [
                    contact,
                    ...prev.filter((c) => c.contactCanonical !== contact.contactCanonical),
                  ]);
                  setTab('chats');
                  setActivePeerCanon(contact.contactCanonical);
                }}
                onToggleDiscoverable={async (val) => {
                  await updateProfile({ nearbyDiscoverable: val });
                  sendWs({ type: 'nearby:announce', discoverable: val });
                }}
                onSaveBluetoothName={async (deviceName) => {
                  await updateProfile({ bluetoothDeviceName: deviceName });
                  sendWs({
                    type: 'nearby:announce',
                    discoverable: me.nearbyDiscoverable,
                    bluetoothDeviceName: deviceName,
                  });
                }}
                onOpenChatWithPeer={async (peer) => {
                  await handleQuickSaveContact(peer.phone, peer.name);
                  setTab('chats');
                  setActivePeerCanon(peer.canonicalPhone);
                }}
                onStartCallWithPeer={async (peer, kind) => {
                  await handleQuickSaveContact(peer.phone, peer.name);
                  startCall(
                    peer.canonicalPhone,
                    peer.phone,
                    peer.name,
                    kind,
                    peer.avatarColor,
                    peer.avatarImage
                  );
                }}
              />
            )}

            {tab === 'calls' && (
              <CallsView
                me={me}
                calls={calls}
                onRedial={(canon, phone, name, kind) =>
                  startCall(canon, phone, name, kind)
                }
                onClearCalls={async () => {
                  await fetch('/api/calls', {
                    method: 'DELETE',
                    headers: authHeaders(),
                    credentials: 'include',
                  });
                  setCalls([]);
                  showToast('Call history cleared.');
                }}
              />
            )}

            {tab === 'profile' && (
              <ProfileView
                me={me}
                onUpdateProfile={updateProfile}
                onLogout={handleLogout}
              />
            )}

            {tab === 'settings' && (
              <SettingsView
                me={me}
                theme={theme}
                contactsCount={contacts.length}
                messagesCount={messages.length}
                callsCount={calls.length}
                onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
                onToggleDiscoverable={async (val) => {
                  await updateProfile({ nearbyDiscoverable: val });
                  sendWs({ type: 'nearby:announce', discoverable: val });
                }}
              />
            )}
          </main>
        )}
      </div>

      {/* Mobile Bottom Tab Bar (hidden when inside active chat thread so composer has full thumb zone) */}
      {!showMobileThread && (
        <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-30 h-16 bg-white/95 dark:bg-[#202c33]/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 grid grid-cols-6 items-center px-1">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium cursor-pointer ${
                tab === item.id
                  ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}
        </nav>
      )}

      {/* Add Contact Modal */}
      {showAddContact && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <form
            onSubmit={handleAddContact}
            className="w-full max-w-sm bg-white dark:bg-[#111b21] border border-slate-200 dark:border-slate-800 rounded-3xl p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Save New Contact
              </h3>
              <button
                type="button"
                onClick={() => setShowAddContact(false)}
                className="w-9 h-9 rounded-full hover:bg-slate-100 dark:hover:bg-white/10 flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                Contact Name
              </label>
              <input
                type="text"
                value={newContactName}
                onChange={(e) => setNewContactName(e.target.value)}
                placeholder="e.g. Ali"
                required
                className="w-full h-11 px-4 rounded-xl bg-slate-100 dark:bg-[#202c33] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                Phone Number
              </label>
              <input
                type="tel"
                value={newContactPhone}
                onChange={(e) => setNewContactPhone(e.target.value)}
                placeholder="+92 300 1234567"
                required
                className="w-full h-11 px-4 rounded-xl bg-slate-100 dark:bg-[#202c33] text-sm font-mono tabular-nums text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            {addContactError && (
              <p className="text-xs text-rose-500">{addContactError}</p>
            )}

            <button
              type="submit"
              className="w-full h-11 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold cursor-pointer"
            >
              Save Number & Open Chat
            </button>
          </form>
        </div>
      )}

      {/* Active Voice/Video Call Overlay */}
      {activeCall && (
        <CallOverlay
          call={activeCall}
          localStream={localStream}
          remoteStream={remoteStream}
          onAccept={acceptIncomingCall}
          onDecline={declineIncomingCall}
          onHangup={hangupActiveCall}
          onToggleMute={toggleMute}
          onToggleCamera={toggleCamera}
        />
      )}

      {/* Offline Indicator */}
      {!isOnlineNet && (
        <div className="fixed top-3 left-1/2 -translate-x-1/2 z-50 rounded-xl bg-amber-600 text-white px-4 py-2 text-xs font-medium shadow-lg">
          Offline — Cached chats remain visible
        </div>
      )}

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-20 lg:bottom-6 left-1/2 -translate-x-1/2 z-50 rounded-xl bg-slate-900 dark:bg-[#233138] text-white px-4 py-2.5 text-xs font-medium shadow-xl border border-white/10">
          {toast}
        </div>
      )}
    </div>
  );
}
