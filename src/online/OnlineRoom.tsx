import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import {
  Bell,
  Check,
  Copy,
  Crown,
  Home,
  Play,
  RefreshCw,
  RotateCcw,
  Share2,
  Shuffle,
  SkipForward,
  Trophy,
  Tv,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { HexBoard } from '../components/HexBoard';
import { CATEGORIES } from '../data/questionsBank';
import { soundEngine } from '../utils/soundEngine';
import type { Team } from '../types/game';
import { ANSWER_SECONDS, TEAM_LABEL, type PlayerView, type RoomView, type Seat } from './protocol';
import { savedName, useCountdown, useRoom } from './useRoom';

type Actions = ReturnType<typeof useRoom>['actions'];

const TEAM_TEXT: Record<Team, string> = { green: 'text-emerald-400', orange: 'text-orange-400' };
const TEAM_BG: Record<Team, string> = { green: 'bg-emerald-600', orange: 'bg-orange-600' };
const TEAM_BORDER: Record<Team, string> = { green: 'border-emerald-500/60', orange: 'border-orange-500/60' };
/** «لـ + الفريق» is written «للفريق» in Arabic. */
const FOR_TEAM: Record<Team, string> = { green: 'للفريق الأخضر', orange: 'للفريق البرتقالي' };

function roomUrl(code: string) {
  return `${window.location.origin}/r/${code}`;
}

export default function OnlineRoom({ code, display }: { code: string; display: boolean }) {
  const { state, connection, needsName, fatal, toast, clockOffset, join, actions } = useRoom(code, display);
  const [muted, setMuted] = useState(false);
  const [showShare, setShowShare] = useState(false);
  const [showRules, setShowRules] = useState(false);

  useSounds(state);

  if (fatal) {
    return (
      <Shell code={code} connection={connection}>
        <div className="max-w-md mx-auto mt-16 rounded-2xl bg-[#111B33] border border-slate-700 p-6 text-center space-y-4">
          <p className="font-display font-black text-xl text-white">{fatal}</p>
          <a href="/" className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-5 py-3 font-bold text-[#0B1221]">
            <Home className="w-4 h-4" /> الرجوع للرئيسية
          </a>
        </div>
      </Shell>
    );
  }

  const header = (
    <Header
      code={code}
      state={state}
      connection={connection}
      muted={muted}
      onToggleMute={() => {
        setMuted((m) => !m);
        soundEngine.setMuted(!muted);
      }}
      onShare={() => setShowShare(true)}
      onRules={() => setShowRules(true)}
      display={display}
    />
  );

  return (
    <div className="min-h-[100dvh] bg-[#0B1221] text-slate-100 flex flex-col">
      {header}
      {display && (
        <div className="shrink-0 bg-sky-600/20 border-b border-sky-500/40 px-4 py-2 flex items-center justify-center gap-3 flex-wrap text-sm">
          <span className="inline-flex items-center gap-1.5 font-bold text-sky-200">
            <Tv className="w-4 h-4" /> شاشة العرض: للمشاهدة فقط
          </span>
          <a href={`/r/${code}`} className="rounded-lg bg-sky-500 hover:bg-sky-400 px-3 py-1 font-bold text-[#0B1221]">
            العب من هذا الجهاز
          </a>
        </div>
      )}
      <main className="flex-1 min-h-0 flex flex-col">
        {!state ? (
          <div className="m-auto text-slate-400 font-bold">جاري الاتصال بالغرفة…</div>
        ) : state.game ? (
          <GameScreen state={state} actions={actions} clockOffset={clockOffset} display={display} />
        ) : (
          <Lobby state={state} actions={actions} display={display} />
        )}
      </main>

      {needsName && !display && <NameModal onSubmit={join} />}
      {showShare && <ShareModal code={code} onClose={() => setShowShare(false)} />}
      {showRules && (
        <div className="fixed inset-0 z-50 bg-[#060B16]/85 flex items-start justify-center overflow-y-auto p-3" onClick={() => setShowRules(false)}>
          <div className="my-auto w-full max-w-lg space-y-3" onClick={(e) => e.stopPropagation()}>
            <HowToPlay judging={state?.settings.judging ?? 'auto'} open />
            <button type="button" onClick={() => setShowRules(false)} className="w-full rounded-xl bg-amber-500 py-2.5 font-bold text-[#0B1221]">
              فهمت
            </button>
          </div>
        </div>
      )}
      {display && state?.game && <DisplayJoinBadge code={code} />}

      {toast && (
        <div className="fixed bottom-5 inset-x-0 z-[60] flex justify-center px-4 pointer-events-none">
          <div className="rounded-xl bg-rose-600 text-white px-4 py-2.5 font-bold shadow-xl">{toast}</div>
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */

function Shell({ code, connection, children }: { code: string; connection: string; children: ReactNode }) {
  return (
    <div className="min-h-[100dvh] bg-[#0B1221] text-slate-100">
      <div className="px-4 py-3 border-b border-slate-800 flex items-center gap-3">
        <a href="/" className="font-display font-black text-lg">حروف مع فارس</a>
        <span className="text-xs text-slate-500" dir="ltr">{code} · {connection}</span>
      </div>
      {children}
    </div>
  );
}

function Header({
  code,
  state,
  connection,
  muted,
  onToggleMute,
  onShare,
  onRules,
  display,
}: {
  code: string;
  state: RoomView | null;
  connection: string;
  muted: boolean;
  onToggleMute: () => void;
  onShare: () => void;
  onRules: () => void;
  display: boolean;
}) {
  const g = state?.game;
  return (
    <header className="shrink-0 px-3 sm:px-5 py-2.5 border-b border-slate-800/80 bg-[#0D162B]/95 flex items-center gap-2 sm:gap-3 flex-wrap">
      <a href="/" className="font-display font-black text-base sm:text-lg text-white hover:text-amber-300">
        حروف مع فارس
      </a>
      <span className="rounded-lg bg-[#13203B] border border-slate-700 px-2 py-1 text-xs font-bold tracking-widest text-amber-300" dir="ltr">
        {code}
      </span>
      <span
        className={`inline-flex items-center gap-1 text-xs ${connection === 'online' ? 'text-emerald-400' : 'text-rose-400'}`}
        title={connection === 'online' ? 'متصل' : 'غير متصل'}
      >
        {connection === 'online' ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
        <span className="hidden sm:inline">{connection === 'online' ? 'متصل' : 'جاري إعادة الاتصال…'}</span>
      </span>

      {g && (
        <div className="flex items-center gap-2 mx-auto order-last sm:order-none w-full sm:w-auto justify-center">
          <ScoreChip team="green" wins={g.scores.green} cells={g.cells.filter((c) => c.owner === 'green').length} />
          <span className="text-[11px] text-amber-400 font-bold">جولة {g.round}</span>
          <ScoreChip team="orange" wins={g.scores.orange} cells={g.cells.filter((c) => c.owner === 'orange').length} />
        </div>
      )}

      <span className="flex-1 sm:hidden" />
      <div className="flex items-center gap-1.5 ms-auto sm:ms-0">
        {!display && (
          <IconButton label="كيف نلعب؟" onClick={onRules}>
            <span className="font-black text-base">؟</span>
          </IconButton>
        )}
        {!display && (
          <IconButton label="مشاركة الغرفة" onClick={onShare}>
            <Share2 className="w-4 h-4" />
          </IconButton>
        )}
        <IconButton label={muted ? 'تشغيل الصوت' : 'كتم الصوت'} onClick={onToggleMute}>
          {muted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4" />}
        </IconButton>
      </div>
    </header>
  );
}

function ScoreChip({ team, wins, cells }: { team: Team; wins: number; cells: number }) {
  return (
    <div className="flex items-center gap-1.5">
      <div className={`w-8 h-8 rounded-lg ${TEAM_BG[team]} text-white font-display font-black flex items-center justify-center`}>{wins}</div>
      <div className="leading-tight">
        <div className={`text-[11px] font-bold ${TEAM_TEXT[team]}`}>{team === 'green' ? '↕ الأخضر' : '↔ البرتقالي'}</div>
        <div className="text-[10px] text-slate-400">{cells} خلية</div>
      </div>
    </div>
  );
}

function IconButton({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      aria-label={label}
      className="w-9 h-9 rounded-xl bg-[#13203B] border border-slate-700 hover:border-amber-400 text-slate-200 flex items-center justify-center"
    >
      {children}
    </button>
  );
}

/* ------------------------------------------------------------------ */

function NameModal({ onSubmit }: { onSubmit: (name: string) => Promise<string | null> }) {
  const [name, setName] = useState(savedName());
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim() || busy) return;
    setBusy(true);
    setError(await onSubmit(name.trim()));
    setBusy(false);
  };
  return (
    <div className="fixed inset-0 z-50 bg-[#060B16]/85 flex items-start justify-center overflow-y-auto p-4">
      <form onSubmit={submit} className="my-auto w-full max-w-sm rounded-2xl bg-[#111B33] border border-slate-700 p-6 space-y-4">
        <h2 className="font-display font-black text-2xl text-white text-center">وش اسمك؟</h2>
        <input
          autoFocus
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={20}
          autoComplete="nickname"
          placeholder="اسمك في اللعبة"
          className="w-full rounded-xl bg-[#0B1221] border border-slate-600 focus:border-amber-400 outline-none px-4 py-3 text-lg text-white"
        />
        <button
          type="submit"
          disabled={busy || !name.trim()}
          className="w-full rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 py-3 font-display font-black text-lg text-[#0B1221]"
        >
          دخول الغرفة
        </button>
        {error && <p className="text-center text-rose-400 font-bold text-sm">{error}</p>}
      </form>
    </div>
  );
}

function SharePanel({ code, display = false }: { code: string; display?: boolean }) {
  const url = roomUrl(code);
  const [copied, setCopied] = useState(false);
  const message = `تعال العب «حروف مع فارس» معي! ادخل الغرفة: ${url} — الرمز: ${code}`;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard blocked: the link is visible to copy by hand */
    }
  };
  const nativeShare = () => {
    if (navigator.share) navigator.share({ title: 'حروف مع فارس', text: message, url }).catch(() => {});
    else copy();
  };

  if (display) {
    // TV: a big QR and code that people can read from the sofa.
    return (
      <div className="rounded-2xl bg-[#111B33] border border-slate-700/80 p-5 flex flex-col sm:flex-row items-center gap-6 justify-center">
        <img src={`/qr/${code}.svg`} alt="باركود الغرفة" className="w-56 h-56 rounded-2xl bg-white p-2.5" />
        <div className="text-center sm:text-start space-y-1">
          <div className="font-display font-black text-2xl text-white">امسح الباركود من جوالك</div>
          <div className="text-slate-400">أو ادخل الموقع واكتب الرمز</div>
          <div className="font-display font-black text-6xl tracking-[0.2em] text-amber-300 pt-2" dir="ltr">{code}</div>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-2xl bg-[#111B33] border border-slate-700/80 p-4 sm:p-5 space-y-3">
      <div className="flex items-center gap-4">
        <img src={`/qr/${code}.svg`} alt="باركود الغرفة" className="w-28 h-28 sm:w-36 sm:h-36 rounded-xl bg-white p-1.5 shrink-0" />
        <div className="flex-1 min-w-0">
          <h2 className="font-display font-black text-lg text-white">ادعُ أصحابك</h2>
          <p className="text-xs text-slate-400 leading-relaxed">يمسحون الباركود، أو تفتح لهم الرابط، أو يكتبون الرمز من الصفحة الرئيسية</p>
          <div className="font-display font-black text-3xl sm:text-4xl tracking-[0.2em] text-amber-300 mt-1" dir="ltr">{code}</div>
        </div>
      </div>
      <div className="grid grid-cols-3 gap-2">
        <a
          href={`https://wa.me/?text=${encodeURIComponent(message)}`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center justify-center rounded-xl bg-[#25D366] text-[#0B1221] py-2.5 text-sm font-bold"
        >
          واتساب
        </a>
        <button type="button" onClick={copy} className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#13203B] border border-slate-600 py-2.5 text-sm font-bold">
          {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
          {copied ? 'تم النسخ' : 'نسخ الرابط'}
        </button>
        <button type="button" onClick={nativeShare} className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#13203B] border border-slate-600 py-2.5 text-sm font-bold">
          <Share2 className="w-4 h-4" /> مشاركة
        </button>
      </div>
      {/* Meant for a TV or laptop everyone watches; hidden on phones so nobody gets stuck on a watch-only screen. */}
      <a
        href={`/r/${code}?display=1`}
        target="_blank"
        rel="noopener noreferrer"
        className="hidden sm:inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-sky-300"
        title="للمشاهدة فقط: لوحة وسؤال كبير مع الباركود"
      >
        <Tv className="w-4 h-4" /> افتح شاشة عرض على تلفزيون أو لابتوب
      </a>
    </div>
  );
}

function ShareModal({ code, onClose }: { code: string; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 bg-[#060B16]/85 flex items-start justify-center overflow-y-auto p-3" onClick={onClose}>
      <div className="my-auto w-full max-w-2xl" onClick={(e) => e.stopPropagation()}>
        <SharePanel code={code} />
        <button type="button" onClick={onClose} className="mt-3 w-full rounded-xl bg-[#13203B] border border-slate-700 py-2.5 font-bold">
          إغلاق
        </button>
      </div>
    </div>
  );
}

function DisplayJoinBadge({ code }: { code: string }) {
  return (
    <div className="fixed bottom-3 left-3 z-40 rounded-2xl bg-white p-2 shadow-2xl flex items-center gap-2" dir="ltr">
      <img src={`/qr/${code}.svg`} alt="" className="w-24 h-24" />
      <div className="pe-2 text-[#0B1221]">
        <div className="text-[11px] font-bold">ادخل الغرفة</div>
        <div className="font-display font-black text-2xl tracking-widest">{code}</div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */

function Lobby({ state, actions, display }: { state: RoomView; actions: Actions; display: boolean }) {
  const me = state.me;
  const owner = !!me?.isOwner;
  const host = state.settings.judging === 'host';
  const presenter = state.players.find((p) => p.isOwner && host);
  const green = state.players.filter((p) => p.seat === 'green');
  const orange = state.players.filter((p) => p.seat === 'orange');
  const spectators = state.players.filter((p) => p.seat === 'spectator' && p !== presenter);
  const canStart = green.length > 0 && orange.length > 0;
  const ownerName = state.players.find((p) => p.isOwner)?.name ?? 'صاحب الغرفة';

  return (
    <div className={`w-full max-w-5xl mx-auto px-3 sm:px-5 py-4 space-y-4 ${display ? '' : 'pb-32'}`}>
      {!display && <MyStatus state={state} />}
      <SharePanel code={state.code} display={display} />

      {host && (
        <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
          🎤 <b>{presenter ? presenter.name : 'صاحب الغرفة'} هو المقدم:</b> يشوف الإجابة ويحكم صح أو غلط، واللاعبين يجاوبون بصوتهم.
        </div>
      )}

      <div className="grid sm:grid-cols-2 gap-3">
        <TeamColumn team="green" players={green} state={state} actions={actions} />
        <TeamColumn team="orange" players={orange} state={state} actions={actions} />
      </div>

      {spectators.length > 0 && (
        <div className="rounded-xl bg-[#111B33] border border-slate-700/70 p-3">
          <div className="text-xs font-bold text-slate-400 mb-2">متفرجين</div>
          <div className="flex flex-wrap gap-2">
            {spectators.map((p) => (
              <PlayerChip key={p.id} p={p} state={state} actions={actions} />
            ))}
          </div>
        </div>
      )}

      {me && !me.isPresenter && me.seat !== 'spectator' && (
        <div className="text-center">
          <button type="button" onClick={() => actions.setSeat('spectator')} className="text-xs text-slate-400 underline">
            أبي أتفرج بس
          </button>
        </div>
      )}

      {!display && <HowToPlay judging={state.settings.judging} />}

      {display ? (
        <div className="rounded-xl bg-[#111B33] border border-sky-500/40 p-4 text-center text-sky-200 font-bold">
          شاشة العرض جاهزة. اللعبة تبدأ لما صاحب الغرفة يضغط «ابدأ اللعبة» من جهازه.
        </div>
      ) : (
        owner && <OwnerSettings state={state} actions={actions} />
      )}

      {!display && (
        <div className="fixed bottom-0 inset-x-0 z-30 bg-[#0D162B]/95 backdrop-blur border-t border-slate-700/80 px-3 py-3" style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}>
          <div className="max-w-5xl mx-auto">
            {owner ? (
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => actions.start()}
                  disabled={!canStart}
                  className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-40 disabled:cursor-not-allowed py-3.5 font-display font-black text-lg text-[#0B1221]"
                >
                  <Play className="w-5 h-5 fill-current" /> ابدأ اللعبة
                </button>
                <button
                  type="button"
                  onClick={() => actions.shuffleTeams()}
                  title="خلط الفرق"
                  aria-label="خلط الفرق"
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#13203B] border border-slate-600 px-4 font-bold text-sm"
                >
                  <Shuffle className="w-4 h-4" /> <span className="hidden sm:inline">خلط الفرق</span>
                </button>
              </div>
            ) : (
              <div className="text-center font-bold text-slate-200 py-1.5">
                ⏳ بانتظار <span className="text-amber-300">{ownerName}</span> يبدأ اللعبة…
              </div>
            )}
            {owner && !canStart && <p className="text-xs text-slate-400 text-center mt-1.5">لازم يكون في كل فريق لاعب واحد على الأقل. أرسل الرابط لأصحابك.</p>}
          </div>
        </div>
      )}
    </div>
  );
}

const TEAM_GOAL: Record<Team, string> = {
  green: 'هدفكم: توصلون اللوحة من فوق لتحت ↕',
  orange: 'هدفكم: توصلون اللوحة من اليمين لليسار ↔',
};

/** "Who am I" card: name, team, goal and role, so nobody has to guess. */
function MyStatus({ state, compact = false }: { state: RoomView; compact?: boolean }) {
  const me = state.me;
  if (!me) return null;
  const pad = compact ? 'px-3 py-2' : 'px-4 py-3';
  if (me.isPresenter) {
    return (
      <div className={`rounded-xl border border-amber-500/50 bg-amber-500/10 ${pad} text-sm`}>
        <b className="text-amber-300">🎤 أنت المقدم يا {me.name}</b>
        {!compact && <div className="text-amber-100/80 text-xs mt-0.5">تشوف الإجابة وتحكم صح أو غلط. ما تضغط الجرس.</div>}
      </div>
    );
  }
  if (me.seat === 'spectator') {
    return (
      <div className={`rounded-xl border border-slate-600 bg-[#111B33] ${pad} text-sm text-slate-300`}>
        👀 <b>{me.name}</b>، أنت متفرج. {!state.game && 'اضغط «انضم» تحت عشان تلعب مع فريق.'}
      </div>
    );
  }
  const team = me.seat;
  return (
    <div className={`rounded-xl border ${TEAM_BORDER[team]} ${team === 'green' ? 'bg-emerald-500/10' : 'bg-orange-500/10'} ${pad} text-sm flex items-center gap-3`}>
      <div className={`shrink-0 w-9 h-9 rounded-lg ${TEAM_BG[team]} text-white flex items-center justify-center font-black`}>{team === 'green' ? '↕' : '↔'}</div>
      <div className="min-w-0">
        <div className="font-bold text-white">
          أنت <span className={TEAM_TEXT[team]}>{me.name}</span> في <span className={TEAM_TEXT[team]}>{TEAM_LABEL[team]}</span>
          {me.isOwner && <span className="text-amber-300 text-xs"> · 👑 صاحب الغرفة</span>}
        </div>
        <div className="text-xs text-slate-300">{TEAM_GOAL[team]}</div>
      </div>
    </div>
  );
}

/** Short rules, adapted to how answers are judged in this room. */
function HowToPlay({ judging, open = false }: { judging: RoomView['settings']['judging']; open?: boolean }) {
  return (
    <details className="rounded-xl bg-[#111B33] border border-slate-700/70 px-4 py-3 group" open={open}>
      <summary className="cursor-pointer font-bold text-white list-none flex items-center justify-between">
        <span>❓ كيف نلعب؟</span>
        <span className="text-slate-400 text-xs group-open:hidden">اضغط للشرح</span>
      </summary>
      <ol className="mt-3 space-y-2 text-sm text-slate-300 list-decimal ps-5 leading-relaxed">
        <li>
          فريقين: <b className="text-emerald-400">الأخضر</b> يوصّل اللوحة من فوق لتحت ↕، و<b className="text-orange-400">البرتقالي</b> من اليمين لليسار ↔.
        </li>
        <li>الفريق اللي عليه الدور يختار حرف من اللوحة، ويطلع سؤال جوابه يبدأ بهالحرف.</li>
        <li>
          كل سؤال <b>مواجهة</b> بين لاعب من كل فريق، بالدور، عشان كل واحد ياخذ فرصته وما أحد يمسك اللعب لأنه أسرع.
        </li>
        <li>الجرس يبقى مقفول ثانيتين أو ثلاث عشان يقرأون السؤال، وبعدها يفتح للمتواجهين.</li>
        <li>
          أول واحد من المتواجهين يضغط <b>الجرس</b> يجاوب{' '}
          {judging === 'auto' ? 'ويكتب الإجابة على جواله (ما يضر لو نسي «ال» أو الهمزة).' : 'بصوته، والمقدم يحكم صح أو غلط.'}
        </li>
        <li>إذا غلط أو خلص وقته، ياخذ خصمه في المواجهة فرصة يسرق الحرف.</li>
        <li>اللي يجاوب صح ياخذ الحرف بلون فريقه.</li>
        <li>الفريقين يتناوبون على اختيار الحرف، وكل مرة يختار لاعب مختلف من الفريق عشان ما أحد ينظلم.</li>
        <li>أول فريق يوصّل طرفينه بخط متصل يفوز بالجولة 🏆</li>
      </ol>
    </details>
  );
}

function TeamColumn({ team, players, state, actions }: { team: Team; players: PlayerView[]; state: RoomView; actions: Actions }) {
  const me = state.me;
  const canJoin = me && !me.isPresenter && me.seat !== team;
  return (
    <div className={`rounded-2xl bg-[#111B33] border ${TEAM_BORDER[team]} p-4`}>
      <div className="flex items-center justify-between mb-3">
        <h3 className={`font-display font-black text-lg ${TEAM_TEXT[team]}`}>
          {team === 'green' ? '↕' : '↔'} {TEAM_LABEL[team]}
        </h3>
        <span className="text-xs text-slate-400">{players.length} لاعب</span>
      </div>
      <div className="flex flex-wrap gap-2 min-h-[36px]">
        {players.length === 0 && <span className="text-sm text-slate-500">ما فيه أحد للحين</span>}
        {players.map((p) => (
          <PlayerChip key={p.id} p={p} state={state} actions={actions} />
        ))}
      </div>
      {canJoin && (
        <button
          type="button"
          onClick={() => actions.setSeat(team)}
          className={`mt-3 w-full rounded-xl ${TEAM_BG[team]} hover:opacity-90 py-2 font-bold text-white text-sm`}
        >
          انضم {FOR_TEAM[team]}
        </button>
      )}
    </div>
  );
}

function PlayerChip({ p, state, actions }: { p: PlayerView; state: RoomView; actions: Actions }) {
  const me = state.me;
  const ownerView = !!me?.isOwner && me.id !== p.id && !state.game;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm ${
        me?.id === p.id ? 'border-amber-400 bg-amber-400/10' : 'border-slate-600 bg-[#0B1221]'
      } ${p.online ? '' : 'opacity-50'}`}
    >
      <span className={`w-2 h-2 rounded-full ${p.online ? 'bg-emerald-400' : 'bg-slate-500'}`} />
      {p.isOwner && <Crown className="w-3.5 h-3.5 text-amber-400" aria-label="صاحب الغرفة" />}
      <span className="font-bold">{p.name}</span>
      {p.correct > 0 && <span className="text-[11px] text-amber-300">✓{p.correct}</span>}
      {ownerView && (
        <>
          <button type="button" title="اجعله صاحب الغرفة" onClick={() => actions.transferOwner(p.id)} className="text-slate-400 hover:text-amber-300">
            <Crown className="w-3.5 h-3.5" />
          </button>
          <button type="button" title="إخراج من الغرفة" onClick={() => actions.kick(p.id)} className="text-slate-400 hover:text-rose-400">
            <X className="w-3.5 h-3.5" />
          </button>
        </>
      )}
    </span>
  );
}

function OwnerSettings({ state, actions }: { state: RoomView; actions: Actions }) {
  const s = state.settings;
  const option = (active: boolean) =>
    `rounded-xl border px-3 py-2 text-sm font-bold transition-colors ${
      active ? 'border-amber-400 bg-amber-400/15 text-amber-200' : 'border-slate-600 bg-[#0B1221] text-slate-300 hover:border-slate-400'
    }`;
  return (
    <div className="rounded-2xl bg-[#111B33] border border-slate-700/80 p-4 sm:p-5 space-y-4">
      <h2 className="font-display font-black text-lg text-white">إعدادات الغرفة</h2>

      <div className="space-y-2">
        <div className="text-xs font-bold text-slate-400">طريقة الحكم</div>
        <div className="grid sm:grid-cols-2 gap-2">
          <button type="button" className={option(s.judging === 'auto') + ' text-start'} onClick={() => actions.updateSettings({ judging: 'auto' })}>
            ⚡ تلقائي
            <div className="text-xs font-normal text-slate-400 mt-0.5">اللي يضغط الجرس يكتب الإجابة والسيرفر يصححها. أنت تلعب مع فريقك.</div>
          </button>
          <button type="button" className={option(s.judging === 'host') + ' text-start'} onClick={() => actions.updateSettings({ judging: 'host' })}>
            🎤 مع مقدم
            <div className="text-xs font-normal text-slate-400 mt-0.5">أنت المقدم: تشوف الإجابة وتحكم صح أو غلط، واللاعبين يجاوبون بصوتهم.</div>
          </button>
        </div>
      </div>

      <div className="grid sm:grid-cols-3 gap-3">
        <div className="space-y-2">
          <div className="text-xs font-bold text-slate-400">مقاس اللوحة</div>
          <div className="flex gap-2">
            {([4, 5, 6] as const).map((n) => (
              <button key={n} type="button" className={option(s.boardSize === n) + ' flex-1'} onClick={() => actions.updateSettings({ boardSize: n })}>
                {n}×{n}
              </button>
            ))}
          </div>
        </div>
        <div className="space-y-2">
          <div className="text-xs font-bold text-slate-400">وقت الإجابة</div>
          <div className="flex gap-2">
            {ANSWER_SECONDS.map((n) => (
              <button key={n} type="button" className={option(s.answerSeconds === n) + ' flex-1'} onClick={() => actions.updateSettings({ answerSeconds: n })}>
                {n}ث
              </button>
            ))}
          </div>
        </div>
        <div className="space-y-2">
          <label className="text-xs font-bold text-slate-400" htmlFor="category">تصنيف الأسئلة</label>
          <select
            id="category"
            value={s.category}
            onChange={(e) => actions.updateSettings({ category: e.target.value })}
            className="w-full rounded-xl bg-[#0B1221] border border-slate-600 px-3 py-2 text-sm font-bold"
          >
            {CATEGORIES.map((c) => (
              <option key={c.id} value={c.id}>{c.label}</option>
            ))}
          </select>
        </div>
      </div>

    </div>
  );
}

/* ------------------------------------------------------------------ */

function GameScreen({ state, actions, clockOffset, display }: { state: RoomView; actions: Actions; clockOffset: number; display: boolean }) {
  const g = state.game!;
  const me = state.me;
  const q = g.question;
  // Mirrors R.canPick on the server: the rotating picker, the presenter, or the owner if that team is empty.
  const picker = g.picker;
  const iAmPicker = !!me && !!picker && picker.id === me.id;
  const canPick = !!me && g.phase === 'pick' && (iAmPicker || me.isPresenter || (!picker && me.isOwner));

  let banner: ReactNode;
  let bannerClass = 'bg-[#111B33] border-slate-700 text-slate-200';
  if (g.phase === 'pick') {
    if (iAmPicker) {
      banner = <>👆 دورك! اختر حرف لفريقك</>;
      bannerClass = 'bg-amber-500 border-amber-300 text-[#0B1221] animate-pulse';
    } else if (me?.isPresenter) {
      banner = (
        <>
          👆 دور <b className={TEAM_TEXT[g.turn]}>{picker ? picker.name : TEAM_LABEL[g.turn]}</b> يختار. اضغط الحرف اللي يقوله
        </>
      );
      bannerClass = 'bg-amber-500/15 border-amber-400 text-amber-100';
    } else {
      banner = picker ? (
        <>
          ⏳ دور <b className={TEAM_TEXT[g.turn]}>{picker.name}</b> ({TEAM_LABEL[g.turn]}) يختار الحرف…
        </>
      ) : (
        <>
          ⏳ <b className={TEAM_TEXT[g.turn]}>{TEAM_LABEL[g.turn]}</b> يختار الحرف…
          {canPick && <span className="text-xs text-slate-400"> (الفريق فاضي، تقدر تختار كصاحب الغرفة)</span>}
        </>
      );
      bannerClass = `bg-[#111B33] ${TEAM_BORDER[g.turn]} text-slate-200`;
    }
  } else if (g.phase === 'over' && g.winner) {
    banner = <>🏆 فاز {TEAM_LABEL[g.winner]} بالجولة!</>;
    bannerClass = g.winner === 'green' ? 'bg-emerald-600 border-emerald-400 text-white' : 'bg-orange-600 border-orange-400 text-white';
  } else if (q && (q.faceoff.green || q.faceoff.orange)) {
    const mine = !!me && (q.faceoff.green?.id === me.id || q.faceoff.orange?.id === me.id);
    banner = mine ? (
      <>🔥 دورك في المواجهة! حرف «{q.letter}»</>
    ) : (
      <>
        🆚 <span className="text-emerald-400">{q.faceoff.green?.name}</span> ضد <span className="text-orange-400">{q.faceoff.orange?.name}</span> · حرف «{q.letter}»
      </>
    );
    if (mine) bannerClass = 'bg-amber-500 border-amber-300 text-[#0B1221]';
  } else {
    banner = <>❓ سؤال حرف «{q?.letter}»</>;
  }

  return (
    <div className="flex-1 min-h-0 flex flex-col lg:flex-row">
      <div className="flex-1 min-h-0 flex flex-col items-center px-2 sm:px-4 py-2 gap-2">
        <div className={`w-full max-w-2xl rounded-xl border px-4 py-2.5 text-center font-display font-black ${display ? 'text-2xl' : 'text-base sm:text-lg'} ${bannerClass}`}>
          {banner}
        </div>
        {!display && (
          <div className="w-full max-w-2xl">
            <MyStatus state={state} compact />
          </div>
        )}
        <div className={`w-full flex items-start justify-center ${display ? 'max-w-4xl' : 'max-w-2xl'}`}>
          <HexBoard
            cells={g.cells}
            size={g.size}
            greenTeamName={TEAM_LABEL.green}
            orangeTeamName={TEAM_LABEL.orange}
            selectedCellId={q && q.stage !== 'resolved' ? q.cellId : null}
            winningPath={g.winningPath}
            winner={g.winner}
            editMode={false}
            disabled={!canPick || display}
            onCellClick={(cell) => {
              if (cell.owner === 'neutral') actions.pick(cell.id);
            }}
          />
        </div>
        {!display && <ScoreList state={state} />}
        {me?.isOwner && !display && g.phase !== 'over' && (
          <button
            type="button"
            onClick={() => {
              if (window.confirm('إنهاء الجولة والرجوع للوبي؟')) actions.toLobby();
            }}
            className={`text-xs text-slate-400 hover:text-rose-300 underline ${q ? 'mb-[60dvh] lg:mb-0' : ''}`}
          >
            إنهاء الجولة والرجوع للوبي
          </button>
        )}
      </div>

      {q && <QuestionPanel state={state} actions={actions} clockOffset={clockOffset} display={display} />}
      {g.phase === 'over' && <RoundOver state={state} actions={actions} display={display} />}
    </div>
  );
}

function ScoreList({ state }: { state: RoomView }) {
  const players = [...state.players].filter((p) => p.seat !== 'spectator').sort((a, b) => b.correct - a.correct);
  if (players.length === 0) return null;
  return (
    <div className="w-full max-w-2xl flex flex-wrap justify-center gap-1.5 pb-2">
      {players.map((p) => (
        <span
          key={p.id}
          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs ${TEAM_BORDER[p.seat as Team]} ${p.online ? '' : 'opacity-50'}`}
        >
          <span className={`font-bold ${TEAM_TEXT[p.seat as Team]}`}>{p.name}</span>
          <span className="text-amber-300">✓{p.correct}</span>
        </span>
      ))}
    </div>
  );
}

function QuestionPanel({ state, actions, clockOffset, display }: { state: RoomView; actions: Actions; clockOffset: number; display: boolean }) {
  const g = state.game!;
  const q = g.question!;
  const me = state.me;
  const seconds = useCountdown(q.stage === 'resolved' ? null : q.deadline, clockOffset);
  const openIn = useCountdown(q.stage === 'buzz' ? q.buzzOpensAt : null, clockOffset);
  const reading = q.stage === 'buzz' && openIn !== null && openIn > 0;
  const wasReading = useRef(reading);
  useEffect(() => {
    if (wasReading.current && !reading && q.stage === 'buzz') soundEngine.playTick(true);
    wasReading.current = reading;
  }, [reading, q.stage]);
  const presenter = !!me?.isPresenter;
  const owner = !!me?.isOwner;
  const mySeat: Seat | null = me?.seat ?? null;
  const auto = state.settings.judging === 'auto';

  const myTeam: Team | null = mySeat === 'green' || mySeat === 'orange' ? mySeat : null;
  // Only the player facing off for a team may buzz (and steal) on this question.
  const myFaceoff = myTeam ? q.faceoff[myTeam] : null;
  const inFaceoff = !!me && !!myTeam && (!myFaceoff || myFaceoff.id === me.id);
  const iAnswer =
    !!me &&
    ((q.stage === 'answer' && q.answeringPlayerId === me.id) ||
      (q.stage === 'steal' && mySeat === q.answeringTeam && inFaceoff));
  const canBuzz = !display && !!me && !presenter && inFaceoff && q.stage === 'buzz';
  const watching = !display && !!me && !presenter && !!myTeam && !inFaceoff && q.stage !== 'resolved';

  let stageLine: ReactNode = null;
  if (q.stage === 'buzz' && reading && canBuzz) stageLine = null; // the buzzer box already shows the countdown
  else if (q.stage === 'buzz')
    stageLine = reading ? (
      <span className="text-sky-300 font-bold">📖 اقرأ السؤال… الجرس يفتح بعد {openIn}</span>
    ) : (
      <span className="text-emerald-300 font-bold">🔔 الجرس مفتوح! أول واحد يضغط يجاوب</span>
    );
  else if (q.stage === 'answer' && q.answeringTeam)
    stageLine = (
      <>
        <b className={TEAM_TEXT[q.answeringTeam]}>{q.answeringName}</b> ({TEAM_LABEL[q.answeringTeam]}) يجاوب…
      </>
    );
  else if (q.stage === 'steal' && q.answeringTeam)
    stageLine = (
      <>
        فرصة <b className={TEAM_TEXT[q.answeringTeam]}>{TEAM_LABEL[q.answeringTeam]}</b> للسرقة!
      </>
    );

  const result = q.result;
  let resultLine: ReactNode = null;
  if (q.stage === 'resolved' && result) {
    resultLine = result.winner ? (
      <div className={`rounded-xl px-4 py-3 font-bold text-center ${result.winner === 'green' ? 'bg-emerald-600/20 text-emerald-300' : 'bg-orange-600/20 text-orange-300'}`}>
        ✓ {result.byName ? `${result.byName} جاوب صح` : 'إجابة صحيحة'} — الحرف {FOR_TEAM[result.winner]}
      </div>
    ) : (
      <div className="rounded-xl px-4 py-3 font-bold text-center bg-slate-700/40 text-slate-200">
        {result.reason === 'skipped' ? 'تم تخطي السؤال' : result.reason === 'timeout' ? 'انتهى الوقت' : 'ما أحد جاوب صح'} — ما أحد أخذ الحرف
      </div>
    );
  }

  return (
    <div
      className={`fixed lg:static inset-x-0 bottom-0 z-30 lg:z-auto lg:w-[440px] lg:shrink-0 lg:border-s border-slate-800 bg-[#111B33] lg:bg-[#0D162B] border-t lg:border-t-0 rounded-t-3xl lg:rounded-none shadow-[0_-20px_50px_rgba(0,0,0,0.6)] lg:shadow-none max-h-[72dvh] lg:max-h-none overflow-y-auto`}
    >
      {seconds !== null && q.deadline !== null && !reading && (
        <div className="h-1.5 bg-slate-800 rounded-t-3xl lg:rounded-none overflow-hidden">
          <div
            className={`h-full transition-all duration-300 ${seconds <= 5 ? 'bg-rose-500' : 'bg-amber-400'}`}
            style={{ width: `${Math.min(100, (seconds / (q.stage === 'buzz' ? 30 : state.settings.answerSeconds)) * 100)}%` }}
          />
        </div>
      )}
      <div className="p-4 sm:p-5 space-y-4">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 shrink-0 rounded-xl bg-amber-500 text-[#0B1221] font-display font-black text-2xl flex items-center justify-center">
            {q.letter}
          </div>
          <div className="flex-1 min-w-0">
            <div className="font-display font-black text-white">سؤال بحرف «{q.letter}»</div>
            <div className="text-xs text-slate-400">{q.categoryLabel}</div>
          </div>
          {seconds !== null && !reading && (
            <div className={`rounded-xl border px-3 py-1.5 font-display font-black text-xl tabular-nums ${seconds <= 5 ? 'border-rose-500 text-rose-400' : 'border-slate-600 text-amber-300'}`}>
              {seconds}
            </div>
          )}
        </div>

        <p className={`font-display font-black text-white leading-relaxed text-center ${display ? 'text-3xl' : 'text-xl sm:text-2xl'}`}>{q.text}</p>

        {(q.faceoff.green || q.faceoff.orange) && (
          <div className="flex items-center justify-center gap-2 text-sm sm:text-base font-display font-black">
            <span className="text-emerald-400">{q.faceoff.green?.name ?? 'الأخضر'}</span>
            <span className="rounded-full bg-amber-500 text-[#0B1221] px-2 py-0.5 text-xs">🆚 مواجهة</span>
            <span className="text-orange-400">{q.faceoff.orange?.name ?? 'البرتقالي'}</span>
          </div>
        )}
        {stageLine && <div className="text-center text-sm sm:text-base text-slate-200">{stageLine}</div>}
        {watching && (
          <div className="rounded-xl border border-slate-600 bg-[#0B1221] px-4 py-3 text-center text-sm text-slate-300">
            👀 هالسؤال مواجهة بين <b className="text-emerald-400">{q.faceoff.green?.name}</b> و<b className="text-orange-400">{q.faceoff.orange?.name}</b>.
            <div className="text-xs text-slate-400 mt-0.5">دورك يجي في سؤال قريب، كل سؤال يتواجه لاعبين جداد.</div>
          </div>
        )}
        {resultLine}

        {(presenter || q.stage === 'resolved') && q.answer && (
          <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-center">
            <div className="text-xs text-amber-200/80">الإجابة</div>
            <div className="font-display font-black text-2xl text-amber-300">{q.answer}</div>
            {presenter && q.hint && q.stage !== 'resolved' && <div className="text-xs text-slate-300 mt-1">تلميح: {q.hint}</div>}
          </div>
        )}

        {presenter && q.stage !== 'resolved' && (
          <div className="space-y-2 rounded-2xl border border-amber-500/40 bg-[#0B1221] p-3">
            <div className="text-xs font-bold text-amber-200 text-center">🎤 حكم المقدم: اضغط بعد ما يجاوبون، بجرس أو بدون</div>
            {(q.stage === 'answer' || q.stage === 'steal') && q.answeringTeam && (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => actions.judge(true)}
                  className="rounded-xl bg-emerald-600 hover:bg-emerald-500 py-3.5 font-display font-black text-lg text-white inline-flex items-center justify-center gap-1.5"
                >
                  <Check className="w-5 h-5" /> صح {q.answeringName ? `(${q.answeringName})` : ''}
                </button>
                <button
                  type="button"
                  onClick={() => actions.judge(false)}
                  className="rounded-xl bg-rose-600 hover:bg-rose-500 py-3.5 font-display font-black text-lg text-white inline-flex items-center justify-center gap-1.5"
                >
                  <X className="w-5 h-5" /> غلط
                </button>
              </div>
            )}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => actions.judge(true, 'green')}
                className="rounded-xl border-2 border-emerald-500 bg-emerald-500/15 hover:bg-emerald-500/30 py-3 font-display font-black text-emerald-300"
              >
                ✓ الحرف للأخضر
              </button>
              <button
                type="button"
                onClick={() => actions.judge(true, 'orange')}
                className="rounded-xl border-2 border-orange-500 bg-orange-500/15 hover:bg-orange-500/30 py-3 font-display font-black text-orange-300"
              >
                ✓ الحرف للبرتقالي
              </button>
            </div>
            <div className="flex gap-2">
              <button type="button" onClick={() => actions.skip()} className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#13203B] border border-slate-600 py-2 text-sm font-bold">
                <SkipForward className="w-4 h-4" /> ما أحد عرف
              </button>
              {q.stage === 'buzz' && (
                <button type="button" onClick={() => actions.swap()} className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#13203B] border border-slate-600 py-2 text-sm font-bold">
                  <RefreshCw className="w-4 h-4" /> سؤال بديل
                </button>
              )}
            </div>
          </div>
        )}

        {canBuzz &&
          (reading ? (
            <div className="w-full rounded-2xl bg-slate-700/70 border-2 border-dashed border-slate-500 py-5 font-display font-black text-2xl text-slate-300 flex flex-col items-center justify-center gap-1 select-none">
              <span>📖 اقرأ السؤال…</span>
              <span className="text-base text-sky-300">الجرس يفتح بعد {openIn}</span>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => actions.buzz()}
              className={`w-full rounded-2xl ${mySeat === 'green' ? 'bg-emerald-500 hover:bg-emerald-400' : 'bg-orange-500 hover:bg-orange-400'} active:scale-[0.98] py-6 font-display font-black text-3xl text-white shadow-xl flex items-center justify-center gap-3`}
            >
              <Bell className="w-8 h-8" /> اضغط الجرس
            </button>
          ))}

        {auto && iAnswer && q.stage !== 'resolved' && (
          <AnswerBox key={`${q.cellId}-${q.stage}`} onSubmit={actions.answer} stealing={q.stage === 'steal'} />
        )}
        {auto && !iAnswer && !watching && (q.stage === 'answer' || q.stage === 'steal') && (
          <p className="text-center text-slate-400 text-sm">✍️ ينتظرون الإجابة…</p>
        )}

        {q.wrongGuesses.length > 0 && (
          <div className="space-y-1.5">
            {q.wrongGuesses.map((w, i) => (
              <div key={i} className="flex items-center justify-between gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-sm">
                <span className={`font-bold ${TEAM_TEXT[w.team]}`}>{w.name}</span>
                <span className="text-rose-200 line-through decoration-rose-400/70 truncate">{w.text}</span>
                <span className="text-rose-400 font-black">✗</span>
              </div>
            ))}
          </div>
        )}

        {owner && !presenter && !display && q.stage === 'buzz' && (
          <div className="flex gap-2">
            <button type="button" onClick={() => actions.swap()} className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#13203B] border border-slate-600 py-2 text-sm font-bold">
              <RefreshCw className="w-4 h-4" /> سؤال بديل
            </button>
            <button type="button" onClick={() => actions.skip()} className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#13203B] border border-slate-600 py-2 text-sm font-bold">
              <SkipForward className="w-4 h-4" /> تخطي
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

/** Typed answer for auto mode. Spelling is forgiven on the server («ال», hamza, ة/ه, one-letter typos). */
function AnswerBox({ onSubmit, stealing }: { onSubmit: (text: string) => Promise<boolean>; stealing: boolean }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim() || busy) return;
    setBusy(true);
    const ok = await onSubmit(text.trim());
    if (!ok) setBusy(false);
  };
  return (
    <form onSubmit={submit} className="space-y-2">
      <p className="text-center text-amber-300 font-display font-black text-lg">
        {stealing ? '⚡ فرصة فريقك! اكتب الإجابة' : '✍️ دورك! اكتب الإجابة'}
      </p>
      <div className="flex gap-2">
        <input
          autoFocus
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={60}
          enterKeyHint="send"
          autoComplete="off"
          placeholder="اكتب جوابك هنا"
          className="flex-1 min-w-0 rounded-xl bg-[#0B1221] border-2 border-amber-400 outline-none px-4 py-3 text-lg font-bold text-white"
        />
        <button
          type="submit"
          disabled={busy || !text.trim()}
          className="shrink-0 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-40 px-5 font-display font-black text-lg text-[#0B1221]"
        >
          جاوب
        </button>
      </div>
    </form>
  );
}

function RoundOver({ state, actions, display }: { state: RoomView; actions: Actions; display: boolean }) {
  const g = state.game!;
  const winner = g.winner;
  const owner = !!state.me?.isOwner && !display;
  if (!winner) return null;
  const best = [...state.players].filter((p) => p.seat === winner).sort((a, b) => b.correct - a.correct)[0];
  return (
    <div className="fixed inset-0 z-40 bg-[#060B16]/80 flex items-start justify-center overflow-y-auto p-4">
      <div className="my-auto w-full max-w-md rounded-2xl bg-[#111B33] border border-slate-700 p-6 text-center space-y-4 animate-modal-enter">
        <div className={`mx-auto w-16 h-16 rounded-2xl flex items-center justify-center ${winner === 'green' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-orange-500/20 text-orange-400'}`}>
          <Trophy className="w-8 h-8" />
        </div>
        <h2 className="font-display font-black text-3xl text-white">مبروك {FOR_TEAM[winner]}</h2>
        <p className="text-slate-300">
          النتيجة: <b className="text-emerald-400">{g.scores.green}</b> – <b className="text-orange-400">{g.scores.orange}</b>
          {best && best.correct > 0 && (
            <>
              <br />
              نجم الجولة: <b className="text-amber-300">{best.name}</b> ({best.correct} إجابات صحيحة)
            </>
          )}
        </p>
        {owner ? (
          <div className="flex flex-col sm:flex-row gap-2">
            <button type="button" onClick={() => actions.start()} className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-amber-500 hover:bg-amber-400 py-3 font-display font-black text-[#0B1221]">
              <Play className="w-5 h-5 fill-current" /> جولة جديدة
            </button>
            <button type="button" onClick={() => actions.toLobby()} className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-[#13203B] border border-slate-600 py-3 font-bold">
              <RotateCcw className="w-4 h-4" /> رجوع للوبي
            </button>
          </div>
        ) : (
          <p className="text-sm text-slate-400">بانتظار صاحب الغرفة يبدأ جولة جديدة…</p>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */

/** Plays the same effects as local play when the shared state moves forward. */
function useSounds(state: RoomView | null) {
  const prev = useRef<string>('');
  const key = useMemo(() => {
    const g = state?.game;
    if (!g) return 'lobby';
    const q = g.question;
    return [g.round, g.phase, q?.cellId ?? '', q?.stage ?? '', q?.answeringTeam ?? '', q?.wrongGuesses.length ?? 0, q?.result?.winner ?? ''].join('|');
  }, [state]);

  useEffect(() => {
    const before = prev.current;
    prev.current = key;
    if (!before || before === key) return;
    const g = state?.game;
    const q = g?.question;
    if (!g) return;
    if (g.phase === 'over') return soundEngine.playVictory();
    if (!q) return;
    if (q.stage === 'buzz') return soundEngine.playHexClick();
    if (q.stage === 'answer' && q.answeringTeam) return soundEngine.playBuzzer(q.answeringTeam);
    if (q.stage === 'steal') return soundEngine.playSteal();
    if (q.stage === 'resolved') return q.result?.winner ? soundEngine.playCorrect() : soundEngine.playWrong();
  }, [key, state]);
}
