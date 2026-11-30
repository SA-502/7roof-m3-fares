import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bell,
  Check,
  Eye,
  EyeOff,
  Flame,
  Lightbulb,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  SkipForward,
  Sparkles,
  X,
} from 'lucide-react';
import {
  GameConfig,
  HexCell,
  QuestionOutcomePayload,
  Team,
  TriviaQuestion,
} from '../types/game';
import { soundEngine } from '../utils/soundEngine';

interface QuestionModalProps {
  cell: HexCell;
  question: TriviaQuestion;
  config: GameConfig;
  initialTurn: Team;
  isGeneratingAI: boolean;
  aiError: string | null;
  onSwapBankQuestion: () => void;
  onGenerateAIQuestion: () => void;
  onResolve: (payload: QuestionOutcomePayload) => void;
  onClose: () => void;
}

export const QuestionModal: React.FC<QuestionModalProps> = ({
  cell,
  question,
  config,
  initialTurn,
  isGeneratingAI,
  aiError,
  onSwapBankQuestion,
  onGenerateAIQuestion,
  onResolve,
  onClose,
}) => {
  const [revealAnswer, setRevealAnswer] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [buzzedTeam, setBuzzedTeam] = useState<Team | null>(null);
  const [timerRunning, setTimerRunning] = useState<boolean>(config.timeChallenge);
  const [timeLeft, setTimeLeft] = useState<number>(config.timerSeconds);
  const [expiredNotice, setExpiredNotice] = useState<string | null>(null);

  const resolvedRef = useRef(false);
  const resolveTimeoutRef = useRef<number | null>(null);

  useEffect(() => {
    if (resolveTimeoutRef.current !== null) {
      window.clearTimeout(resolveTimeoutRef.current);
      resolveTimeoutRef.current = null;
    }
    resolvedRef.current = false;
    setRevealAnswer(false);
    setShowHint(false);
    setBuzzedTeam(null);
    setTimerRunning(config.timeChallenge);
    setTimeLeft(config.timerSeconds);
    setExpiredNotice(null);
  }, [question.id, config.timerSeconds, config.timeChallenge]);

  useEffect(() => {
    return () => {
      if (resolveTimeoutRef.current !== null) {
        window.clearTimeout(resolveTimeoutRef.current);
      }
    };
  }, []);

  const triggerBuzz = useCallback(
    (team: Team) => {
      if (resolvedRef.current || isGeneratingAI) return;
      soundEngine.playBuzzer(team);
      setBuzzedTeam(team);
      setTimeLeft(config.timerSeconds);
      setTimerRunning(true);
    },
    [config.timerSeconds, isGeneratingAI]
  );

  // Keyboard shortcuts: A for Green buzzer, L for Orange buzzer
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && target.tagName === 'INPUT') return;
      const key = e.key.toLowerCase();
      if (key === 'a' || key === 'ش') {
        e.preventDefault();
        triggerBuzz('green');
      } else if (key === 'l' || key === 'م') {
        e.preventDefault();
        triggerBuzz('orange');
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [triggerBuzz]);

  const isTimerActive = !isGeneratingAI && !resolvedRef.current && timerRunning;

  useEffect(() => {
    if (!isTimerActive || timeLeft <= 0) return;
    const timer = window.setInterval(() => {
      setTimeLeft((prev) => {
        const next = prev - 1;
        if (next > 0) soundEngine.playTick(next <= 3);
        return next;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isTimerActive, timeLeft]);

  useEffect(() => {
    if (timeLeft > 0 || !isTimerActive || resolvedRef.current) return;
    setTimerRunning(false);
    soundEngine.playWrong();
    const penalizedTeam = buzzedTeam ?? initialTurn;

    if (config.timeChallenge) {
      resolvedRef.current = true;
      setExpiredNotice(
        `انتهى الوقت! اختفت خلية «${cell.letter}» — الإجابة الصحيحة: ${question.answer}`
      );
      resolveTimeoutRef.current = window.setTimeout(() => {
        onResolve({
          result: 'burned',
          attempts: [{ team: penalizedTeam, outcome: 'timeout' }],
        });
      }, 1400);
    }
  }, [
    timeLeft,
    isTimerActive,
    buzzedTeam,
    initialTurn,
    config.timeChallenge,
    cell.letter,
    question.answer,
    onResolve,
  ]);

  const handleAward = (verdict: Team | 'none') => {
    if (resolvedRef.current) return;
    resolvedRef.current = true;
    setTimerRunning(false);

    if (verdict === 'green' || verdict === 'orange') {
      soundEngine.playCorrect();
      onResolve({
        result: verdict,
        attempts: [{ team: verdict, outcome: 'correct' }],
      });
    } else {
      soundEngine.playWrong();
      const missedTeam = buzzedTeam ?? initialTurn;
      onResolve({
        result: 'none',
        attempts: [{ team: missedTeam, outcome: 'wrong' }],
      });
    }
  };

  const timerRatio = Math.max(0, Math.min(100, (timeLeft / config.timerSeconds) * 100));

  return (
    <div
      className="fixed inset-0 z-40 flex items-start justify-center overflow-y-auto p-3 sm:p-4 bg-[#050A14]/84 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={`سؤال حرف ${cell.letter}`}
    >
      <div className="studio-card animate-modal-enter relative w-full max-w-[680px] my-auto rounded-3xl overflow-hidden">
        {/* Top Timer Progress Strip */}
        <div className="h-1.5 w-full bg-slate-800">
          <div
            className={`h-full transition-all duration-300 ${
              timeLeft <= 4
                ? 'bg-rose-500'
                : buzzedTeam === 'green'
                  ? 'bg-emerald-500'
                  : buzzedTeam === 'orange'
                    ? 'bg-orange-500'
                    : 'bg-amber-400'
            }`}
            style={{ width: `${timerRatio}%` }}
          />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-5 sm:px-6 pt-5 pb-4 border-b border-slate-800/90">
          <div className="flex items-center gap-3.5">
            <div className="w-13 h-13 rounded-2xl bg-amber-500 text-[#0B1221] font-display font-black text-2xl flex items-center justify-center shrink-0">
              {cell.letter}
            </div>
            <div>
              <h2 className="font-display font-extrabold text-lg sm:text-xl text-white">
                سؤال بحرف «{cell.letter}»
              </h2>
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400 mt-0.5">
                <span>{question.categoryLabel}</span>
                {config.timeChallenge && (
                  <>
                    <span>·</span>
                    <span className="text-rose-400 font-bold inline-flex items-center gap-1">
                      <Flame className="w-3.5 h-3.5" />
                      تحدي زمني
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <div
              className={`font-display font-black text-xl sm:text-2xl tabular-nums px-3 py-1 rounded-xl border ${
                timeLeft <= 4 && isTimerActive
                  ? 'text-rose-400 border-rose-500/50 bg-rose-500/10'
                  : 'text-amber-300 border-slate-700 bg-[#091122]'
              }`}
            >
              {timeLeft}ث
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق السؤال"
              className="w-10 h-10 rounded-xl bg-[#091122] border border-slate-700 hover:border-slate-500 text-slate-300 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 space-y-5">
          <div className="py-2">
            {isGeneratingAI ? (
              <div className="flex flex-col items-center justify-center py-8 gap-3 text-amber-300">
                <RefreshCw className="w-7 h-7 animate-spin" />
                <p className="font-display font-bold text-base">
                  جارٍ توليد سؤال ذكي بحرف «{cell.letter}»...
                </p>
              </div>
            ) : (
              <p className="font-display font-bold text-2xl sm:text-[26px] leading-relaxed text-white text-center [text-wrap:balance]">
                {question.question}
              </p>
            )}
          </div>

          {showHint && !isGeneratingAI && (
            <div className="px-4 py-3 rounded-2xl bg-[#091122] border border-amber-400/35 text-sm text-amber-200 flex items-center gap-2.5">
              <Lightbulb className="w-4 h-4 text-amber-400 shrink-0" />
              <span>تلميح: {question.hint}</span>
            </div>
          )}

          {aiError && (
            <div className="px-4 py-3 rounded-2xl bg-rose-500/10 border border-rose-500/40 text-xs text-rose-200">
              {aiError}
            </div>
          )}

          {expiredNotice ? (
            <div className="p-5 rounded-2xl border border-rose-400/60 bg-rose-500/15 text-center font-display font-extrabold text-lg text-rose-100">
              {expiredNotice}
            </div>
          ) : (
            <div className="space-y-4">
              {/* Answer & Hint Box */}
              <div className="rounded-2xl bg-[#091122] border border-slate-700/80 p-4 flex flex-col sm:flex-row items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="text-xs font-bold text-slate-400">الإجابة:</span>
                  {revealAnswer ? (
                    <span className="font-display font-black text-xl text-amber-300">
                      {question.answer}
                    </span>
                  ) : (
                    <span className="text-sm text-slate-500">مخفية حتى يكشفها المقدّم</span>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setShowHint((v) => !v)}
                    className="px-3 py-2 rounded-xl bg-[#162443] hover:bg-[#1E3158] text-slate-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Lightbulb className="w-3.5 h-3.5 text-amber-400" />
                    <span>{showHint ? 'إخفاء التلميح' : 'تلميح'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setRevealAnswer((v) => !v)}
                    className="px-3.5 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/40 text-amber-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    {revealAnswer ? (
                      <EyeOff className="w-3.5 h-3.5" />
                    ) : (
                      <Eye className="w-3.5 h-3.5" />
                    )}
                    <span>{revealAnswer ? 'إخفاء الإجابة' : 'إظهار الإجابة'}</span>
                  </button>
                </div>
              </div>

              {/* Optional Buzzer & Timer Bar */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <button
                  type="button"
                  onClick={() => triggerBuzz('green')}
                  className={`py-2.5 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                    buzzedTeam === 'green'
                      ? 'bg-emerald-600 text-white border-emerald-300'
                      : 'bg-emerald-500/10 text-emerald-300 border-emerald-500/35 hover:bg-emerald-500/20'
                  }`}
                >
                  <Bell className="w-4 h-4" />
                  <span className="truncate">جرس {config.greenTeamName} (A)</span>
                </button>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      if (timeLeft === 0) setTimeLeft(config.timerSeconds);
                      setTimerRunning((v) => !v);
                    }}
                    className="flex-1 py-2.5 px-3 rounded-xl bg-[#162443] hover:bg-[#1E3158] text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {timerRunning ? (
                      <>
                        <Pause className="w-3.5 h-3.5" />
                        <span>إيقاف المؤقت</span>
                      </>
                    ) : (
                      <>
                        <Play className="w-3.5 h-3.5" />
                        <span>تشغيل المؤقت</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTimerRunning(false);
                      setBuzzedTeam(null);
                      setTimeLeft(config.timerSeconds);
                    }}
                    title="إعادة ضبط المؤقت"
                    className="p-2.5 rounded-xl bg-[#162443] hover:bg-[#1E3158] text-slate-300 cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => triggerBuzz('orange')}
                  className={`py-2.5 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                    buzzedTeam === 'orange'
                      ? 'bg-orange-600 text-white border-orange-300'
                      : 'bg-orange-500/10 text-orange-300 border-orange-500/35 hover:bg-orange-500/20'
                  }`}
                >
                  <Bell className="w-4 h-4" />
                  <span className="truncate">جرس {config.orangeTeamName} (L)</span>
                </button>
              </div>

              {/* Clean Verdict Buttons */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => handleAward('green')}
                  className="py-3.5 px-4 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-display font-black text-base flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Check className="w-5 h-5" />
                  <span className="truncate">الحرف لـ {config.greenTeamName}</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleAward('orange')}
                  className="py-3.5 px-4 rounded-2xl bg-orange-600 hover:bg-orange-500 text-white font-display font-black text-base flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Check className="w-5 h-5" />
                  <span className="truncate">الحرف لـ {config.orangeTeamName}</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleAward('none')}
                  className="py-3.5 px-4 rounded-2xl bg-[#162443] hover:bg-[#1E3158] border border-slate-700 text-slate-200 font-display font-bold text-sm flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <SkipForward className="w-4 h-4" />
                  <span>تخطي وتغيير الحرف</span>
                </button>
              </div>

              {/* Question Swap / AI Source Controls */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-800/80">
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    disabled={isGeneratingAI}
                    onClick={onSwapBankQuestion}
                    className="px-3.5 py-2 rounded-xl bg-[#091122] border border-slate-700 hover:border-slate-500 text-slate-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>سؤال بديل من البنك</span>
                  </button>

                  <button
                    type="button"
                    disabled={isGeneratingAI}
                    onClick={onGenerateAIQuestion}
                    className="px-3.5 py-2 rounded-xl bg-amber-500/15 border border-amber-400/45 hover:bg-amber-500/25 text-amber-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>توليد سؤال بالذكاء الاصطناعي</span>
                  </button>
                </div>

                <span className="text-[11px] text-slate-500">
                  تبدأ الإجابة بحرف «{cell.letter}»
                </span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
