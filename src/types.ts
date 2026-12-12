export type AppMode = 'chat' | 'designer' | 'mdcat' | 'coding';

export interface AttachmentItem {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  /** Base64 data without data: prefix (for images/PDF/docx) or raw UTF-8 text for code/txt */
  data: string;
  isText: boolean;
  previewUrl?: string;
}

export interface SearchSource {
  title: string;
  uri: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: number;
  attachments?: AttachmentItem[];
  sources?: SearchSource[];
  error?: boolean;
}

export interface Conversation {
  id: string;
  title: string;
  mode: AppMode;
  messages: ChatMessage[];
  createdAt: number;
  updatedAt: number;
}

export interface UserPreferences {
  theme: 'dark' | 'light';
  language: 'auto' | 'en' | 'ur' | 'roman-ur';
  responseStyle: 'balanced' | 'concise' | 'detailed';
  voiceEnabled: boolean;
  webSearchDefault: boolean;
}

export interface UserAccount {
  id: string;
  name: string;
  email: string;
  avatarColor: string;
  avatarImage?: string;
  preferences: UserPreferences;
  questionsAsked: number;
  createdAt: number;
}

export interface GraphicDesignSpec {
  id: string;
  title: string;
  category: string;
  dimensions: string;
  width: number;
  height: number;
  svgMarkup: string;
  palette: string[];
  notes: string;
  createdAt: number;
}

export interface MdcatQuestion {
  id: string;
  subject: string;
  topic: string;
  difficulty: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface MdcatAttempt {
  id: string;
  subject: string;
  topic: string;
  total: number;
  correct: number;
  weakTopics: string[];
  createdAt: number;
}
