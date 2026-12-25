import { lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { VersionBadge } from './components/VersionBadge';
import './index.css';

// Online rooms live at /r/CODE (QR codes and shared links point there).
// Loaded on demand so local play doesn't download the networking code.
const OnlineRoom = lazy(() => import('./online/OnlineRoom'));

const roomMatch = window.location.pathname.match(/^\/r\/([A-Za-z0-9]{6})\/?$/);
const root = createRoot(document.getElementById('root')!);

if (roomMatch) {
  const display = new URLSearchParams(window.location.search).has('display');
  root.render(
    <>
      <Suspense fallback={<div className="min-h-screen bg-[#0B1221]" />}>
        <OnlineRoom code={roomMatch[1].toUpperCase()} display={display} />
      </Suspense>
      <VersionBadge />
    </>,
  );
} else {
  root.render(
    <>
      <App />
      <VersionBadge />
    </>,
  );
}
