import React, { useMemo } from 'react';
import { BoardSize, HexCell, Team } from '../types/game';

interface HexBoardProps {
  cells: HexCell[];
  size: BoardSize;
  greenTeamName: string;
  orangeTeamName: string;
  selectedCellId: string | null;
  winningPath: string[] | null;
  winner: Team | null;
  editMode: boolean;
  disabled: boolean;
  onCellClick: (cell: HexCell) => void;
}

const SQRT3 = Math.sqrt(3);

function getPointyHexPoints(cx: number, cy: number, r: number): string {
  const pts: string[] = [];
  for (let i = 0; i < 6; i++) {
    const angleDeg = 60 * i - 30;
    const angleRad = (Math.PI / 180) * angleDeg;
    const x = cx + r * Math.cos(angleRad);
    const y = cy + r * Math.sin(angleRad);
    pts.push(`${x.toFixed(2)},${y.toFixed(2)}`);
  }
  return pts.join(' ');
}

export const HexBoard: React.FC<HexBoardProps> = ({
  cells,
  size,
  greenTeamName,
  orangeTeamName,
  selectedCellId,
  winningPath,
  winner,
  editMode,
  disabled,
  onCellClick,
}) => {
  const winningSet = useMemo(() => new Set(winningPath ?? []), [winningPath]);

  const radius = size === 4 ? 54 : size === 5 ? 47 : 40;
  const gap = size === 6 ? 4 : 5;
  const hexW = SQRT3 * radius;
  const dx = hexW + gap;
  const dy = 1.5 * radius + gap * 0.866;

  const sideBand = 46;
  const topBand = 46;
  const innerPadX = 24;
  const innerPadY = 22;

  const gridPixelW = (size - 1) * dx + dx / 2 + hexW;
  const gridPixelH = (size - 1) * dy + radius * 2;

  const boardLeft = sideBand;
  const boardTop = topBand;
  const boardW = gridPixelW + innerPadX * 2;
  const boardH = gridPixelH + innerPadY * 2;

  const totalW = boardW + sideBand * 2;
  const totalH = boardH + topBand * 2;

  const cellPositions = useMemo(() => {
    const map = new Map<string, { cx: number; cy: number }>();
    for (const cell of cells) {
      const oddOffset = cell.row % 2 === 1 ? dx / 2 : 0;
      const cx = boardLeft + innerPadX + hexW / 2 + cell.col * dx + oddOffset;
      const cy = boardTop + innerPadY + radius + cell.row * dy;
      map.set(cell.id, { cx, cy });
    }
    return map;
  }, [cells, boardLeft, boardTop, innerPadX, innerPadY, hexW, dx, dy, radius]);

  const winningPolylinePoints = useMemo(() => {
    if (!winningPath || winningPath.length < 2) return '';
    return winningPath
      .map((id) => {
        const pos = cellPositions.get(id);
        return pos ? `${pos.cx.toFixed(1)},${pos.cy.toFixed(1)}` : '';
      })
      .filter(Boolean)
      .join(' ');
  }, [winningPath, cellPositions]);

  const letterFontSize = size === 4 ? 34 : size === 5 ? 29 : 24;

  return (
    <div className="relative flex w-full h-full items-center justify-center select-none">
      <svg
        viewBox={`0 0 ${totalW} ${totalH}`}
        className="w-full h-full max-w-[820px] max-h-[76vh] drop-shadow-[0_24px_50px_rgba(0,0,0,0.6)]"
        role="grid"
        aria-label="لوحة حروف السداسية"
      >
        <defs>
          <linearGradient id="boardBed" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#13203A" />
            <stop offset="100%" stopColor="#0B1325" />
          </linearGradient>

          <linearGradient id="hexNeutral" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="100%" stopColor="#E2E8F0" />
          </linearGradient>

          <linearGradient id="hexGreen" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#22C55E" />
            <stop offset="100%" stopColor="#15803D" />
          </linearGradient>

          <linearGradient id="hexOrange" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FB923C" />
            <stop offset="100%" stopColor="#C2410C" />
          </linearGradient>

          <linearGradient id="hexSelected" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FBBF24" />
            <stop offset="100%" stopColor="#D97706" />
          </linearGradient>

          <linearGradient id="greenBorder" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#15803D" />
            <stop offset="50%" stopColor="#22C55E" />
            <stop offset="100%" stopColor="#15803D" />
          </linearGradient>

          <linearGradient id="orangeBorder" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#C2410C" />
            <stop offset="50%" stopColor="#F97316" />
            <stop offset="100%" stopColor="#C2410C" />
          </linearGradient>

          <filter id="winGlow" x="-25%" y="-25%" width="150%" height="150%">
            <feGaussianBlur stdDeviation="5" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Outer metallic studio chassis */}
        <rect
          x="2"
          y="2"
          width={totalW - 4}
          height={totalH - 4}
          rx="26"
          fill="#0F1A30"
          stroke="#2A3B5E"
          strokeWidth="2.5"
        />

        {/* TOP GREEN BORDER */}
        <path
          d={`M 26,6 L ${totalW - 26},6 Q ${totalW - 6},6 ${totalW - 6},26 L ${totalW - sideBand},${topBand} L ${sideBand},${topBand} L 6,26 Q 6,6 26,6 Z`}
          fill="url(#greenBorder)"
          opacity={winner === 'orange' ? 0.45 : 0.96}
        />

        {/* BOTTOM GREEN BORDER */}
        <path
          d={`M ${sideBand},${totalH - topBand} L ${totalW - sideBand},${totalH - topBand} L ${totalW - 6},${totalH - 26} Q ${totalW - 6},${totalH - 6} ${totalW - 26},${totalH - 6} L 26,${totalH - 6} Q 6,${totalH - 6} 6,${totalH - 26} Z`}
          fill="url(#greenBorder)"
          opacity={winner === 'orange' ? 0.45 : 0.96}
        />

        {/* LEFT ORANGE BORDER */}
        <path
          d={`M 6,26 L ${sideBand},${topBand} L ${sideBand},${totalH - topBand} L 6,${totalH - 26} Z`}
          fill="url(#orangeBorder)"
          opacity={winner === 'green' ? 0.45 : 0.96}
        />

        {/* RIGHT ORANGE BORDER */}
        <path
          d={`M ${totalW - 6},26 L ${totalW - sideBand},${topBand} L ${totalW - sideBand},${totalH - topBand} L ${totalW - 6},${totalH - 26} Z`}
          fill="url(#orangeBorder)"
          opacity={winner === 'green' ? 0.45 : 0.96}
        />

        {/* Border directional labels */}
        <text
          x={totalW / 2}
          y={topBand / 2 + 6}
          textAnchor="middle"
          fill="#FFFFFF"
          fontSize="15"
          fontWeight="800"
          className="font-display pointer-events-none"
        >
          ↕ {greenTeamName}
        </text>
        <text
          x={totalW / 2}
          y={totalH - topBand / 2 + 5}
          textAnchor="middle"
          fill="#FFFFFF"
          fontSize="15"
          fontWeight="800"
          className="font-display pointer-events-none"
        >
          ↕ {greenTeamName}
        </text>

        <text
          x={sideBand / 2}
          y={totalH / 2}
          textAnchor="middle"
          dominantBaseline="central"
          fill="#FFFFFF"
          fontSize="14"
          fontWeight="800"
          transform={`rotate(-90 ${sideBand / 2} ${totalH / 2})`}
          className="font-display pointer-events-none"
        >
          ↔ {orangeTeamName}
        </text>
        <text
          x={totalW - sideBand / 2}
          y={totalH / 2}
          textAnchor="middle"
          dominantBaseline="central"
          fill="#FFFFFF"
          fontSize="14"
          fontWeight="800"
          transform={`rotate(90 ${totalW - sideBand / 2} ${totalH / 2})`}
          className="font-display pointer-events-none"
        >
          ↔ {orangeTeamName}
        </text>

        {/* Inner recessed honeycomb well */}
        <rect
          x={boardLeft}
          y={boardTop}
          width={boardW}
          height={boardH}
          rx="12"
          fill="url(#boardBed)"
          stroke="#1E2D4D"
          strokeWidth="2"
        />

        {/* Hexagon Cells */}
        {cells.map((cell) => {
          const pos = cellPositions.get(cell.id);
          if (!pos) return null;

          const isSelected = selectedCellId === cell.id;
          const isWinning = winningSet.has(cell.id);
          const isBurned = cell.owner === 'burned';
          const isInteractive = !disabled && (editMode || cell.owner === 'neutral');

          let fillUrl = 'url(#hexNeutral)';
          let strokeColor = '#94A3B8';
          let textColor = '#0F172A';

          if (isSelected) {
            fillUrl = 'url(#hexSelected)';
            strokeColor = '#FEF08A';
            textColor = '#0B1221';
          } else if (isBurned) {
            fillUrl = '#09101E';
            strokeColor = '#334155';
            textColor = '#475569';
          } else if (cell.owner === 'green') {
            fillUrl = 'url(#hexGreen)';
            strokeColor = isWinning ? '#FEF08A' : '#86EFAC';
            textColor = '#FFFFFF';
          } else if (cell.owner === 'orange') {
            fillUrl = 'url(#hexOrange)';
            strokeColor = isWinning ? '#FEF08A' : '#FDBA74';
            textColor = '#FFFFFF';
          }

          const outerPoints = getPointyHexPoints(pos.cx, pos.cy, radius);
          const innerPoints = getPointyHexPoints(pos.cx, pos.cy, radius - 4.5);

          return (
            <g
              key={cell.id}
              role="button"
              tabIndex={isInteractive ? 0 : -1}
              aria-label={`خلية حرف ${cell.letter} - ${
                cell.owner === 'green'
                  ? greenTeamName
                  : cell.owner === 'orange'
                    ? orangeTeamName
                    : isBurned
                      ? 'مختفية بسبب انتهاء الوقت'
                      : 'متاحة'
              }`}
              onClick={() => {
                if (isInteractive) onCellClick(cell);
              }}
              onKeyDown={(e) => {
                if (isInteractive && (e.key === 'Enter' || e.key === ' ')) {
                  e.preventDefault();
                  onCellClick(cell);
                }
              }}
              style={{
                transformOrigin: `${pos.cx}px ${pos.cy}px`,
              }}
              className={`outline-none transition-all duration-200 ${
                isInteractive
                  ? 'cursor-pointer hover:scale-[1.045] focus-visible:scale-[1.05]'
                  : 'cursor-default'
              } ${isWinning ? 'animate-win-pulse' : ''}`}
            >
              {/* Drop shadow (hidden when burned so socket looks recessed/vanished) */}
              {!isBurned && (
                <polygon
                  points={getPointyHexPoints(pos.cx, pos.cy + 3, radius)}
                  fill="rgba(2, 6, 23, 0.55)"
                  className="pointer-events-none"
                />
              )}

              {/* Main Hexagon Body */}
              <polygon
                points={outerPoints}
                fill={fillUrl}
                stroke={strokeColor}
                strokeWidth={isWinning || isSelected ? 3.5 : isBurned ? 1.5 : 2}
                strokeDasharray={isBurned ? '5 4' : undefined}
                opacity={isBurned ? 0.55 : 1}
                filter={isWinning ? 'url(#winGlow)' : undefined}
              />

              {/* Inner bevel rim */}
              {!isBurned && (
                <polygon
                  points={innerPoints}
                  fill="none"
                  stroke={
                    cell.owner === 'neutral' && !isSelected
                      ? 'rgba(255,255,255,0.85)'
                      : 'rgba(255,255,255,0.28)'
                  }
                  strokeWidth="1.2"
                  className="pointer-events-none"
                />
              )}

              {/* Arabic Letter or Vanished X mark */}
              {isBurned ? (
                <g className="pointer-events-none" opacity="0.65">
                  <line
                    x1={pos.cx - 10}
                    y1={pos.cy - 10}
                    x2={pos.cx + 10}
                    y2={pos.cy + 10}
                    stroke="#64748B"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                  />
                  <line
                    x1={pos.cx + 10}
                    y1={pos.cy - 10}
                    x2={pos.cx - 10}
                    y2={pos.cy + 10}
                    stroke="#64748B"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                  />
                </g>
              ) : (
                <text
                  x={pos.cx}
                  y={pos.cy + 2}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill={textColor}
                  fontSize={letterFontSize}
                  fontWeight="900"
                  className="font-display pointer-events-none"
                >
                  {cell.letter}
                </text>
              )}

              {editMode && (
                <circle
                  cx={pos.cx}
                  cy={pos.cy - radius + 12}
                  r="3.2"
                  fill="#FBBF24"
                  className="pointer-events-none"
                />
              )}
            </g>
          );
        })}

        {/* Glowing Winning Bridge Connecting Line */}
        {winningPolylinePoints && (
          <polyline
            points={winningPolylinePoints}
            fill="none"
            stroke="#FEF08A"
            strokeWidth="5"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray="8 8"
            filter="url(#winGlow)"
            className="pointer-events-none opacity-90"
          />
        )}
      </svg>
    </div>
  );
};
