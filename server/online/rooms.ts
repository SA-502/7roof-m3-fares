/**
 * Online rooms: players, seats, owner permissions and settings. Game rules live in game.ts.
 */
import { randomBytes, randomInt } from 'node:crypto';
import type { BoardSize, RealCategory, Team } from '../../src/types/game';
import { ALL_REAL_CATEGORIES, DEFAULT_CATEGORIES } from '../../src/types/game';
import {
  ANSWER_SECONDS,
  DEFAULT_TEAM_NAMES,
  ROOM_CODE_ALPHABET,
  ROOM_CODE_LENGTH,
  type AnswerSeconds,
  type BuzzOpen,
  type Judging,
  type RoomSettings,
  type RoomView,
  type Seat,
} from '../../src/online/protocol';
import * as G from './game';

const ROOM_TTL_MS = 6 * 60 * 60 * 1000;
const MAX_PLAYERS = 30;
const MAX_ROOMS = 2000;
const MAX_SEEDED_SEEN = 600;
/**
 * The room stays with an owner who stepped away (phone locked, switched to WhatsApp to share the
 * link) for this long before it passes to someone else.
 */
export const OWNER_GRACE_MS = 5 * 60 * 1000;
/** Retry interval while a hand-over has to wait (mid-question). */
export const OWNER_RECHECK_MS = 15_000;
const BUZZ_OPEN_MODES: BuzzOpen[] = ['reading', 'instant', 'presenter'];

export interface Player extends G.Contestant {
  token: string;
  /** Number of open sockets for this player (several tabs count once). */
  connected: number;
  /** When the last socket closed (null while online). */
  offlineSince?: number | null;
}

export interface Room {
  code: string;
  players: Map<string, Player>;
  ownerToken: string | null;
  settings: RoomSettings;
  game: G.Game | null;
  seenIds: Set<string>;
  lastActive: number;
  timer: ReturnType<typeof setTimeout> | null;
  ownerTimer?: ReturnType<typeof setTimeout> | null;
}

type Result = { ok: true } | { error: string };
const ok: Result = { ok: true };

export const rooms = new Map<string, Room>();

function makeCode(): string {
  let code: string;
  do {
    code = Array.from(
      { length: ROOM_CODE_LENGTH },
      () => ROOM_CODE_ALPHABET[randomInt(ROOM_CODE_ALPHABET.length)]
    ).join('');
  } while (rooms.has(code));
  return code;
}

export function createRoom(): Room | null {
  if (rooms.size >= MAX_ROOMS) return null;
  const room: Room = {
    code: makeCode(),
    players: new Map(),
    ownerToken: null,
    settings: {
      judging: 'auto',
      boardSize: 5,
      answerSeconds: 15,
      categories: [...DEFAULT_CATEGORIES],
      greenName: DEFAULT_TEAM_NAMES.green,
      orangeName: DEFAULT_TEAM_NAMES.orange,
      spokenQuestion: true,
      buzzOpen: 'instant',
    },
    game: null,
    seenIds: new Set(),
    lastActive: Date.now(),
    timer: null,
  };
  rooms.set(room.code, room);
  return room;
}

export const getRoom = (code: unknown): Room | undefined =>
  rooms.get(String(code ?? '').toUpperCase());

export function cleanName(name: unknown, maxLen = 20): string {
  return String(name ?? '')
    .replace(/[<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export const isOwner = (room: Room, p: Player) => room.ownerToken === p.token;
export const isPresenter = (room: Room, p: Player) =>
  room.settings.judging === 'host' && isOwner(room, p);

function teamCount(room: Room, team: Team) {
  let n = 0;
  for (const p of room.players.values()) {
    if (p.seat === team && !isPresenter(room, p)) n++;
  }
  return n;
}

function smallerTeam(room: Room): Team {
  return teamCount(room, 'green') <= teamCount(room, 'orange') ? 'green' : 'orange';
}

/** The presenter never sits on a team. */
function fixSeats(room: Room) {
  for (const p of room.players.values()) {
    if (isPresenter(room, p)) p.seat = 'spectator';
  }
}

export function seedSeenQuestions(room: Room, ids: unknown): void {
  if (!Array.isArray(ids)) return;
  for (const raw of ids.slice(-450)) {
    if (typeof raw !== 'string' || raw.length > 48) continue;
    if (room.seenIds.size >= MAX_SEEDED_SEEN) break;
    room.seenIds.add(raw);
    if (room.game) room.game.usedIds.add(raw);
  }
}

export function joinRoom(
  room: Room,
  token: unknown,
  name: unknown,
  seenQuestionIds?: unknown
): { player: Player } | { error: string } {
  const clean = cleanName(name, 20);
  if (!clean) return { error: 'اكتب اسمك' };
  let p = typeof token === 'string' ? room.players.get(token) : undefined;
  const nameTaken = [...room.players.values()].some((q) => q !== p && q.name === clean);
  if (nameTaken) return { error: 'الاسم مستخدم في الغرفة، اختر اسم ثاني' };
  if (p) {
    p.name = clean;
  } else {
    if (room.players.size >= MAX_PLAYERS) return { error: 'الغرفة ممتلئة' };
    p = {
      token: randomBytes(16).toString('hex'),
      id: randomBytes(6).toString('hex'),
      name: clean,
      seat: smallerTeam(room),
      correct: 0,
      connected: 0,
    };
    room.players.set(p.token, p);
  }
  if (!room.ownerToken || !room.players.has(room.ownerToken)) room.ownerToken = p.token;
  if (seenQuestionIds) seedSeenQuestions(room, seenQuestionIds);
  fixSeats(room);
  room.lastActive = Date.now();
  return { player: p };
}

export function setSeat(room: Room, player: Player, seat: unknown): Result {
  if (seat !== 'green' && seat !== 'orange' && seat !== 'spectator') {
    return { error: 'فريق غير صالح' };
  }
  if (isPresenter(room, player)) return { error: 'أنت المقدم، ما تنضم لفريق' };
  // Prevent mid-round team-hopping exploits once a round is underway
  if (room.game && room.game.phase !== 'over') {
    if (player.seat !== 'spectator') {
      return { error: 'تغيير الفريق متاح بين الجولات فقط' };
    }
    // A spectator joining mid-round may only join the smaller team
    if (seat !== smallerTeam(room)) {
      return { error: 'انضم للفريق الأقل عدداً لموازنة الجولة' };
    }
  }
  player.seat = seat as Seat;
  return ok;
}

const BOARD_SIZES: BoardSize[] = [4, 5, 6];
const VALID_REAL_CATEGORIES = new Set<string>(ALL_REAL_CATEGORIES);

function sanitizeCategories(input: unknown): RealCategory[] | null {
  if (!Array.isArray(input)) return null;
  const unique = Array.from(
    new Set(
      input.filter(
        (item): item is RealCategory =>
          typeof item === 'string' && VALID_REAL_CATEGORIES.has(item)
      )
    )
  );
  return unique.length > 0 ? unique : null;
}

export function updateSettings(
  room: Room,
  s: Partial<Record<keyof RoomSettings, unknown>>
): Result {
  if (room.game && room.game.phase !== 'over') {
    return { error: 'غيّر الإعدادات بين الجولات' };
  }
  const next = { ...room.settings, categories: [...room.settings.categories] };
  if (s.judging === 'host' || s.judging === 'auto') next.judging = s.judging as Judging;
  if (BOARD_SIZES.includes(Number(s.boardSize) as BoardSize)) {
    next.boardSize = Number(s.boardSize) as BoardSize;
  }
  if ((ANSWER_SECONDS as readonly number[]).includes(Number(s.answerSeconds))) {
    next.answerSeconds = Number(s.answerSeconds) as AnswerSeconds;
  } else if (s.answerSeconds !== undefined && Number(s.answerSeconds) === 0) {
    next.answerSeconds = 0;
  }
  if (typeof s.spokenQuestion === 'boolean') next.spokenQuestion = s.spokenQuestion;
  if (BUZZ_OPEN_MODES.includes(s.buzzOpen as BuzzOpen)) next.buzzOpen = s.buzzOpen as BuzzOpen;
  // "No timer" only makes sense with a presenter running the clock by voice.
  if (next.judging === 'auto' && next.answerSeconds === 0) next.answerSeconds = 15;
  if (s.categories !== undefined) {
    const parsed = sanitizeCategories(s.categories);
    if (parsed) next.categories = parsed;
  }
  if (typeof s.greenName === 'string') {
    next.greenName = cleanName(s.greenName, 18) || DEFAULT_TEAM_NAMES.green;
  }
  if (typeof s.orangeName === 'string') {
    next.orangeName = cleanName(s.orangeName, 18) || DEFAULT_TEAM_NAMES.orange;
  }

  const wasHost = room.settings.judging === 'host';
  room.settings = next;
  if (wasHost && next.judging === 'auto') {
    const owner = room.ownerToken ? room.players.get(room.ownerToken) : undefined;
    if (owner && owner.seat === 'spectator') owner.seat = smallerTeam(room);
  }
  fixSeats(room);
  return ok;
}

/** Owner moves a player to a team (or to watching), also mid-game between questions. */
export function movePlayer(room: Room, id: unknown, seat: unknown): Result {
  if (seat !== 'green' && seat !== 'orange' && seat !== 'spectator') {
    return { error: 'فريق غير صالح' };
  }
  const target = [...room.players.values()].find((p) => p.id === id);
  if (!target) return { error: 'اللاعب غير موجود' };
  if (isPresenter(room, target)) return { error: 'المقدّم ما ينضم لفريق' };
  if (room.game && room.game.phase === 'question') return { error: 'انتظر نهاية السؤال' };
  target.seat = seat;
  return ok;
}

export function shuffleTeams(room: Room): Result {
  if (room.game && room.game.phase !== 'over') {
    return { error: 'ما تقدر تخلط الفرق أثناء الجولة' };
  }
  const ps = [...room.players.values()].filter(
    (p) => p.seat !== 'spectator' && !isPresenter(room, p)
  );
  for (let i = ps.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [ps[i], ps[j]] = [ps[j], ps[i]];
  }
  ps.forEach((p, i) => {
    p.seat = i % 2 === 0 ? 'green' : 'orange';
  });
  return ok;
}

function gameOptions(room: Room): G.GameOptions {
  return {
    judging: room.settings.judging,
    answerSeconds: room.settings.answerSeconds,
    spoken: room.settings.spokenQuestion,
    buzzOpen: room.settings.buzzOpen,
    categories: room.settings.categories,
    size: room.settings.boardSize,
    seedUsedIds: room.seenIds,
  };
}

export function startGame(room: Room): Result {
  if (room.game && room.game.phase !== 'over') return { error: 'الجولة شغالة' };
  if (teamCount(room, 'green') === 0 || teamCount(room, 'orange') === 0) {
    return { error: 'لازم يكون في كل فريق لاعب واحد على الأقل' };
  }
  for (const p of room.players.values()) p.correct = 0;
  room.game = G.newGame(gameOptions(room), room.game);
  return ok;
}

export function backToLobby(room: Room): Result {
  if (room.game) {
    for (const id of room.game.usedIds) {
      if (room.seenIds.size < MAX_SEEDED_SEEN) room.seenIds.add(id);
    }
  }
  room.game = null;
  for (const p of room.players.values()) p.correct = 0;
  return ok;
}

export function kick(room: Room, byOwner: Player, id: unknown): Player | { error: string } {
  const target = [...room.players.values()].find((p) => p.id === id);
  if (!target || target === byOwner) return { error: 'ما تقدر' };
  room.players.delete(target.token);
  return target;
}

export function transferOwner(room: Room, id: unknown): Result {
  const target = [...room.players.values()].find((p) => p.id === id);
  if (!target) return { error: 'اللاعب غير موجود' };
  if (room.game && room.game.phase === 'question') return { error: 'انتظر نهاية السؤال' };
  const old = room.ownerToken ? room.players.get(room.ownerToken) : undefined;
  room.ownerToken = target.token;
  if (old && old.seat === 'spectator' && room.settings.judging === 'host') {
    old.seat = smallerTeam(room);
  }
  fixSeats(room);
  return ok;
}

/**
 * Hand the room over only when the owner has really left: offline for OWNER_GRACE_MS.
 * Stepping away for a moment (sharing the link on WhatsApp, locking the phone) keeps it.
 * Returns how many ms until it is worth checking again, or null when nothing is pending.
 */
export function ensureOnlineOwner(room: Room, now = Date.now()): number | null {
  const owner = room.ownerToken ? room.players.get(room.ownerToken) : undefined;
  if (owner && owner.connected > 0) return null;
  if (owner) {
    const away = now - (owner.offlineSince ?? now);
    if (away < OWNER_GRACE_MS) return OWNER_GRACE_MS - away;
  }
  const next = [...room.players.values()].find((p) => p.connected > 0);
  if (!next) return null;
  if (room.game && room.game.phase === 'question') return OWNER_RECHECK_MS;
  transferOwner(room, next.id);
  return null;
}

/** A team's active players in join order (online ones, or everyone if all are offline), presenter excluded. */
function rotationPool(room: Room, team: Team): Player[] {
  const members = [...room.players.values()].filter(
    (p) => p.seat === team && !isPresenter(room, p)
  );
  const online = members.filter((p) => p.connected > 0);
  return online.length > 0 ? online : members;
}

/** Live rosters passed to game engine for 1-question cooldown & single-player steal auto-claim. */
export function onlineRosters(room: Room): G.OnlineRosters {
  return {
    green: rotationPool(room, 'green'),
    orange: rotationPool(room, 'orange'),
  };
}

/**
 * Whose turn it is to pick a letter: players of the team take turns in join order, skipping
 * anyone offline, so the same person never picks twice in a row.
 */
export function currentPicker(room: Room): Player | null {
  const g = room.game;
  if (!g || g.phase !== 'pick') return null;
  const pool = rotationPool(room, g.turn);
  return pool.length > 0 ? pool[g.pickCounts[g.turn] % pool.length] : null;
}

/** The picker; the presenter (picking what the team calls out); the owner only if that team is empty. */
export function canPick(room: Room, player: Player): boolean {
  const g = room.game;
  if (!g || g.phase !== 'pick') return false;
  if (isPresenter(room, player)) return true;
  const picker = currentPicker(room);
  return picker ? picker.id === player.id : isOwner(room, player);
}

export function viewFor(room: Room, viewer: Player | null): RoomView {
  const presenter = !!viewer && isPresenter(room, viewer);
  return {
    code: room.code,
    me: viewer
      ? {
          id: viewer.id,
          name: viewer.name,
          seat: viewer.seat,
          isOwner: isOwner(room, viewer),
          isPresenter: presenter,
        }
      : null,
    players: [...room.players.values()].map((p) => ({
      id: p.id,
      name: p.name,
      seat: p.seat,
      online: p.connected > 0,
      isOwner: isOwner(room, p),
      correct: p.correct,
    })),
    settings: room.settings,
    game: withPicker(room, G.viewOf(room.game, { seesAnswer: presenter })),
    serverNow: Date.now(),
  };
}

function withPicker(room: Room, view: RoomView['game']): RoomView['game'] {
  if (!view) return view;
  const picker = currentPicker(room);
  return { ...view, picker: picker ? { id: picker.id, name: picker.name } : null };
}

export function cleanupRooms(now = Date.now()) {
  for (const [code, room] of rooms) {
    const anyOnline = [...room.players.values()].some((p) => p.connected > 0);
    if (!anyOnline && now - room.lastActive > ROOM_TTL_MS) {
      if (room.timer) clearTimeout(room.timer);
      if (room.ownerTimer) clearTimeout(room.ownerTimer);
      rooms.delete(code);
    }
  }
}
