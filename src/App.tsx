import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bot,
  Flame,
  HelpCircle,
  Paintbrush,
  Share2,
  Shuffle,
  Undo2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  GameConfig,
  GamePhase,
  HexCell,
  HistorySnapshot,
  QuestionOutcomePayload,
  RoundAccuracyStats,
  RoundScores,
  Team,
  TriviaQuestion,
  WinReason,
} from './types/game';
import {
  createBoard,
  findWinningPath,
  getBotAnswerAccuracy,
  isBoardDeadlocked,
  pickBotCell,
} from './utils/hexLogic';
import { pickBankQuestion } from './data/questionsBank';
import { soundEngine } from './utils/soundEngine';
import { TitleScreen } from './components/TitleScreen';
import { HexBoard } from './components/HexBoard';
import { QuestionModal } from './components/QuestionModal';
import { VictoryOverlay } from './components/VictoryOverlay';
import { RulesModal } from './components/RulesModal';
import { ShareProjectModal } from './components/ShareProjectModal';

const DEFAULT_CONFIG: GameConfig = {
  showTitle: 'حروف مع فارس',
  greenTeamName: 'الفريق الأخضر',
  orangeTeamName: 'الفريق البرتقالي',
  mode: 'host',
  boardSize: 5,
  category: 'all',
  timerSeconds: 15,
  timeChallenge: false,
  botDifficulty: 'medium',
};

function createEmptyAccuracy(): RoundAccuracyStats {
  return {
    green: { correct: 0, wrong: 0, timeouts: 0 },
    orange: { correct: 0, wrong: 0, timeouts: 0 },
  };
}

function applyAttemptsToAccuracy(
  prev: RoundAccuracyStats,
  attempts: QuestionOutcomePayload['attempts']
): RoundAccuracyStats {
  const next: RoundAccuracyStats = {
    green: { ...prev.green },
    orange: { ...prev.orange },
  };
  for (const item of attempts) {
    const bucket = next[item.team];
    if (item.outcome === 'correct') bucket.correct += 1;
    else if (item.outcome === 'wrong') bucket.wrong += 1;
    else if (item.outcome === 'timeout') bucket.timeouts += 1;
  }
  return next;
}

export default function App() {
  const [config, setConfig] = useState<GameConfig>(DEFAULT_CONFIG);
  const [phase, setPhase] = useState<GamePhase>('TITLE');
  const [cells, setCells] = useState<HexCell[]>(() => createBoard(DEFAULT_CONFIG.boardSize));
  const [currentTurn, setCurrentTurn] = useState<Team>('green');
  const [scores, setScores] = useState<RoundScores>({
    greenWins: 0,
    orangeWins: 0,
    roundNumber: 1,
  });
  const [accuracy, setAccuracy] = useState<RoundAccuracyStats>(createEmptyAccuracy);

  // Active question modal state
  const [selectedCell, setSelectedCell] = useState<HexCell | null>(null);
  const [activeQuestion, setActiveQuestion] = useState<TriviaQuestion | null>(null);
  const [isStealFromBot, setIsStealFromBot] = useState(false);
  const [isGeneratingAI, setIsGeneratingAI] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  // Used questions tracking across session so questions don't repeat
  const usedQuestionIdsRef = useRef<Set<string>>(new Set());
  const usedQuestionTextsRef = useRef<string[]>([]);

  // Win state
  const [winner, setWinner] = useState<Team | null>(null);
  const [winReason, setWinReason] = useState<WinReason>('bridge');
  const [winningPath, setWinningPath] = useState<string[] | null>(null);

  // Utility HUD state
  const [editMode, setEditMode] = useState(false);
  const [muted, setMuted] = useState(false);
  const [showRules, setShowRules] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [history, setHistory] = useState<HistorySnapshot[]>([]);
  const [noticeText, setNoticeText] = useState<string | null>(null);

  // Bot turn live state & safe timer refs
  const [botStatus, setBotStatus] = useState<string | null>(null);
  const [botSelectedCellId, setBotSelectedCellId] = useState<string | null>(null);
  const botTimersRef = useRef<number[]>([]);
  const noticeTimerRef = useRef<number | null>(null);
  const cellsRef = useRef<HexCell[]>(cells);
  cellsRef.current = cells;
  const accuracyRef = useRef<RoundAccuracyStats>(accuracy);
  accuracyRef.current = accuracy;

  const showTransientNotice = useCallback((msg: string) => {
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
    }
    setNoticeText(msg);
    noticeTimerRef.current = window.setTimeout(() => {
      setNoticeText(null);
      noticeTimerRef.current = null;
    }, 3200);
  }, []);

  const clearBotTimers = useCallback(() => {
    botTimersRef.current.forEach((id) => window.clearTimeout(id));
    botTimersRef.current = [];
    setBotStatus(null);
    setBotSelectedCellId(null);
  }, []);

  useEffect(() => {
    return () => {
      clearBotTimers();
      if (noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current);
      }
    };
  }, [clearBotTimers]);

  // Global Esc shortcut for Pause/Rules during play
  useEffect(() => {
    if (phase !== 'PLAYING') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (selectedCell) {
          setSelectedCell(null);
          setActiveQuestion(null);
          setIsStealFromBot(false);
          setAiError(null);
        } else {
          setShowRules((prev) => !prev);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase, selectedCell]);

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    soundEngine.setMuted(next);
  };

  const resetBoardForRound = useCallback(
    (size = config.boardSize, nextRoundNumber?: number) => {
      clearBotTimers();
      setCells(createBoard(size));
      setSelectedCell(null);
      setActiveQuestion(null);
      setIsStealFromBot(false);
      setAiError(null);
      setWinner(null);
      setWinReason('bridge');
      setWinningPath(null);
      setHistory([]);
      setAccuracy(createEmptyAccuracy());
      setEditMode(false);
      setCurrentTurn('green');
      setShowRules(false);
      setNoticeText(null);
      setPhase('PLAYING');
      if (nextRoundNumber !== undefined) {
        setScores((prev) => ({ ...prev, roundNumber: nextRoundNumber }));
      }
      soundEngine.playShuffle();
    },
    [clearBotTimers, config.boardSize]
  );

  const handleStartGame = () => {
    const cleanConfig: GameConfig = {
      ...config,
      showTitle: config.showTitle.trim() || 'حروف مع فارس',
      greenTeamName: config.greenTeamName.trim() || 'الفريق الأخضر',
      orangeTeamName:
        config.orangeTeamName.trim() ||
        (config.mode === 'solo' ? 'الكمبيوتر' : 'الفريق البرتقالي'),
    };
    setConfig(cleanConfig);
    setScores({ greenWins: 0, orangeWins: 0, roundNumber: 1 });
    resetBoardForRound(cleanConfig.boardSize);
  };

  const handleReturnToTitle = () => {
    clearBotTimers();
    setSelectedCell(null);
    setActiveQuestion(null);
    setShowRules(false);
    setPhase('TITLE');
  };

  const triggerVictory = useCallback(
    (winningTeam: Team, reason: WinReason, path: string[] | null) => {
      setWinner(winningTeam);
      setWinReason(reason);
      setWinningPath(path);
      setPhase('VICTORY');
      setScores((prev) => ({
        ...prev,
        greenWins: winningTeam === 'green' ? prev.greenWins + 1 : prev.greenWins,
        orangeWins: winningTeam === 'orange' ? prev.orangeWins + 1 : prev.orangeWins,
      }));
      soundEngine.playVictory();
    },
    []
  );

  const checkBoardOutcome = useCallback(
    (updatedCells: HexCell[], preferredTeam?: Team): HexCell[] | 'VICTORY' => {
      const teamsToCheck: Team[] =
        preferredTeam === 'orange' ? ['orange', 'green'] : ['green', 'orange'];

      for (const team of teamsToCheck) {
        const path = findWinningPath(updatedCells, config.boardSize, team);
        if (path) {
          triggerVictory(team, 'bridge', path);
          return 'VICTORY';
        }
      }

      // Check deadlock when burned/vanished cells block BOTH teams from connecting
      if (isBoardDeadlocked(updatedCells, config.boardSize)) {
        let gCount = 0;
        let oCount = 0;
        for (const c of updatedCells) {
          if (c.owner === 'green') gCount++;
          else if (c.owner === 'orange') oCount++;
        }

        if (gCount !== oCount) {
          const pointsWinner: Team = gCount > oCount ? 'green' : 'orange';
          triggerVictory(pointsWinner, 'points', null);
          return 'VICTORY';
        }

        // Exact tie in deadlock: restore burned cells back to playable so the match never freezes
        const hasBurned = updatedCells.some((c) => c.owner === 'burned');
        if (hasBurned) {
          showTransientNotice(
            'انغلقت المسارات وتساوت الخلايا! تم فتح الخلايا المختفية للجولة الحاسمة.'
          );
          soundEngine.playShuffle();
          return updatedCells.map((c) =>
            c.owner === 'burned' ? { ...c, owner: 'neutral' as const } : c
          );
        }
      }

      return updatedCells;
    },
    [config.boardSize, showTransientNotice, triggerVictory]
  );

  const openQuestionForCell = useCallback(
    (cell: HexCell, stealFromBot = false) => {
      const q = pickBankQuestion(
        cell.letter,
        config.category,
        usedQuestionIdsRef.current
      );
      if (!q) return;

      usedQuestionIdsRef.current.add(q.id);
      usedQuestionTextsRef.current.push(q.question);

      setSelectedCell(cell);
      setActiveQuestion(q);
      setIsStealFromBot(stealFromBot);
      setAiError(null);
    },
    [config.category]
  );

  const handleCellClick = (cell: HexCell) => {
    if (phase !== 'PLAYING' || showRules) return;
    if (config.mode === 'solo' && currentTurn === 'orange' && !editMode) return;

    soundEngine.playHexClick();

    // Host Quick-Paint direct coloring mode (cycles neutral -> green -> orange -> neutral)
    if (editMode && config.mode === 'host') {
      const nextOwner: HexCell['owner'] =
        cell.owner === 'neutral' || cell.owner === 'burned'
          ? 'green'
          : cell.owner === 'green'
            ? 'orange'
            : 'neutral';
      setHistory((prev) => [...prev.slice(-20), { cells, currentTurn, accuracy }]);
      const updated = cells.map((c) =>
        c.id === cell.id ? { ...c, owner: nextOwner } : c
      );
      const checked = checkBoardOutcome(
        updated,
        nextOwner === 'green' || nextOwner === 'orange' ? nextOwner : undefined
      );
      if (checked === 'VICTORY') {
        setCells(updated);
      } else {
        setCells(checked);
      }
      return;
    }

    if (cell.owner !== 'neutral') return;
    openQuestionForCell(cell, false);
  };

  const handleResolveQuestion = (payload: QuestionOutcomePayload) => {
    if (!selectedCell) return;

    const targetCellId = selectedCell.id;
    const targetLetter = selectedCell.letter;
    const wasStealFromBot = isStealFromBot;

    setSelectedCell(null);
    setActiveQuestion(null);
    setIsStealFromBot(false);
    setAiError(null);

    const nextAccuracy = applyAttemptsToAccuracy(accuracy, payload.attempts);
    setAccuracy(nextAccuracy);

    if (payload.result === 'green' || payload.result === 'orange') {
      const awardedTeam = payload.result;
      setHistory((prev) => [...prev.slice(-20), { cells, currentTurn, accuracy }]);
      const updated = cells.map((c) =>
        c.id === targetCellId ? { ...c, owner: awardedTeam } : c
      );

      const checked = checkBoardOutcome(updated, awardedTeam);
      if (checked === 'VICTORY') {
        setCells(updated);
        return;
      }
      setCells(checked);

      if (config.mode === 'solo') {
        setCurrentTurn(wasStealFromBot ? 'green' : 'orange');
      } else {
        setCurrentTurn(awardedTeam === 'green' ? 'orange' : 'green');
      }
    } else if (payload.result === 'burned') {
      setHistory((prev) => [...prev.slice(-20), { cells, currentTurn, accuracy }]);
      const updated = cells.map((c) =>
        c.id === targetCellId ? { ...c, owner: 'burned' as const } : c
      );
      showTransientNotice(`انتهى الوقت! اختفت خلية حرف «${targetLetter}» وضاع الدور.`);

      const checked = checkBoardOutcome(updated);
      if (checked === 'VICTORY') {
        setCells(updated);
        return;
      }
      setCells(checked);

      if (config.mode === 'solo') {
        setCurrentTurn(wasStealFromBot ? 'green' : 'orange');
      } else {
        setCurrentTurn((prev) => (prev === 'green' ? 'orange' : 'green'));
      }
    } else {
      if (config.mode === 'solo') {
        setCurrentTurn(wasStealFromBot ? 'green' : 'orange');
      } else {
        setCurrentTurn((prev) => (prev === 'green' ? 'orange' : 'green'));
      }
    }
  };

  const handleSwapBankQuestion = () => {
    if (!selectedCell) return;
    setAiError(null);
    const nextQ = pickBankQuestion(
      selectedCell.letter,
      config.category,
      usedQuestionIdsRef.current
    );
    if (nextQ) {
      usedQuestionIdsRef.current.add(nextQ.id);
      usedQuestionTextsRef.current.push(nextQ.question);
      setActiveQuestion(nextQ);
      soundEngine.playHexClick();
    }
  };

  const handleGenerateAIQuestion = async () => {
    if (!selectedCell || isGeneratingAI) return;
    setIsGeneratingAI(true);
    setAiError(null);

    try {
      const response = await fetch('/api/questions/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          letter: selectedCell.letter,
          category: config.category,
          excludeQuestions: usedQuestionTextsRef.current.slice(-10),
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        setAiError(
          typeof data?.error === 'string'
            ? data.error
            : 'تعذر توليد السؤال حالياً. يمكنك استخدام سؤال من البنك المدمج.'
        );
        return;
      }

      const generated = data as TriviaQuestion;
      usedQuestionIdsRef.current.add(generated.id);
      usedQuestionTextsRef.current.push(generated.question);
      setActiveQuestion(generated);
      soundEngine.playHexClick();
    } catch {
      setAiError('تعذر الاتصال بالخادم لتوليد سؤال ذكي. جرّب سؤالاً من البنك المدمج.');
    } finally {
      setIsGeneratingAI(false);
    }
  };

  const handleUndo = () => {
    if (history.length === 0) return;
    clearBotTimers();
    const last = history[history.length - 1];
    setCells(last.cells);
    setCurrentTurn(last.currentTurn);
    setAccuracy(last.accuracy);
    setHistory((prev) => prev.slice(0, -1));
    setWinner(null);
    setWinningPath(null);
    setPhase('PLAYING');
    soundEngine.playHexClick();
  };

  // Solo Mode: Automated Strategic Bot Turn (safe against re-triggering on setCells!)
  useEffect(() => {
    if (
      phase !== 'PLAYING' ||
      config.mode !== 'solo' ||
      currentTurn !== 'orange' ||
      selectedCell !== null ||
      showRules
    ) {
      return;
    }

    const currentBoard = cellsRef.current;
    const botChoice = pickBotCell(currentBoard, config.boardSize, config.botDifficulty);
    if (!botChoice) {
      setCurrentTurn('green');
      return;
    }

    setBotStatus(`${config.orangeTeamName} يدرس اللوحة ويختار حرفاً استراتيجياً...`);

    const t1 = window.setTimeout(() => {
      soundEngine.playHexClick();
      setBotSelectedCellId(botChoice.id);
      setBotStatus(
        `${config.orangeTeamName} اختار حرف «${botChoice.letter}» ويفكر في الإجابة...`
      );
    }, 750);

    const t2 = window.setTimeout(() => {
      const accuracyRate = getBotAnswerAccuracy(config.botDifficulty);
      const botSucceeded = Math.random() < accuracyRate;
      const latestBoard = cellsRef.current;
      const latestAcc = accuracyRef.current;

      setBotSelectedCellId(null);
      setBotStatus(null);

      if (botSucceeded) {
        soundEngine.playCorrect();
        const nextAcc = applyAttemptsToAccuracy(latestAcc, [
          { team: 'orange', outcome: 'correct' },
        ]);
        setAccuracy(nextAcc);
        setHistory((prev) => [
          ...prev.slice(-20),
          { cells: latestBoard, currentTurn: 'orange', accuracy: latestAcc },
        ]);

        const updated = latestBoard.map((c) =>
          c.id === botChoice.id ? { ...c, owner: 'orange' as const } : c
        );

        const checked = checkBoardOutcome(updated, 'orange');
        if (checked === 'VICTORY') {
          setCells(updated);
          return;
        }
        setCells(checked);
        showTransientNotice(
          `أجاب ${config.orangeTeamName} بنجاح واستحوذ على حرف «${botChoice.letter}»!`
        );
        // Immediately hand turn back to Green so effect never re-runs for Orange
        setCurrentTurn('green');
      } else {
        // Bot missed -> Record wrong attempt for Bot and open Steal Opportunity for Player!
        soundEngine.playSteal();
        const nextAcc = applyAttemptsToAccuracy(latestAcc, [
          { team: 'orange', outcome: 'wrong' },
        ]);
        setAccuracy(nextAcc);
        openQuestionForCell(botChoice, true);
      }
    }, 1850);

    botTimersRef.current = [t1, t2];

    return () => {
      clearBotTimers();
    };
  }, [
    phase,
    config.mode,
    config.boardSize,
    config.botDifficulty,
    config.orangeTeamName,
    currentTurn,
    selectedCell,
    showRules,
    checkBoardOutcome,
    openQuestionForCell,
    showTransientNotice,
    clearBotTimers,
  ]);

  const { greenCount, orangeCount, burnedCount } = useMemo(() => {
    let g = 0;
    let o = 0;
    let b = 0;
    for (const c of cells) {
      if (c.owner === 'green') g++;
      else if (c.owner === 'orange') o++;
      else if (c.owner === 'burned') b++;
    }
    return { greenCount: g, orangeCount: o, burnedCount: b };
  }, [cells]);

  if (phase === 'TITLE') {
    return (
      <>
        <TitleScreen
          config={config}
          onChangeConfig={setConfig}
          onStart={handleStartGame}
          onOpenShareModal={() => setShowShareModal(true)}
        />
        {showShareModal && (
          <ShareProjectModal
            showTitle={config.showTitle}
            onClose={() => setShowShareModal(false)}
          />
        )}
      </>
    );
  }

  const modeLabel =
    config.mode === 'host'
      ? 'وضع المقدم'
      : config.mode === 'versus'
        ? 'تحدي فريقين'
        : 'ضد الكمبيوتر';

  const statusText = botStatus
    ? botStatus
    : noticeText
      ? noticeText
      : editMode
        ? 'وضع التلوين اليدوي مفعّل: انقر على أي خلية لتغيير لونها مباشرة'
        : config.mode === 'host'
          ? 'اختر أي حرف من اللوحة لطرح السؤال على الفريقين'
          : config.mode === 'solo'
            ? `دورك يا ${config.greenTeamName}: اختر حرفاً لبناء مسارك من الأعلى للأسفل`
            : `الدور المقترح لاختيار الحرف: ${
                currentTurn === 'green' ? config.greenTeamName : config.orangeTeamName
              }`;

  return (
    <div className="relative h-screen w-full overflow-hidden bg-[#0B1221] flex flex-col select-none">
      {/* Subtle Studio Spotlight Background Glow */}
      <div
        className="pointer-events-none fixed inset-0 bg-[radial-gradient(circle_at_50%_38%,_rgba(30,58,110,0.34)_0%,_rgba(11,18,33,0.98)_72%)]"
        aria-hidden="true"
      />

      {/* Top Studio HUD Header */}
      <header className="relative z-20 shrink-0 px-4 sm:px-6 py-3 border-b border-slate-800/80 bg-[#0D162B]/90 flex items-center justify-between gap-4">
        {/* Zone 1: Show Title & Mode */}
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => setShowRules(true)}
            className="font-display font-black text-lg sm:text-xl text-white hover:text-amber-300 transition-colors truncate cursor-pointer"
          >
            {config.showTitle}
          </button>
          <span className="hidden md:inline text-slate-600" aria-hidden="true">
            ·
          </span>
          <span className="hidden md:inline text-xs font-medium text-slate-400 whitespace-nowrap">
            {modeLabel}
          </span>
          {config.timeChallenge && (
            <>
              <span className="hidden lg:inline text-slate-600" aria-hidden="true">
                ·
              </span>
              <span className="hidden lg:inline-flex items-center gap-1 text-xs font-bold text-rose-400 whitespace-nowrap">
                <Flame className="w-3.5 h-3.5" />
                تحدي {config.timerSeconds}ث
              </span>
            </>
          )}
        </div>

        {/* Zone 2: Live Broadcast Scoreboard */}
        <div className="flex items-center gap-3 sm:gap-5 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="text-left">
              <div className="text-xs font-bold text-emerald-400 max-w-[110px] truncate">
                ↕ {config.greenTeamName}
              </div>
              <div className="text-[11px] text-slate-400 tabular-nums">
                {greenCount} خلية
              </div>
            </div>
            <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white font-display font-black text-lg tabular-nums flex items-center justify-center shadow-[0_0_16px_rgba(22,163,74,0.35)]">
              {scores.greenWins}
            </div>
          </div>

          <div className="text-center px-1">
            <div className="text-[11px] text-amber-400 font-bold tabular-nums">
              جولة {scores.roundNumber}
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-orange-600 text-white font-display font-black text-lg tabular-nums flex items-center justify-center shadow-[0_0_16px_rgba(234,88,12,0.35)]">
              {scores.orangeWins}
            </div>
            <div className="text-right">
              <div className="text-xs font-bold text-orange-400 max-w-[110px] truncate">
                ↔ {config.orangeTeamName}
              </div>
              <div className="text-[11px] text-slate-400 tabular-nums">
                {orangeCount} خلية
              </div>
            </div>
          </div>
        </div>

        {/* Zone 3: Functional Game Controls */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {config.mode === 'host' && (
            <button
              type="button"
              onClick={() => {
                soundEngine.playHexClick();
                setEditMode((v) => !v);
              }}
              title="وضع التلوين اليدوي للمقدم"
              className={`h-9 px-3 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                editMode
                  ? 'bg-amber-500 text-[#0B1221] border-amber-300'
                  : 'bg-[#13203B] text-slate-300 border-slate-700 hover:border-slate-500'
              }`}
            >
              <Paintbrush className="w-3.5 h-3.5" />
              <span className="hidden lg:inline">تلوين يدوي</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleUndo}
            disabled={history.length === 0}
            title="تراجع عن آخر خطوة"
            aria-label="تراجع عن آخر خطوة"
            className="w-9 h-9 rounded-xl bg-[#13203B] border border-slate-700 hover:border-slate-500 disabled:opacity-35 disabled:cursor-not-allowed text-slate-200 flex items-center justify-center transition-colors cursor-pointer"
          >
            <Undo2 className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => resetBoardForRound(config.boardSize)}
            title="خلط الحروف وإعادة الجولة"
            aria-label="خلط الحروف وإعادة الجولة"
            className="w-9 h-9 rounded-xl bg-[#13203B] border border-slate-700 hover:border-slate-500 text-slate-200 flex items-center justify-center transition-colors cursor-pointer"
          >
            <Shuffle className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={toggleMute}
            title={muted ? 'تشغيل الصوت' : 'كتم الصوت'}
            aria-label={muted ? 'تشغيل الصوت' : 'كتم الصوت'}
            className="w-9 h-9 rounded-xl bg-[#13203B] border border-slate-700 hover:border-slate-500 text-slate-200 flex items-center justify-center transition-colors cursor-pointer"
          >
            {muted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={() => setShowShareModal(true)}
            title="مشاركة وحفظ ملفات اللعبة (Google Drive / ZIP)"
            aria-label="مشاركة وحفظ ملفات اللعبة"
            className="w-9 h-9 rounded-xl bg-[#13203B] border border-slate-700 hover:border-amber-400 text-amber-300 flex items-center justify-center transition-colors cursor-pointer"
          >
            <Share2 className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setShowRules(true)}
            title="القوانين وإيقاف اللعبة (Esc)"
            aria-label="القوانين وإيقاف اللعبة"
            className="w-9 h-9 rounded-xl bg-[#13203B] border border-slate-700 hover:border-amber-400 text-slate-200 flex items-center justify-center transition-colors cursor-pointer"
          >
            <HelpCircle className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Unobstructed Hexagonal Stage */}
      <main className="relative z-10 flex-1 min-h-0 flex flex-col items-center justify-center px-3 sm:px-6 py-3 gap-2">
        <div className="shrink-0 flex items-center justify-center gap-2 text-xs sm:text-sm font-bold text-slate-300 text-center min-h-[24px]">
          {botStatus && <Bot className="w-4 h-4 text-orange-400 shrink-0" />}
          <span
            className={
              editMode
                ? 'text-amber-300'
                : noticeText
                  ? 'text-amber-200'
                  : ''
            }
          >
            {statusText}
          </span>
        </div>

        <div className="flex-1 min-h-0 w-full flex items-center justify-center">
          <HexBoard
            cells={cells}
            size={config.boardSize}
            greenTeamName={config.greenTeamName}
            orangeTeamName={config.orangeTeamName}
            selectedCellId={selectedCell?.id ?? botSelectedCellId}
            winningPath={winningPath}
            winner={winner}
            editMode={editMode}
            disabled={
              phase !== 'PLAYING' ||
              selectedCell !== null ||
              (config.mode === 'solo' && currentTurn === 'orange' && !editMode)
            }
            onCellClick={handleCellClick}
          />
        </div>
      </main>

      {/* Active Question & Buzzer Modal */}
      {selectedCell && activeQuestion && (
        <QuestionModal
          cell={selectedCell}
          question={activeQuestion}
          config={config}
          initialTurn={currentTurn}
          isStealFromBot={isStealFromBot}
          isGeneratingAI={isGeneratingAI}
          aiError={aiError}
          onSwapBankQuestion={handleSwapBankQuestion}
          onGenerateAIQuestion={handleGenerateAIQuestion}
          onResolve={handleResolveQuestion}
          onClose={() => {
            setSelectedCell(null);
            setActiveQuestion(null);
            setIsStealFromBot(false);
            setAiError(null);
          }}
        />
      )}

      {/* Victory Celebration Modal with Accuracy Pie Charts */}
      {phase === 'VICTORY' && winner && (
        <VictoryOverlay
          winner={winner}
          winReason={winReason}
          winningPathLength={winningPath?.length ?? config.boardSize}
          greenCount={greenCount}
          orangeCount={orangeCount}
          burnedCount={burnedCount}
          scores={scores}
          accuracy={accuracy}
          config={config}
          onPlayAgain={() => resetBoardForRound(config.boardSize, scores.roundNumber + 1)}
          onReturnToTitle={handleReturnToTitle}
        />
      )}

      {/* Pause & Rules Modal */}
      {showRules && (
        <RulesModal
          config={config}
          onResume={() => setShowRules(false)}
          onRestartRound={() => resetBoardForRound(config.boardSize)}
          onReturnToTitle={handleReturnToTitle}
        />
      )}

      {/* Share & Export to Google Drive Modal */}
      {showShareModal && (
        <ShareProjectModal
          showTitle={config.showTitle}
          onClose={() => setShowShareModal(false)}
        />
      )}
    </div>
  );
}
