import { ARABIC_LETTERS, BoardSize, HexCell, Team } from '../types/game';

export function shuffleArray<T>(items: readonly T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Generates an N x N symmetric hexagonal rhombus board filled with randomized Arabic letters.
 * For 4x4 (16) and 5x5 (25), all letters are strictly unique.
 * For 6x6 (36), all 28 Arabic letters appear once plus 8 distinct letters.
 */
export function createBoard(size: BoardSize): HexCell[] {
  const totalCells = size * size;
  let letterPool: string[] = shuffleArray(ARABIC_LETTERS);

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
 * Replaces the Arabic letter of an unanswered neutral cell with a fresh letter
 * (preferring letters not currently present on neutral cells) so gameplay never stalls on one letter.
 */
export function replaceCellLetter(cells: HexCell[], targetCellId: string): HexCell[] {
  const target = cells.find((c) => c.id === targetCellId);
  if (!target || target.owner !== 'neutral') return cells;

  const activeLetters = new Set(
    cells.filter((c) => c.id !== targetCellId && c.owner === 'neutral').map((c) => c.letter)
  );
  const unusedCandidates = ARABIC_LETTERS.filter(
    (l) => l !== target.letter && !activeLetters.has(l)
  );
  const fallbackCandidates = ARABIC_LETTERS.filter((l) => l !== target.letter);
  const pool = unusedCandidates.length > 0 ? unusedCandidates : fallbackCandidates;
  const nextLetter = pool[Math.floor(Math.random() * pool.length)] ?? target.letter;

  return cells.map((c) => (c.id === targetCellId ? { ...c, letter: nextLetter } : c));
}

/**
 * Symmetric axial hex-rhombus neighbors:
 * Each row `r` is shifted horizontally by +r * (hexWidth / 2).
 * Notice the exact transpose symmetry under (row, col) <-> (col, row):
 *   [0, -1] <-> [-1, 0]
 *   [0,  1] <-> [ 1, 0]
 *   [-1, 1] <-> [ 1,-1]
 * This guarantees 50.0% vs 50.0% mathematical fairness between Green (top-bottom) and Orange (left-right).
 */
const AXIAL_DELTAS: ReadonlyArray<readonly [number, number]> = [
  [0, -1],
  [0, 1],
  [-1, 0],
  [-1, 1],
  [1, -1],
  [1, 0],
];

export function getHexNeighbors(
  row: number,
  col: number,
  size: BoardSize
): Array<{ row: number; col: number }> {
  const neighbors: Array<{ row: number; col: number }> = [];
  for (const [dr, dc] of AXIAL_DELTAS) {
    const nr = row + dr;
    const nc = col + dc;
    if (nr >= 0 && nr < size && nc >= 0 && nc < size) {
      neighbors.push({ row: nr, col: nc });
    }
  }
  return neighbors;
}

/**
 * BFS winning bridge detector on the symmetric Hex Rhombus:
 * - Green connects TOP (row === 0) to BOTTOM (row === size - 1).
 * - Orange connects LEFT/RIGHT slanted edges (col === 0 to col === size - 1).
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
