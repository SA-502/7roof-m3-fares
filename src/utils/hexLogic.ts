import { BoardSize, BotDifficulty, HexCell, Team } from '../types/game';
import { ARABIC_LETTERS } from '../data/questionsBank';

export function shuffleArray<T>(items: readonly T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Generates an N x N hexagonal board filled with randomized Arabic letters.
 * For 4x4 (16) and 5x5 (25), all letters are strictly unique.
 * For 6x6 (36), all 28 Arabic letters appear once plus 8 popular letters.
 */
export function createBoard(size: BoardSize): HexCell[] {
  const totalCells = size * size;
  let letterPool = shuffleArray(ARABIC_LETTERS);

  if (totalCells > letterPool.length) {
    const extras = shuffleArray(ARABIC_LETTERS).slice(0, totalCells - letterPool.length);
    letterPool = shuffleArray([...letterPool, ...extras]);
  } else {
    letterPool = letterPool.slice(0, totalCells);
  }

  const cells: HexCell[] = [];
  let idx = 0;
  for (let row = 0; row < size; row++) {
    for (let col = 0; col < size; col++) {
      cells.push({
        id: `${row}-${col}`,
        row,
        col,
        letter: letterPool[idx++],
        owner: 'neutral',
      });
    }
  }
  return cells;
}

/**
 * Returns valid 6-neighbor coordinates for a pointy-top odd-r staggered hex grid,
 * where odd rows (row % 2 === 1) are shifted horizontally in the +x direction by +hexWidth/2.
 */
export function getHexNeighbors(
  row: number,
  col: number,
  size: BoardSize
): Array<{ row: number; col: number }> {
  const isOdd = row % 2 === 1;
  const deltas = isOdd
    ? [
        [0, -1],
        [0, 1],
        [-1, 0],
        [-1, 1],
        [1, 0],
        [1, 1],
      ]
    : [
        [0, -1],
        [0, 1],
        [-1, -1],
        [-1, 0],
        [1, -1],
        [1, 0],
      ];

  const neighbors: Array<{ row: number; col: number }> = [];
  for (const [dr, dc] of deltas) {
    const nr = row + dr;
    const nc = col + dc;
    if (nr >= 0 && nr < size && nc >= 0 && nc < size) {
      neighbors.push({ row: nr, col: nc });
    }
  }
  return neighbors;
}

/**
 * BFS winning bridge detector.
 * - Green connects TOP (row === 0) to BOTTOM (row === size - 1).
 * - Orange connects LEFT/RIGHT edges (col === 0 to col === size - 1).
 * Returns the shortest winning path of cell IDs, or null if no bridge exists.
 */
export function findWinningPath(
  cells: HexCell[],
  size: BoardSize,
  team: Team
): string[] | null {
  const cellMap = new Map<string, HexCell>();
  for (const cell of cells) {
    cellMap.set(cell.id, cell);
  }

  const queue: string[] = [];
  const parent = new Map<string, string | null>();

  for (const cell of cells) {
    if (cell.owner !== team) continue;
    const isStart = team === 'green' ? cell.row === 0 : cell.col === 0;
    if (isStart) {
      queue.push(cell.id);
      parent.set(cell.id, null);
    }
  }

  let head = 0;
  while (head < queue.length) {
    const currentId = queue[head++];
    const current = cellMap.get(currentId);
    if (!current) continue;

    const isGoal =
      team === 'green' ? current.row === size - 1 : current.col === size - 1;

    if (isGoal) {
      const path: string[] = [];
      let cursor: string | null | undefined = currentId;
      while (cursor) {
        path.push(cursor);
        cursor = parent.get(cursor);
      }
      return path.reverse();
    }

    for (const n of getHexNeighbors(current.row, current.col, size)) {
      const nextId = `${n.row}-${n.col}`;
      if (parent.has(nextId)) continue;
      const nextCell = cellMap.get(nextId);
      if (nextCell && nextCell.owner === team) {
        parent.set(nextId, currentId);
        queue.push(nextId);
      }
    }
  }

  return null;
}

export const UNREACHABLE_COST = 999;

/**
 * Computes minimum number of neutral cells needed for `team` to complete its bridge
 * using 0-1 BFS (owned cells cost 0, neutral cells cost 1, opponent and burned cells are blocked).
 */
export function computeShortestBridgeCost(
  cells: HexCell[],
  size: BoardSize,
  team: Team
): number {
  const dist = new Map<string, number>();
  const cellMap = new Map<string, HexCell>();
  const deque: string[] = [];

  for (const cell of cells) {
    cellMap.set(cell.id, cell);
    dist.set(cell.id, UNREACHABLE_COST);
  }

  for (const cell of cells) {
    if (cell.owner !== team && cell.owner !== 'neutral') continue;
    const isStart = team === 'green' ? cell.row === 0 : cell.col === 0;
    if (!isStart) continue;

    const cost = cell.owner === team ? 0 : 1;
    dist.set(cell.id, cost);
    if (cost === 0) {
      deque.unshift(cell.id);
    } else {
      deque.push(cell.id);
    }
  }

  let bestGoal = UNREACHABLE_COST;

  while (deque.length > 0) {
    const currId = deque.shift()!;
    const currDist = dist.get(currId) ?? UNREACHABLE_COST;
    const curr = cellMap.get(currId);
    if (!curr || currDist >= bestGoal) continue;

    const isGoal = team === 'green' ? curr.row === size - 1 : curr.col === size - 1;
    if (isGoal) {
      bestGoal = Math.min(bestGoal, currDist);
      continue;
    }

    for (const n of getHexNeighbors(curr.row, curr.col, size)) {
      const nextId = `${n.row}-${n.col}`;
      const next = cellMap.get(nextId);
      if (!next || (next.owner !== team && next.owner !== 'neutral')) continue;

      const step = next.owner === team ? 0 : 1;
      const candidate = currDist + step;
      if (candidate < (dist.get(nextId) ?? UNREACHABLE_COST)) {
        dist.set(nextId, candidate);
        if (step === 0) {
          deque.unshift(nextId);
        } else {
          deque.push(nextId);
        }
      }
    }
  }

  return bestGoal;
}

/**
 * Checks whether burned/vanished cells in Time Challenge mode have blocked
 * BOTH teams from completing any bridge, or whether zero neutral cells remain.
 */
export function isBoardDeadlocked(cells: HexCell[], size: BoardSize): boolean {
  const hasNeutral = cells.some((c) => c.owner === 'neutral');
  if (!hasNeutral) return true;

  const greenCost = computeShortestBridgeCost(cells, size, 'green');
  const orangeCost = computeShortestBridgeCost(cells, size, 'orange');
  return greenCost >= UNREACHABLE_COST && orangeCost >= UNREACHABLE_COST;
}

/**
 * Strategic AI hex selector for the Orange bot (connecting col 0 -> col N-1)
 * against the Green player (connecting row 0 -> row N-1).
 */
export function pickBotCell(
  cells: HexCell[],
  size: BoardSize,
  difficulty: BotDifficulty
): HexCell | null {
  const neutralCells = cells.filter((c) => c.owner === 'neutral');
  if (neutralCells.length === 0) return null;

  if (difficulty === 'easy' && Math.random() < 0.45) {
    return neutralCells[Math.floor(Math.random() * neutralCells.length)];
  }

  const baseBotCost = computeShortestBridgeCost(cells, size, 'orange');
  const basePlayerCost = computeShortestBridgeCost(cells, size, 'green');
  const center = (size - 1) / 2;

  let bestScore = -Infinity;
  let bestCandidates: HexCell[] = [];

  for (const cell of neutralCells) {
    const simulated = cells.map((c) =>
      c.id === cell.id ? { ...c, owner: 'orange' as const } : c
    );

    const newBotCost = computeShortestBridgeCost(simulated, size, 'orange');
    const newPlayerCost = computeShortestBridgeCost(simulated, size, 'green');

    if (newBotCost === 0) {
      return cell;
    }

    const attackGain =
      baseBotCost < UNREACHABLE_COST && newBotCost < UNREACHABLE_COST
        ? (baseBotCost - newBotCost) * 14
        : 0;

    const defenseWeight = basePlayerCost <= 2 ? 22 : 11;
    const defenseGain =
      basePlayerCost < UNREACHABLE_COST
        ? Math.min(newPlayerCost - basePlayerCost, 6) * defenseWeight
        : 0;

    const neighbors = getHexNeighbors(cell.row, cell.col, size);
    let ownNeighbors = 0;
    let oppNeighbors = 0;
    for (const n of neighbors) {
      const nCell = cells.find((c) => c.row === n.row && c.col === n.col);
      if (nCell?.owner === 'orange') ownNeighbors++;
      if (nCell?.owner === 'green') oppNeighbors++;
    }

    const centerBonus =
      (size - (Math.abs(cell.row - center) + Math.abs(cell.col - center))) * 0.9;
    const noise =
      difficulty === 'hard'
        ? Math.random() * 0.6
        : difficulty === 'medium'
          ? Math.random() * 3.5
          : Math.random() * 7;

    const score =
      attackGain + defenseGain + ownNeighbors * 2.5 + oppNeighbors * 1.4 + centerBonus + noise;

    if (score > bestScore + 0.05) {
      bestScore = score;
      bestCandidates = [cell];
    } else if (Math.abs(score - bestScore) <= 0.05) {
      bestCandidates.push(cell);
    }
  }

  return bestCandidates[Math.floor(Math.random() * bestCandidates.length)] ?? neutralCells[0];
}

export function getBotAnswerAccuracy(difficulty: BotDifficulty): number {
  switch (difficulty) {
    case 'easy':
      return 0.56;
    case 'medium':
      return 0.72;
    case 'hard':
      return 0.86;
  }
}
