import React, { useId, useMemo } from 'react';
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
  /** Outline the free letters in gold: it's this person's turn to choose. */
  highlightOpen?: boolean;
  onCellClick: (cell: HexCell) => void;
}

const SQRT3 = Math.sqrt(3);

function getPointyHexPoints(cx: number, cy: number, r: number): string {
  const pts: string[] = [];
  for (let i = 0; i < 6; i++) {
    const angleRad = ((60 * i - 30) * Math.PI) / 180;
    const x = cx + r * Math.cos(angleRad);
    const y = cy + r * Math.sin(angleRad);
    pts.push(`${x.toFixed(2)},${y.toFixed(2)}`);
  }
  return pts.join(' ');
}

function polyPath(pts: ReadonlyArray<readonly [number, number]>): string {
  return (
    pts
      .map(([x, y], i) => `${i === 0 ? 'M' : 'L'} ${x.toFixed(2)},${y.toFixed(2)}`)
      .join(' ') + ' Z'
  );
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
  highlightOpen = false,
  onCellClick,
}) => {
  const uid = useId().replace(/:/g, '');
  const winningSet = useMemo(() => new Set(winningPath ?? []), [winningPath]);

  const radius = size === 4 ? 50 : size === 5 ? 43 : 37;
  const gap = size === 6 ? 4.5 : 5.5;
  const hexW = SQRT3 * radius;
  const dx = hexW + gap;
  const dy = 1.5 * radius + gap * (SQRT3 / 2);

  // Perpendicular distances from outer cell centers to the inner well and outer team frame
  const dIn = radius + 11;
  const band = 32;
  const dOut = dIn + band;
  const outerMargin = 10;

  // Origin of cell (0, 0) chosen so TL(dOut) sits cleanly at (outerMargin, outerMargin)
  const cx0 = outerMargin + SQRT3 * dOut;
  const cy0 = outerMargin + dOut;

  const lastIdx = size - 1;
  const cxTopRight = cx0 + lastIdx * dx;
  const cxBotLeft = cx0 + lastIdx * (dx / 2);
  const cxBotRight = cx0 + lastIdx * dx + lastIdx * (dx / 2);
  const cyBot = cy0 + lastIdx * dy;

  const cornersAt = (d: number) => {
    const tl: readonly [number, number] = [cx0 - SQRT3 * d, cy0 - d];
    const tr: readonly [number, number] = [cxTopRight + d / SQRT3, cy0 - d];
    const br: readonly [number, number] = [cxBotRight + SQRT3 * d, cyBot + d];
    const bl: readonly [number, number] = [cxBotLeft - d / SQRT3, cyBot + d];
    return { tl, tr, br, bl };
  };

  const inner = cornersAt(dIn);
  const outer = cornersAt(dOut);
  const chassis = cornersAt(dOut + 5);

  const totalW = chassis.br[0] + outerMargin;
  const totalH = chassis.br[1] + outerMargin;

  const cellPositions = useMemo(() => {
    const map = new Map<string, { cx: number; cy: number }>();
    for (const cell of cells) {
      const cx = cx0 + cell.col * dx + cell.row * (dx / 2);
      const cy = cy0 + cell.row * dy;
      map.set(cell.id, { cx, cy });
    }
    return map;
  }, [cells, cx0, cy0, dx, dy]);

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

  // Midpoints for team border labels
  const topMidX = (outer.tl[0] + outer.tr[0] + inner.tl[0] + inner.tr[0]) / 4;
  const topMidY = (outer.tl[1] + inner.tl[1]) / 2;
  const botMidX = (outer.bl[0] + outer.br[0] + inner.bl[0] + inner.br[0]) / 4;
  const botMidY = (outer.bl[1] + inner.bl[1]) / 2;

  const leftMidX = (outer.tl[0] + outer.bl[0] + inner.tl[0] + inner.bl[0]) / 4;
  const leftMidY = (outer.tl[1] + outer.bl[1] + inner.tl[1] + inner.bl[1]) / 4;
  const rightMidX = (outer.tr[0] + outer.br[0] + inner.tr[0] + inner.br[0]) / 4;
  const rightMidY = (outer.tr[1] + outer.br[1] + inner.tr[1] + inner.br[1]) / 4;

  const letterFontSize = size === 4 ? 32 : size === 5 ? 27 : 23;

  return (
    <div className="relative flex w-full h-full items-center justify-center select-none">
      <svg
        viewBox={`0 0 ${totalW.toFixed(1)} ${totalH.toFixed(1)}`}
        className="w-full h-full max-w-[880px] max-h-[75vh] drop-shadow-[0_22px_48px_rgba(0,0,0,0.65)]"
        role="grid"
        aria-label="لوحة حروف السداسية المتماثلة"
      >
        <defs>
          <linearGradient id={`${uid}-bed`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#121F3B" />
            <stop offset="100%" stopColor="#091122" />
          </linearGradient>

          <linearGradient id={`${uid}-neutral`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="100%" stopColor="#E2E8F0" />
          </linearGradient>

          <linearGradient id={`${uid}-green`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#22C55E" />
            <stop offset="100%" stopColor="#15803D" />
          </linearGradient>

          <linearGradient id={`${uid}-orange`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FB923C" />
            <stop offset="100%" stopColor="#C2410C" />
          </linearGradient>

          <linearGradient id={`${uid}-selected`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FDE047" />
            <stop offset="100%" stopColor="#D97706" />
          </linearGradient>

          <linearGradient id={`${uid}-green-band`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#15803D" />
            <stop offset="50%" stopColor="#22C55E" />
            <stop offset="100%" stopColor="#15803D" />
          </linearGradient>

          <linearGradient id={`${uid}-orange-band`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#C2410C" />
            <stop offset="50%" stopColor="#F97316" />
            <stop offset="100%" stopColor="#C2410C" />
          </linearGradient>

          <filter id={`${uid}-glow`} x="-25%" y="-25%" width="150%" height="150%">
            <feGaussianBlur stdDeviation="4.5" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Outer studio rim */}
        <path
          d={polyPath([chassis.tl, chassis.tr, chassis.br, chassis.bl])}
          fill="#0B1528"
          stroke="#263859"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />

        {/* TOP & BOTTOM GREEN BORDERS (connects top <-> bottom) */}
        <path
          d={polyPath([outer.tl, outer.tr, inner.tr, inner.tl])}
          fill={`url(#${uid}-green-band)`}
          opacity={winner === 'orange' ? 0.42 : 0.96}
          stroke="#0B1528"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <path
          d={polyPath([inner.bl, inner.br, outer.br, outer.bl])}
          fill={`url(#${uid}-green-band)`}
          opacity={winner === 'orange' ? 0.42 : 0.96}
          stroke="#0B1528"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />

        {/* LEFT & RIGHT SLANTED ORANGE BORDERS (connects left <-> right) */}
        <path
          d={polyPath([outer.tl, inner.tl, inner.bl, outer.bl])}
          fill={`url(#${uid}-orange-band)`}
          opacity={winner === 'green' ? 0.42 : 0.96}
          stroke="#0B1528"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <path
          d={polyPath([inner.tr, outer.tr, outer.br, inner.br])}
          fill={`url(#${uid}-orange-band)`}
          opacity={winner === 'green' ? 0.42 : 0.96}
          stroke="#0B1528"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />

        {/* Directional Team Labels */}
        <text
          x={topMidX}
          y={topMidY + 1}
          textAnchor="middle"
          dominantBaseline="central"
          fill="#FFFFFF"
          fontSize="18"
          fontWeight="800"
          className="font-display pointer-events-none"
        >
          ↕ {greenTeamName}
        </text>
        <text
          x={botMidX}
          y={botMidY + 1}
          textAnchor="middle"
          dominantBaseline="central"
          fill="#FFFFFF"
          fontSize="18"
          fontWeight="800"
          className="font-display pointer-events-none"
        >
          ↕ {greenTeamName}
        </text>

        <text
          x={leftMidX}
          y={leftMidY}
          textAnchor="middle"
          dominantBaseline="central"
          fill="#FFFFFF"
          fontSize="17"
          fontWeight="800"
          transform={`rotate(60 ${leftMidX.toFixed(1)} ${leftMidY.toFixed(1)})`}
          className="font-display pointer-events-none"
        >
          ↔ {orangeTeamName}
        </text>
        <text
          x={rightMidX}
          y={rightMidY}
          textAnchor="middle"
          dominantBaseline="central"
          fill="#FFFFFF"
          fontSize="17"
          fontWeight="800"
          transform={`rotate(60 ${rightMidX.toFixed(1)} ${rightMidY.toFixed(1)})`}
          className="font-display pointer-events-none"
        >
          ↔ {orangeTeamName}
        </text>

        {/* Recessed Honeycomb Well */}
        <path
          d={polyPath([inner.tl, inner.tr, inner.br, inner.bl])}
          fill={`url(#${uid}-bed)`}
          stroke="#1E2F52"
          strokeWidth="2"
          strokeLinejoin="round"
        />

        {/* Hexagon Cells */}
        {cells.map((cell) => {
          const pos = cellPositions.get(cell.id);
          if (!pos) return null;

          const isSelected = selectedCellId === cell.id;
          const isWinning = winningSet.has(cell.id);
          const isBurned = cell.owner === 'burned';
          const isInteractive = !disabled && (editMode || cell.owner === 'neutral');

          let fillUrl = `url(#${uid}-neutral)`;
          let strokeColor = '#94A3B8';
          let textColor = '#0F172A';

          if (isSelected) {
            fillUrl = `url(#${uid}-selected)`;
            strokeColor = '#FEF08A';
            textColor = '#0B1221';
          } else if (isBurned) {
            fillUrl = '#080F1D';
            strokeColor = '#334155';
            textColor = '#475569';
          } else if (cell.owner === 'green') {
            fillUrl = `url(#${uid}-green)`;
            strokeColor = isWinning ? '#FEF08A' : '#86EFAC';
            textColor = '#FFFFFF';
          } else if (cell.owner === 'orange') {
            fillUrl = `url(#${uid}-orange)`;
            strokeColor = isWinning ? '#FEF08A' : '#FDBA74';
            textColor = '#FFFFFF';
          } else if (highlightOpen) {
            strokeColor = '#F59E0B';
          }

          const outerPoints = getPointyHexPoints(pos.cx, pos.cy, radius);
          const innerPoints = getPointyHexPoints(pos.cx, pos.cy, radius - 4.2);

          return (
            <g
              key={cell.id}
              id={`hex-cell-${cell.id}`}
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
              className={`outline-none transition-transform duration-150 ${
                isInteractive
                  ? 'cursor-pointer hover:scale-[1.05] focus-visible:scale-[1.05]'
                  : 'cursor-default'
              } ${isWinning ? 'animate-win-pulse' : ''}`}
            >
              {!isBurned && (
                <polygon
                  points={getPointyHexPoints(pos.cx, pos.cy + 3, radius)}
                  fill="rgba(2, 6, 23, 0.55)"
                  className="pointer-events-none"
                />
              )}

              <polygon
                points={outerPoints}
                fill={fillUrl}
                stroke={strokeColor}
                strokeWidth={isWinning || isSelected || (highlightOpen && isInteractive) ? 3.5 : isBurned ? 1.5 : 2}
                strokeDasharray={isBurned ? '5 4' : undefined}
                opacity={isBurned ? 0.55 : 1}
                filter={isWinning ? `url(#${uid}-glow)` : undefined}
              />

              {!isBurned && (
                <polygon
                  points={innerPoints}
                  fill="none"
                  stroke={
                    cell.owner === 'neutral' && !isSelected
                      ? 'rgba(255,255,255,0.88)'
                      : 'rgba(255,255,255,0.28)'
                  }
                  strokeWidth="1.2"
                  className="pointer-events-none"
                />
              )}

              {isBurned ? (
                <g className="pointer-events-none" opacity="0.65">
                  <line
                    x1={pos.cx - 9}
                    y1={pos.cy - 9}
                    x2={pos.cx + 9}
                    y2={pos.cy + 9}
                    stroke="#64748B"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                  />
                  <line
                    x1={pos.cx + 9}
                    y1={pos.cy - 9}
                    x2={pos.cx - 9}
                    y2={pos.cy + 9}
                    stroke="#64748B"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                  />
                </g>
              ) : (
                <text
                  x={pos.cx}
                  y={pos.cy + 1.5}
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
                  cy={pos.cy - radius + 11}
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
            strokeDasharray="9 7"
            filter={`url(#${uid}-glow)`}
            className="pointer-events-none opacity-95"
          />
        )}
      </svg>
    </div>
  );
};
