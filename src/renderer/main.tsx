import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App';
import './index.css';

async function boot() {
  // Viewing the renderer in a plain browser during development: stand in for the Electron bridge
  if (import.meta.env.DEV && !window.electronAPI) await import('./dev-preview');

  const rootEl = document.getElementById('root');
  if (rootEl) {
    ReactDOM.createRoot(rootEl).render(
      <React.StrictMode>
        <App />
      </React.StrictMode>
    );
  }
}

void boot();
