import React, { useEffect, useRef, useState } from 'react';
import { Eye, Home, PieChart, RotateCw, Trophy } from 'lucide-react';
import {
  GameConfig,
  RoundAccuracyStats,
  RoundScores,
  Team,
  TeamAccuracy,
  WinReason,
} from '../types/game';

interface VictoryOverlayProps {
  winner: Team;
  winReason: WinReason;
  winningPathLength: number;
  greenCount: number;
  orangeCount: number;
  burnedCount: number;
  scores: RoundScores;
  accuracy: RoundAccuracyStats;
  config: GameConfig;
  onPlayAgain: () => void;
  onReturnToTitle: () => void;
}

interface ConfettiPiece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  rotation: number;
  vRot: number;
}

interface AccuracyDonutProps {
  teamName: string;
  accentColor: string;
  textColorClass: string;
  stats: TeamAccuracy;
}

const AccuracyDonutChart: React.FC<AccuracyDonutProps> = ({
  teamName,
  accentColor,
  textColorClass,
  stats,
}) => {
  const missedTotal = stats.wrong + stats.timeouts;
  const totalAttempts = stats.correct + missedTotal;
  const correctPct =
    totalAttempts > 0 ? Math.round((stats.correct / totalAttempts) * 100) : 0;
  const wrongPct = totalAttempts > 0 ? 100 - correctPct : 0;

  const radius = 38;
  const circumference = 2 * Math.PI * radius;
  const correctArc = totalAttempts > 0 ? (stats.correct / totalAttempts) * circumference : 0;
  const wrongArc = totalAttempts > 0 ? (missedTotal / totalAttempts) * circumference : 0;

  return (
    <div className="rounded-xl bg-[#0D162B] border border-slate-800 p-4 flex flex-col items-center gap-3">
      <div className={`font-display font-bold text-sm truncate max-w-full ${textColorClass}`}>
        {teamName}
      </div>

      {/* Circular Pie / Donut Chart */}
      <div className="relative w-28 h-28 flex items-center justify-center">
        <svg
          viewBox="0 0 100 100"
          className="w-full h-full -rotate-90"
          role="img"
          aria-label={`دقة إجابات ${teamName}: ${correctPct}% صحيحة`}
        >
          {/* Base track */}
          <circle
            cx="50"
            cy="50"
            r={radius}
            fill="none"
            stroke="#1E293B"
            strokeWidth="12"
          />

          {/* Wrong & Timeout slice (rose) */}
          {totalAttempts > 0 && wrongArc > 0 && (
            <circle
              cx="50"
              cy="50"
              r={radius}
              fill="none"
              stroke="#F43F5E"
              strokeWidth="12"
              strokeDasharray={`${wrongArc} ${circumference}`}
              strokeDashoffset={-correctArc}
              strokeLinecap="butt"
            />
          )}

          {/* Correct slice (team emerald or orange) */}
          {totalAttempts > 0 && correctArc > 0 && (
            <circle
              cx="50"
              cy="50"
              r={radius}
              fill="none"
              stroke={accentColor}
              strokeWidth="12"
              strokeDasharray={`${correctArc} ${circumference}`}
              strokeDashoffset={0}
              strokeLinecap="butt"
            />
          )}
        </svg>

        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="font-display font-black text-xl text-white tabular-nums">
            {totalAttempts > 0 ? `${correctPct}%` : '—'}
          </span>
          <span className="text-[10px] text-slate-400">دقة الإجابة</span>
        </div>
      </div>

      {/* Numeric Breakdown */}
      <div className="w-full space-y-1 text-xs border-t border-slate-800/80 pt-2.5">
        <div className="flex items-center justify-between text-slate-300">
          <span className="flex items-center gap-1.5">
            <span
              className="w-2.5 h-2.5 rounded-xs shrink-0"
              style={{ backgroundColor: accentColor }}
              aria-hidden="true"
            />
            صحيحة ({correctPct}%)
          </span>
          <span className="font-bold text-white tabular-nums">{stats.correct}</span>
        </div>

        <div className="flex items-center justify-between text-slate-300">
          <span className="flex items-center gap-1.5">
            <span
              className="w-2.5 h-2.5 rounded-xs bg-rose-500 shrink-0"
              aria-hidden="true"
            />
            خاطئة / مهلة ({wrongPct}%)
          </span>
          <span className="font-bold text-rose-300 tabular-nums">{missedTotal}</span>
        </div>

        {stats.timeouts > 0 && (
          <div className="flex items-center justify-between text-[11px] text-slate-400 pt-0.5">
            <span>منها انتهاء وقت</span>
            <span className="tabular-nums">{stats.timeouts}</span>
          </div>
        )}
      </div>
    </div>
  );
};

export const VictoryOverlay: React.FC<VictoryOverlayProps> = ({
  winner,
  winReason,
  winningPathLength,
  greenCount,
  orangeCount,
  burnedCount,
  scores,
  accuracy,
  config,
  onPlayAgain,
  onReturnToTitle,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [inspectingBoard, setInspectingBoard] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) return;

    let animId = 0;
    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    const palette =
      winner === 'green'
        ? ['#22C55E', '#4ADE80', '#FBBF24', '#FFFFFF', '#16A34A']
        : ['#F97316', '#FB923C', '#FBBF24', '#FFFFFF', '#EA580C'];

    const pieces: ConfettiPiece[] = Array.from({ length: 110 }, () => ({
      x: Math.random() * canvas.width,
      y: -20 - Math.random() * canvas.height * 0.6,
      vx: (Math.random() - 0.5) * 3.5,
      vy: 2.5 + Math.random() * 4,
      size: 6 + Math.random() * 7,
      color: palette[Math.floor(Math.random() * palette.length)],
      rotation: Math.random() * Math.PI * 2,
      vRot: (Math.random() - 0.5) * 0.14,
    }));

    const render = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (const p of pieces) {
        p.x += p.vx;
        p.y += p.vy;
        p.rotation += p.vRot;
        if (p.y > canvas.height + 24) {
          p.y = -20;
          p.x = Math.random() * canvas.width;
        }
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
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

  const winnerName =
    winner === 'green' ? config.greenTeamName : config.orangeTeamName;
  const isGreen = winner === 'green';

  if (inspectingBoard) {
    return (
      <div className="fixed bottom-5 inset-x-0 z-50 flex justify-center px-4 pointer-events-none">
        <button
          type="button"
          onClick={() => setInspectingBoard(false)}
          className="pointer-events-auto px-6 py-3 rounded-2xl bg-amber-500 hover:bg-amber-400 text-[#0B1221] font-display font-black text-sm shadow-2xl cursor-pointer"
        >
          العودة لبطاقة الفوز والإحصائيات
        </button>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center p-3 sm:p-4 bg-[#050A14]/78 backdrop-blur-xs overflow-y-auto">
      <canvas
        ref={canvasRef}
        className="fixed inset-0 pointer-events-none"
        aria-hidden="true"
      />

      <div className="studio-card animate-modal-enter relative z-10 w-full max-w-[600px] my-auto rounded-3xl p-6 sm:p-7 text-center space-y-5">
        {/* Winner Header */}
        <div className="flex flex-col items-center gap-2">
          <div
            className={`w-16 h-16 rounded-2xl flex items-center justify-center shadow-lg ${
              isGreen
                ? 'bg-emerald-500/20 border border-emerald-400 text-emerald-400'
                : 'bg-orange-500/20 border border-orange-400 text-orange-400'
            }`}
          >
            <Trophy className="w-8 h-8" />
          </div>

          <p className="text-xs font-bold text-amber-400">
            {winReason === 'bridge'
              ? `انتهت الجولة ${scores.roundNumber} بمسار متصل`
              : `انتهت الجولة ${scores.roundNumber} بحسم النقاط بعد انغلاق المسارات`}
          </p>
          <h2 className="font-display font-black text-3xl sm:text-4xl text-white">
            مبروك لـ {winnerName}
          </h2>
          <p className="text-sm text-slate-400">
            {winReason === 'bridge' ? (
              <>
                نجح في توصيل طرفي اللوحة عبر{' '}
                <span className="text-white font-bold tabular-nums">{winningPathLength}</span> خلايا متصلة
              </>
            ) : (
              <>
                تفوّق بأكبر عدد خلايا على اللوحة
                {burnedCount > 0 && (
                  <>
                    {' '}
                    · <span className="tabular-nums">{burnedCount}</span> خلايا اختفت بانتهاء الوقت
                  </>
                )}
              </>
            )}
          </p>
        </div>

        {/* Round Score Summary */}
        <div className="grid grid-cols-3 gap-3 py-3 border-y border-slate-800">
          <div>
            <div className="text-xs text-emerald-400 font-bold truncate">
              {config.greenTeamName}
            </div>
            <div className="font-display font-black text-2xl text-white tabular-nums mt-0.5">
              {scores.greenWins}
            </div>
            <div className="text-[11px] text-slate-400 tabular-nums">{greenCount} خلية</div>
          </div>

          <div className="border-x border-slate-800">
            <div className="text-xs text-amber-400 font-bold">الجولات</div>
            <div className="font-display font-black text-2xl text-white tabular-nums mt-0.5">
              {scores.roundNumber}
            </div>
            <div className="text-[11px] text-slate-400">جولة مكتملة</div>
          </div>

          <div>
            <div className="text-xs text-orange-400 font-bold truncate">
              {config.orangeTeamName}
            </div>
            <div className="font-display font-black text-2xl text-white tabular-nums mt-0.5">
              {scores.orangeWins}
            </div>
            <div className="text-[11px] text-slate-400 tabular-nums">{orangeCount} خلية</div>
          </div>
        </div>

        {/* Team Accuracy Circular Pie Charts Section */}
        <div className="space-y-3 text-right">
          <div className="flex items-center justify-center gap-2 text-sm font-display font-bold text-slate-200">
            <PieChart className="w-4 h-4 text-amber-400" />
            <span>لوحة إحصائيات دقة الإجابات في الجولة</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <AccuracyDonutChart
              teamName={config.greenTeamName}
              accentColor="#22C55E"
              textColorClass="text-emerald-400"
              stats={accuracy.green}
            />
            <AccuracyDonutChart
              teamName={config.orangeTeamName}
              accentColor="#F97316"
              textColorClass="text-orange-400"
              stats={accuracy.orange}
            />
          </div>
        </div>

        <button
          type="button"
          onClick={() => setInspectingBoard(true)}
          className="w-full py-2.5 rounded-xl bg-[#091122] border border-slate-700 hover:border-slate-500 text-xs font-bold text-slate-200 inline-flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <Eye className="w-4 h-4 text-amber-300" />
          <span>مشاهدة مسار الفوز على اللوحة</span>
        </button>

        {/* Actions */}
        <div className="flex flex-col sm:flex-row gap-3 pt-1">
          <button
            type="button"
            onClick={onPlayAgain}
            className="flex-1 py-3.5 px-5 rounded-2xl bg-amber-500 hover:bg-amber-400 text-[#0B1221] font-display font-black text-base flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
          >
            <RotateCw className="w-5 h-5" />
            <span>جولة جديدة</span>
          </button>

          <button
            type="button"
            onClick={onReturnToTitle}
            className="py-3.5 px-5 rounded-2xl bg-[#091122] border border-slate-700 hover:border-slate-500 text-slate-200 font-display font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Home className="w-4 h-4" />
            <span>القائمة الرئيسية</span>
          </button>
        </div>
      </div>
    </div>
  );
};
