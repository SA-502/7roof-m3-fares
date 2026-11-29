import { useState, type FormEvent } from 'react';
import { Globe, LogIn, Plus, X } from 'lucide-react';
import { normalizeRoomCode, ROOM_CODE_PATTERN } from './protocol';

/** Home-screen dialog: create a new online room or join one by its code. */
export function OnlineEntry({ onClose }: { onClose: () => void }) {
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const create = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/rooms', { method: 'POST' });
      const data = await res.json();
      if (!res.ok || !data.code) throw new Error(data.error || 'تعذر إنشاء الغرفة');
      window.location.href = `/r/${data.code}`;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'تعذر إنشاء الغرفة');
      setBusy(false);
    }
  };

  const join = async (e: FormEvent) => {
    e.preventDefault();
    const clean = normalizeRoomCode(code);
    if (!ROOM_CODE_PATTERN.test(clean)) {
      setError('الرمز 6 حروف وأرقام، مثل K7M2QX');
      return;
    }
    setBusy(true);
    setError(null);
    const res = await fetch(`/api/rooms/${clean}`).catch(() => null);
    if (!res || !res.ok) {
      setError('ما لقينا غرفة بهذا الرمز');
      setBusy(false);
      return;
    }
    window.location.href = `/r/${clean}`;
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#060B16]/85 flex items-start justify-center overflow-y-auto p-4" onClick={onClose}>
      <div
        className="my-auto w-full max-w-md rounded-2xl bg-[#111B33] border border-slate-700 p-6 space-y-5 animate-modal-enter"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="اللعب أونلاين"
      >
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-sky-500/20 text-sky-300 flex items-center justify-center">
            <Globe className="w-6 h-6" />
          </div>
          <div className="flex-1">
            <h2 className="font-display font-black text-xl text-white">العب أونلاين</h2>
            <p className="text-xs text-slate-400">كل واحد يدخل من جواله بالرابط أو الباركود أو الرمز</p>
          </div>
          <button type="button" onClick={onClose} aria-label="إغلاق" className="text-slate-400 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        <button
          type="button"
          onClick={create}
          disabled={busy}
          className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 py-3.5 font-display font-black text-lg text-[#0B1221]"
        >
          <Plus className="w-5 h-5" /> أنشئ غرفة جديدة
        </button>

        <div className="flex items-center gap-3 text-xs text-slate-500">
          <span className="flex-1 h-px bg-slate-700" /> أو ادخل غرفة موجودة <span className="flex-1 h-px bg-slate-700" />
        </div>

        <form onSubmit={join} className="flex gap-2">
          <input
            value={code}
            onChange={(e) => setCode(normalizeRoomCode(e.target.value))}
            placeholder="رمز الغرفة"
            dir="ltr"
            inputMode="text"
            autoCapitalize="characters"
            autoComplete="off"
            className="flex-1 min-w-0 rounded-xl bg-[#0B1221] border border-slate-600 focus:border-amber-400 outline-none px-4 py-3 text-center font-display font-black text-xl tracking-[0.3em] text-white placeholder:text-sm placeholder:tracking-normal placeholder:font-sans"
          />
          <button
            type="submit"
            disabled={busy || code.length < 6}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#13203B] border border-slate-600 hover:border-amber-400 disabled:opacity-40 px-4 font-bold"
          >
            <LogIn className="w-4 h-4" /> دخول
          </button>
        </form>

        {error && <p className="text-center text-rose-400 font-bold text-sm">{error}</p>}
      </div>
    </div>
  );
}
