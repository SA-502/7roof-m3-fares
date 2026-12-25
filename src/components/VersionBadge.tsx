import { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';

/** The commit this page was built from; injected by vite.config.ts. */
declare const __APP_VERSION__: { id: string; date: string };

const CHECK_EVERY_MS = 5 * 60 * 1000;

function formatDate(iso: string): string {
  const d = new Date(iso);
  const two = (n: number) => String(n).padStart(2, '0');
  return `${two(d.getDate())}/${two(d.getMonth() + 1)}/${d.getFullYear()} ${two(d.getHours())}:${two(d.getMinutes())}`;
}

/** The version the server is serving now, or null if it can't be read (offline, dev server). */
async function fetchLiveId(): Promise<string | null> {
  try {
    const res = await fetch('/version.json', { cache: 'no-store' });
    const live = (await res.json()) as { id?: unknown };
    return typeof live.id === 'string' ? live.id : null;
  } catch {
    return null;
  }
}

/** Small last-update stamp in the corner; offers a refresh when the server has a newer version. */
export function VersionBadge() {
  const [outdated, setOutdated] = useState(false);

  useEffect(() => {
    let active = true;
    const check = async () => {
      if (document.visibilityState !== 'visible') return;
      const live = await fetchLiveId();
      if (active && live) setOutdated(live !== __APP_VERSION__.id);
    };
    check();
    const timer = window.setInterval(check, CHECK_EVERY_MS);
    document.addEventListener('visibilitychange', check);
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
    };
  }, []);

  return (
    <>
      <div
        id="app-version"
        className="fixed bottom-px right-2 z-50 pointer-events-none select-none rounded-sm bg-[#070d19]/85 px-1 text-[10px] leading-none text-slate-400 tabular-nums"
      >
        آخر تحديث <bdi dir="ltr">{formatDate(__APP_VERSION__.date)}</bdi> ·{' '}
        <bdi dir="ltr">{__APP_VERSION__.id}</bdi>
      </div>
      {outdated && (
        <div className="fixed top-24 inset-x-0 z-[70] flex justify-center px-4 pointer-events-none">
          <button
            id="app-update-btn"
            type="button"
            onClick={() => window.location.reload()}
            className="pointer-events-auto min-h-11 rounded-xl bg-sky-600 hover:bg-sky-500 px-4 font-display font-black text-sm text-white shadow-2xl inline-flex items-center gap-2 cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
            <span>فيه تحديث جديد، اضغط هنا</span>
          </button>
        </div>
      )}
    </>
  );
}
