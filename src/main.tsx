import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

try {
  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    registerSW({ immediate: true });
  }
} catch {
  // Ignore service worker registration errors in restricted mobile browsers or iframes
}

createRoot(document.getElementById('root')!).render(<App />);
