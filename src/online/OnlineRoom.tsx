import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react';
import {
  ArrowLeftRight,
  Bell,
  Check,
  Copy,
  Crown,
  Edit3,
  Eye,
  Home,
  LogOut,
  Map as MapIcon,
  PauseCircle,
  Play,
  QrCode,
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
  Zap,
} from 'lucide-react';
import { HexBoard } from '../components/HexBoard';
import { REAL_CATEGORY_META } from '../data/questionsBank';
import { ALL_REAL_CATEGORIES, GLOBAL_CATEGORIES, type RealCategory, type Team } from '../types/game';
import { soundEngine } from '../utils/soundEngine';
import {
  ANSWER_SECONDS,
  type PlayerView,
  type RoomView,
  type Seat,
} from './protocol';
import { savedName, usePreciseTimer, useRoom } from './useRoom';

type Actions = ReturnType<typeof useRoom>['actions'];

const TEAM_TEXT: Record<Team, string> = {
  green: 'text-emerald-400',
  orange: 'text-orange-400',
};
const TEAM_BG: Record<Team, string> = {
  green: 'bg-emerald-600',
  orange: 'bg-orange-600',
};
const TEAM_BORDER: Record<Team, string> = {
  green: 'border-emerald-500/55',
  orange: 'border-orange-500/55',
};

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

  return (
    <div className="studio-backdrop min-h-[100dvh] text-slate-100 flex flex-col">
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

      {display && (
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

      {state && <OwnerAwayNotice state={state} />}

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
          greenName={state?.settings.greenName ?? 'الفريق الأخضر'}
          orangeName={state?.settings.orangeName ?? 'الفريق البرتقالي'}
          onClose={() => setShowRules(false)}
        />
      )}
      {display && state?.game && state.game.phase !== 'over' && (
        <DisplayJoinBadge code={code} />
      )}

      {toast && (
        <div className="fixed bottom-5 inset-x-0 z-[60] flex justify-center px-4 pointer-events-none">
          <div className="rounded-xl bg-rose-600 text-white px-4 py-2.5 text-sm font-bold shadow-2xl">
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
  const canEndRound = !!state?.me?.isOwner && !display && !!g && g.phase !== 'over';

  return (
    <header className="shrink-0 px-3 sm:px-5 py-2.5 border-b border-slate-800/80 bg-[#0A1224]/95 flex items-center gap-2 sm:gap-3 flex-wrap">
      <a
        href="/"
        className="font-display font-black text-base sm:text-lg text-white hover:text-amber-300 transition-colors"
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
        <div className="flex items-center gap-2.5 mx-auto order-last sm:order-none w-full sm:w-auto justify-center pt-1 sm:pt-0 border-t sm:border-t-0 border-slate-800/60">
          <ScoreChip
            team="green"
            name={greenName}
            wins={g.scores.green}
            cells={g.cells.filter((c) => c.owner === 'green').length}
          />
          <span className="text-[11px] text-amber-400 font-display font-bold px-1 tabular-nums">
            جولة {g.round}
          </span>
          <ScoreChip
            team="orange"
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

function ScoreChip({
  team,
  name,
  wins,
  cells,
}: {
  team: Team;
  name: string;
  wins: number;
  cells: number;
}) {
  return (
    <div className="flex items-center gap-1.5">
      <div
        className={`w-7 h-7 sm:w-8 sm:h-8 rounded-lg ${TEAM_BG[team]} text-white font-display font-black text-sm sm:text-base tabular-nums flex items-center justify-center`}
      >
        {wins}
      </div>
      <div className="leading-tight">
        <div
          className={`text-[11px] font-bold max-w-[92px] sm:max-w-[120px] truncate ${TEAM_TEXT[team]}`}
        >
          {team === 'green' ? '↕' : '↔'} {name}
        </div>
        <div className="text-[10px] text-slate-400 tabular-nums">{cells} خلية</div>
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
      className="w-9 h-9 rounded-xl bg-[#13203B] border border-slate-700 hover:border-amber-400 text-slate-200 flex items-center justify-center transition-colors cursor-pointer"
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
          className="w-full rounded-2xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 py-3.5 font-display font-black text-lg text-[#0B1221] cursor-pointer"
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
  greenName,
  orangeName,
  onClose,
}: {
  judging: RoomView['settings']['judging'];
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
            يتناوب لاعبو الفريق على اختيار الحرف، ويظهر سؤال تبدأ إجابته بنفس الحرف.
          </li>
          <li>
            يُقفل الجرس لثوانٍ قصيرة لقراءة السؤال بعدل، ثم يفتح <b>لكل أعضاء الفريقين</b>.
          </li>
          <li>
            <b>تهدئة عادلة:</b> من يضغط الجرس لفريقه يأخذ استراحة في السؤال التالي فقط (إن كان معه
            زملاء في الفريق) حتى يشارك الجميع ولا يحتكر الأسرع اللعب.
          </li>
          <li>
            {judging === 'auto'
              ? 'من يضغط الجرس يكتب الإجابة على جواله (مع تسامح ذكي مع الهمزات و«ال» والألقاب).'
              : 'المقدّم يقرأ السؤال (أو يظهر على الشاشات حسب اختياره)، أول من يضغط الجرس يوقّف المقدّم ويجيب بصوته، والمقدّم يحكم صح أو خطأ.'}
          </li>
          <li>
            إذا أخطأ المجيب الأول، تنتقل <b>فرصة سرقة بنصف الوقت</b> للفريق الآخر دون كشف المحاولة
            الخاطئة إلا بعد انتهاء السؤال.
          </li>
          <li>
            الفريق الذي <b>لم يكسب الحرف</b> يختار الحرف التالي، وإذا ضاع السؤال بلا فائز يتغير حرف
            الخلية تلقائياً.
          </li>
        </ol>

        <button
          type="button"
          onClick={onClose}
          className="w-full rounded-2xl bg-amber-500 hover:bg-amber-400 py-3 font-display font-black text-[#0B1221] cursor-pointer"
        >
          واضح، يلا نلعب!
        </button>
      </div>
    </div>
  );
}

/** The owner stepped away (e.g. to share the link): everyone knows the room is still theirs. */
function OwnerAwayNotice({ state }: { state: RoomView }) {
  const owner = state.players.find((p) => p.isOwner);
  if (!owner || owner.online || state.me?.id === owner.id) return null;
  return (
    <div className="shrink-0 bg-slate-800/70 border-b border-slate-700 px-4 py-1.5 text-center text-xs text-slate-300">
      <Crown className="inline w-3.5 h-3.5 text-amber-400 -mt-0.5" /> <b>{owner.name}</b> طلع
      مؤقتاً — القيادة تبقى له ويرجع لنفس المكان، وإذا ما رجع خلال ٥ دقائق تنتقل لغيره.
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
            🎤 <b>{presenter ? presenter.name : 'صاحب الغرفة'}</b> هو المقدّم المحايد (يرى الإجابة
            ويحكم شفهياً).
          </span>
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
            className="text-xs text-slate-400 hover:text-slate-200 underline cursor-pointer"
          >
            التحويل إلى متفرج فقط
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
          style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
        >
          <div className="max-w-5xl mx-auto">
            {owner ? (
              <div className="flex gap-2.5">
                <button
                  id="lobby-start-game-btn"
                  type="button"
                  onClick={() => actions.start()}
                  disabled={!canStart}
                  className="flex-1 inline-flex items-center justify-center gap-2 rounded-2xl bg-amber-500 hover:bg-amber-400 disabled:opacity-40 disabled:cursor-not-allowed py-3.5 font-display font-black text-lg text-[#0B1221] cursor-pointer"
                >
                  <Play className="w-5 h-5 fill-current" />
                  <span>ابدأ اللعبة</span>
                </button>
                <button
                  type="button"
                  onClick={() => actions.shuffleTeams()}
                  title="خلط اللاعبين عشوائياً بين الفريقين"
                  className="inline-flex items-center justify-center gap-1.5 rounded-2xl bg-[#162443] border border-slate-600 hover:border-amber-400 px-4 font-display font-bold text-sm text-white cursor-pointer"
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
          className="px-3 py-2 rounded-xl bg-[#162443] border border-slate-600 hover:border-amber-400 text-xs font-bold text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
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
          className="flex-1 sm:flex-none px-4 py-2.5 rounded-xl bg-[#25D366] hover:opacity-95 text-[#0B1221] text-xs sm:text-sm font-display font-black text-center"
        >
          واتساب
        </a>
        <button
          type="button"
          onClick={copy}
          className="flex-1 sm:flex-none px-3.5 py-2.5 rounded-xl bg-[#162443] border border-slate-600 hover:border-amber-400 text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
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
          className="px-3 py-2.5 rounded-xl bg-[#162443] border border-slate-600 hover:border-amber-400 text-slate-200 inline-flex items-center justify-center cursor-pointer"
        >
          <Share2 className="w-4 h-4" />
        </button>
        <a
          href={`/r/${code}?display=1`}
          target="_blank"
          rel="noopener noreferrer"
          title="فتح شاشة عرض للتلفزيون"
          className="hidden md:inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl bg-[#162443] border border-slate-600 hover:border-sky-400 text-xs font-bold text-sky-300"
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
              <h3 className={`font-display font-black text-lg truncate ${TEAM_TEXT[team]}`}>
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
          <div className="text-[11px] text-slate-400">
            {team === 'green' ? 'يوصل من فوق لتحت ↕' : 'يوصل من اليمين لليسار ↔'}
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
          className={`mt-auto w-full rounded-xl ${TEAM_BG[team]} hover:opacity-95 py-2.5 font-display font-bold text-white text-sm cursor-pointer`}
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
  const isPresenterChip = p.isOwner && state.settings.judging === 'host';
  const canMove = !!me?.isOwner && !state.game && !isPresenterChip;
  const moveTo: Seat = p.seat === 'green' ? 'orange' : 'green';

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm ${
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
      {canMove && (
        <button
          type="button"
          title={`نقل إلى ${moveTo === 'green' ? state.settings.greenName : state.settings.orangeName}`}
          aria-label={`نقل ${p.name} للفريق الآخر`}
          onClick={() => actions.movePlayer(p.id, moveTo)}
          className="text-slate-400 hover:text-amber-300 cursor-pointer"
        >
          <ArrowLeftRight className="w-3.5 h-3.5" />
        </button>
      )}
      {ownerControls && (
        <>
          <button
            type="button"
            title="نقل ملكية الغرفة إليه"
            onClick={() => actions.transferOwner(p.id)}
            className="text-slate-400 hover:text-amber-300 cursor-pointer"
          >
            <Crown className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            title="إخراج من الغرفة"
            onClick={() => actions.kick(p.id)}
            className="text-slate-400 hover:text-rose-400 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </>
      )}
    </span>
  );
}

function OwnerSettings({ state, actions }: { state: RoomView; actions: Actions }) {
  const s = state.settings;
  const pill = (active: boolean) =>
    `rounded-xl border px-3 py-2 text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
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
          <div className="font-display font-extrabold text-sm text-white">
            ⚡ حكم تلقائي (الكل يلعب)
          </div>
          <div className="text-xs font-normal text-slate-400 mt-0.5">
            من يضغط الجرس يكتب الإجابة والسيرفر يصححها بذكاء.
          </div>
        </button>

        <button
          type="button"
          className={pill(s.judging === 'host') + ' text-start p-3'}
          onClick={() => actions.updateSettings({ judging: 'host' })}
        >
          <div className="font-display font-extrabold text-sm text-white">
            🎤 مع مقدّم (أنت تدير الجلسة)
          </div>
          <div className="text-xs font-normal text-slate-400 mt-0.5">
            تظهر لك الإجابة وتحكم صح أو خطأ على إجاباتهم الصوتية.
          </div>
        </button>
      </div>

      {s.judging === 'host' && <PresenterOptions state={state} actions={actions} pill={pill} />}

      {/* Board Size & Answer Seconds */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <div className="space-y-1.5">
          <div className="text-xs font-bold text-slate-400">مقاس اللوحة</div>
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
          <div className="text-xs font-bold text-slate-400">مهلة الإجابة</div>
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
            {s.judging === 'host' && (
              <button
                type="button"
                title="بدون عدّاد: أنت تتحكم بكل خطوة"
                className={pill(s.answerSeconds === 0) + ' flex-1'}
                onClick={() => actions.updateSettings({ answerSeconds: 0 })}
              >
                بدون
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Multi-Select Categories */}
      <div className="space-y-2 pt-1 border-t border-slate-800/80">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <span className="text-xs font-bold text-slate-300">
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
                className={`px-3 py-1.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                  active
                    ? 'border-amber-400 bg-amber-500/18 text-amber-200'
                    : 'border-slate-700 bg-[#091122] text-slate-400 hover:border-slate-500'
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

const BUZZ_OPEN_LABELS: Record<RoomView['settings']['buzzOpen'], { title: string; desc: string }> = {
  instant: {
    title: '⚡ فوراً',
    desc: 'الجرس مفتوح وأنت تقرأ؛ اللي يعرف يضغط وأنت تسكت.',
  },
  presenter: {
    title: '✋ أنا أفتحه',
    desc: 'تخلص قراءة السؤال كامل ثم تضغط «افتح الجرس».',
  },
  reading: {
    title: '⏱️ بعد وقت قراءة',
    desc: 'يفتح تلقائياً بعد ثوانٍ قليلة.',
  },
};

function PresenterOptions({
  state,
  actions,
  pill,
}: {
  state: RoomView;
  actions: Actions;
  pill: (active: boolean) => string;
}) {
  const s = state.settings;
  return (
    <div className="rounded-2xl border border-amber-500/30 bg-amber-500/5 p-3.5 space-y-3.5">
      <div className="font-display font-black text-sm text-amber-200">🎤 خيارات المقدّم</div>

      <div className="space-y-1.5">
        <div className="text-xs font-bold text-slate-400">من يقرأ السؤال؟</div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <button
            type="button"
            className={pill(s.spokenQuestion) + ' text-start p-3'}
            onClick={() => actions.updateSettings({ spokenQuestion: true })}
          >
            <div className="font-display font-extrabold text-sm text-white">🗣️ أنا أقرأه بصوتي</div>
            <div className="text-xs font-normal text-slate-400 mt-0.5">
              السؤال يظهر لك فقط، ويختفي من جوالات اللاعبين وشاشة العرض. الكل يسمع نفس اللحظة.
            </div>
          </button>
          <button
            type="button"
            className={pill(!s.spokenQuestion) + ' text-start p-3'}
            onClick={() => actions.updateSettings({ spokenQuestion: false })}
          >
            <div className="font-display font-extrabold text-sm text-white">📱 يظهر للجميع</div>
            <div className="text-xs font-normal text-slate-400 mt-0.5">
              السؤال مكتوب على كل الشاشات وكل واحد يقرأه بنفسه.
            </div>
          </button>
        </div>
      </div>

      <div className="space-y-1.5">
        <div className="text-xs font-bold text-slate-400">متى يفتح الجرس؟</div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {(['instant', 'presenter', 'reading'] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              className={pill(s.buzzOpen === mode) + ' text-start p-3'}
              onClick={() => actions.updateSettings({ buzzOpen: mode })}
            >
              <div className="font-display font-extrabold text-sm text-white">
                {BUZZ_OPEN_LABELS[mode].title}
              </div>
              <div className="text-xs font-normal text-slate-400 mt-0.5">
                {BUZZ_OPEN_LABELS[mode].desc}
              </div>
            </button>
          ))}
        </div>
      </div>

      <p className="text-[11px] text-slate-400 leading-relaxed">
        أثناء اللعب تقدر: تعطي الحرف لأي فريق، تفتح الجرس، تظهر السؤال للجميع لو أحد ما سمع،
        تبدّل السؤال أو تتخطاه، تنقل لاعب بين الفريقين، وتصحّح أي خلية في اللوحة.
      </p>
    </div>
  );
}

function GuestSettingsSummary({ state }: { state: RoomView }) {
  const s = state.settings;
  const activeLabels = REAL_CATEGORY_META.filter((c) => s.categories.includes(c.id)).map(
    (c) => c.label
  );
  return (
    <div className="studio-card rounded-2xl p-3.5 text-xs text-slate-300 flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5">
      <span>
        الحكم: <b className="text-white">{s.judging === 'auto' ? 'تلقائي' : 'مع مقدّم'}</b>
      </span>
      <span className="text-slate-600">·</span>
      <span>
        اللوحة: <b className="text-white" dir="ltr">{s.boardSize}×{s.boardSize}</b>
      </span>
      <span className="text-slate-600">·</span>
      <span>
        الوقت: <b className="text-white">{s.answerSeconds ? `${s.answerSeconds}ث` : 'بدون عدّاد'}</b>
      </span>
      {s.judging === 'host' && (
        <>
          <span className="text-slate-600">·</span>
          <span>
            السؤال:{' '}
            <b className="text-white">{s.spokenQuestion ? 'يقرأه المقدّم بصوته' : 'يظهر على الشاشات'}</b>
          </span>
          <span className="text-slate-600">·</span>
          <span>
            الجرس: <b className="text-white">{BUZZ_OPEN_LABELS[s.buzzOpen].title}</b>
          </span>
        </>
      )}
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
  const [editBoard, setEditBoard] = useState(false);
  const canEditBoard = !!me?.isPresenter && !display && g.phase === 'pick';
  const editing = editBoard && canEditBoard;

  // Reset mobile peek whenever question closes or changes
  useEffect(() => {
    setPeekBoardOnMobile(false);
  }, [q?.id, g.phase]);

  useEffect(() => {
    if (g.phase !== 'over') setInspectBoardOnOver(false);
  }, [g.phase]);

  const picker = g.picker;
  const iAmPicker = !!me && !!picker && picker.id === me.id;
  const canPick =
    !!me && g.phase === 'pick' && (iAmPicker || me.isPresenter || (!picker && me.isOwner));

  let banner: ReactNode;
  let bannerClass = 'bg-[#101B33] border-slate-700 text-slate-200';
  if (editing) {
    banner = <>✏️ تصحيح اللوحة: اضغط أي خلية لتغيير لونها (محايد ← أخضر ← برتقالي)</>;
    bannerClass = 'bg-sky-500/15 border-sky-400/60 text-sky-100';
  } else if (g.phase === 'pick') {
    if (iAmPicker) {
      banner = <>👆 دورك يا {me?.name}! اختر حرفاً من اللوحة</>;
      bannerClass = 'bg-amber-500 border-amber-300 text-[#0B1221]';
    } else if (me?.isPresenter) {
      banner = (
        <>
          🎤 دور{' '}
          <b className={TEAM_TEXT[g.turn]}>{picker ? picker.name : teamLabel(g.turn)}</b> — اضغط
          الحرف الذي يختاره
        </>
      );
      bannerClass = 'bg-amber-500/15 border-amber-400/60 text-amber-100';
    } else {
      banner = picker ? (
        <>
          ⏳ دور <b className={TEAM_TEXT[g.turn]}>{picker.name}</b> ({teamLabel(g.turn)}) يختار
          الحرف…
        </>
      ) : (
        <>
          ⏳ دور <b className={TEAM_TEXT[g.turn]}>{teamLabel(g.turn)}</b> لاختيار الحرف…
        </>
      );
      bannerClass = `bg-[#101B33] ${TEAM_BORDER[g.turn]} text-slate-200`;
    }
  } else if (g.phase === 'over' && g.winner) {
    banner = <>🏆 حسمها {teamLabel(g.winner)} بمسار متصل!</>;
    bannerClass =
      g.winner === 'green'
        ? 'bg-emerald-600 border-emerald-400 text-white'
        : 'bg-orange-600 border-orange-400 text-white';
  } else {
    banner = <>حرف «{q?.letter}» · {q?.categoryLabel}</>;
  }

  // On mobile (< lg), hide the board column during an active question unless the player taps "معاينة اللوحة"
  const hideBoardOnMobile = !!q && !display && !peekBoardOnMobile;

  return (
    <div className="flex-1 min-h-0 flex flex-col lg:flex-row">
      {/* Hex Board Stage */}
      <div
        className={`${
          hideBoardOnMobile ? 'hidden lg:flex' : 'flex'
        } flex-1 min-h-0 flex-col items-center justify-between px-2 sm:px-5 py-2.5 gap-2`}
      >
        <div className="w-full max-w-2xl flex items-center gap-2">
          <div
            className={`flex-1 rounded-2xl border px-4 py-2.5 text-center font-display font-black ${
              display ? 'text-2xl' : 'text-sm sm:text-lg'
            } ${bannerClass}`}
          >
            {banner}
          </div>

          {canEditBoard && (
            <button
              type="button"
              onClick={() => setEditBoard((v) => !v)}
              title="تصحيح لون أي خلية (لو صار خطأ في الحكم)"
              className={`shrink-0 px-3 py-2.5 rounded-2xl border font-display font-black text-xs inline-flex items-center gap-1.5 cursor-pointer ${
                editing
                  ? 'bg-sky-400 border-sky-300 text-[#0B1221]'
                  : 'bg-[#162443] border-slate-600 text-slate-200 hover:border-sky-400'
              }`}
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>{editing ? 'تم' : 'تصحيح'}</span>
            </button>
          )}

          {q && !display && peekBoardOnMobile && (
            <button
              type="button"
              onClick={() => setPeekBoardOnMobile(false)}
              className="lg:hidden shrink-0 px-3.5 py-2.5 rounded-2xl bg-amber-500 text-[#0B1221] font-display font-black text-xs cursor-pointer"
            >
              العودة للسؤال
            </button>
          )}
        </div>

        <div
          className={`flex-1 min-h-0 w-full flex items-center justify-center ${
            display ? 'max-w-4xl' : 'max-w-2xl'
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
            editMode={editing}
            disabled={editing ? false : !canPick || display}
            onCellClick={(cell) => {
              if (editing) {
                const nextOwner =
                  cell.owner === 'neutral' ? 'green' : cell.owner === 'green' ? 'orange' : 'neutral';
                actions.setCell(cell.id, nextOwner);
                return;
              }
              if (cell.owner === 'neutral') actions.pick(cell.id);
            }}
          />
        </div>

        <div
          className={`w-full ${display ? 'max-w-4xl' : 'max-w-2xl'} flex items-center justify-between gap-2 flex-wrap`}
        >
          <TeamsStrip state={state} actions={actions} display={display} />
          {g.phase === 'over' && inspectBoardOnOver && (
            <button
              type="button"
              onClick={() => setInspectBoardOnOver(false)}
              className="mx-auto px-5 py-2.5 rounded-xl bg-amber-500 text-[#0B1221] font-display font-black text-sm cursor-pointer"
            >
              إظهار بطاقة الفوز والنتائج
            </button>
          )}
        </div>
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

/** Who is on which team, live: the picker, the player answering, who rests this question, who is offline. */
function TeamsStrip({
  state,
  actions,
  display,
}: {
  state: RoomView;
  actions: Actions;
  display: boolean;
}) {
  const g = state.game!;
  const q = g.question;
  const me = state.me;
  const host = state.settings.judging === 'host';
  const presenter = host ? state.players.find((p) => p.isOwner) : undefined;
  const canMove = !!me?.isOwner && !display && g.phase !== 'question';
  const names: Record<Team, string> = {
    green: state.settings.greenName,
    orange: state.settings.orangeName,
  };

  return (
    <div className="w-full space-y-1.5">
      {presenter && (
        <div className={`text-center text-amber-200 font-bold ${display ? 'text-base' : 'text-xs'}`}>
          🎤 المقدّم: {presenter.name}
          {!presenter.online && <span className="text-slate-400"> (غير متصل)</span>}
        </div>
      )}
      <div className="grid grid-cols-2 gap-2">
        {(['green', 'orange'] as const).map((team) => {
          const members = state.players.filter((p) => p.seat === team);
          const isTurn = g.phase === 'pick' && g.turn === team;
          return (
            <div
              key={team}
              className={`rounded-2xl border bg-[#091122]/85 px-2.5 py-2 ${TEAM_BORDER[team]} ${
                isTurn ? 'ring-2 ring-amber-400/60' : ''
              }`}
            >
              <div
                className={`font-display font-black truncate mb-1.5 ${TEAM_TEXT[team]} ${
                  display ? 'text-lg' : 'text-xs sm:text-sm'
                }`}
              >
                {team === 'green' ? '↕' : '↔'} {names[team]}{' '}
                <span className="text-slate-500 font-bold">· {members.length}</span>
              </div>
              <div className="flex flex-wrap gap-1">
                {members.length === 0 && <span className="text-[11px] text-slate-500">لا أحد</span>}
                {members.map((p) => {
                  const picking = g.phase === 'pick' && g.picker?.id === p.id;
                  const answering = !!q && q.stage !== 'resolved' && q.answeringPlayerId === p.id;
                  const resting = !!q && q.stage === 'buzz' && q.cooldownPlayerIds.includes(p.id);
                  return (
                    <span
                      key={p.id}
                      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 ${
                        display ? 'text-sm' : 'text-[11px] sm:text-xs'
                      } ${
                        answering
                          ? `${TEAM_BG[team]} border-white/70 text-white`
                          : picking
                            ? 'border-amber-400 bg-amber-400/15 text-amber-100'
                            : me?.id === p.id
                              ? 'border-amber-400/60 text-white'
                              : 'border-slate-700 text-slate-200'
                      } ${p.online ? '' : 'opacity-45'}`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${p.online ? 'bg-emerald-400' : 'bg-slate-500'}`}
                      />
                      {picking && <span aria-label="يختار الحرف">👆</span>}
                      {answering && <Bell className="w-3 h-3" aria-label="يجاوب" />}
                      {resting && <PauseCircle className="w-3 h-3 text-slate-400" aria-label="استراحة" />}
                      <span className="font-bold">{p.name}</span>
                      {p.correct > 0 && (
                        <span className="text-amber-300 font-bold tabular-nums">✓{p.correct}</span>
                      )}
                      {canMove && (
                        <button
                          type="button"
                          title={`نقل ${p.name} إلى ${names[team === 'green' ? 'orange' : 'green']}`}
                          aria-label={`نقل ${p.name} للفريق الآخر`}
                          onClick={() =>
                            actions.movePlayer(p.id, team === 'green' ? 'orange' : 'green')
                          }
                          className="text-slate-400 hover:text-amber-300 cursor-pointer"
                        >
                          <ArrowLeftRight className="w-3 h-3" />
                        </button>
                      )}
                    </span>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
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

  // Presenter opens the buzzer by hand: locked until they do.
  const waitingPresenter = q.stage === 'buzz' && q.buzzOpensAt === null;
  const reading = q.stage === 'buzz' && !waitingPresenter && openMsLeft > 0;
  const wasReading = useRef(reading);
  useEffect(() => {
    if (wasReading.current && !reading && q.stage === 'buzz') {
      soundEngine.playTick(true);
    }
    wasReading.current = reading;
  }, [reading, q.stage]);

  const presenter = !!me?.isPresenter;
  const mySeat: Seat | null = me?.seat ?? null;
  const myTeam: Team | null = mySeat === 'green' || mySeat === 'orange' ? mySeat : null;
  const auto = state.settings.judging === 'auto';

  // Count online players on my team so we know if 1-question cooldown applies
  const myTeamOnlineCount = myTeam
    ? state.players.filter((p) => p.seat === myTeam && p.online).length
    : 0;
  const onCooldown =
    !!me &&
    !!myTeam &&
    q.stage === 'buzz' &&
    q.cooldownPlayerIds.includes(me.id) &&
    myTeamOnlineCount >= 2;

  const canBuzz = !display && !!me && !presenter && !!myTeam && q.stage === 'buzz' && !onCooldown;
  const iAmAnswering = !!me && q.stage === 'answer' && q.answeringPlayerId === me.id;
  const iAmStealing =
    !!me &&
    q.stage === 'steal' &&
    myTeam === q.answeringTeam &&
    q.answeringPlayerId === me.id;
  const canClaimSteal =
    auto &&
    !display &&
    !!me &&
    !presenter &&
    q.stage === 'steal' &&
    myTeam === q.answeringTeam &&
    q.answeringPlayerId === null;

  // Spacebar shortcut on desktop to buzz when eligible
  useEffect(() => {
    if (!canBuzz || reading || waitingPresenter) return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      if (e.code === 'Space') {
        e.preventDefault();
        actions.buzz();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [canBuzz, reading, waitingPresenter, actions]);

  const maxTimerSec =
    q.stage === 'buzz'
      ? q.spoken && state.settings.buzzOpen === 'instant'
        ? 35
        : 25
      : q.stage === 'steal'
        ? Math.max(7, Math.ceil(state.settings.answerSeconds / 2))
        : state.settings.answerSeconds;

  const myTeamVotedSwap = myTeam ? q.swapVotes[myTeam] : false;
  const otherTeamVotedSwap = myTeam
    ? q.swapVotes[myTeam === 'green' ? 'orange' : 'green']
    : false;
  const voteCount = (q.swapVotes.green ? 1 : 0) + (q.swapVotes.orange ? 1 : 0);

  return (
    <section
      aria-label={`سؤال حرف ${q.letter}`}
      className="flex-1 lg:flex-none lg:w-[460px] xl:w-[500px] lg:border-s border-slate-800/90 bg-[#0C162B]/95 flex flex-col justify-between overflow-y-auto"
    >
      {/* Top Progress Bar */}
      <div className="h-1.5 w-full bg-slate-800/90 shrink-0">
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

      <div className="flex-1 p-4 sm:p-6 flex flex-col justify-between gap-5 max-w-xl w-full mx-auto">
        {/* Top Meta Bar: Letter Hex + Category + Timer + Mobile Peek Board */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-12 h-12 sm:w-14 sm:h-14 shrink-0 rounded-2xl bg-amber-500 text-[#0B1221] font-display font-black text-2xl sm:text-3xl flex items-center justify-center shadow-lg">
              {q.letter}
            </div>
            <div className="min-w-0">
              <div className="font-display font-black text-base sm:text-lg text-white">
                سؤال بحرف «{q.letter}»
              </div>
              <div className="text-xs text-slate-400 truncate">{q.categoryLabel}</div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {!display && (
              <button
                type="button"
                onClick={onPeekBoard}
                className="lg:hidden px-3 py-2 rounded-xl bg-[#162443] border border-slate-700 text-xs font-bold text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <MapIcon className="w-3.5 h-3.5 text-amber-300" />
                <span>اللوحة</span>
              </button>
            )}
            {seconds !== null && !reading && (
              <div
                className={`rounded-xl border px-3 py-1.5 font-display font-black text-xl tabular-nums ${
                  seconds <= 4
                    ? 'border-rose-500/70 bg-rose-500/12 text-rose-300'
                    : 'border-slate-700 bg-[#091122] text-amber-300'
                }`}
              >
                {seconds}ث
              </div>
            )}
          </div>
        </div>

        {/* Center Question Card & Status */}
        <div className="my-auto space-y-4">
          {q.text === null ? (
            <div className="studio-card rounded-3xl p-6 sm:p-8 text-center space-y-2">
              <div className={display ? 'text-6xl' : 'text-5xl'}>🎤</div>
              <p
                className={`font-display font-black text-white ${
                  display ? 'text-3xl' : 'text-xl sm:text-2xl'
                }`}
              >
                اسمع المقدّم… يقرأ السؤال الحين
              </p>
              <p className="text-sm text-slate-400">
                الإجابة تبدأ بحرف «{q.letter}» — السؤال ما يظهر على الشاشات عشان الكل يسمعه بنفس
                اللحظة.
              </p>
            </div>
          ) : (
            <div className="studio-card rounded-3xl p-5 sm:p-6">
              {presenter && q.spoken && q.stage === 'buzz' && (
                <div className="text-center text-xs font-bold text-amber-300 mb-2">
                  🗣️ اقرأ السؤال بصوت واضح — اللاعبون ما يشوفونه
                </div>
              )}
              <p
                className={`font-display font-extrabold text-white leading-relaxed text-center [text-wrap:balance] ${
                  display ? 'text-2xl sm:text-3xl' : 'text-xl sm:text-2xl'
                }`}
              >
                {q.text}
              </p>
            </div>
          )}

          {/* Stage Status Banner */}
          {q.stage === 'answer' && q.answeringTeam && (
            <div
              className={`rounded-2xl border px-4 py-3 text-center text-sm sm:text-base font-bold ${
                q.answeringTeam === 'green'
                  ? 'bg-emerald-500/12 border-emerald-400/50 text-emerald-200'
                  : 'bg-orange-500/12 border-orange-400/50 text-orange-200'
              }`}
            >
              🔔 ضغط الجرس أولاً: <b>{q.answeringName}</b> ({teamLabel(q.answeringTeam)})
              {presenter && (
                <span className="block mt-1 font-display font-black text-lg text-white">
                  ✋ توقّف عن القراءة — اسمع إجابته واحكم
                </span>
              )}
            </div>
          )}

          {q.stage === 'steal' && q.answeringTeam && (
            <div className="rounded-2xl border border-amber-400/50 bg-amber-500/12 px-4 py-3 text-center text-sm sm:text-base font-bold text-amber-200">
              ⚡ فرصة سرقة لصالح <b>{teamLabel(q.answeringTeam)}</b>!
              {q.answeringName && (
                <span className="block text-xs text-amber-300 mt-0.5">
                  يجاوب الآن: {q.answeringName}
                </span>
              )}
            </div>
          )}

          {/* Resolved Verdict + Revealed Answer + Revealed Wrong Attempts */}
          {q.stage === 'resolved' && q.result && (
            <div className="space-y-3 animate-modal-enter">
              {q.result.winner ? (
                <div
                  className={`rounded-2xl border px-4 py-3.5 font-display font-black text-center text-base sm:text-lg ${
                    q.result.winner === 'green'
                      ? 'bg-emerald-500/18 border-emerald-400 text-emerald-200'
                      : 'bg-orange-500/18 border-orange-400 text-orange-200'
                  }`}
                >
                  ✓ {q.result.byName ? `${q.result.byName} أجاب صح!` : 'إجابة صحيحة!'} — الخلية
                  لصالح {teamLabel(q.result.winner)}
                </div>
              ) : (
                <div className="rounded-2xl border border-slate-700 bg-slate-800/60 px-4 py-3.5 font-display font-bold text-center text-slate-200 text-sm sm:text-base">
                  {q.result.reason === 'skipped'
                    ? 'تم تخطي السؤال'
                    : q.result.reason === 'timeout'
                      ? 'انتهى الوقت دون إجابة صحيحة'
                      : 'لم ينجح الفريقان في الإجابة'}{' '}
                  · سيتغير حرف الخلية تلقائياً
                </div>
              )}
            </div>
          )}

          {(presenter || q.stage === 'resolved') && q.answer && (
            <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-center">
              <div className="text-xs text-amber-200/80">الإجابة الصحيحة</div>
              <div className="font-display font-black text-2xl text-amber-300 mt-0.5">
                {q.answer}
              </div>
              {presenter && q.hint && q.stage !== 'resolved' && (
                <div className="text-xs text-slate-300 mt-1">تلميح للمقدّم: {q.hint}</div>
              )}
            </div>
          )}

          {q.wrongGuesses.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[11px] text-slate-400 text-center">محاولات خاطئة</div>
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

        {/* Bottom Interactive Controls Area */}
        <div className="space-y-3">
          {/* 1. Presenter Clean Controls (No duplicate buttons!) */}
          {presenter && q.stage !== 'resolved' && (
            <div className="studio-card rounded-2xl border border-amber-500/35 p-3.5 space-y-2.5">
              <div className="text-xs font-bold text-amber-200 text-center">
                🎤 لوحة حكم المقدّم
              </div>

              {waitingPresenter && (
                <button
                  id="presenter-open-buzz-btn"
                  type="button"
                  onClick={() => actions.openBuzz()}
                  className="w-full rounded-xl bg-amber-500 hover:bg-amber-400 py-4 font-display font-black text-lg text-[#0B1221] inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Bell className="w-5 h-5" />
                  <span>خلصت القراءة — افتح الجرس</span>
                </button>
              )}
              {q.stage === 'buzz' && !waitingPresenter && (
                <div className="text-center text-xs text-emerald-300 font-bold">
                  {reading ? 'الجرس يفتح خلال لحظات…' : '🔔 الجرس مفتوح — أول من يضغط يظهر هنا'}
                </div>
              )}

              {q.stage === 'answer' || q.stage === 'steal' ? (
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => actions.judge(true)}
                    className="rounded-xl bg-emerald-600 hover:bg-emerald-500 py-3.5 font-display font-black text-base text-white inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Check className="w-5 h-5" />
                    <span>صح {q.answeringName ? `(${q.answeringName})` : ''}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => actions.judge(false)}
                    className="rounded-xl bg-rose-600 hover:bg-rose-500 py-3.5 font-display font-black text-base text-white inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                    <span>{q.stage === 'answer' ? 'خطأ (فرصة سرقة)' : 'خطأ'}</span>
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => actions.judge(true, 'green')}
                    className="rounded-xl bg-emerald-600 hover:bg-emerald-500 py-3.5 font-display font-black text-sm sm:text-base text-white inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Check className="w-4 h-4" />
                    <span className="truncate">نقطة لـ {greenName}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => actions.judge(true, 'orange')}
                    className="rounded-xl bg-orange-600 hover:bg-orange-500 py-3.5 font-display font-black text-sm sm:text-base text-white inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Check className="w-4 h-4" />
                    <span className="truncate">نقطة لـ {orangeName}</span>
                  </button>
                </div>
              )}

              <div className="flex gap-2 flex-wrap">
                {q.spoken && (
                  <button
                    type="button"
                    onClick={() => actions.reveal()}
                    title="لو أحد ما سمع السؤال"
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#162443] border border-slate-600 hover:border-sky-400 py-2.5 px-2 text-xs font-bold text-slate-200 cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>إظهار السؤال للجميع</span>
                  </button>
                )}
                {q.stage === 'buzz' && (
                  <button
                    type="button"
                    onClick={() => actions.swap()}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#162443] border border-slate-600 hover:border-amber-400 py-2.5 text-xs font-bold text-slate-200 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>سؤال بديل</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => actions.skip()}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#162443] border border-slate-600 hover:border-slate-400 py-2.5 text-xs font-bold text-slate-200 cursor-pointer"
                >
                  <SkipForward className="w-3.5 h-3.5" />
                  <span>تخطي وتغيير الحرف</span>
                </button>
              </div>
            </div>
          )}

          {/* 2. Reading Lock / Buzzer / 1-Question Cooldown */}
          {!display && !presenter && q.stage === 'buzz' && (
            <>
              {waitingPresenter ? (
                <div className="w-full rounded-2xl bg-[#13203B] border border-slate-700 py-5 px-4 text-center space-y-1 select-none">
                  <div className="font-display font-black text-xl text-white">
                    🎧 اسمع السؤال للآخر…
                  </div>
                  <div className="text-sm font-bold text-sky-300">
                    الجرس يفتح لما يخلص المقدّم القراءة
                  </div>
                </div>
              ) : reading ? (
                <div className="w-full rounded-2xl bg-[#13203B] border border-slate-700 py-5 px-4 text-center space-y-1 select-none">
                  <div className="font-display font-black text-xl text-white">
                    {q.spoken ? '🎧 استعد واسمع المقدّم…' : '📖 اقرأ السؤال جيداً…'}
                  </div>
                  <div className="text-sm font-bold text-sky-300 tabular-nums">
                    يفتح الجرس للجميع بعد {openInSec ?? 1} ثانية
                  </div>
                </div>
              ) : onCooldown ? (
                <div className="w-full rounded-2xl bg-[#13203B] border border-amber-400/35 py-4 px-4 text-center space-y-1">
                  <div className="inline-flex items-center gap-1.5 font-display font-extrabold text-base text-amber-300">
                    <PauseCircle className="w-5 h-5" />
                    <span>استراحة لسؤال واحد — الفرصة لزملائك!</span>
                  </div>
                  <p className="text-xs text-slate-400">
                    ضغطت الجرس في السؤال السابق لفريقك؛ يعود الجرس لك في السؤال القادم.
                  </p>
                </div>
              ) : canBuzz ? (
                <button
                  id="online-buzzer-btn"
                  type="button"
                  onClick={() => actions.buzz()}
                  className={`w-full rounded-2xl ${
                    mySeat === 'green'
                      ? 'bg-emerald-500 hover:bg-emerald-400 shadow-[0_14px_34px_rgba(16,185,129,0.35)]'
                      : 'bg-orange-500 hover:bg-orange-400 shadow-[0_14px_34px_rgba(249,115,22,0.35)]'
                  } active:scale-[0.98] py-6 font-display font-black text-2xl sm:text-3xl text-white flex items-center justify-center gap-3 transition-transform cursor-pointer`}
                >
                  <Bell className="w-8 h-8" />
                  <span>اضغط الجرس!</span>
                </button>
              ) : null}
            </>
          )}

          {/* 3. Display Screen Reading / Open Buzzer Indicator */}
          {display && q.stage === 'buzz' && (
            <div className="rounded-2xl bg-[#13203B] border border-slate-700 py-4 text-center font-display font-black text-xl">
              {waitingPresenter ? (
                <span className="text-sky-300">🎤 المقدّم يقرأ السؤال… الجرس يفتح بعده</span>
              ) : reading ? (
                <span className="text-sky-300">
                  {q.spoken ? '🎧 استعدوا…' : '📖 قراءة السؤال…'} يفتح الجرس بعد {openInSec}ث
                </span>
              ) : (
                <span className="text-emerald-300">🔔 الجرس مفتوح على جوالات اللاعبين!</span>
              )}
            </div>
          )}

          {/* 4. Steal Claim Button (when 2+ teammates on stealing team) */}
          {canClaimSteal && (
            <button
              id="claim-steal-btn"
              type="button"
              onClick={() => actions.claimSteal()}
              className="w-full rounded-2xl bg-amber-500 hover:bg-amber-400 active:scale-[0.98] py-5 font-display font-black text-2xl text-[#0B1221] flex items-center justify-center gap-2.5 shadow-xl cursor-pointer"
            >
              <Zap className="w-7 h-7 fill-current" />
              <span>أجاوب عن فريقي!</span>
            </button>
          )}

          {/* 5. Typed Answer Box (Auto Mode) */}
          {auto && (iAmAnswering || iAmStealing) && (
            <AnswerBox
              key={`${q.cellId}-${q.stage}`}
              letter={q.letter}
              onSubmit={actions.answer}
              stealing={q.stage === 'steal'}
            />
          )}

          {auto &&
            !iAmAnswering &&
            !iAmStealing &&
            !canClaimSteal &&
            !display &&
            !presenter &&
            (q.stage === 'answer' || q.stage === 'steal') && (
              <p className="text-center text-slate-400 text-sm py-2">
                ✍️ بانتظار كتابة الإجابة قبل انتهاء الوقت…
              </p>
            )}

          {/* 6. Fair Two-Team Consent Question Swap in Auto Mode */}
          {auto && !presenter && !display && myTeam && q.canSwap && (
            <button
              type="button"
              onClick={() => actions.swap()}
              disabled={myTeamVotedSwap}
              className={`w-full rounded-xl border py-2.5 px-3 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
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

function AnswerBox({
  letter,
  onSubmit,
  stealing,
}: {
  letter: string;
  onSubmit: (text: string) => Promise<boolean>;
  stealing: boolean;
}) {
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
    <form onSubmit={submit} className="space-y-2.5">
      <p className="text-center text-amber-300 font-display font-black text-base sm:text-lg">
        {stealing
          ? `⚡ فرصة السرقة! اكتب إجابة تبدأ بحرف «${letter}»`
          : `✍️ دورك! اكتب الإجابة بحرف «${letter}»`}
      </p>
      <div className="flex gap-2">
        <input
          id="online-answer-input"
          autoFocus
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={60}
          enterKeyHint="send"
          autoComplete="off"
          placeholder={`الإجابة بحرف «${letter}»...`}
          className="flex-1 min-w-0 rounded-2xl bg-[#091122] border-2 border-amber-400 outline-none px-4 py-3.5 text-lg font-bold text-white"
        />
        <button
          id="online-answer-submit-btn"
          type="submit"
          disabled={busy || !text.trim()}
          className="shrink-0 rounded-2xl bg-amber-500 hover:bg-amber-400 disabled:opacity-40 px-6 font-display font-black text-lg text-[#0B1221] cursor-pointer"
        >
          إرسال
        </button>
      </div>
    </form>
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
          className="w-full py-2.5 rounded-xl bg-[#13203B] border border-slate-700 hover:border-slate-500 text-xs font-bold text-slate-200 inline-flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <Eye className="w-4 h-4 text-amber-300" />
          <span>مشاهدة مسار الفوز على اللوحة</span>
        </button>

        {owner ? (
          <div className="flex flex-col sm:flex-row gap-2.5">
            <button
              type="button"
              onClick={() => actions.start()}
              className="flex-1 inline-flex items-center justify-center gap-2 rounded-2xl bg-amber-500 hover:bg-amber-400 py-3.5 font-display font-black text-base text-[#0B1221] cursor-pointer"
            >
              <Play className="w-5 h-5 fill-current" />
              <span>جولة جديدة</span>
            </button>
            <button
              type="button"
              onClick={() => actions.toLobby()}
              className="flex-1 inline-flex items-center justify-center gap-2 rounded-2xl bg-[#162443] border border-slate-600 hover:border-amber-400 py-3.5 font-display font-bold text-sm text-white cursor-pointer"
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
    if (q.stage === 'buzz') return soundEngine.playHexClick();
    if (q.stage === 'answer' && q.answeringTeam) return soundEngine.playBuzzer(q.answeringTeam);
    if (q.stage === 'steal') return soundEngine.playSteal();
    if (q.stage === 'resolved') {
      return q.result?.winner ? soundEngine.playCorrect() : soundEngine.playWrong();
    }
  }, [key, state]);
}
