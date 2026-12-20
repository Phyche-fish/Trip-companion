import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './ui/styles.css';
import { App } from './ui/App';
import { isApple, watchInstall } from './ui/Invite';

watchInstall();
if (!isApple && import.meta.env.PROD && import.meta.env.MODE !== 'single') document.head.append(Object.assign(document.createElement('link'), { rel: 'manifest', href: './manifest.webmanifest' }));
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
