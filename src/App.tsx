import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Flame,
  HelpCircle,
  Home,
  Paintbrush,
  Shuffle,
  Undo2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  DEFAULT_CATEGORIES,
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
  isBoardDeadlocked,
  replaceCellLetter,
} from './utils/hexLogic';
import { pickBankQuestion } from './data/questionsBank';
import { loadSeenQuestionIds, recordSeenQuestionId } from './utils/seenQuestions';
import { soundEngine } from './utils/soundEngine';
import { TitleScreen } from './components/TitleScreen';
import { HexBoard } from './components/HexBoard';
import { QuestionModal } from './components/QuestionModal';
import { VictoryOverlay } from './components/VictoryOverlay';
import { RulesModal } from './components/RulesModal';

const DEFAULT_CONFIG: GameConfig = {
  showTitle: 'حروف مع فارس',
  greenTeamName: 'الفريق الأخضر',
  orangeTeamName: 'الفريق البرتقالي',
  mode: 'host',
  boardSize: 5,
  categories: [...DEFAULT_CATEGORIES],
  timerSeconds: 15,
  timeChallenge: false,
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
  const [isGeneratingAI, setIsGeneratingAI] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  // Persistent anti-repetition tracking across sessions
  const usedQuestionIdsRef = useRef<Set<string>>(new Set(loadSeenQuestionIds()));
  const usedQuestionTextsRef = useRef<string[]>([]);

  // Win state
  const [winner, setWinner] = useState<Team | null>(null);
  const [winReason, setWinReason] = useState<WinReason>('bridge');
  const [winningPath, setWinningPath] = useState<string[] | null>(null);

  // Utility HUD state
  const [editMode, setEditMode] = useState(false);
  const [muted, setMuted] = useState(false);
  const [showRules, setShowRules] = useState(false);
  const [history, setHistory] = useState<HistorySnapshot[]>([]);
  const [noticeText, setNoticeText] = useState<string | null>(null);
  const noticeTimerRef = useRef<number | null>(null);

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

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current);
      }
    };
  }, []);

  // Global Esc shortcut for Pause/Rules during play
  useEffect(() => {
    if (phase !== 'PLAYING') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (selectedCell) {
          setSelectedCell(null);
          setActiveQuestion(null);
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
    (size = config.boardSize, nextRoundNumber?: number, startingTurn: Team = 'green') => {
      setCells(createBoard(size));
      setSelectedCell(null);
      setActiveQuestion(null);
      setAiError(null);
      setWinner(null);
      setWinReason('bridge');
      setWinningPath(null);
      setHistory([]);
      setAccuracy(createEmptyAccuracy());
      setEditMode(false);
      setCurrentTurn(startingTurn);
      setShowRules(false);
      setNoticeText(null);
      setPhase('PLAYING');
      if (nextRoundNumber !== undefined) {
        setScores((prev) => ({ ...prev, roundNumber: nextRoundNumber }));
      }
      soundEngine.playShuffle();
    },
    [config.boardSize]
  );

  const handleStartGame = () => {
    const cleanConfig: GameConfig = {
      ...config,
      showTitle: config.showTitle.trim() || 'حروف مع فارس',
      greenTeamName: config.greenTeamName.trim() || 'الفريق الأخضر',
      orangeTeamName: config.orangeTeamName.trim() || 'الفريق البرتقالي',
      categories:
        config.categories.length > 0 ? config.categories : [...DEFAULT_CATEGORIES],
    };
    setConfig(cleanConfig);
    setScores({ greenWins: 0, orangeWins: 0, roundNumber: 1 });
    resetBoardForRound(cleanConfig.boardSize, 1, 'green');
  };

  const handleReturnToTitle = () => {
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
    (cell: HexCell) => {
      const q = pickBankQuestion(
        cell.letter,
        config.categories,
        usedQuestionIdsRef.current
      );
      if (!q) return;

      usedQuestionIdsRef.current.add(q.id);
      recordSeenQuestionId(q.id);
      usedQuestionTextsRef.current.push(q.question);

      setSelectedCell(cell);
      setActiveQuestion(q);
      setAiError(null);
    },
    [config.categories]
  );

  const handleCellClick = (cell: HexCell) => {
    if (phase !== 'PLAYING' || showRules) return;

    soundEngine.playHexClick();

    // Host Quick-Paint direct coloring mode (cycles neutral -> green -> orange -> neutral)
    if (editMode) {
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
    openQuestionForCell(cell);
  };

  const handleResolveQuestion = (payload: QuestionOutcomePayload) => {
    if (!selectedCell) return;

    const targetCellId = selectedCell.id;
    const targetLetter = selectedCell.letter;

    setSelectedCell(null);
    setActiveQuestion(null);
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
      // Team that lost the cell gets to pick the next letter
      setCurrentTurn(awardedTeam === 'green' ? 'orange' : 'green');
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
      setCurrentTurn((prev) => (prev === 'green' ? 'orange' : 'green'));
    } else {
      // Unanswered / skipped: refresh the cell's letter so gameplay never stalls on one letter
      setHistory((prev) => [...prev.slice(-20), { cells, currentTurn, accuracy }]);
      const refreshed = replaceCellLetter(cells, targetCellId);
      setCells(refreshed);
      showTransientNotice(`تغيّر حرف الخلية لعدم حسم السؤال — الدور للفريق الآخر.`);
      setCurrentTurn((prev) => (prev === 'green' ? 'orange' : 'green'));
    }
  };

  const handleSwapBankQuestion = () => {
    if (!selectedCell) return;
    setAiError(null);
    const nextQ = pickBankQuestion(
      selectedCell.letter,
      config.categories,
      usedQuestionIdsRef.current
    );
    if (nextQ) {
      usedQuestionIdsRef.current.add(nextQ.id);
      recordSeenQuestionId(nextQ.id);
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
          categories: config.categories,
          excludeQuestions: usedQuestionTextsRef.current.slice(-12),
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
      <TitleScreen
        config={config}
        onChangeConfig={setConfig}
        onStart={handleStartGame}
      />
    );
  }

  const nextPickerTeamName =
    currentTurn === 'green' ? config.greenTeamName : config.orangeTeamName;

  const statusText = noticeText
    ? noticeText
    : editMode
      ? 'وضع التلوين اليدوي مفعّل: انقر على أي خلية لتغيير لونها مباشرة'
      : `دور اختيار الحرف الآن: ${nextPickerTeamName}`;

  return (
    <div className="studio-backdrop relative h-[100dvh] w-full overflow-hidden flex flex-col select-none">
      {/* Top Studio HUD Header */}
      <header className="relative z-20 shrink-0 px-3 sm:px-6 py-2.5 border-b border-slate-800/80 bg-[#0A1224]/92 flex flex-wrap lg:flex-nowrap items-center justify-between gap-x-4 gap-y-2">
        <div className="order-1 flex items-center gap-2.5 min-w-0 flex-1 lg:flex-none">
          <button
            type="button"
            onClick={handleReturnToTitle}
            title="العودة للقائمة الرئيسية"
            className="w-9 h-9 rounded-xl bg-[#13203B] border border-slate-700 hover:border-amber-400 text-slate-200 flex items-center justify-center cursor-pointer shrink-0"
          >
            <Home className="w-4 h-4" />
          </button>
          <span className="font-display font-black text-lg sm:text-xl text-white truncate">
            {config.showTitle}
          </span>
          <span className="hidden md:inline text-slate-600">·</span>
          <span className="hidden md:inline text-xs font-medium text-slate-400 whitespace-nowrap">
            شاشة واحدة مع مقدّم
          </span>
          {config.timeChallenge && (
            <span className="hidden lg:inline-flex items-center gap-1 text-xs font-bold text-rose-400 whitespace-nowrap">
              <Flame className="w-3.5 h-3.5" />
              تحدي {config.timerSeconds}ث
            </span>
          )}
        </div>

        {/* Live Broadcast Scoreboard */}
        <div className="order-3 lg:order-2 w-full lg:w-auto flex items-center justify-center gap-3 sm:gap-5 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="text-left">
              <div className="text-xs font-bold text-emerald-400 max-w-[115px] truncate">
                ↕ {config.greenTeamName}
              </div>
              <div className="text-[11px] text-slate-400 tabular-nums">
                {greenCount} خلية
              </div>
            </div>
            <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white font-display font-black text-lg tabular-nums flex items-center justify-center">
              {scores.greenWins}
            </div>
          </div>

          <div className="text-center px-1">
            <div className="text-[11px] text-amber-400 font-display font-bold tabular-nums">
              جولة {scores.roundNumber}
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-orange-600 text-white font-display font-black text-lg tabular-nums flex items-center justify-center">
              {scores.orangeWins}
            </div>
            <div className="text-right">
              <div className="text-xs font-bold text-orange-400 max-w-[115px] truncate">
                ↔ {config.orangeTeamName}
              </div>
              <div className="text-[11px] text-slate-400 tabular-nums">
                {orangeCount} خلية
              </div>
            </div>
          </div>
        </div>

        {/* Functional Game Controls */}
        <div className="order-2 lg:order-3 flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              soundEngine.playHexClick();
              setEditMode((v) => !v);
            }}
            title="وضع التلوين اليدوي للمقدّم"
            className={`h-9 px-3 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
              editMode
                ? 'bg-amber-500 text-[#0B1221] border-amber-300'
                : 'bg-[#13203B] text-slate-300 border-slate-700 hover:border-slate-500'
            }`}
          >
            <Paintbrush className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">تلوين يدوي</span>
          </button>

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
            onClick={() => resetBoardForRound(config.boardSize, scores.roundNumber, currentTurn)}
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
            {muted ? (
              <VolumeX className="w-4 h-4 text-rose-400" />
            ) : (
              <Volume2 className="w-4 h-4" />
            )}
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

      {/* Main Symmetric Hexagonal Stage */}
      <main className="relative z-10 flex-1 min-h-0 flex flex-col items-center justify-center px-3 sm:px-6 py-3 gap-2">
        <div className="shrink-0 flex items-center justify-center gap-2 text-xs sm:text-sm font-display font-bold text-slate-200 text-center min-h-[26px]">
          <span
            className={
              editMode
                ? 'text-amber-300'
                : noticeText
                  ? 'text-amber-200'
                  : currentTurn === 'green'
                    ? 'text-emerald-300'
                    : 'text-orange-300'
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
            selectedCellId={selectedCell?.id ?? null}
            winningPath={winningPath}
            winner={winner}
            editMode={editMode}
            disabled={phase !== 'PLAYING' || selectedCell !== null}
            onCellClick={handleCellClick}
          />
        </div>
      </main>

      {/* Active Presenter Question Modal */}
      {selectedCell && activeQuestion && (
        <QuestionModal
          cell={selectedCell}
          question={activeQuestion}
          config={config}
          initialTurn={currentTurn}
          isGeneratingAI={isGeneratingAI}
          aiError={aiError}
          onSwapBankQuestion={handleSwapBankQuestion}
          onGenerateAIQuestion={handleGenerateAIQuestion}
          onResolve={handleResolveQuestion}
          onClose={() => {
            setSelectedCell(null);
            setActiveQuestion(null);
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
          onPlayAgain={() =>
            resetBoardForRound(
              config.boardSize,
              scores.roundNumber + 1,
              winner === 'green' ? 'orange' : 'green'
            )
          }
          onReturnToTitle={handleReturnToTitle}
        />
      )}

      {/* Pause & Rules Modal */}
      {showRules && (
        <RulesModal
          config={config}
          onResume={() => setShowRules(false)}
          onRestartRound={() => resetBoardForRound(config.boardSize, scores.roundNumber, 'green')}
          onReturnToTitle={handleReturnToTitle}
        />
      )}
    </div>
  );
}
