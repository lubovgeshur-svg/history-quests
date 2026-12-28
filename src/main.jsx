import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import './index.css';

const CHUNK_RELOAD_KEY = 'clio_chunk_reload_ts';
const CHUNK_RELOAD_COOLDOWN_MS = 30000;

function trySafeChunkReload() {
  try {
    const now = Date.now();
    const last = Number(window.sessionStorage.getItem(CHUNK_RELOAD_KEY) || '0');
    if (now - last < CHUNK_RELOAD_COOLDOWN_MS) return;
    window.sessionStorage.setItem(CHUNK_RELOAD_KEY, String(now));
    window.location.reload();
  } catch {
    // Не зациклюємо перезавантаження, якщо sessionStorage заблокований
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('vite:preloadError', (event) => {
    try {
      event?.preventDefault?.();
    } catch {
      // Ігноруємо
    }
    trySafeChunkReload();
  });

  window.addEventListener('error', (event) => {
    const msg = String(event?.message || event?.error?.message || '');
    const isChunkError =
      /ChunkLoadError|Loading chunk|Failed to fetch dynamically imported module|Importing a module script failed/i.test(
        msg
      );
    if (isChunkError) {
      trySafeChunkReload();
    }
  });
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
