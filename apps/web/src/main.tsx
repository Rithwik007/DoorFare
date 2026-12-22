import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import './styles.css';

// Offline app shell for the built app only (public/sw.js); the dev server is left alone.
if (import.meta.env.PROD && 'serviceWorker' in navigator) void navigator.serviceWorker.register('./sw.js').catch(() => undefined);

const root = document.getElementById('root');
if (root) createRoot(root).render(<StrictMode><App/></StrictMode>);
