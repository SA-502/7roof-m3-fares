import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Bell, Lock, Mic, UserPlus } from 'lucide-react';
import type { Team } from '../types/game';
import type { RoomView } from './protocol';
import { usePreciseTimer, type useRoom } from './useRoom';

type Actions = ReturnType<typeof useRoom>['actions'];

/** The team a spectator may join mid-round (the server only accepts the smaller one). */
function smallerTeam(state: RoomView): Team {
  const count = (t: Team) => state.players.filter((p) => p.seat === t).length;
  return count('green') <= count('orange') ? 'green' : 'orange';
}

/** Someone with no team has no buzzer, so say it plainly and offer the way in. */
export function JoinTeamCard({ state, actions }: { state: RoomView; actions: Actions }) {
  const team = smallerTeam(state);
  const name = team === 'green' ? state.settings.greenName : state.settings.orangeName;
  return (
    <div className="w-full max-w-xl mx-auto text-center space-y-2.5">
      <p className="font-bold text-slate-200">أنت متفرج، والجرس يطلع لأعضاء الفريقين بس.</p>
      <button
        id="join-team-btn"
        type="button"
        onClick={() => actions.setSeat(team)}
        className={`key key-${team} w-full py-4 px-4 text-lg`}
      >
        <UserPlus className="w-6 h-6" />
        <span>ادخل مع {name}</span>
      </button>
    </div>
  );
}

/**
 * The player's buzzer. It is always on screen while a question is open: when it can't be pressed it
 * stays in place, locked, and says why.
 */
export function BuzzerDock({
  state,
  actions,
  clockOffset,
}: {
  state: RoomView;
  actions: Actions;
  clockOffset: number;
}) {
  const q = state.game!.question!;
  const me = state.me!;
  const team: Team | null = me.seat === 'spectator' ? null : me.seat;
  const auto = state.settings.judging === 'auto';
  const teamLabel = (t: Team) =>
    t === 'green' ? state.settings.greenName : state.settings.orangeName;

  const buzzing = q.stage === 'buzz';
  const { msLeft: readMs, seconds: readSec } = usePreciseTimer(
    buzzing ? q.buzzOpensAt : null,
    clockOffset
  );
  const { msLeft: retryMs, seconds: retrySec } = usePreciseTimer(
    buzzing && q.retry?.playerId === me.id ? q.retry.at : null,
    clockOffset
  );
  const open =
    buzzing && !!team && readMs <= 0 && retryMs <= 0 && (!q.buzzTeam || q.buzzTeam === team);
  const iAmAnswering = q.stage === 'answer' && q.answeringPlayerId === me.id;

  // Spacebar buzzes on a computer
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || e.repeat) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      e.preventDefault();
      actions.buzz();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, actions]);

  if (!team) return <JoinTeamCard state={state} actions={actions} />;
  if (auto && iAmAnswering) {
    return (
      <AnswerBox key={`${q.cellId}-${q.chance}`} letter={q.letter} onSubmit={actions.answer} />
    );
  }

  let face: ReactNode = <Lock className="w-2/5 h-2/5" />;
  let label = 'مقفل';
  let caption: string;
  if (open) {
    face = <Bell className="w-2/5 h-2/5" />;
    label = 'اضغط!';
    caption =
      q.chance === 'second'
        ? 'فرصة فريقك! اضغط إذا تعرف الجواب'
        : q.chance === 'open'
          ? 'مفتوح للكل، أول واحد يضغط يجاوب'
          : 'الجرس مفتوح لكل اللاعبين';
  } else if (q.stage === 'ready') {
    caption = 'يفتح للكل أول ما يبدأ المقدّم القراءة';
  } else if (q.stage === 'answer') {
    if (iAmAnswering) {
      face = <Mic className="w-2/5 h-2/5" />;
      label = 'جاوب!';
      caption = 'المقدّم يسمعك، قل جوابك الحين';
    } else {
      caption = auto
        ? `${q.answeringName} يكتب الجواب الحين`
        : `الدور على ${q.answeringName} يجاوب`;
    }
  } else if (q.buzzTeam && q.buzzTeam !== team) {
    caption = `الفرصة لـ ${teamLabel(q.buzzTeam)}، وبعدها يفتح للكل`;
  } else if (readMs > 0) {
    face = <span className="text-6xl short:text-4xl leading-none tabular-nums">{readSec}</span>;
    label = 'استعد';
    caption = 'اقرأ السؤال، والجرس يفتح للكل مع بعض';
  } else {
    face = <span className="text-6xl short:text-4xl leading-none tabular-nums">{retrySec}</span>;
    label = 'لحظة';
    caption = 'توّك جاوبت، ويرجع لك الجرس الحين';
  }

  return (
    <div className="flex flex-col items-center gap-4 short:gap-1.5">
      <p
        id="buzzer-caption"
        role="status"
        className={`text-center font-bold text-base ${open || iAmAnswering ? 'text-white' : 'text-slate-300'}`}
      >
        {caption}
      </p>
      <button
        id="online-buzzer-btn"
        type="button"
        disabled={!open}
        onClick={() => actions.buzz()}
        className={`buzzer ${open || iAmAnswering ? `buzzer-${team}` : 'buzzer-locked'} ${open ? 'buzzer-open' : ''}`}
      >
        {face}
        <span>{label}</span>
      </button>
    </div>
  );
}

function AnswerBox({
  letter,
  onSubmit,
}: {
  letter: string;
  onSubmit: (text: string) => Promise<boolean>;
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
    <form onSubmit={submit} className="space-y-3">
      <p className="text-center text-amber-300 font-display font-black text-xl">
        دورك! اكتب الجواب بحرف «{letter}»
      </p>
      <div className="flex gap-2.5">
        <input
          id="online-answer-input"
          autoFocus
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={60}
          enterKeyHint="send"
          autoComplete="off"
          aria-label={`الجواب بحرف ${letter}`}
          className="flex-1 min-w-0 rounded-2xl bg-[#091122] border-2 border-amber-400 outline-none px-4 py-3.5 text-xl font-bold text-white"
        />
        <button
          id="online-answer-submit-btn"
          type="submit"
          disabled={busy || !text.trim()}
          className="key key-gold shrink-0 px-6 text-lg"
        >
          إرسال
        </button>
      </div>
    </form>
  );
}
