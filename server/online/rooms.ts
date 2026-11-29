/**
 * Online rooms: players, seats, owner permissions and settings. Game rules live in game.ts.
 */
import { randomBytes, randomInt } from 'node:crypto';
import type { BoardSize, QuestionCategory, Team } from '../../src/types/game';
import { CATEGORIES } from '../../src/data/questionsBank';
import {
  ANSWER_SECONDS,
  ROOM_CODE_ALPHABET,
  ROOM_CODE_LENGTH,
  type AnswerSeconds,
  type Judging,
  type RoomSettings,
  type RoomView,
  type Seat,
} from '../../src/online/protocol';
import * as G from './game';

const ROOM_TTL_MS = 6 * 60 * 60 * 1000;
const MAX_PLAYERS = 30;
const MAX_ROOMS = 2000;

export interface Player extends G.Contestant {
  token: string;
  /** Number of open sockets for this player (several tabs count once). */
  connected: number;
}

export interface Room {
  code: string;
  players: Map<string, Player>;
  ownerToken: string | null;
  settings: RoomSettings;
  game: G.Game | null;
  lastActive: number;
  timer: ReturnType<typeof setTimeout> | null;
}

type Result = { ok: true } | { error: string };
const ok: Result = { ok: true };

export const rooms = new Map<string, Room>();

function makeCode(): string {
  let code: string;
  do {
    code = Array.from({ length: ROOM_CODE_LENGTH }, () => ROOM_CODE_ALPHABET[randomInt(ROOM_CODE_ALPHABET.length)]).join('');
  } while (rooms.has(code));
  return code;
}

export function createRoom(): Room | null {
  if (rooms.size >= MAX_ROOMS) return null;
  const room: Room = {
    code: makeCode(),
    players: new Map(),
    ownerToken: null,
    settings: { judging: 'auto', boardSize: 5, answerSeconds: 15, category: 'all' },
    game: null,
    lastActive: Date.now(),
    timer: null,
  };
  rooms.set(room.code, room);
  return room;
}

export const getRoom = (code: unknown): Room | undefined => rooms.get(String(code ?? '').toUpperCase());

export function cleanName(name: unknown): string {
  return String(name ?? '')
    .replace(/[<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 20);
}

export const isOwner = (room: Room, p: Player) => room.ownerToken === p.token;
export const isPresenter = (room: Room, p: Player) => room.settings.judging === 'host' && isOwner(room, p);

function teamCount(room: Room, team: Team) {
  let n = 0;
  for (const p of room.players.values()) if (p.seat === team && !isPresenter(room, p)) n++;
  return n;
}

function smallerTeam(room: Room): Team {
  return teamCount(room, 'green') <= teamCount(room, 'orange') ? 'green' : 'orange';
}

/** The presenter never sits on a team; everyone else is placed on the smaller team. */
function fixSeats(room: Room) {
  for (const p of room.players.values()) {
    if (isPresenter(room, p)) p.seat = 'spectator';
  }
}

export function joinRoom(room: Room, token: unknown, name: unknown): { player: Player } | { error: string } {
  const clean = cleanName(name);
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
  fixSeats(room);
  room.lastActive = Date.now();
  return { player: p };
}

export function setSeat(room: Room, player: Player, seat: unknown): Result {
  if (seat !== 'green' && seat !== 'orange' && seat !== 'spectator') return { error: 'فريق غير صالح' };
  if (isPresenter(room, player)) return { error: 'أنت المقدم، ما تنضم لفريق' };
  const q = room.game?.q;
  if (q && q.stage !== 'resolved' && (q.duelists.green?.id === player.id || q.duelists.orange?.id === player.id)) {
    return { error: 'كمّل المبارزة أول' };
  }
  player.seat = seat as Seat;
  return ok;
}

const BOARD_SIZES: BoardSize[] = [4, 5, 6];

export function updateSettings(room: Room, s: Partial<Record<keyof RoomSettings, unknown>>): Result {
  if (room.game && room.game.phase !== 'over') return { error: 'غيّر الإعدادات بين الجولات' };
  const next = { ...room.settings };
  if (s.judging === 'host' || s.judging === 'auto') next.judging = s.judging as Judging;
  if (BOARD_SIZES.includes(Number(s.boardSize) as BoardSize)) next.boardSize = Number(s.boardSize) as BoardSize;
  if ((ANSWER_SECONDS as readonly number[]).includes(Number(s.answerSeconds))) next.answerSeconds = Number(s.answerSeconds) as AnswerSeconds;
  if (typeof s.category === 'string' && CATEGORIES.some((c) => c.id === s.category)) next.category = s.category as QuestionCategory;

  const wasHost = room.settings.judging === 'host';
  room.settings = next;
  if (wasHost && next.judging === 'auto') {
    // The former presenter joins a team as a normal player.
    const owner = room.ownerToken ? room.players.get(room.ownerToken) : undefined;
    if (owner && owner.seat === 'spectator') owner.seat = smallerTeam(room);
  }
  fixSeats(room);
  return ok;
}

export function shuffleTeams(room: Room): Result {
  if (room.game && room.game.phase !== 'over') return { error: 'ما تقدر تخلط الفرق أثناء الجولة' };
  const ps = [...room.players.values()].filter((p) => p.seat !== 'spectator' && !isPresenter(room, p));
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
    category: room.settings.category,
    size: room.settings.boardSize,
  };
}

export function startGame(room: Room): Result {
  if (room.game && room.game.phase !== 'over') return { error: 'الجولة شغالة' };
  if (teamCount(room, 'green') === 0 || teamCount(room, 'orange') === 0) {
    return { error: 'لازم يكون في كل فريق لاعب واحد على الأقل' };
  }
  room.game = G.newGame(gameOptions(room), room.game);
  return ok;
}

export function backToLobby(room: Room): Result {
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
  if (old && old.seat === 'spectator' && room.settings.judging === 'host') old.seat = smallerTeam(room);
  fixSeats(room);
  return ok;
}

/** When the owner leaves for good, hand the room to someone still online. */
export function ensureOnlineOwner(room: Room) {
  const owner = room.ownerToken ? room.players.get(room.ownerToken) : undefined;
  if (owner && owner.connected > 0) return;
  if (room.game && room.game.phase === 'question') return;
  const next = [...room.players.values()].find((p) => p.connected > 0);
  if (next && next !== owner) transferOwner(room, next.id);
}

/**
 * Whose turn it is to pick a letter: players of the team take turns in join order, skipping
 * anyone offline, so the same person never picks twice in a row.
 */
/** A team's players in join order (online ones, or everyone if all are offline), presenter excluded. */
function rotationPool(room: Room, team: Team): Player[] {
  const members = [...room.players.values()].filter((p) => p.seat === team && !isPresenter(room, p));
  const online = members.filter((p) => p.connected > 0);
  return online.length > 0 ? online : members;
}

/** Next player to play for a team: rotates every duel, skipping anyone offline. */
function nextPlayer(room: Room, team: Team): Player | null {
  const g = room.game;
  const pool = rotationPool(room, team);
  return g && pool.length > 0 ? pool[g.playCounts[team] % pool.length] : null;
}

/** Who picks the next letter: the next player of the team whose turn it is; they then play the duel. */
export function currentPicker(room: Room): Player | null {
  const g = room.game;
  return g && g.phase === 'pick' ? nextPlayer(room, g.turn) : null;
}

/** The duel for the next letter: the picker against the next player of the other team. */
export function nextDuel(room: Room): G.Duelists {
  const seat = (p: Player | null): G.DuelSeat | null => (p ? { id: p.id, name: p.name } : null);
  return { green: seat(nextPlayer(room, 'green')), orange: seat(nextPlayer(room, 'orange')) };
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
      ? { id: viewer.id, name: viewer.name, seat: viewer.seat, isOwner: isOwner(room, viewer), isPresenter: presenter }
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
  if (!view || !room.game) return view;
  const picker = currentPicker(room);
  const opponent = picker ? nextPlayer(room, G.other(room.game.turn)) : null;
  return {
    ...view,
    picker: picker ? { id: picker.id, name: picker.name } : null,
    opponent: opponent ? { id: opponent.id, name: opponent.name } : null,
  };
}

export function cleanupRooms(now = Date.now()) {
  for (const [code, room] of rooms) {
    const anyOnline = [...room.players.values()].some((p) => p.connected > 0);
    if (!anyOnline && now - room.lastActive > ROOM_TTL_MS) {
      if (room.timer) clearTimeout(room.timer);
      rooms.delete(code);
    }
  }
}
