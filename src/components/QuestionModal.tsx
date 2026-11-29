import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  Check,
  Eye,
  EyeOff,
  Flame,
  Keyboard,
  Lightbulb,
  ListChecks,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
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
import { isArabicAnswerMatch } from '../data/questionsBank';
import { shuffleArray } from '../utils/hexLogic';
import { soundEngine } from '../utils/soundEngine';

interface QuestionModalProps {
  cell: HexCell;
  question: TriviaQuestion;
  config: GameConfig;
  initialTurn: Team;
  isStealFromBot?: boolean;
  isGeneratingAI: boolean;
  aiError: string | null;
  onSwapBankQuestion: () => void;
  onGenerateAIQuestion: () => void;
  onResolve: (payload: QuestionOutcomePayload) => void;
  onClose: () => void;
}

type InteractiveStage = 'BUZZER' | 'ANSWERING' | 'STEAL' | 'RESOLVED';

export const QuestionModal: React.FC<QuestionModalProps> = ({
  cell,
  question,
  config,
  initialTurn,
  isStealFromBot = false,
  isGeneratingAI,
  aiError,
  onSwapBankQuestion,
  onGenerateAIQuestion,
  onResolve,
  onClose,
}) => {
  // Host mode state
  const [revealAnswer, setRevealAnswer] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [hostBuzzedTeam, setHostBuzzedTeam] = useState<Team | null>(null);
  const [hostTimerRunning, setHostTimerRunning] = useState<boolean>(config.timeChallenge);

  // Interactive / Solo state
  const [stage, setStage] = useState<InteractiveStage>(() => {
    if (config.mode === 'versus') return 'BUZZER';
    if (config.mode === 'solo') return isStealFromBot ? 'STEAL' : 'ANSWERING';
    return 'BUZZER';
  });
  const [answeringTeam, setAnsweringTeam] = useState<Team>(
    config.mode === 'solo' ? 'green' : initialTurn
  );
  const [inputMode, setInputMode] = useState<'choices' | 'typing'>('choices');
  const [typedAnswer, setTypedAnswer] = useState('');
  const [eliminatedChoices, setEliminatedChoices] = useState<Set<string>>(new Set());
  const [outcome, setOutcome] = useState<{
    result: Team | 'none' | 'burned';
    message: string;
    isCorrect: boolean;
  } | null>(null);

  // Accumulated attempts within this single question (for accurate end-of-round pie charts)
  const attemptsRef = useRef<QuestionOutcomePayload['attempts']>([]);
  const pendingPayloadRef = useRef<QuestionOutcomePayload | null>(null);
  const resolvedRef = useRef(false);

  // Countdown timer
  const [timeLeft, setTimeLeft] = useState<number>(config.timerSeconds);
  const resolveTimeoutRef = useRef<number | null>(null);

  // Shuffle multiple-choice options whenever the question changes
  const shuffledChoices = useMemo(() => {
    const unique = Array.from(new Set([question.answer, ...question.wrongChoices]));
    return shuffleArray(unique);
  }, [question.id, question.answer, question.wrongChoices]);

  // Reset internal modal state when a new question is swapped in
  useEffect(() => {
    if (resolveTimeoutRef.current !== null) {
      window.clearTimeout(resolveTimeoutRef.current);
      resolveTimeoutRef.current = null;
    }
    resolvedRef.current = false;
    pendingPayloadRef.current = null;
    attemptsRef.current = [];

    setRevealAnswer(false);
    setShowHint(false);
    setHostBuzzedTeam(null);
    setHostTimerRunning(config.timeChallenge);
    setTypedAnswer('');
    setEliminatedChoices(new Set());
    setOutcome(null);
    setTimeLeft(config.timerSeconds);
    if (config.mode === 'versus') {
      setStage('BUZZER');
      setAnsweringTeam(initialTurn);
    } else if (config.mode === 'solo') {
      setStage(isStealFromBot ? 'STEAL' : 'ANSWERING');
      setAnsweringTeam('green');
    } else {
      setStage('BUZZER');
    }
  }, [question.id, config.mode, config.timerSeconds, config.timeChallenge, isStealFromBot, initialTurn]);

  useEffect(() => {
    return () => {
      if (resolveTimeoutRef.current !== null) {
        window.clearTimeout(resolveTimeoutRef.current);
      }
    };
  }, []);

  const flushAndResolve = useCallback(
    (payload: QuestionOutcomePayload, immediate = false) => {
      if (resolvedRef.current) return;
      resolvedRef.current = true;
      pendingPayloadRef.current = payload;

      if (immediate) {
        onResolve(payload);
        return;
      }

      resolveTimeoutRef.current = window.setTimeout(() => {
        resolveTimeoutRef.current = null;
        onResolve(payload);
      }, 1350);
    },
    [onResolve]
  );

  const handleSafeClose = () => {
    // If already resolved and waiting for the brief celebration delay, flush immediately so the win/loss isn't lost!
    if (stage === 'RESOLVED' && pendingPayloadRef.current) {
      if (resolveTimeoutRef.current !== null) {
        window.clearTimeout(resolveTimeoutRef.current);
        resolveTimeoutRef.current = null;
      }
      onResolve(pendingPayloadRef.current);
      return;
    }
    onClose();
  };

  const triggerBuzz = (team: Team) => {
    if (stage === 'RESOLVED' || isGeneratingAI) return;
    soundEngine.playBuzzer(team);
    if (config.mode === 'host') {
      setHostBuzzedTeam(team);
      setTimeLeft(config.timerSeconds);
      setHostTimerRunning(true);
    } else if (config.mode === 'versus' && stage === 'BUZZER') {
      setAnsweringTeam(team);
      setTimeLeft(config.timerSeconds);
      setStage('ANSWERING');
    }
  };

  // Keyboard shortcuts: A for Green buzzer, L for Orange buzzer
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && target.tagName === 'INPUT') return;

      const key = e.key.toLowerCase();
      if (key === 'a' || key === 'ش') {
        if (config.mode === 'host' || (config.mode === 'versus' && stage === 'BUZZER')) {
          e.preventDefault();
          triggerBuzz('green');
        }
      } else if (key === 'l' || key === 'م') {
        if (config.mode === 'host' || (config.mode === 'versus' && stage === 'BUZZER')) {
          e.preventDefault();
          triggerBuzz('orange');
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  });

  // Countdown tick logic: ALWAYS pauses while Gemini AI is generating a question!
  const isTimerActive =
    !isGeneratingAI &&
    stage !== 'RESOLVED' &&
    ((config.mode === 'host' && hostTimerRunning) ||
      (config.mode === 'versus' &&
        (stage === 'ANSWERING' ||
          stage === 'STEAL' ||
          (stage === 'BUZZER' && config.timeChallenge))) ||
      (config.mode === 'solo' && (stage === 'ANSWERING' || stage === 'STEAL')));

  useEffect(() => {
    if (!isTimerActive || timeLeft <= 0) return;
    const timer = window.setInterval(() => {
      setTimeLeft((prev) => {
        const next = prev - 1;
        if (next > 0) {
          soundEngine.playTick(next <= 3);
        }
        return next;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isTimerActive, timeLeft]);

  const finishInteractive = useCallback(
    (result: Team | 'none' | 'burned', message: string, isCorrect: boolean) => {
      setStage('RESOLVED');
      setOutcome({ result, message, isCorrect });
      flushAndResolve({
        result,
        attempts: [...attemptsRef.current],
      });
    },
    [flushAndResolve]
  );

  const handleWrongOrTimeout = useCallback(
    (isTimeout: boolean, wrongChoiceText?: string) => {
      if (resolvedRef.current) return;

      if (wrongChoiceText) {
        setEliminatedChoices((prev) => new Set(prev).add(wrongChoiceText));
      }
      setTypedAnswer('');

      // Record this team's failed attempt
      const penalizedTeam: Team =
        config.mode === 'host'
          ? hostBuzzedTeam ?? initialTurn
          : config.mode === 'solo'
            ? 'green'
            : answeringTeam;

      attemptsRef.current.push({
        team: penalizedTeam,
        outcome: isTimeout ? 'timeout' : 'wrong',
      });

      // Host mode timeout expiration
      if (config.mode === 'host') {
        setHostTimerRunning(false);
        soundEngine.playWrong();
        if (config.timeChallenge) {
          finishInteractive(
            'burned',
            `انتهى الوقت! اختفت خلية «${cell.letter}» وضاع الدور — الإجابة: ${question.answer}`,
            false
          );
        }
        return;
      }

      // Versus mode: BUZZER race timed out under Time Challenge
      if (config.mode === 'versus' && stage === 'BUZZER' && isTimeout && config.timeChallenge) {
        soundEngine.playWrong();
        finishInteractive(
          'burned',
          `انتهى الوقت قبل ضغط الجرس! اختفت خلية «${cell.letter}» — الإجابة: ${question.answer}`,
          false
        );
        return;
      }

      // Versus mode: First buzzing team missed or timed out -> Steal Opportunity!
      if (config.mode === 'versus' && stage === 'ANSWERING') {
        const otherTeam: Team = answeringTeam === 'green' ? 'orange' : 'green';
        soundEngine.playSteal();
        setAnsweringTeam(otherTeam);
        setStage('STEAL');
        setTimeLeft(config.timerSeconds);
        return;
      }

      // Final miss or timeout (Solo or Versus STEAL)
      soundEngine.playWrong();
      const shouldBurn = isTimeout && config.timeChallenge;
      if (shouldBurn) {
        finishInteractive(
          'burned',
          `انتهى الوقت! اختفت خلية «${cell.letter}» وضاع الدور — الإجابة: ${question.answer}`,
          false
        );
      } else {
        const reason = isTimeout ? 'انتهى الوقت!' : 'إجابة غير صحيحة!';
        finishInteractive(
          'none',
          `${reason} الإجابة الصحيحة هي: ${question.answer}`,
          false
        );
      }
    },
    [
      answeringTeam,
      cell.letter,
      config.mode,
      config.timeChallenge,
      config.timerSeconds,
      finishInteractive,
      hostBuzzedTeam,
      initialTurn,
      question.answer,
      stage,
    ]
  );

  // Handle timeout expiration cleanly
  useEffect(() => {
    if (timeLeft > 0 || !isTimerActive) return;
    handleWrongOrTimeout(true);
  }, [timeLeft, isTimerActive, handleWrongOrTimeout]);

  const handleSubmitChoice = (choice: string) => {
    if (stage !== 'ANSWERING' && stage !== 'STEAL') return;
    if (eliminatedChoices.has(choice) || isGeneratingAI) return;

    if (choice === question.answer) {
      soundEngine.playCorrect();
      attemptsRef.current.push({ team: answeringTeam, outcome: 'correct' });
      const teamLabel =
        answeringTeam === 'green' ? config.greenTeamName : config.orangeTeamName;
      finishInteractive(
        answeringTeam,
        `إجابة صحيحة! تُلوّن الخلية لصالح ${teamLabel}`,
        true
      );
    } else {
      handleWrongOrTimeout(false, choice);
    }
  };

  const handleSubmitTyped = (e: React.FormEvent) => {
    e.preventDefault();
    if (!typedAnswer.trim() || isGeneratingAI) return;
    if (stage !== 'ANSWERING' && stage !== 'STEAL') return;

    if (isArabicAnswerMatch(typedAnswer, question.answer)) {
      soundEngine.playCorrect();
      attemptsRef.current.push({ team: answeringTeam, outcome: 'correct' });
      const teamLabel =
        answeringTeam === 'green' ? config.greenTeamName : config.orangeTeamName;
      finishInteractive(
        answeringTeam,
        `إجابة صحيحة! تُلوّن الخلية لصالح ${teamLabel}`,
        true
      );
    } else {
      handleWrongOrTimeout(false);
    }
  };

  const handleHostAward = (verdict: Team | 'none') => {
    setHostTimerRunning(false);
    if (verdict === 'green' || verdict === 'orange') {
      soundEngine.playCorrect();
      const attempts = [...attemptsRef.current, { team: verdict, outcome: 'correct' as const }];
      flushAndResolve({ result: verdict, attempts }, true);
    } else {
      soundEngine.playWrong();
      const missedTeam = hostBuzzedTeam ?? initialTurn;
      const attempts = [...attemptsRef.current, { team: missedTeam, outcome: 'wrong' as const }];
      flushAndResolve({ result: 'none', attempts }, true);
    }
  };

  const timerRatio = Math.max(0, Math.min(100, (timeLeft / config.timerSeconds) * 100));
  const activeTeamName =
    answeringTeam === 'green' ? config.greenTeamName : config.orangeTeamName;
  const canSwapQuestion =
    stage !== 'RESOLVED' &&
    (config.mode === 'host' ||
      (config.mode === 'versus' && stage === 'BUZZER') ||
      (config.mode === 'solo' && stage === 'ANSWERING' && !isStealFromBot));

  return (
    <div
      className="fixed inset-0 z-40 flex items-start justify-center overflow-y-auto p-3 sm:p-4 bg-[#060B16]/82"
      role="dialog"
      aria-modal="true"
      aria-label={`سؤال حرف ${cell.letter}`}
    >
      <div className="animate-modal-enter relative w-full max-w-[700px] my-auto rounded-2xl bg-[#111B33] border border-slate-700/80 shadow-[0_30px_80px_rgba(0,0,0,0.75)] overflow-hidden">
        {/* Top Timer Progress Strip */}
        <div className="h-1.5 w-full bg-slate-800">
          <div
            className={`h-full transition-all duration-300 ${
              timeLeft <= 5
                ? 'bg-rose-500'
                : answeringTeam === 'green' && stage !== 'BUZZER'
                  ? 'bg-emerald-500'
                  : answeringTeam === 'orange' && stage !== 'BUZZER'
                    ? 'bg-orange-500'
                    : 'bg-amber-400'
            }`}
            style={{ width: `${timerRatio}%` }}
          />
        </div>

        {/* Header Row */}
        <div className="flex items-center justify-between gap-4 px-6 pt-5 pb-4 border-b border-slate-800/90">
          <div className="flex items-center gap-4">
            <svg width="56" height="56" viewBox="0 0 60 60" className="shrink-0" aria-hidden="true">
              <polygon
                points="30,3 54,16.5 54,43.5 30,57 6,43.5 6,16.5"
                fill="#F59E0B"
                stroke="#FEF08A"
                strokeWidth="2.5"
              />
              <text
                x="30"
                y="32"
                textAnchor="middle"
                dominantBaseline="central"
                fill="#0B1221"
                fontSize="26"
                fontWeight="900"
                className="font-display"
              >
                {cell.letter}
              </text>
            </svg>

            <div>
              <h2 className="font-display font-extrabold text-xl text-white">
                سؤال بحرف «{cell.letter}»
              </h2>
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400 mt-0.5">
                <span>{question.categoryLabel}</span>
                <span aria-hidden="true">·</span>
                <span>{question.source === 'ai' ? 'مولّد بالذكاء الاصطناعي' : 'بنك الأسئلة'}</span>
                {config.timeChallenge && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-rose-400 font-bold inline-flex items-center gap-1">
                      <Flame className="w-3.5 h-3.5" />
                      تحدي زمني (تختفي الخلية بانتهاء الوقت)
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div
              className={`font-display font-black text-2xl tabular-nums px-3 py-1 rounded-xl border ${
                timeLeft <= 5 && isTimerActive
                  ? 'text-rose-400 border-rose-500/50 bg-rose-500/10'
                  : 'text-amber-300 border-slate-700 bg-[#0D162B]'
              }`}
            >
              {timeLeft}s
            </div>

            <button
              type="button"
              onClick={handleSafeClose}
              aria-label="إغلاق السؤال"
              className="w-10 h-10 rounded-xl bg-[#0D162B] border border-slate-700 hover:border-slate-500 text-slate-300 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Question Body */}
        <div className="p-6 space-y-5">
          {config.mode !== 'host' && stage === 'STEAL' && (
            <div className="flex items-center justify-between px-4 py-2.5 rounded-xl bg-amber-500/15 border border-amber-400/50 text-amber-200 text-sm font-bold">
              <span>فرصة سرقة! الدور الآن لصالح {activeTeamName}</span>
              <span className="text-xs text-amber-300">أجب قبل انتهاء الوقت</span>
            </div>
          )}

          {config.mode === 'versus' && stage === 'ANSWERING' && (
            <div
              className={`flex items-center justify-between px-4 py-2.5 rounded-xl border text-sm font-bold ${
                answeringTeam === 'green'
                  ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-200'
                  : 'bg-orange-500/15 border-orange-400/50 text-orange-200'
              }`}
            >
              <span>ضغط الجرس أولاً: {activeTeamName}</span>
              <span className="text-xs opacity-85">اختر أو اكتب الإجابة الآن</span>
            </div>
          )}

          {/* Question Text */}
          <div className="py-3">
            {isGeneratingAI ? (
              <div className="flex flex-col items-center justify-center py-8 gap-3 text-amber-300">
                <RefreshCw className="w-7 h-7 animate-spin" />
                <p className="font-display font-bold text-base">
                  جارٍ توليد سؤال جديد بحرف «{cell.letter}» بالذكاء الاصطناعي...
                </p>
              </div>
            ) : (
              <p className="font-display font-bold text-2xl sm:text-[26px] leading-relaxed text-white text-center [text-wrap:balance]">
                {question.question}
              </p>
            )}
          </div>

          {showHint && !isGeneratingAI && (
            <div className="px-4 py-3 rounded-xl bg-[#0D162B] border border-amber-400/30 text-sm text-amber-200 flex items-center gap-2.5">
              <Lightbulb className="w-4 h-4 text-amber-400 shrink-0" />
              <span>تلميح: {question.hint}</span>
            </div>
          )}

          {aiError && (
            <div className="px-4 py-3 rounded-xl bg-rose-500/10 border border-rose-500/40 text-xs text-rose-200">
              {aiError}
            </div>
          )}

          {/* ================= HOST MODE CONSOLE ================= */}
          {config.mode === 'host' && stage !== 'RESOLVED' && (
            <div className="space-y-4">
              <div className="rounded-xl bg-[#0D162B] border border-slate-700/80 p-4 flex flex-col sm:flex-row items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="text-xs font-bold text-slate-400">الإجابة الصحيحة:</span>
                  {revealAnswer ? (
                    <span className="font-display font-extrabold text-xl text-amber-300">
                      {question.answer}
                    </span>
                  ) : (
                    <span className="text-sm text-slate-500 select-none">
                      مخفية عن الشاشة حتى يكشفها المقدم
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setShowHint((v) => !v)}
                    className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Lightbulb className="w-3.5 h-3.5 text-amber-400" />
                    <span>{showHint ? 'إخفاء التلميح' : 'تلميح'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setRevealAnswer((v) => !v)}
                    className="px-3.5 py-2 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/40 text-amber-300 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {revealAnswer ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    <span>{revealAnswer ? 'إخفاء الإجابة' : 'إظهار الإجابة'}</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <button
                  type="button"
                  onClick={() => triggerBuzz('green')}
                  className={`py-2.5 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                    hostBuzzedTeam === 'green'
                      ? 'bg-emerald-600 text-white border-emerald-300 scale-[1.01]'
                      : 'bg-emerald-500/10 text-emerald-300 border-emerald-500/35 hover:bg-emerald-500/20'
                  }`}
                >
                  <Bell className="w-4 h-4" />
                  <span>جرس {config.greenTeamName} (A)</span>
                </button>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      if (timeLeft === 0) setTimeLeft(config.timerSeconds);
                      setHostTimerRunning((v) => !v);
                    }}
                    className="flex-1 py-2.5 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {hostTimerRunning ? (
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
                      setHostTimerRunning(false);
                      setHostBuzzedTeam(null);
                      setTimeLeft(config.timerSeconds);
                    }}
                    title="إعادة ضبط المؤقت"
                    className="p-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => triggerBuzz('orange')}
                  className={`py-2.5 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                    hostBuzzedTeam === 'orange'
                      ? 'bg-orange-600 text-white border-orange-300 scale-[1.01]'
                      : 'bg-orange-500/10 text-orange-300 border-orange-500/35 hover:bg-orange-500/20'
                  }`}
                >
                  <Bell className="w-4 h-4" />
                  <span>جرس {config.orangeTeamName} (L)</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => handleHostAward('green')}
                  className="py-3.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-display font-extrabold text-base flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <Check className="w-5 h-5" />
                  <span>نقطة لـ {config.greenTeamName}</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleHostAward('orange')}
                  className="py-3.5 px-4 rounded-xl bg-orange-600 hover:bg-orange-500 text-white font-display font-extrabold text-base flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <Check className="w-5 h-5" />
                  <span>نقطة لـ {config.orangeTeamName}</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleHostAward('none')}
                  className="py-3.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-display font-bold text-sm transition-colors cursor-pointer"
                >
                  إجابة خاطئة / فارغة
                </button>
              </div>
            </div>
          )}

          {/* ================= VERSUS MODE: BUZZER RACE ================= */}
          {config.mode === 'versus' && stage === 'BUZZER' && (
            <div className="space-y-3">
              <p className="text-center text-xs text-slate-400">
                أسرع فريق يضغط الجرس يحصل على حق الإجابة أولاً
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <button
                  type="button"
                  onClick={() => triggerBuzz('green')}
                  disabled={isGeneratingAI}
                  className="py-6 px-5 rounded-2xl bg-emerald-600 hover:bg-emerald-500 active:scale-[0.98] text-white font-display font-black text-xl flex flex-col items-center justify-center gap-1.5 shadow-[0_10px_28px_rgba(22,163,74,0.35)] transition-all cursor-pointer disabled:opacity-50"
                >
                  <Bell className="w-7 h-7" />
                  <span>جرس {config.greenTeamName}</span>
                  <span className="text-xs font-medium text-emerald-100">مفتاح A</span>
                </button>

                <button
                  type="button"
                  onClick={() => triggerBuzz('orange')}
                  disabled={isGeneratingAI}
                  className="py-6 px-5 rounded-2xl bg-orange-600 hover:bg-orange-500 active:scale-[0.98] text-white font-display font-black text-xl flex flex-col items-center justify-center gap-1.5 shadow-[0_10px_28px_rgba(234,88,12,0.35)] transition-all cursor-pointer disabled:opacity-50"
                >
                  <Bell className="w-7 h-7" />
                  <span>جرس {config.orangeTeamName}</span>
                  <span className="text-xs font-medium text-orange-100">مفتاح L</span>
                </button>
              </div>
            </div>
          )}

          {/* ================= INTERACTIVE ANSWERING (VERSUS / SOLO) ================= */}
          {config.mode !== 'host' && (stage === 'ANSWERING' || stage === 'STEAL') && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1 p-1 rounded-xl bg-[#0D162B] border border-slate-800">
                  <button
                    type="button"
                    onClick={() => setInputMode('choices')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
                      inputMode === 'choices'
                        ? 'bg-slate-700 text-white'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <ListChecks className="w-3.5 h-3.5" />
                    <span>خيارات متعددة</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setInputMode('typing')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
                      inputMode === 'typing'
                        ? 'bg-slate-700 text-white'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <Keyboard className="w-3.5 h-3.5" />
                    <span>كتابة الإجابة</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setShowHint((v) => !v)}
                  className="px-3 py-1.5 rounded-lg bg-[#0D162B] border border-slate-700 hover:border-amber-400/50 text-amber-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Lightbulb className="w-3.5 h-3.5" />
                  <span>{showHint ? 'إخفاء التلميح' : 'تلميح'}</span>
                </button>
              </div>

              {inputMode === 'choices' ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {shuffledChoices.map((choice) => {
                    const isEliminated = eliminatedChoices.has(choice);
                    return (
                      <button
                        key={choice}
                        type="button"
                        disabled={isEliminated || isGeneratingAI}
                        onClick={() => handleSubmitChoice(choice)}
                        className={`min-h-[54px] px-4 py-3 rounded-xl border font-display font-bold text-base text-right transition-all duration-150 ${
                          isEliminated
                            ? 'bg-rose-950/30 border-rose-900/50 text-slate-500 line-through cursor-not-allowed'
                            : 'bg-[#0D162B] border-slate-700 hover:border-amber-400 hover:bg-[#172544] text-white cursor-pointer active:scale-[0.99]'
                        }`}
                      >
                        {choice}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <form onSubmit={handleSubmitTyped} className="flex gap-2.5">
                  <input
                    type="text"
                    value={typedAnswer}
                    onChange={(e) => setTypedAnswer(e.target.value)}
                    placeholder={`اكتب الإجابة التي تبدأ بحرف «${cell.letter}»...`}
                    autoFocus
                    className="flex-1 px-4 py-3.5 rounded-xl bg-[#0D162B] border border-slate-600 focus:border-amber-400 text-white text-base font-medium outline-none"
                  />
                  <button
                    type="submit"
                    className="px-6 py-3.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#0B1221] font-display font-extrabold text-sm cursor-pointer whitespace-nowrap"
                  >
                    تأكيد الإجابة
                  </button>
                </form>
              )}
            </div>
          )}

          {/* ================= RESOLVED OUTCOME BANNER ================= */}
          {stage === 'RESOLVED' && outcome && (
            <div
              className={`p-5 rounded-2xl border text-center space-y-2 ${
                outcome.isCorrect
                  ? outcome.result === 'green'
                    ? 'bg-emerald-500/15 border-emerald-400 text-emerald-100'
                    : 'bg-orange-500/15 border-orange-400 text-orange-100'
                  : 'bg-rose-500/15 border-rose-400/70 text-rose-100'
              }`}
            >
              <p className="font-display font-extrabold text-lg sm:text-xl leading-snug">
                {outcome.message}
              </p>
            </div>
          )}

          {/* Bottom Question Source Controls */}
          {canSwapQuestion && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-4 border-t border-slate-800/90">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={isGeneratingAI}
                  onClick={onSwapBankQuestion}
                  className="px-3.5 py-2 rounded-xl bg-[#0D162B] border border-slate-700 hover:border-slate-500 text-slate-200 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>سؤال بديل من البنك</span>
                </button>

                <button
                  type="button"
                  disabled={isGeneratingAI}
                  onClick={onGenerateAIQuestion}
                  className="px-3.5 py-2 rounded-xl bg-amber-500/15 border border-amber-400/45 hover:bg-amber-500/25 text-amber-300 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>توليد سؤال بالذكاء الاصطناعي</span>
                </button>
              </div>

              <span className="text-[11px] text-slate-500">
                تبدأ الإجابة بحرف «{cell.letter}»
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
