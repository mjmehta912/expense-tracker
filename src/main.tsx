import { createRoot } from 'react-dom/client';
import '@fontsource-variable/archivo/wdth.css';
import './style.css';
import { StoreProvider } from './lib/store';
import { App } from './App';
import { Guard } from './lock';
const t = localStorage.getItem('theme'); if (t) document.documentElement.dataset.theme = t;
createRoot(document.getElementById('root')!).render(<StoreProvider><Guard><App /></Guard></StoreProvider>);
if (import.meta.env.PROD && 'serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js');
