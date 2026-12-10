export type MessageType = 'text' | 'image' | 'audio';
export type MessageStatus = 'sent' | 'delivered' | 'read';
export type TransportMode = 'internet' | 'nearby' | 'bluetooth';

export interface UserProfile {
  id: string;
  phone: string;
  canonicalPhone: string;
  name: string;
  about: string;
  avatarColor: string;
  avatarImage?: string;
  nearbyCode: string;
  bluetoothDeviceName?: string;
  nearbyDiscoverable: boolean;
  hasPin: boolean;
  createdAt: number;
  lastSeen: number;
  online?: boolean;
}

export interface ContactRecord {
  id: string;
  ownerCanonical: string;
  contactPhone: string;
  contactCanonical: string;
  contactName: string;
  savedAt: number;
  isRegistered?: boolean;
  peerProfile?: UserProfile | null;
}

export interface ChatMessage {
  id: string;
  fromCanonical: string;
  fromPhone: string;
  toCanonical: string;
  toPhone: string;
  type: MessageType;
  text?: string;
  mediaData?: string;
  durationSec?: number;
  createdAt: number;
  status: MessageStatus;
  transport: TransportMode;
}

export type CallKind = 'voice' | 'video';
export type CallOutcome = 'ringing' | 'answered' | 'missed' | 'declined' | 'ended';

export interface CallRecord {
  id: string;
  callerCanonical: string;
  callerPhone: string;
  callerName: string;
  calleeCanonical: string;
  calleePhone: string;
  calleeName: string;
  kind: CallKind;
  status: CallOutcome;
  startedAt: number;
  answeredAt?: number;
  endedAt?: number;
  durationSec: number;
  transport: 'webrtc' | 'nearby';
}

export interface StatusStory {
  id: string;
  authorCanonical: string;
  authorPhone: string;
  authorName: string;
  authorColor: string;
  authorAvatar?: string;
  type: 'text' | 'image';
  text?: string;
  mediaData?: string;
  bgColor: string;
  createdAt: number;
  expiresAt: number;
  viewers: string[];
}
