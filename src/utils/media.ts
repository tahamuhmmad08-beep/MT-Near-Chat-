import type { AttachmentItem, SearchSource } from '../types';

export const TA_LOGO_URL = '/src/assets/images/ta_pro_ai_logo_1797053559480.jpg';

export function getGuestId(): string {
  try {
    let id = localStorage.getItem('ta_pro_guest_id');
    if (!id) {
      id = crypto.randomUUID();
      localStorage.setItem('ta_pro_guest_id', id);
    }
    return id;
  } catch {
    return 'guest-session';
  }
}

export async function compressImageToBase64(
  file: File,
  maxDim = 1280,
  quality = 0.82
): Promise<{ base64: string; mimeType: string; previewUrl: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Unsupported image format.'));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return reject(new Error('Canvas unavailable.'));
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        const base64 = dataUrl.split(',')[1] || '';
        resolve({ base64, mimeType: 'image/jpeg', previewUrl: dataUrl });
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

const TEXT_EXTENSIONS = new Set([
  'txt',
  'md',
  'csv',
  'json',
  'js',
  'jsx',
  'ts',
  'tsx',
  'py',
  'html',
  'htm',
  'css',
  'xml',
  'sql',
  'java',
  'cpp',
  'c',
]);

export async function readAttachmentFile(file: File): Promise<AttachmentItem> {
  const ext = file.name.split('.').pop()?.toLowerCase() || '';

  if (file.type.startsWith('image/')) {
    const compressed = await compressImageToBase64(file, 1200, 0.8);
    return {
      id: crypto.randomUUID(),
      name: file.name,
      mimeType: compressed.mimeType,
      size: file.size,
      data: compressed.base64,
      isText: false,
      previewUrl: compressed.previewUrl,
    };
  }

  if (file.type.startsWith('text/') || TEXT_EXTENSIONS.has(ext)) {
    const text = await file.text();
    return {
      id: crypto.randomUUID(),
      name: file.name,
      mimeType: file.type || 'text/plain',
      size: file.size,
      data: text.slice(0, 60000),
      isText: true,
    };
  }

  // PDF or DOCX as base64
  const base64 = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read document.'));
    reader.onload = () => {
      const res = String(reader.result);
      resolve(res.split(',')[1] || '');
    };
    reader.readAsDataURL(file);
  });

  const mimeType =
    file.type ||
    (ext === 'pdf'
      ? 'application/pdf'
      : ext === 'docx'
      ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      : 'application/octet-stream');

  return {
    id: crypto.randomUUID(),
    name: file.name,
    mimeType,
    size: file.size,
    data: base64,
    isText: false,
  };
}

export function speakText(text: string): boolean {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return false;
  window.speechSynthesis.cancel();
  const clean = text.replace(/```[\s\S]*?```/g, ' Code block omitted. ').replace(/[*#`>_]/g, '');
  const utter = new SpeechSynthesisUtterance(clean.slice(0, 3500));
  const hasUrdu = /[\u0600-\u06FF]/.test(clean);
  utter.lang = hasUrdu ? 'ur-PK' : 'en-US';
  utter.rate = 1.0;
  window.speechSynthesis.speak(utter);
  return true;
}

export function stopSpeaking(): void {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

export interface StreamChatParams {
  token: string | null;
  history: Array<{ role: string; content: string }>;
  message: string;
  attachments: AttachmentItem[];
  mode: string;
  useSearch: boolean;
  language: string;
  responseStyle: string;
  signal: AbortSignal;
  onDelta: (chunk: string) => void;
  onDone: (sources: SearchSource[]) => void;
}

/**
 * Streams SSE response from Gemini proxy, with automatic fallback to standard JSON
 * endpoint for slow or unstable mobile networks.
 */
export async function streamOrFetchChat(params: StreamChatParams): Promise<void> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Guest-Id': getGuestId(),
  };
  if (params.token) {
    headers.Authorization = `Bearer ${params.token}`;
  }

  const body = JSON.stringify({
    history: params.history,
    message: params.message,
    attachments: params.attachments.map((a) => ({
      name: a.name,
      mimeType: a.mimeType,
      data: a.data,
      isText: a.isText,
    })),
    mode: params.mode,
    useSearch: params.useSearch,
    language: params.language,
    responseStyle: params.responseStyle,
  });

  let receivedAnyDelta = false;
  try {
    const res = await fetch('/api/ai/chat/stream', {
      method: 'POST',
      headers,
      credentials: 'include',
      body,
      signal: params.signal,
    });

    if (!res.ok) {
      const errJson = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(errJson.error || `Request failed (${res.status})`);
    }

    const reader = res.body?.getReader();
    if (!reader) throw new Error('Stream unavailable');

    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';
      for (const line of lines) {
        if (!line.startsWith('data: ')) continue;
        const payload = JSON.parse(line.slice(6)) as {
          type: string;
          text?: string;
          sources?: SearchSource[];
          error?: string;
        };
        if (payload.type === 'delta' && payload.text) {
          receivedAnyDelta = true;
          params.onDelta(payload.text);
        } else if (payload.type === 'error') {
          throw new Error(payload.error || 'AI stream error');
        } else if (payload.type === 'done') {
          params.onDone(payload.sources || []);
          return;
        }
      }
    }
    params.onDone([]);
  } catch (err) {
    if (params.signal.aborted) throw err;
    if (receivedAnyDelta) throw err;

    // Fallback to single JSON request if SSE stream fails on slow mobile proxy
    const fallbackRes = await fetch('/api/ai/chat', {
      method: 'POST',
      headers,
      credentials: 'include',
      body,
      signal: params.signal,
    });
    const data = (await fallbackRes.json().catch(() => ({}))) as {
      text?: string;
      sources?: SearchSource[];
      error?: string;
    };
    if (!fallbackRes.ok) {
      throw new Error(data.error || 'Could not reach TA Pro AI.');
    }
    if (data.text) {
      params.onDelta(data.text);
    }
    params.onDone(data.sources || []);
  }
}
