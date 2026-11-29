/**
 * Socket.IO wiring for online rooms: every accepted action mutates the room on the server,
 * then each connected device receives its own RoomView (the presenter's view includes the answer).
 */
import type { Server, Socket } from 'socket.io';
import * as G from './game';
import * as R from './rooms';

type Ack = (res: unknown) => void;
type Outcome = { ok: true } | { error: string; changed?: boolean } | void;

/** Max events one connection may send per second; extra presses are dropped silently. */
const MAX_EVENTS_PER_SECOND = 8;

interface SocketData {
  code?: string;
  token?: string;
  display?: boolean;
}

export function attachOnlineRooms(io: Server) {
  const broadcast = (room: R.Room) => {
    room.lastActive = Date.now();
    for (const sid of io.sockets.adapter.rooms.get(room.code) ?? []) {
      const sock = io.sockets.sockets.get(sid);
      if (!sock) continue;
      const data = sock.data as SocketData;
      const player = data.token ? room.players.get(data.token) : undefined;
      if (player || data.display) sock.emit('room:state', R.viewFor(room, player ?? null));
    }
  };

  const schedule = (room: R.Room) => {
    if (room.timer) clearTimeout(room.timer);
    room.timer = null;
    const deadline = G.nextDeadline(room.game);
    if (deadline === null) return;
    room.timer = setTimeout(() => {
      room.timer = null;
      const g = room.game;
      if (!g) return;
      // A tick can chain (resolved → next phase), so run until nothing is due.
      while (G.tick(g, Date.now())) {
        /* keep advancing */
      }
      schedule(room);
      broadcast(room);
    }, Math.max(0, deadline - Date.now()) + 25);
  };

  io.on('connection', (socket: Socket) => {
    const data = () => socket.data as SocketData;
    let windowStart = 0;
    let windowCount = 0;
    const flooding = () => {
      const now = Date.now();
      if (now - windowStart >= 1000) {
        windowStart = now;
        windowCount = 0;
      }
      windowCount += 1;
      return windowCount > MAX_EVENTS_PER_SECOND;
    };
    const ctx = () => {
      const room = R.getRoom(data().code);
      const player = room && data().token ? room.players.get(data().token!) : undefined;
      return { room, player };
    };
    const reply = (ack: unknown, res: unknown) => {
      if (typeof ack === 'function') (ack as Ack)(res);
    };

    /** Register an action that needs a joined player. */
    const on = (event: string, fn: (room: R.Room, player: R.Player, payload: Record<string, unknown>) => Outcome) => {
      socket.on(event, (payload: unknown, ack?: unknown) => {
        if (flooding()) return;
        try {
          const { room, player } = ctx();
          if (!room || !player) return reply(ack, { error: 'انضم للغرفة أول' });
          const res = fn(room, player, (payload && typeof payload === 'object' ? payload : {}) as Record<string, unknown>);
          if (res && 'error' in res) {
            if (res.changed) broadcast(room);
            return reply(ack, { error: res.error });
          }
          schedule(room);
          broadcast(room);
          reply(ack, { ok: true });
        } catch (err) {
          console.error(`[online] ${event} failed:`, err);
          reply(ack, { error: 'صار خطأ، حاول مرة ثانية' });
        }
      });
    };

    const ownerOnly =
      (fn: (room: R.Room, player: R.Player, p: Record<string, unknown>) => Outcome) =>
      (room: R.Room, player: R.Player, p: Record<string, unknown>): Outcome =>
        R.isOwner(room, player) ? fn(room, player, p) : { error: 'هذا لصاحب الغرفة فقط' };

    const withGame =
      (fn: (g: G.Game, room: R.Room, player: R.Player, p: Record<string, unknown>) => Outcome) =>
      (room: R.Room, player: R.Player, p: Record<string, unknown>): Outcome =>
        room.game ? fn(room.game, room, player, p) : { error: 'الجولة ما بدأت' };

    const leaveCurrent = () => {
      const { room, player } = ctx();
      if (data().code) socket.leave(data().code!);
      if (room && player) {
        player.connected = Math.max(0, player.connected - 1);
        R.ensureOnlineOwner(room);
        broadcast(room);
      }
      socket.data = {};
    };

    socket.on('room:join', (payload: { code?: unknown; token?: unknown; name?: unknown } = {}, ack?: unknown) => {
      const room = R.getRoom(payload?.code);
      if (!room) return reply(ack, { error: 'الغرفة غير موجودة أو انتهت' });
      const res = R.joinRoom(room, payload.token, payload.name);
      if ('error' in res) return reply(ack, res);
      const already = data().code === room.code && data().token === res.player.token;
      if (!already) {
        leaveCurrent();
        res.player.connected += 1;
        socket.data = { code: room.code, token: res.player.token } satisfies SocketData;
        socket.join(room.code);
      }
      reply(ack, { ok: true, token: res.player.token });
      broadcast(room);
    });

    socket.on('room:watch', (payload: { code?: unknown } = {}, ack?: unknown) => {
      const room = R.getRoom(payload?.code);
      if (!room) return reply(ack, { error: 'الغرفة غير موجودة أو انتهت' });
      leaveCurrent();
      socket.data = { code: room.code, display: true } satisfies SocketData;
      socket.join(room.code);
      reply(ack, { ok: true });
      socket.emit('room:state', R.viewFor(room, null));
    });

    socket.on('disconnect', leaveCurrent);

    on('seat:set', (room, player, p) => R.setSeat(room, player, p.seat));
    on('settings:update', ownerOnly((room, _player, p) => R.updateSettings(room, p)));
    on('teams:shuffle', ownerOnly((room) => R.shuffleTeams(room)));
    on('game:start', ownerOnly((room) => R.startGame(room)));
    on('game:lobby', ownerOnly((room) => R.backToLobby(room)));
    on(
      'owner:transfer',
      ownerOnly((room, _player, p) => R.transferOwner(room, p.id)),
    );
    on(
      'player:kick',
      ownerOnly((room, player, p) => {
        const res = R.kick(room, player, p.id);
        if ('error' in res) return res;
        for (const sid of io.sockets.adapter.rooms.get(room.code) ?? []) {
          const s = io.sockets.sockets.get(sid);
          if (s && (s.data as SocketData).token === res.token) {
            s.emit('room:kicked');
            s.leave(room.code);
            s.data = {};
          }
        }
      }),
    );

    on(
      'cell:pick',
      withGame((g, room, player, p) => {
        if (!R.isOwner(room, player) && player.seat !== g.turn) return { error: 'الدور للفريق الثاني يختار الحرف' };
        return G.pickCell(g, String(p.cellId ?? ''), Date.now());
      }),
    );
    on(
      'q:buzz',
      withGame((g, room, player) => (R.isPresenter(room, player) ? { error: 'المقدم ما يضغط الجرس' } : G.buzz(g, player, Date.now()))),
    );
    on(
      'q:answer',
      withGame((g, _room, player, p) => G.answer(g, player, String(p.choice ?? ''), Date.now())),
    );
    on(
      'q:judge',
      withGame((g, room, player, p) => {
        if (!R.isPresenter(room, player)) return { error: 'الحكم للمقدم فقط' };
        const answeringId = g.q?.answeringPlayerId;
        const answeredBy = answeringId ? [...room.players.values()].find((x) => x.id === answeringId) ?? null : null;
        return G.judge(g, p.correct === true, answeredBy, Date.now());
      }),
    );
    on('q:swap', ownerOnly(withGame((g) => G.swapQuestion(g, Date.now()))));
    on('q:skip', ownerOnly(withGame((g) => G.skip(g, Date.now()))));
  });

  const cleanup = setInterval(() => R.cleanupRooms(), 10 * 60 * 1000);
  cleanup.unref();
}
