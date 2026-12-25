import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react';
import {
  Check,
  Copy,
  Crown,
  Ear,
  Edit3,
  Eye,
  Home,
  LockOpen,
  LogOut,
  Map as MapIcon,
  Mic,
  Play,
  QrCode,
  RefreshCw,
  RotateCcw,
  Share2,
  Shuffle,
  SkipForward,
  Trophy,
  Tv,
  Undo2,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { HexBoard } from '../components/HexBoard';
import { REAL_CATEGORY_META } from '../data/questionsBank';
import { ALL_REAL_CATEGORIES, GLOBAL_CATEGORIES, type RealCategory, type Team } from '../types/game';
import { soundEngine } from '../utils/soundEngine';
import {
  ANSWER_SECONDS,
  type BuzzChance,
  type PlayerView,
  type QuestionStage as QuestionStageName,
  type RoomView,
} from './protocol';
import { BuzzerDock, JoinTeamCard } from './BuzzerDock';
import { savedName, usePreciseTimer, useRoom } from './useRoom';

type Actions = ReturnType<typeof useRoom>['actions'];

const TEAM_TEXT: Record<Team, string> = {
  green: 'text-emerald-400',
  orange: 'text-orange-400',
};
const TEAM_BG: Record<Team, string> = {
  green: 'bg-[#15803d]',
  orange: 'bg-[#c2410c]',
};
const TEAM_BORDER: Record<Team, string> = {
  green: 'border-emerald-500/55',
  orange: 'border-orange-500/55',
};

/** The presenter alone has the question and reads it aloud. */
const isOral = (state: RoomView) =>
  state.settings.judging === 'host' && state.settings.presenterReads;

function roomUrl(code: string) {
  return `${window.location.origin}/r/${code}`;
}

export default function OnlineRoom({ code, display }: { code: string; display: boolean }) {
  const { state, connection, needsName, fatal, toast, clockOffset, join, actions } =
    useRoom(code, display);
  const [muted, setMuted] = useState(false);
  const [showQrModal, setShowQrModal] = useState(false);
  const [showRules, setShowRules] = useState(false);

  useSounds(state);

  if (fatal) {
    return (
      <div className="studio-backdrop min-h-[100dvh] text-slate-100 flex flex-col">
        <div className="px-4 py-3 border-b border-slate-800/80 flex items-center gap-3">
          <a href="/" className="font-display font-black text-lg text-white">
            حروف مع فارس
          </a>
          <span className="text-xs text-slate-500" dir="ltr">
            {code}
          </span>
        </div>
        <div className="studio-card max-w-md w-full mx-auto my-auto rounded-3xl p-7 text-center space-y-4">
          <p className="font-display font-black text-xl text-white">{fatal}</p>
          <a
            href="/"
            className="inline-flex items-center gap-2 rounded-xl bg-amber-500 hover:bg-amber-400 px-5 py-3 font-display font-black text-[#0B1221]"
          >
            <Home className="w-4 h-4" />
            <span>العودة للرئيسية</span>
          </a>
        </div>
      </div>
    );
  }

  // During a round the page is exactly one screen tall, so the buzzer is never below the fold
  return (
    <div
      className={`studio-backdrop text-slate-100 flex flex-col ${state?.game ? 'h-[100dvh] overflow-hidden' : 'min-h-[100dvh]'}`}
    >
      <Header
        code={code}
        state={state}
        connection={connection}
        muted={muted}
        onToggleMute={() => {
          const next = !muted;
          setMuted(next);
          soundEngine.setMuted(next);
        }}
        onOpenQr={() => setShowQrModal(true)}
        onOpenRules={() => setShowRules(true)}
        onEndRound={() => {
          if (window.confirm('إنهاء الجولة الحالية والعودة للوبي؟')) {
            actions.toLobby();
          }
        }}
        display={display}
      />

      {display && !state?.game && (
        <div className="shrink-0 bg-sky-500/12 border-b border-sky-400/30 px-4 py-1.5 flex items-center justify-center gap-3 flex-wrap text-xs sm:text-sm">
          <span className="inline-flex items-center gap-1.5 font-bold text-sky-200">
            <Tv className="w-4 h-4" />
            <span>شاشة العرض المشتركة (للتلفزيون أو البروجكتر)</span>
          </span>
          <a
            href={`/r/${code}`}
            className="rounded-lg bg-sky-400 hover:bg-sky-300 px-3 py-1 font-bold text-[#0B1221] text-xs"
          >
            العب من هذا الجهاز
          </a>
        </div>
      )}

      <main className="flex-1 min-h-0 flex flex-col">
        {!state ? (
          <div className="m-auto text-slate-300 font-display font-bold text-lg">
            جارٍ الاتصال بالغرفة…
          </div>
        ) : state.game ? (
          <GameScreen
            state={state}
            actions={actions}
            clockOffset={clockOffset}
            display={display}
          />
        ) : (
          <Lobby
            state={state}
            actions={actions}
            display={display}
            onOpenQr={() => setShowQrModal(true)}
          />
        )}
      </main>

      {needsName && !display && <NameModal onSubmit={join} />}
      {showQrModal && <QrModal code={code} onClose={() => setShowQrModal(false)} />}
      {showRules && (
        <RulesOverlay
          judging={state?.settings.judging ?? 'auto'}
          presenterReads={!!state && isOral(state)}
          greenName={state?.settings.greenName ?? 'الفريق الأخضر'}
          orangeName={state?.settings.orangeName ?? 'الفريق البرتقالي'}
          onClose={() => setShowRules(false)}
        />
      )}
      {display && state?.game?.phase === 'pick' && (
        <DisplayJoinBadge code={code} />
      )}

      {toast && (
        <div className="fixed top-24 inset-x-0 z-[60] flex justify-center px-4 pointer-events-none">
          <div
            role="status"
            className={`rounded-xl ${toast.startsWith('↩️') ? 'bg-sky-600' : 'bg-rose-600'} text-white px-4 py-2.5 text-sm font-bold shadow-2xl`}
          >
            {toast}
          </div>
        </div>
      )}
    </div>
  );
}

/* ============================================================================
 * HEADER
 * ========================================================================== */

function Header({
  code,
  state,
  connection,
  muted,
  onToggleMute,
  onOpenQr,
  onOpenRules,
  onEndRound,
  display,
}: {
  code: string;
  state: RoomView | null;
  connection: string;
  muted: boolean;
  onToggleMute: () => void;
  onOpenQr: () => void;
  onOpenRules: () => void;
  onEndRound: () => void;
  display: boolean;
}) {
  const g = state?.game;
  const greenName = state?.settings.greenName ?? 'الأخضر';
  const orangeName = state?.settings.orangeName ?? 'البرتقالي';
  // The team everyone is waiting for: picking, answering, or holding the second chance
  const activeTeam: Team | null = !g
    ? null
    : g.phase === 'pick'
      ? g.turn
      : (g.question?.answeringTeam ?? g.question?.buzzTeam ?? null);
  const canEndRound = !!state?.me?.isOwner && !display && !!g && g.phase !== 'over';

  return (
    <header className="shrink-0 px-3 sm:px-5 py-2.5 border-b border-slate-800/80 bg-[#0A1224]/95 flex items-center gap-2 sm:gap-3 flex-wrap">
      <a
        href="/"
        className={`font-display font-black text-base sm:text-lg text-white hover:text-amber-300 transition-colors ${g ? 'hidden sm:inline' : ''}`}
      >
        حروف مع فارس
      </a>

      <button
        type="button"
        onClick={onOpenQr}
        title="رمز ومشاركة الغرفة"
        className="rounded-lg bg-[#13203B] border border-slate-700 hover:border-amber-400 px-2.5 py-1 text-xs font-display font-black tracking-widest text-amber-300 inline-flex items-center gap-1.5 cursor-pointer"
        dir="ltr"
      >
        <span>{code}</span>
        <QrCode className="w-3.5 h-3.5 text-slate-300" />
      </button>

      <span
        className={`inline-flex items-center gap-1 text-xs ${
          connection === 'online' ? 'text-emerald-400' : 'text-rose-400'
        }`}
        title={connection === 'online' ? 'متصل' : 'غير متصل'}
      >
        {connection === 'online' ? (
          <Wifi className="w-3.5 h-3.5" />
        ) : (
          <WifiOff className="w-3.5 h-3.5" />
        )}
        <span className="hidden md:inline">
          {connection === 'online' ? 'متصل' : 'يعيد الاتصال…'}
        </span>
      </span>

      {g && (
        <div className="order-last sm:order-none w-full sm:w-auto sm:flex-1 sm:max-w-2xl mx-auto flex items-stretch gap-2">
          <TeamScore
            team="green"
            active={activeTeam === 'green'}
            name={greenName}
            wins={g.scores.green}
            cells={g.cells.filter((c) => c.owner === 'green').length}
          />
          <div className="shrink-0 px-1 flex flex-col items-center justify-center font-display text-amber-300 leading-tight">
            <span className="text-xs font-bold">جولة</span>
            <span className="text-xl font-black tabular-nums">{g.round}</span>
          </div>
          <TeamScore
            team="orange"
            active={activeTeam === 'orange'}
            name={orangeName}
            wins={g.scores.orange}
            cells={g.cells.filter((c) => c.owner === 'orange').length}
          />
        </div>
      )}

      <div className="flex items-center gap-1.5 ms-auto sm:ms-0">
        {canEndRound && (
          <IconButton label="إنهاء الجولة والعودة للوبي" onClick={onEndRound}>
            <LogOut className="w-4 h-4 text-slate-300" />
          </IconButton>
        )}
        {!display && (
          <IconButton label="قوانين اللعبة" onClick={onOpenRules}>
            <span className="font-display font-black text-sm">؟</span>
          </IconButton>
        )}
        <IconButton label={muted ? 'تشغيل الصوت' : 'كتم الصوت'} onClick={onToggleMute}>
          {muted ? (
            <VolumeX className="w-4 h-4 text-rose-400" />
          ) : (
            <Volume2 className="w-4 h-4" />
          )}
        </IconButton>
      </div>
    </header>
  );
}

function TeamScore({
  team,
  name,
  wins,
  cells,
  active,
}: {
  team: Team;
  name: string;
  wins: number;
  cells: number;
  active: boolean;
}) {
  return (
    <div
      data-active={active}
      className={`flex-1 min-w-0 rounded-2xl px-3 py-1.5 text-white transition-shadow ${
        team === 'green' ? 'bg-[#0f6b31]' : 'bg-[#b03c08]'
      } ${active ? 'ring-3 ring-amber-300' : ''}`}
    >
      <div className="font-display font-black text-sm max-[380px]:text-xs sm:text-base truncate">
        {team === 'green' ? '↕' : '↔'} {name}
      </div>
      <div className="flex items-center gap-3.5 font-display font-black text-lg leading-tight tabular-nums">
        <span className="inline-flex items-center gap-1.5" title="الخلايا">
          <span className="hex w-3.5 h-4 bg-white" aria-hidden="true" />
          <span aria-label={`${cells} خلايا`}>{cells}</span>
        </span>
        <span className="inline-flex items-center gap-1.5" title="الجولات المكسوبة">
          <Trophy className="w-4 h-4 text-amber-200" aria-hidden="true" />
          <span aria-label={`${wins} جولات مكسوبة`}>{wins}</span>
        </span>
      </div>
    </div>
  );
}

function IconButton({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      aria-label={label}
      className="key w-10 h-10 text-slate-100"
    >
      {children}
    </button>
  );
}

/* ============================================================================
 * MODALS (NAME, QR SHARE, RULES)
 * ========================================================================== */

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
    <div className="fixed inset-0 z-50 bg-[#050A14]/88 flex items-start justify-center overflow-y-auto p-4">
      <form
        onSubmit={submit}
        className="studio-card animate-modal-enter my-auto w-full max-w-sm rounded-3xl p-6 space-y-4"
      >
        <h2 className="font-display font-black text-2xl text-white text-center">
          أهلاً بك! ما اسمك؟
        </h2>
        <input
          id="player-name-input"
          autoFocus
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={20}
          autoComplete="nickname"
          placeholder="اكتب اسمك في اللعبة"
          className="w-full rounded-2xl bg-[#091122] border border-slate-600 focus:border-amber-400 outline-none px-4 py-3.5 text-lg font-bold text-white text-center"
        />
        <button
          id="player-join-submit-btn"
          type="submit"
          disabled={busy || !name.trim()}
          className="key key-gold w-full py-3.5 text-lg"
        >
          دخول الغرفة
        </button>
        {error && <p className="text-center text-rose-400 font-bold text-sm">{error}</p>}
      </form>
    </div>
  );
}

function QrModal({ code, onClose }: { code: string; onClose: () => void }) {
  const url = roomUrl(code);
  const [copied, setCopied] = useState(false);
  const message = `تعال العب معنا «حروف مع فارس»! الرابط: ${url} — الرمز: ${code}`;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      /* ignore */
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#050A14]/85 flex items-start justify-center overflow-y-auto p-4"
      onClick={onClose}
    >
      <div
        className="studio-card animate-modal-enter my-auto w-full max-w-md rounded-3xl p-6 text-center space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="font-display font-black text-xl text-white">دعوة الأصحاب للغرفة</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="w-9 h-9 rounded-xl bg-[#0D162B] border border-slate-700 text-slate-300 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <img
          src={`/qr/${code}.svg`}
          alt="باركود الغرفة"
          className="w-48 h-48 mx-auto rounded-2xl bg-white p-2.5 shadow-lg"
        />

        <div>
          <div className="text-xs text-slate-400">رمز الغرفة المباشر</div>
          <div
            className="font-display font-black text-4xl tracking-[0.22em] text-amber-300 mt-1"
            dir="ltr"
          >
            {code}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <a
            href={`https://wa.me/?text=${encodeURIComponent(message)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-xl bg-[#25D366] hover:opacity-95 text-[#0B1221] py-3 text-sm font-display font-black flex items-center justify-center"
          >
            إرسال واتساب
          </a>
          <button
            type="button"
            onClick={copy}
            className="rounded-xl bg-[#162443] border border-slate-600 hover:border-amber-400 py-3 text-sm font-display font-bold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            {copied ? (
              <Check className="w-4 h-4 text-emerald-400" />
            ) : (
              <Copy className="w-4 h-4" />
            )}
            <span>{copied ? 'تم النسخ' : 'نسخ الرابط'}</span>
          </button>
        </div>

        <a
          href={`/r/${code}?display=1`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center justify-center gap-1.5 text-xs text-sky-300 hover:underline pt-1"
        >
          <Tv className="w-4 h-4" />
          <span>فتح شاشة عرض للتلفزيون أو اللابتوب</span>
        </a>
      </div>
    </div>
  );
}

function RulesOverlay({
  judging,
  presenterReads,
  greenName,
  orangeName,
  onClose,
}: {
  judging: RoomView['settings']['judging'];
  presenterReads: boolean;
  greenName: string;
  orangeName: string;
  onClose: () => void;
}) {
  return (
    <div
      className="fixed inset-0 z-50 bg-[#050A14]/85 flex items-start justify-center overflow-y-auto p-4"
      onClick={onClose}
    >
      <div
        className="studio-card animate-modal-enter my-auto w-full max-w-lg rounded-3xl p-6 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <h2 className="font-display font-black text-xl text-white">كيف نلعب؟</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="w-9 h-9 rounded-xl bg-[#0D162B] border border-slate-700 text-slate-300 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <ol className="space-y-2.5 text-sm text-slate-300 list-decimal ps-5 leading-relaxed">
          <li>
            <b className="text-emerald-400">{greenName} (↕)</b> يوصّل اللوحة من الحد العلوي إلى
            السفلي، و<b className="text-orange-400">{orangeName} (↔)</b> من الحد الأيمن إلى الأيسر.
          </li>
          <li>
            الفريق صاحب الدور يختار الحرف،{' '}
            {presenterReads
              ? 'ويظهر السؤال للمقدّم وحده ويقرؤه عليكم بصوته. الإجابة تبدأ بنفس الحرف.'
              : 'ويظهر سؤال تبدأ إجابته بنفس الحرف.'}
          </li>
          <li>
            {presenterReads ? (
              <>
                يفتح الجرس <b>لكل أعضاء الفريقين</b> مع أول كلمة يقرؤها المقدّم. تقدر تقاطعه، وإذا
                ضغطت يسكت وينتظر جوابك.
              </>
            ) : (
              <>
                يُقفل الجرس لثوانٍ قصيرة لقراءة السؤال بعدل، ثم يفتح <b>لكل أعضاء الفريقين</b>.
              </>
            )}
          </li>
          <li>
            {judging === 'auto'
              ? 'من يضغط الجرس يكتب الإجابة على جواله (مع تسامح ذكي مع الهمزات و«ال» والألقاب).'
              : 'من يضغط الجرس يجيب بصوته، والمقدّم يحكم صح أو خطأ.'}
          </li>
          <li>
            <b>إذا أخطأ أو خلص وقته</b>، ينفتح الجرس للفريق الآخر إذا يبون يجاوبون
            {presenterReads ? '، ويعيد لهم المقدّم السؤال كاملاً' : ''}.
          </li>
          <li>
            <b>وإذا ما جاوبوا</b>، يصير الوقت مفتوحاً للكل: أول واحد يضغط يجاوب، من أي فريق
            {judging === 'host' ? '، حتى تطلع الإجابة أو يتخطى المقدّم' : ''}.
          </li>
          <li>
            <b>اللي يجاوب صح يتمسك بالاختيار</b> ويختار الحرف الجاي. وإذا ما جاوب أحد، ينتقل الدور
            للفريق الثاني ويتغير حرف الخلية.
          </li>
        </ol>

        <button
          type="button"
          onClick={onClose}
          className="key key-gold w-full py-3.5"
        >
          واضح، يلا نلعب!
        </button>
      </div>
    </div>
  );
}

function DisplayJoinBadge({ code }: { code: string }) {
  return (
    <div
      className="fixed bottom-3 left-3 z-40 rounded-2xl bg-white p-2 shadow-2xl flex items-center gap-2.5"
      dir="ltr"
    >
      <img src={`/qr/${code}.svg`} alt="" className="w-20 h-20" />
      <div className="pe-2 text-[#0B1221]">
        <div className="text-[11px] font-bold">انضم للغرفة</div>
        <div className="font-display font-black text-2xl tracking-widest">{code}</div>
      </div>
    </div>
  );
}

/* ============================================================================
 * LOBBY SCREEN (CLEAN, COMPACT & SCANNABLE)
 * ========================================================================== */

function Lobby({
  state,
  actions,
  display,
  onOpenQr,
}: {
  state: RoomView;
  actions: Actions;
  display: boolean;
  onOpenQr: () => void;
}) {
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
    <div
      className={`w-full max-w-5xl mx-auto px-3 sm:px-5 py-4 space-y-4 ${
        display ? '' : 'pb-28'
      }`}
    >
      {/* Invite Bar (Big QR on TV, sleek compact bar on Phones) */}
      <InviteStrip code={state.code} display={display} onOpenQr={onOpenQr} />

      {host && (
        <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-200 flex items-center justify-between gap-2 flex-wrap">
          <span>
            🎤 <b>{presenter ? presenter.name : 'صاحب الغرفة'}</b> هو المقدّم المحايد.{' '}
            {isOral(state)
              ? 'السؤال يظهر له وحده ويقرؤه عليكم، فاسمعوه زين!'
              : 'يرى الإجابة ويحكم شفهياً.'}
          </span>
        </div>
      )}

      {me && !me.isPresenter && me.seat === 'spectator' && (
        <div className="rounded-2xl border border-sky-400/50 bg-sky-500/12 px-4 py-3 font-bold text-sky-100">
          أنت متفرج، وما يطلع لك الجرس. اختر فريقك من تحت عشان تلعب.
        </div>
      )}

      {/* Side-by-side Green & Orange Team Cards with inline rename for Owner */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <TeamCard
          team="green"
          teamName={state.settings.greenName}
          players={green}
          state={state}
          actions={actions}
        />
        <TeamCard
          team="orange"
          teamName={state.settings.orangeName}
          players={orange}
          state={state}
          actions={actions}
        />
      </div>

      {spectators.length > 0 && (
        <div className="studio-card rounded-2xl p-3.5">
          <div className="text-xs font-bold text-slate-400 mb-2">المتفرجون</div>
          <div className="flex flex-wrap gap-2">
            {spectators.map((p) => (
              <PlayerChip key={p.id} p={p} state={state} actions={actions} />
            ))}
          </div>
        </div>
      )}

      {me && !me.isPresenter && me.seat !== 'spectator' && (
        <div className="text-center">
          <button
            type="button"
            onClick={() => actions.setSeat('spectator')}
            className="min-h-11 px-4 text-sm text-slate-300 hover:text-white underline underline-offset-4 cursor-pointer"
          >
            أبي أتفرج بس (بدون جرس)
          </button>
        </div>
      )}

      {display ? (
        <div className="studio-card rounded-2xl p-4 text-center text-sky-200 font-bold">
          شاشة العرض جاهزة — تبدأ الجولة فور ضغط صاحب الغرفة على «ابدأ اللعبة».
        </div>
      ) : owner ? (
        <OwnerSettings state={state} actions={actions} />
      ) : (
        <GuestSettingsSummary state={state} />
      )}

      {!display && (
        <div
          className="fixed bottom-0 inset-x-0 z-30 bg-[#0A1224]/95 backdrop-blur-xs border-t border-slate-800 px-3 py-3"
          style={{ paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))' }}
        >
          <div className="max-w-5xl mx-auto">
            {owner ? (
              <div className="flex gap-2.5">
                <button
                  id="lobby-start-game-btn"
                  type="button"
                  onClick={() => actions.start()}
                  disabled={!canStart}
                  className="key key-gold flex-1 py-3.5 text-xl"
                >
                  <Play className="w-5 h-5 fill-current" />
                  <span>ابدأ اللعبة</span>
                </button>
                <button
                  type="button"
                  onClick={() => actions.shuffleTeams()}
                  title="خلط اللاعبين عشوائياً بين الفريقين"
                  aria-label="خلط الفرق"
                  className="key px-5 text-sm"
                >
                  <Shuffle className="w-4 h-4" />
                  <span className="hidden sm:inline">خلط الفرق</span>
                </button>
              </div>
            ) : (
              <div className="text-center font-display font-bold text-slate-200 py-1.5">
                ⏳ بانتظار <span className="text-amber-300">{ownerName}</span> لبدء الجولة…
              </div>
            )}
            {owner && !canStart && (
              <p className="text-xs text-slate-400 text-center mt-1.5">
                يلزم وجود لاعب واحد على الأقل في كل فريق لبدء الجولة.
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function InviteStrip({
  code,
  display,
  onOpenQr,
}: {
  code: string;
  display: boolean;
  onOpenQr: () => void;
}) {
  const url = roomUrl(code);
  const [copied, setCopied] = useState(false);
  const message = `تعال العب معنا «حروف مع فارس»! الرابط: ${url} — الرمز: ${code}`;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      /* ignore */
    }
  };

  const nativeShare = () => {
    if (navigator.share) {
      navigator.share({ title: 'حروف مع فارس', text: message, url }).catch(() => {});
    } else {
      copy();
    }
  };

  if (display) {
    return (
      <div className="studio-card rounded-3xl p-6 flex flex-col sm:flex-row items-center gap-6 justify-center">
        <img
          src={`/qr/${code}.svg`}
          alt="باركود الغرفة"
          className="w-52 h-52 rounded-2xl bg-white p-2.5"
        />
        <div className="text-center sm:text-start space-y-1.5">
          <div className="font-display font-black text-2xl text-white">
            امسح الباركود من جوالك للانضمام
          </div>
          <div className="text-slate-400 text-sm">أو افتح الصفحة الرئيسية وأدخل الرمز:</div>
          <div
            className="font-display font-black text-6xl tracking-[0.2em] text-amber-300 pt-1"
            dir="ltr"
          >
            {code}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="studio-card rounded-2xl p-3.5 sm:p-4 flex flex-col sm:flex-row items-center justify-between gap-3">
      <div className="flex items-center gap-3 w-full sm:w-auto justify-between sm:justify-start">
        <div>
          <span className="text-[11px] text-slate-400 block">رمز الغرفة للأصحاب</span>
          <span
            className="font-display font-black text-2xl sm:text-3xl tracking-[0.22em] text-amber-300"
            dir="ltr"
          >
            {code}
          </span>
        </div>

        <button
          type="button"
          onClick={onOpenQr}
          className="key px-3.5 py-2.5 text-sm"
        >
          <QrCode className="w-4 h-4 text-amber-300" />
          <span>الباركود</span>
        </button>
      </div>

      <div className="flex items-center gap-2 w-full sm:w-auto">
        <a
          href={`https://wa.me/?text=${encodeURIComponent(message)}`}
          target="_blank"
          rel="noopener noreferrer"
          className="key flex-1 sm:flex-none px-4 py-3 text-sm text-[#0B1221] [--face:#25D366] [--edge:#128040]"
        >
          واتساب
        </a>
        <button
          type="button"
          onClick={copy}
          className="key flex-1 sm:flex-none px-3.5 py-3 text-sm"
        >
          {copied ? (
            <Check className="w-4 h-4 text-emerald-400" />
          ) : (
            <Copy className="w-4 h-4" />
          )}
          <span>{copied ? 'تم النسخ' : 'نسخ الرابط'}</span>
        </button>
        <button
          type="button"
          onClick={nativeShare}
          aria-label="مشاركة"
          className="key px-4 py-3"
        >
          <Share2 className="w-4 h-4" />
        </button>
        <a
          href={`/r/${code}?display=1`}
          target="_blank"
          rel="noopener noreferrer"
          title="فتح شاشة عرض للتلفزيون"
          className="key hidden md:inline-flex px-3.5 py-3 text-sm text-sky-200"
        >
          <Tv className="w-4 h-4" />
          <span>شاشة عرض</span>
        </a>
      </div>
    </div>
  );
}

function TeamCard({
  team,
  teamName,
  players,
  state,
  actions,
}: {
  team: Team;
  teamName: string;
  players: PlayerView[];
  state: RoomView;
  actions: Actions;
}) {
  const me = state.me;
  const isOwner = !!me?.isOwner;
  const canJoin = !!me && !me.isPresenter && me.seat !== team;
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(teamName);

  useEffect(() => {
    setDraft(teamName);
  }, [teamName]);

  const saveName = () => {
    setEditing(false);
    const trimmed = draft.trim();
    if (trimmed && trimmed !== teamName) {
      actions.updateSettings(
        team === 'green' ? { greenName: trimmed } : { orangeName: trimmed }
      );
    } else {
      setDraft(teamName);
    }
  };

  return (
    <div className={`studio-card rounded-2xl border ${TEAM_BORDER[team]} p-4 flex flex-col gap-3`}>
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0 flex-1">
          {editing ? (
            <input
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onBlur={saveName}
              onKeyDown={(e) => {
                if (e.key === 'Enter') saveName();
              }}
              autoFocus
              maxLength={18}
              className="w-full rounded-lg bg-[#091122] border border-amber-400 px-2.5 py-1 text-base font-display font-black text-white outline-none"
            />
          ) : (
            <div className="flex items-center gap-1.5">
              <h3 className={`font-display font-black text-xl truncate ${TEAM_TEXT[team]}`}>
                {team === 'green' ? '↕' : '↔'} {teamName}
              </h3>
              {isOwner && (
                <button
                  type="button"
                  onClick={() => setEditing(true)}
                  title="تعديل اسم الفريق"
                  className="text-slate-400 hover:text-amber-300 p-1 cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}
          <div className="text-sm text-slate-300">
            {team === 'green' ? 'يوصل من فوق لتحت' : 'يوصل من اليمين لليسار'}
          </div>
        </div>
        <span className="rounded-full bg-[#091122] border border-slate-700 px-2.5 py-0.5 text-xs font-bold text-slate-300 tabular-nums">
          {players.length} لاعب
        </span>
      </div>

      <div className="flex flex-wrap gap-2 min-h-[38px] items-center">
        {players.length === 0 && (
          <span className="text-xs text-slate-500">بانتظار انضمام لاعبين…</span>
        )}
        {players.map((p) => (
          <PlayerChip key={p.id} p={p} state={state} actions={actions} />
        ))}
      </div>

      {canJoin && (
        <button
          type="button"
          onClick={() => actions.setSeat(team)}
          className={`key key-${team} mt-auto w-full py-3 text-base`}
        >
          انضم إلى {teamName}
        </button>
      )}
    </div>
  );
}

function PlayerChip({
  p,
  state,
  actions,
}: {
  p: PlayerView;
  state: RoomView;
  actions: Actions;
}) {
  const me = state.me;
  const isMe = me?.id === p.id;
  const ownerControls = !!me?.isOwner && !isMe && !state.game;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-base ${
        isMe
          ? 'border-amber-400 bg-amber-400/12 text-white'
          : 'border-slate-700 bg-[#091122] text-slate-200'
      } ${p.online ? '' : 'opacity-50'}`}
    >
      <span
        className={`w-2 h-2 rounded-full ${p.online ? 'bg-emerald-400' : 'bg-slate-500'}`}
      />
      {p.isOwner && <Crown className="w-3.5 h-3.5 text-amber-400" aria-label="صاحب الغرفة" />}
      <span className="font-bold">{p.name}</span>
      {isMe && <span className="text-[10px] text-amber-300 font-bold">(أنت)</span>}
      {p.correct > 0 && <span className="text-[11px] text-amber-300">✓{p.correct}</span>}
      {ownerControls && (
        <>
          <button
            type="button"
            title="نقل ملكية الغرفة إليه"
            onClick={() => actions.transferOwner(p.id)}
            className="p-2 -my-1.5 text-slate-300 hover:text-amber-300 cursor-pointer"
          >
            <Crown className="w-4 h-4" />
          </button>
          <button
            type="button"
            title="إخراج من الغرفة"
            onClick={() => actions.kick(p.id)}
            className="p-2 -my-1.5 -me-2 text-slate-300 hover:text-rose-400 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </>
      )}
    </span>
  );
}

function OwnerSettings({ state, actions }: { state: RoomView; actions: Actions }) {
  const s = state.settings;
  const pill = (active: boolean) =>
    `rounded-xl border-2 px-3 py-2.5 text-sm font-bold transition-colors cursor-pointer ${
      active
        ? 'border-amber-400 bg-amber-400/15 text-amber-200'
        : 'border-slate-700 bg-[#091122] text-slate-300 hover:border-slate-500'
    }`;

  const toggleCategory = (cat: RealCategory) => {
    const exists = s.categories.includes(cat);
    if (exists && s.categories.length <= 1) return;
    const next = exists ? s.categories.filter((c) => c !== cat) : [...s.categories, cat];
    actions.updateSettings({ categories: next });
  };

  return (
    <div className="studio-card rounded-2xl p-4 sm:p-5 space-y-4">
      <h2 className="font-display font-black text-base sm:text-lg text-white">إعدادات الجولة</h2>

      {/* Judging Mode */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <button
          type="button"
          className={pill(s.judging === 'auto') + ' text-start p-3'}
          onClick={() => actions.updateSettings({ judging: 'auto' })}
        >
          <div className="font-display font-extrabold text-base text-white">
            ⚡ حكم تلقائي (الكل يلعب)
          </div>
          <div className="text-[13px] font-normal text-slate-300 mt-0.5">
            من يضغط الجرس يكتب الإجابة والسيرفر يصححها بذكاء.
          </div>
        </button>

        <button
          type="button"
          className={pill(s.judging === 'host') + ' text-start p-3'}
          onClick={() => actions.updateSettings({ judging: 'host' })}
        >
          <div className="font-display font-extrabold text-base text-white">
            🎤 مع مقدّم (أنت تدير الجلسة)
          </div>
          <div className="text-[13px] font-normal text-slate-300 mt-0.5">
            تظهر لك الإجابة وتحكم صح أو خطأ على إجاباتهم الصوتية.
          </div>
        </button>
      </div>

      {/* Who sees the question (presenter mode only) */}
      {s.judging === 'host' && (
        <div className="space-y-1.5">
          <div className="text-sm font-bold text-slate-300">مين يشوف السؤال؟</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              id="setting-presenter-reads"
              type="button"
              aria-pressed={s.presenterReads}
              className={pill(s.presenterReads) + ' text-start p-3'}
              onClick={() => actions.updateSettings({ presenterReads: true })}
            >
              <div className="font-display font-extrabold text-base text-white">
                🤫 المقدّم فقط، ويقرؤه لهم
              </div>
              <div className="text-[13px] font-normal text-slate-300 mt-0.5">
                ما يظهر السؤال عند أحد غيرك. اللي يضغط الجرس تسكت وتنتظر جوابه.
              </div>
            </button>
            <button
              id="setting-everyone-reads"
              type="button"
              aria-pressed={!s.presenterReads}
              className={pill(!s.presenterReads) + ' text-start p-3'}
              onClick={() => actions.updateSettings({ presenterReads: false })}
            >
              <div className="font-display font-extrabold text-base text-white">
                👀 الكل يقرأ السؤال
              </div>
              <div className="text-[13px] font-normal text-slate-300 mt-0.5">
                يظهر السؤال على جوالات اللاعبين وشاشة العرض.
              </div>
            </button>
          </div>
        </div>
      )}

      {/* Board Size & Answer Seconds */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <div className="space-y-1.5">
          <div className="text-sm font-bold text-slate-300">مقاس اللوحة</div>
          <div className="flex gap-2">
            {([4, 5, 6] as const).map((n) => (
              <button
                key={n}
                type="button"
                className={pill(s.boardSize === n) + ' flex-1 tabular-nums'}
                onClick={() => actions.updateSettings({ boardSize: n })}
                dir="ltr"
              >
                {n} × {n}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="text-sm font-bold text-slate-300">مهلة الإجابة</div>
          <div className="flex gap-2">
            {ANSWER_SECONDS.map((n) => (
              <button
                key={n}
                type="button"
                className={pill(s.answerSeconds === n) + ' flex-1 tabular-nums'}
                onClick={() => actions.updateSettings({ answerSeconds: n })}
              >
                {n}ث
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Multi-Select Categories */}
      <div className="space-y-2 pt-1 border-t border-slate-800/80">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <span className="text-sm font-bold text-slate-300">
            أنواع وتصنيفات الأسئلة (اختيار متعدد)
          </span>
          <div className="flex items-center gap-2 text-xs">
            <button
              type="button"
              onClick={() => actions.updateSettings({ categories: [...ALL_REAL_CATEGORIES] })}
              className="text-amber-300 hover:underline font-bold cursor-pointer"
            >
              تحديد الكل
            </button>
            <span className="text-slate-600">·</span>
            <button
              type="button"
              onClick={() => actions.updateSettings({ categories: [...GLOBAL_CATEGORIES] })}
              className="text-sky-300 hover:underline font-bold cursor-pointer"
            >
              عام وعالمي فقط
            </button>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {REAL_CATEGORY_META.map((cat) => {
            const active = s.categories.includes(cat.id);
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => toggleCategory(cat.id)}
                className={`px-3.5 py-2.5 rounded-xl border text-sm font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                  active
                    ? 'border-amber-400 bg-amber-500/18 text-amber-200'
                    : 'border-slate-700 bg-[#091122] text-slate-300 hover:border-slate-500'
                }`}
              >
                {active && <Check className="w-3.5 h-3.5 text-amber-400" />}
                <span>{cat.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function GuestSettingsSummary({ state }: { state: RoomView }) {
  const s = state.settings;
  const activeLabels = REAL_CATEGORY_META.filter((c) => s.categories.includes(c.id)).map(
    (c) => c.label
  );
  return (
    <div className="studio-card rounded-2xl p-3.5 text-sm text-slate-300 flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5">
      <span>
        الحكم: <b className="text-white">{s.judging === 'auto' ? 'تلقائي' : isOral(state) ? 'المقدّم يقرأ السؤال' : 'مع مقدّم'}</b>
      </span>
      <span className="text-slate-600">·</span>
      <span>
        اللوحة: <b className="text-white" dir="ltr">{s.boardSize}×{s.boardSize}</b>
      </span>
      <span className="text-slate-600">·</span>
      <span>
        الوقت: <b className="text-white">{s.answerSeconds}ث</b>
      </span>
      <span className="text-slate-600">·</span>
      <span className="text-amber-300 font-bold">
        {s.categories.length === ALL_REAL_CATEGORIES.length
          ? 'جميع التصنيفات'
          : activeLabels.join('، ')}
      </span>
    </div>
  );
}

/* ============================================================================
 * ACTIVE GAMEPLAY SCREEN (ZERO OVERLAP ON MOBILE, STUDIO SPLIT ON DESKTOP/TV)
 * ========================================================================== */

function GameScreen({
  state,
  actions,
  clockOffset,
  display,
}: {
  state: RoomView;
  actions: Actions;
  clockOffset: number;
  display: boolean;
}) {
  const g = state.game!;
  const me = state.me;
  const q = g.question;
  const greenName = state.settings.greenName;
  const orangeName = state.settings.orangeName;
  const teamLabel = (t: Team) => (t === 'green' ? greenName : orangeName);

  const [peekBoardOnMobile, setPeekBoardOnMobile] = useState(false);
  const [inspectBoardOnOver, setInspectBoardOnOver] = useState(false);

  // Reset mobile peek whenever the question moves on (new letter, someone buzzed, result)
  useEffect(() => {
    setPeekBoardOnMobile(false);
  }, [q?.cellId, q?.stage, g.phase]);

  useEffect(() => {
    if (g.phase !== 'over') setInspectBoardOnOver(false);
  }, [g.phase]);

  const picker = g.picker;
  const iAmPicker = !!me && !!picker && picker.id === me.id;
  const canPick =
    !!me && g.phase === 'pick' && (iAmPicker || me.isPresenter || (!picker && me.isOwner));

  let banner: ReactNode;
  let bannerClass = 'bg-[#101B33] border-slate-700 text-slate-100';
  if (g.phase === 'pick') {
    if (iAmPicker) {
      banner = <>دورك يا {me?.name}! اختر حرف من اللوحة</>;
      bannerClass = 'bg-amber-400 border-amber-200 text-[#0B1221]';
    } else {
      const who = <b className={TEAM_TEXT[g.turn]}>{picker ? picker.name : teamLabel(g.turn)}</b>;
      banner = me?.isPresenter ? (
        <>الاختيار عند {who}، اضغط الحرف المطلوب</>
      ) : (
        <>الاختيار عند {who}</>
      );
      bannerClass = `bg-[#101B33] ${TEAM_BORDER[g.turn]} text-slate-100`;
    }
  } else if (g.phase === 'over' && g.winner) {
    banner = <>حسمها {teamLabel(g.winner)} بمسار متصل!</>;
    bannerClass =
      g.winner === 'green'
        ? 'bg-emerald-700 border-emerald-400 text-white'
        : 'bg-orange-700 border-orange-400 text-white';
  } else {
    banner = (
      <>
        حرف «{q?.letter}» · {q?.categoryLabel}
      </>
    );
  }

  // On mobile (< lg), hide the board column during an active question unless the player taps "معاينة اللوحة"
  const hideBoardOnMobile = !!q && !display && !peekBoardOnMobile;

  return (
    <div className="flex-1 min-h-0 flex flex-col lg:flex-row">
      {/* Hex Board Stage */}
      <div
        className={`${
          hideBoardOnMobile ? 'hidden lg:flex' : 'flex'
        } flex-1 min-h-0 flex-col items-center overflow-y-auto px-2 sm:px-5 pt-3 pb-5 gap-3`}
      >
        <div className="shrink-0 w-full max-w-2xl flex items-center gap-2">
          <div
            id="turn-banner"
            className={`flex-1 rounded-2xl border-2 px-4 py-3 text-center font-display font-black ${
              display ? 'text-3xl' : 'text-lg sm:text-xl'
            } ${bannerClass}`}
          >
            {banner}
          </div>

          {q && !display && peekBoardOnMobile && (
            <button
              type="button"
              onClick={() => setPeekBoardOnMobile(false)}
              className="key key-gold lg:hidden shrink-0 px-4 py-3.5 text-sm"
            >
              العودة للسؤال
            </button>
          )}
        </div>

        <div
          className={`shrink-0 my-auto lg:my-0 lg:shrink lg:flex-1 lg:min-h-0 w-full flex items-center justify-center ${
            display ? 'max-w-4xl' : 'max-w-2xl lg:max-w-4xl'
          }`}
        >
          <HexBoard
            cells={g.cells}
            size={g.size}
            greenTeamName={greenName}
            orangeTeamName={orangeName}
            selectedCellId={q && q.stage !== 'resolved' ? q.cellId : null}
            winningPath={g.winningPath}
            winner={g.winner}
            editMode={false}
            disabled={!canPick || display}
            highlightOpen={canPick && !display}
            onCellClick={(cell) => {
              if (cell.owner === 'neutral') actions.pick(cell.id);
            }}
          />
        </div>

        {g.phase === 'pick' && me && !me.isPresenter && me.seat === 'spectator' && (
          <JoinTeamCard state={state} actions={actions} />
        )}
        {!q && !display && (g.phase !== 'over' || inspectBoardOnOver) && (
          <div className="shrink-0 w-full max-w-2xl empty:hidden">
            <UndoButton state={state} actions={actions} />
          </div>
        )}
        {/* On phones the peeked board leaves its room to the buzzer */}
        <div className={`shrink-0 w-full max-w-2xl ${peekBoardOnMobile ? 'hidden lg:block' : ''}`}>
          <TeamRosters state={state} pickerId={g.phase === 'pick' ? (picker?.id ?? null) : null} />
        </div>
        {q && peekBoardOnMobile && me && !me.isPresenter && q.stage !== 'resolved' && (
          <div className="lg:hidden shrink-0 w-full">
            <BuzzerDock state={state} actions={actions} clockOffset={clockOffset} />
          </div>
        )}
        {g.phase === 'over' && inspectBoardOnOver && (
          <button
            type="button"
            onClick={() => setInspectBoardOnOver(false)}
            className="key key-gold shrink-0 px-6 py-3 text-base"
          >
            إظهار بطاقة الفوز والنتائج
          </button>
        )}
      </div>

      {/* Dedicated Question & Buzzer Stage (Side panel on Desktop/TV, clean full view on Mobile) */}
      {q && (!peekBoardOnMobile || display) && (
        <QuestionStage
          state={state}
          actions={actions}
          clockOffset={clockOffset}
          display={display}
          onPeekBoard={() => setPeekBoardOnMobile(true)}
        />
      )}

      {/* Celebratory Round Over Overlay (with option to inspect the winning board!) */}
      {g.phase === 'over' && !inspectBoardOnOver && (
        <RoundOver
          state={state}
          actions={actions}
          display={display}
          onInspectBoard={() => setInspectBoardOnOver(true)}
        />
      )}
    </div>
  );
}

/** Who is on each team, who is choosing now, and each player's right answers. */
function TeamRosters({ state, pickerId }: { state: RoomView; pickerId: string | null }) {
  return (
    <div className="grid grid-cols-2 gap-2.5">
      {(['green', 'orange'] as const).map((team) => (
        <ul
          key={team}
          aria-label={team === 'green' ? state.settings.greenName : state.settings.orangeName}
          className={`rounded-2xl border ${TEAM_BORDER[team]} bg-[#0B1528]/80 p-2 flex flex-wrap content-start gap-1.5`}
        >
          {state.players
            .filter((p) => p.seat === team)
            .map((p) => (
              <li
                key={p.id}
                className={`max-w-full inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-sm font-bold ${
                  p.id === pickerId
                    ? 'bg-amber-400 text-[#0B1221]'
                    : p.id === state.me?.id
                      ? 'bg-slate-100 text-[#0B1221]'
                      : 'bg-[#1a294a] text-slate-100'
                } ${p.online ? '' : 'opacity-45'}`}
              >
                <span className="truncate">{p.name}</span>
                {p.correct > 0 && (
                  <span className="tabular-nums" aria-label={`${p.correct} إجابات صحيحة`}>
                    ✓{p.correct}
                  </span>
                )}
              </li>
            ))}
        </ul>
      ))}
    </div>
  );
}

/* ============================================================================
 * QUESTION & BUZZER STAGE
 * ========================================================================== */

function QuestionStage({
  state,
  actions,
  clockOffset,
  display,
  onPeekBoard,
}: {
  state: RoomView;
  actions: Actions;
  clockOffset: number;
  display: boolean;
  onPeekBoard: () => void;
}) {
  const g = state.game!;
  const q = g.question!;
  const me = state.me;
  const greenName = state.settings.greenName;
  const orangeName = state.settings.orangeName;
  const teamLabel = (t: Team) => (t === 'green' ? greenName : orangeName);

  const { seconds } = usePreciseTimer(q.stage === 'resolved' ? null : q.deadline, clockOffset);
  const { msLeft: openMsLeft, seconds: openInSec } = usePreciseTimer(
    q.stage === 'buzz' ? q.buzzOpensAt : null,
    clockOffset
  );

  const reading = q.stage === 'buzz' && openMsLeft > 0;
  const wasReading = useRef(reading);
  useEffect(() => {
    if (wasReading.current && !reading && q.stage === 'buzz') {
      soundEngine.playTick(true);
    }
    wasReading.current = reading;
  }, [reading, q.stage]);

  const presenter = !!me?.isPresenter;
  const oral = isOral(state);
  const presenterOffline =
    oral && q.stage !== 'resolved' && !state.players.some((p) => p.isOwner && p.online);

  // The presenter is looking at the text while reading, so a buzz also has to be felt (Android only).
  useEffect(() => {
    if (presenter && oral && q.stage === 'answer') navigator.vibrate?.([180, 70, 180]);
  }, [presenter, oral, q.stage]);
  const myTeam: Team | null = !me || me.seat === 'spectator' ? null : me.seat;
  const auto = state.settings.judging === 'auto';
  const iAmAnswering = !!me && q.stage === 'answer' && q.answeringPlayerId === me.id;

  const maxTimerSec =
    q.stage === 'buzz'
      ? { first: 25, second: 10, open: 30 }[q.chance]
      : state.settings.answerSeconds;

  const myTeamVotedSwap = myTeam ? q.swapVotes[myTeam] : false;
  const otherTeamVotedSwap = myTeam
    ? q.swapVotes[myTeam === 'green' ? 'orange' : 'green']
    : false;
  const voteCount = (q.swapVotes.green ? 1 : 0) + (q.swapVotes.orange ? 1 : 0);

  return (
    <section
      aria-label={`سؤال حرف ${q.letter}`}
      className="flex-1 min-h-0 lg:flex-none lg:w-[460px] xl:w-[500px] lg:border-s border-slate-800/90 bg-[#0C162B]/95 flex flex-col"
    >
      {/* Top Progress Bar */}
      <div className="h-2 w-full bg-slate-800/90 shrink-0">
        {seconds !== null && !reading && (
          <div
            className={`h-full transition-all duration-150 ${
              seconds <= 4
                ? 'bg-rose-500'
                : q.answeringTeam === 'green'
                  ? 'bg-emerald-500'
                  : q.answeringTeam === 'orange'
                    ? 'bg-orange-500'
                    : 'bg-amber-400'
            }`}
            style={{ width: `${Math.min(100, (seconds / maxTimerSec) * 100)}%` }}
          />
        )}
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 short:py-2.5 flex flex-col gap-4 short:gap-2.5 max-w-xl w-full mx-auto">
        {/* Top Meta Bar: Letter Hex + Category + Timer + Mobile Peek Board */}
        <div className="shrink-0 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="hex w-14 h-16 short:w-10 short:h-[2.9rem] shrink-0 bg-amber-400 text-[#0B1221] font-display font-black text-3xl short:text-xl flex items-center justify-center">
              {q.letter}
            </div>
            <div className="min-w-0">
              <div className="font-display font-black text-lg text-white truncate">
                حرف «{q.letter}»
              </div>
              <div className="text-sm text-slate-300 truncate">{q.categoryLabel}</div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {!display && (
              <button
                type="button"
                onClick={onPeekBoard}
                className="key lg:hidden px-3.5 h-11 text-sm"
              >
                <MapIcon className="w-3.5 h-3.5 text-amber-300" />
                <span>اللوحة</span>
              </button>
            )}
            {seconds !== null && !reading && (
              <div
                className={`min-w-16 h-11 rounded-xl border-2 px-3 font-display font-black text-2xl tabular-nums flex items-center justify-center ${
                  seconds <= 4
                    ? 'border-rose-500/70 bg-rose-500/12 text-rose-300'
                    : 'border-slate-700 bg-[#091122] text-amber-300'
                }`}
              >
                {seconds}
              </div>
            )}
          </div>
        </div>

        {/* Center Question Card & Status */}
        <div className="my-auto space-y-4">
          {/* Presenter who is reading aloud: stop now, someone buzzed */}
          {presenter && oral && q.stage === 'answer' && q.answeringTeam && (
            <div
              id="presenter-hush"
              role="alert"
              className={`animate-modal-enter rounded-3xl px-4 py-4 short:py-2.5 text-center text-white ${TEAM_BG[q.answeringTeam]}`}
            >
              <div className="font-display font-black text-3xl">🤫 اسكت!</div>
              <div className="font-display font-bold text-lg mt-1">
                انتظر جواب {q.answeringName} ({teamLabel(q.answeringTeam)})
              </div>
            </div>
          )}

          {q.text !== null ? (
            <div className="studio-card rounded-3xl p-5 sm:p-6 short:p-4">
              <p
                className={`font-display font-extrabold text-white leading-relaxed text-center [text-wrap:balance] ${
                  display ? 'text-3xl sm:text-4xl' : 'text-xl sm:text-2xl short:text-lg short:leading-snug'
                }`}
              >
                {q.text}
              </p>
            </div>
          ) : (
            q.stage !== 'resolved' && (
              <ListenCard
                stage={q.stage}
                chance={q.chance}
                chanceTeamName={q.buzzTeam ? teamLabel(q.buzzTeam) : ''}
                myTurn={q.stage === 'answer' ? iAmAnswering : !!myTeam && q.buzzTeam === myTeam}
                presenterOffline={presenterOffline}
                answeringName={q.answeringName}
                answeringTeam={q.answeringTeam}
                display={display}
              />
            )
          )}

          {/* Stage Status Banner */}
          {!oral && q.stage === 'answer' && q.answeringTeam && (
            <div
              className={`rounded-2xl border px-4 py-3 text-center text-lg font-bold ${
                q.answeringTeam === 'green'
                  ? 'bg-emerald-500/12 border-emerald-400/50 text-emerald-200'
                  : 'bg-orange-500/12 border-orange-400/50 text-orange-200'
              }`}
            >
              الجواب عند <b>{q.answeringName}</b> ({teamLabel(q.answeringTeam)})
            </div>
          )}

          {q.text !== null && q.stage === 'buzz' && q.chance !== 'first' && (
            <div
              id="chance-banner"
              className="rounded-2xl border border-amber-400/50 bg-amber-500/12 px-4 py-3 text-center text-lg font-bold text-amber-200"
            >
              {q.chance === 'second' && q.buzzTeam ? (
                <>
                  الفرصة الحين لـ <b>{teamLabel(q.buzzTeam)}</b>
                </>
              ) : (
                <>الوقت مفتوح للكل! أول واحد يضغط يجاوب</>
              )}
            </div>
          )}

          {/* Resolved verdict, and who picks next */}
          {q.stage === 'resolved' && q.result && (
            <div
              id="verdict"
              className={`animate-modal-enter rounded-3xl px-4 py-5 text-center text-white ${
                q.result.winner ? TEAM_BG[q.result.winner] : 'bg-[#22335a]'
              }`}
            >
              <p className="font-display font-black text-2xl sm:text-3xl [text-wrap:balance]">
                {q.result.winner
                  ? `صح! الحرف لـ ${teamLabel(q.result.winner)}`
                  : q.result.reason === 'skipped'
                    ? 'تخطينا السؤال'
                    : q.result.reason === 'timeout'
                      ? 'خلص الوقت بدون جواب صحيح'
                      : 'ما أحد جاوب صح'}
              </p>
              {!g.winner && (
                <p className="mt-1.5 text-base font-bold">
                  {q.result.winner ? (
                    <>الاختيار يبقى عند {q.result.byName ?? teamLabel(q.result.winner)}</>
                  ) : (
                    <>
                      يتغير حرف الخلية، والاختيار ينتقل لـ{' '}
                      {teamLabel(g.turn === 'green' ? 'orange' : 'green')}
                    </>
                  )}
                </p>
              )}
            </div>
          )}

          {q.stage === 'resolved' && q.answer && (
            <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 short:py-2 text-center">
              <div className="text-sm text-amber-100">الإجابة الصحيحة</div>
              <div className="font-display font-black text-3xl short:text-2xl text-amber-300 [text-wrap:balance]">
                {q.answer}
              </div>
            </div>
          )}
          {presenter && q.hint && q.stage !== 'resolved' && (
            <p className="text-center text-sm text-slate-300">تلميح لك: {q.hint}</p>
          )}

          {q.wrongGuesses.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-sm text-slate-300 text-center">محاولات خاطئة</div>
              {q.wrongGuesses.map((w, i) => (
                <div
                  key={i}
                  className="flex items-center justify-between gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs sm:text-sm"
                >
                  <span className={`font-bold ${TEAM_TEXT[w.team]}`}>{w.name}</span>
                  <span className="text-rose-200 line-through truncate">{w.text}</span>
                  <span className="text-rose-400 font-black">✗</span>
                </div>
              ))}
            </div>
          )}
        </div>

      </div>

      {/* Always on screen: the presenter's controls or the player's buzzer */}
      <div className="shrink-0 border-t border-slate-800 bg-[#0A1224] px-4 pt-3 short:pt-2 pb-5 has-[>div:empty]:hidden">
        <div className="max-w-xl mx-auto space-y-3">
          {/* 1. Presenter Clean Controls (No duplicate buttons!) */}
          {presenter && q.stage !== 'resolved' && (
            <div className="space-y-3 short:space-y-2">
              <p id="presenter-answer" className="text-center font-bold text-slate-200">
                الجواب:{' '}
                <span className="font-display font-black text-2xl text-amber-300">{q.answer}</span>
              </p>

              {q.stage === 'ready' && (
                <button
                  id="presenter-start-reading-btn"
                  type="button"
                  onClick={() => actions.startReading()}
                  className="key key-gold flex-col gap-0 w-full py-4 short:py-2.5"
                >
                  <span className="flex items-center justify-center gap-2 text-2xl">
                    <Mic className="w-6 h-6" />
                    <span>ابدأ القراءة</span>
                  </span>
                  <span className="block text-sm font-bold">يفتح الجرس للفريقين معاً</span>
                </button>
              )}

              {q.stage === 'buzz' && q.chance === 'second' && q.buzzTeam && (
                <button
                  id="presenter-open-all-btn"
                  type="button"
                  onClick={() => actions.openToAll()}
                  className="key key-gold flex-col gap-0 w-full py-3 px-3 short:py-1.5"
                >
                  <span className="flex items-center justify-center gap-2 text-lg">
                    <LockOpen className="w-5 h-5" />
                    <span>افتح الوقت للكل الحين</span>
                  </span>
                  <span className="block text-sm font-bold">
                    إذا {teamLabel(q.buzzTeam)} ما يبون يجاوبون
                  </span>
                </button>
              )}

              {q.stage === 'ready' ? null : q.stage === 'answer' ? (
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => actions.judge(true, q.answeringTeam ?? undefined)}
                    className="key key-green py-5 short:py-3 text-2xl"
                  >
                    <Check className="w-7 h-7" strokeWidth={3} />
                    <span>صح</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => actions.judge(false, q.answeringTeam ?? undefined)}
                    className="key key-red py-5 short:py-3 text-2xl"
                  >
                    <X className="w-7 h-7" strokeWidth={3} />
                    <span>خطأ</span>
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => actions.judge(true, 'green')}
                    data-award="green"
                    className="key key-green flex-col gap-0 min-w-0 px-2 py-2.5 short:py-1.5"
                  >
                    <span className="flex items-center gap-1.5 text-xl">
                      <Check className="w-5 h-5" strokeWidth={3} />
                      صح
                    </span>
                    <span className="max-w-full truncate text-sm font-bold">{greenName}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => actions.judge(true, 'orange')}
                    data-award="orange"
                    className="key key-orange flex-col gap-0 min-w-0 px-2 py-2.5 short:py-1.5"
                  >
                    <span className="flex items-center gap-1.5 text-xl">
                      <Check className="w-5 h-5" strokeWidth={3} />
                      صح
                    </span>
                    <span className="max-w-full truncate text-sm font-bold">{orangeName}</span>
                  </button>
                </div>
              )}

              <div className="flex gap-2">
                {(q.stage === 'buzz' || q.stage === 'ready') && (
                  <button
                    type="button"
                    onClick={() => actions.swap()}
                    className="key flex-1 py-3 short:py-2 text-sm"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>سؤال بديل</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => actions.skip()}
                  className="key flex-1 py-3 short:py-2 text-sm"
                >
                  <SkipForward className="w-3.5 h-3.5" />
                  <span>تخطي السؤال</span>
                </button>
              </div>
              <UndoButton state={state} actions={actions} />
            </div>
          )}

          {q.stage === 'resolved' && <UndoButton state={state} actions={actions} />}

          {/* 2. The player's buzzer (or the way onto a team) */}
          {me && !presenter && !display && q.stage !== 'resolved' && (
            <BuzzerDock state={state} actions={actions} clockOffset={clockOffset} />
          )}

          {/* 3. Display Screen Reading / Open Buzzer Indicator */}
          {display && q.stage === 'buzz' && (
            <div className="rounded-2xl bg-[#13203B] border border-slate-700 py-4 text-center font-display font-black text-xl">
              {reading ? (
                <span className="text-sky-300">قراءة السؤال… يفتح الجرس بعد {openInSec}ث</span>
              ) : (
                <span className="text-emerald-300">الجرس مفتوح على جوالات اللاعبين</span>
              )}
            </div>
          )}

          {/* 4. Fair Two-Team Consent Question Swap in Auto Mode */}
          {auto && !presenter && !display && myTeam && q.canSwap && (
            <button
              type="button"
              onClick={() => actions.swap()}
              disabled={myTeamVotedSwap}
              className={`w-full rounded-xl border py-3 short:py-2 px-3 text-sm font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                otherTeamVotedSwap && !myTeamVotedSwap
                  ? 'border-amber-400 bg-amber-500/15 text-amber-200'
                  : myTeamVotedSwap
                    ? 'border-slate-700 bg-[#091122] text-slate-400 cursor-default'
                    : 'border-slate-700 bg-[#13203B] hover:border-slate-500 text-slate-300'
              }`}
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>
                {myTeamVotedSwap
                  ? `صوّت فريقك لتبديل السؤال (${voteCount}/2) — بانتظار الفريق الآخر`
                  : otherTeamVotedSwap
                    ? `الفريق الآخر يقترح سؤالاً بديلاً — اضغط للموافقة (${voteCount}/2)`
                    : `اقتراح سؤال بديل بموافقة الفريقين (${voteCount}/2)`}
              </span>
            </button>
          )}
        </div>
      </div>
    </section>
  );
}

/** What players and the TV see instead of the question while the presenter alone has it. */
function ListenCard({
  stage,
  chance,
  chanceTeamName,
  myTurn,
  presenterOffline,
  answeringName,
  answeringTeam,
  display,
}: {
  stage: Exclude<QuestionStageName, 'resolved'>;
  chance: BuzzChance;
  chanceTeamName: string;
  /** This player buzzed and is answering, or their team has the second chance. */
  myTurn: boolean;
  presenterOffline: boolean;
  answeringName: string | null;
  answeringTeam: Team | null;
  display: boolean;
}) {
  let title = 'اسمعوا المقدّم زين';
  let note = 'عرفت الجواب؟ اضغط الجرس حتى لو ما كمّل السؤال.';
  if (presenterOffline) {
    title = 'انقطع اتصال المقدّم';
    note = 'ننتظره يرجع. إذا طوّل، تنتقل الإدارة للاعب ثاني.';
  } else if (stage === 'ready') {
    title = 'المقدّم يجهّز السؤال';
    note = 'السؤال يظهر عنده بس، وبيقرؤه عليكم الحين.';
  } else if (stage === 'answer') {
    title = myTurn ? 'جاوب بصوتك الحين!' : `الجواب عند ${answeringName}`;
    note = myTurn
      ? 'المقدّم ساكت وينتظر جوابك.'
      : chance === 'first'
        ? 'سكوت! لو كان الجواب خطأ، تجي الفرصة للفريق الثاني.'
        : 'سكوت! لو كان الجواب خطأ، يرجع الوقت مفتوح للكل.';
  } else if (chance === 'second') {
    title = 'المقدّم يعيد السؤال كامل';
    note = myTurn
      ? 'اسمعوه زين، واضغطوا الجرس إذا تبون تجاوبون.'
      : `الفرصة لـ ${chanceTeamName}، وبعدها ينفتح الوقت للكل.`;
  } else if (chance === 'open') {
    title = 'الوقت مفتوح للكل';
    note = 'خذوا راحتكم. أول واحد يضغط يجاوب، من أي فريق.';
  }
  const Icon = presenterOffline
    ? WifiOff
    : stage === 'ready' || (stage === 'answer' && myTurn)
      ? Mic
      : Ear;

  return (
    <div
      id="listen-card"
      role="status"
      className={`rounded-3xl p-6 sm:p-8 short:p-4 text-center flex flex-col items-center gap-3 short:gap-1.5 ${
        answeringTeam && !presenterOffline ? `text-white ${TEAM_BG[answeringTeam]}` : 'studio-card'
      }`}
    >
      <div className="hex w-16 h-[4.6rem] short:hidden bg-amber-400 text-[#0B1221] flex items-center justify-center">
        <Icon className="w-1/2 h-1/2" />
      </div>
      <p
        className={`font-display font-black text-white [text-wrap:balance] ${display ? 'text-4xl' : 'text-3xl short:text-2xl'}`}
      >
        {title}
      </p>
      <p className={`text-slate-100 [text-wrap:balance] ${display ? 'text-xl' : 'text-base'}`}>{note}</p>
    </div>
  );
}

/** Presenter only: takes back the last step (verdict, letter, skip…). Renders nothing when there is none. */
function UndoButton({ state, actions }: { state: RoomView; actions: Actions }) {
  const step = state.game?.undo;
  if (!step || !state.me?.isPresenter) return null;
  return (
    <button
      type="button"
      data-undo
      onClick={() => actions.undo(step.id)}
      className="key w-full px-3 py-3 short:py-2 text-sm text-sky-50 [--face:#1b5a86] [--edge:#0e3552]"
    >
      <Undo2 className="w-5 h-5" />
      <span>تراجع عن: {step.label}</span>
    </button>
  );
}

/* ============================================================================
 * CELEBRATORY ONLINE ROUND OVER OVERLAY
 * ========================================================================== */

function RoundOver({
  state,
  actions,
  display,
  onInspectBoard,
}: {
  state: RoomView;
  actions: Actions;
  display: boolean;
  onInspectBoard: () => void;
}) {
  const g = state.game!;
  const winner = g.winner;
  const owner = !!state.me?.isOwner && !display;
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!winner) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    let animId = 0;
    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    const palette =
      winner === 'green'
        ? ['#22C55E', '#4ADE80', '#FBBF24', '#FFFFFF']
        : ['#F97316', '#FB923C', '#FBBF24', '#FFFFFF'];

    const pieces = Array.from({ length: 85 }, () => ({
      x: Math.random() * canvas.width,
      y: -20 - Math.random() * canvas.height * 0.5,
      vx: (Math.random() - 0.5) * 3,
      vy: 2.2 + Math.random() * 3.6,
      size: 6 + Math.random() * 6,
      color: palette[Math.floor(Math.random() * palette.length)],
      rot: Math.random() * Math.PI * 2,
      vRot: (Math.random() - 0.5) * 0.12,
    }));

    const render = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (const p of pieces) {
        p.x += p.vx;
        p.y += p.vy;
        p.rot += p.vRot;
        if (p.y > canvas.height + 20) {
          p.y = -20;
          p.x = Math.random() * canvas.width;
        }
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.65);
        ctx.restore();
      }
      animId = window.requestAnimationFrame(render);
    };
    animId = window.requestAnimationFrame(render);

    return () => {
      window.cancelAnimationFrame(animId);
      window.removeEventListener('resize', resize);
    };
  }, [winner]);

  if (!winner) return null;

  const greenName = state.settings.greenName;
  const orangeName = state.settings.orangeName;
  const winnerName = winner === 'green' ? greenName : orangeName;
  const greenCells = g.cells.filter((c) => c.owner === 'green').length;
  const orangeCells = g.cells.filter((c) => c.owner === 'orange').length;
  const topPlayers = [...state.players]
    .filter((p) => p.seat !== 'spectator' && p.correct > 0)
    .sort((a, b) => b.correct - a.correct)
    .slice(0, 4);
  const mvp = topPlayers[0];

  return (
    <div className="fixed inset-0 z-40 bg-[#050A14]/75 backdrop-blur-xs flex items-start justify-center overflow-y-auto p-3 sm:p-5">
      <canvas ref={canvasRef} className="fixed inset-0 pointer-events-none" aria-hidden="true" />

      <div className="studio-card animate-modal-enter relative z-10 my-auto w-full max-w-lg rounded-3xl p-6 sm:p-7 text-center space-y-5">
        <div className="flex flex-col items-center gap-2">
          <div
            className={`w-16 h-16 rounded-2xl flex items-center justify-center ${
              winner === 'green'
                ? 'bg-emerald-500/20 border border-emerald-400 text-emerald-400'
                : 'bg-orange-500/20 border border-orange-400 text-orange-400'
            }`}
          >
            <Trophy className="w-8 h-8" />
          </div>
          <p className="text-xs font-bold text-amber-400">
            انتهت الجولة {g.round} عبر مسار من {g.winningPath?.length ?? g.size} خلايا متصلة
          </p>
          <h2 className="font-display font-black text-3xl sm:text-4xl text-white">
            مبروك لـ {winnerName}!
          </h2>
        </div>

        {/* Score & Cell Stats */}
        <div className="grid grid-cols-3 gap-3 py-3.5 border-y border-slate-800">
          <div>
            <div className="text-xs font-bold text-emerald-400 truncate">{greenName}</div>
            <div className="font-display font-black text-2xl text-white tabular-nums mt-0.5">
              {g.scores.green}
            </div>
            <div className="text-[11px] text-slate-400 tabular-nums">
              {greenCells} خلية · ✓{g.roundStats.green.correct}
            </div>
          </div>

          <div className="border-x border-slate-800 flex flex-col justify-center">
            <div className="text-xs font-bold text-amber-400">الجولات</div>
            <div className="font-display font-black text-2xl text-white tabular-nums mt-0.5">
              {g.round}
            </div>
          </div>

          <div>
            <div className="text-xs font-bold text-orange-400 truncate">{orangeName}</div>
            <div className="font-display font-black text-2xl text-white tabular-nums mt-0.5">
              {g.scores.orange}
            </div>
            <div className="text-[11px] text-slate-400 tabular-nums">
              {orangeCells} خلية · ✓{g.roundStats.orange.correct}
            </div>
          </div>
        </div>

        {/* MVP & Round Heroes */}
        {mvp && (
          <div className="rounded-2xl bg-[#091122] border border-amber-400/30 p-3.5 space-y-2">
            <div className="text-xs font-bold text-amber-300">
              ⭐ نجم الجولة: <span className="text-white">{mvp.name}</span> ({mvp.correct} إجابات
              صحيحة)
            </div>
            {topPlayers.length > 1 && (
              <div className="flex flex-wrap justify-center gap-2 pt-1">
                {topPlayers.slice(1).map((p) => (
                  <span
                    key={p.id}
                    className="rounded-full bg-[#13203B] border border-slate-700 px-2.5 py-0.5 text-xs text-slate-300"
                  >
                    {p.name} <b className="text-amber-300">✓{p.correct}</b>
                  </span>
                ))}
              </div>
            )}
          </div>
        )}

        <button
          type="button"
          onClick={onInspectBoard}
          className="key w-full py-3 text-sm"
        >
          <Eye className="w-4 h-4 text-amber-300" />
          <span>مشاهدة مسار الفوز على اللوحة</span>
        </button>

        {!display && <UndoButton state={state} actions={actions} />}

        {owner ? (
          <div className="flex flex-col sm:flex-row gap-2.5">
            <button
              type="button"
              onClick={() => actions.start()}
              className="key key-gold flex-1 py-3.5 text-lg"
            >
              <Play className="w-5 h-5 fill-current" />
              <span>جولة جديدة</span>
            </button>
            <button
              type="button"
              onClick={() => actions.toLobby()}
              className="key flex-1 py-3.5 text-base"
            >
              <RotateCcw className="w-4 h-4" />
              <span>العودة للوبي</span>
            </button>
          </div>
        ) : (
          <p className="text-sm text-slate-400">بانتظار صاحب الغرفة لبدء جولة جديدة…</p>
        )}
      </div>
    </div>
  );
}

/* ============================================================================
 * SOUND EFFECTS SYNC
 * ========================================================================== */

function useSounds(state: RoomView | null) {
  const prev = useRef<string>('');
  const key = useMemo(() => {
    const g = state?.game;
    if (!g) return 'lobby';
    const q = g.question;
    return [
      g.round,
      g.phase,
      q?.id ?? '',
      q?.stage ?? '',
      q?.chance ?? '',
      q?.answeringTeam ?? '',
      q?.result?.winner ?? '',
    ].join('|');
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
    if (q.stage === 'buzz' && q.chance !== 'first') return soundEngine.playNextChance();
    if (q.stage === 'ready' || q.stage === 'buzz') return soundEngine.playHexClick();
    if (q.stage === 'answer' && q.answeringTeam) return soundEngine.playBuzzer(q.answeringTeam);
    if (q.stage === 'resolved') {
      return q.result?.winner ? soundEngine.playCorrect() : soundEngine.playWrong();
    }
  }, [key, state]);
}
