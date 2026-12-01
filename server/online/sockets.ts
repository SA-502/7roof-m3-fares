/**
 * Socket.IO wiring for online rooms: every accepted action mutates the room on the server,
 * then each connected device receives its own RoomView (the presenter's view includes the answer).
 */
import type { Server, Socket } from 'socket.io';
import * as G from './game';
import * as R from './rooms';

type Ack = (res: unknown) => void;
type Outcome = { ok: true } | { error: string } | void;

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
      const rosters = R.onlineRosters(room);
      // A tick can chain (resolved -> next phase), so run until nothing is due.
      while (G.tick(g, Date.now(), rosters)) {
        /* keep advancing */
      }
      schedule(room);
      broadcast(room);
    }, Math.max(0, deadline - Date.now()) + 20);
  };

  /** Re-check ownership later instead of handing the room over the moment the owner's phone sleeps. */
  const scheduleOwnerCheck = (room: R.Room) => {
    if (room.ownerTimer) clearTimeout(room.ownerTimer);
    room.ownerTimer = null;
    const wait = R.ensureOnlineOwner(room, Date.now());
    if (wait === null) return;
    room.ownerTimer = setTimeout(() => {
      room.ownerTimer = null;
      if (!R.rooms.has(room.code)) return;
      const before = room.ownerToken;
      scheduleOwnerCheck(room);
      if (room.ownerToken !== before) broadcast(room);
    }, wait + 50);
    room.ownerTimer.unref?.();
  };

  io.on('connection', (socket: Socket) => {
    const data = () => socket.data as SocketData;
    const ctx = () => {
      const room = R.getRoom(data().code);
      const player = room && data().token ? room.players.get(data().token!) : undefined;
      return { room, player };
    };
    const reply = (ack: unknown, res: unknown) => {
      if (typeof ack === 'function') (ack as Ack)(res);
    };

    /** Lightweight RTT clock sync so every phone unlocks the buzzer at the exact same moment. */
    socket.on('clock:ping', (_payload: unknown, ack?: unknown) => {
      reply(ack, { serverNow: Date.now() });
    });

    /** Register an action that needs a joined player. */
    const on = (
      event: string,
      fn: (room: R.Room, player: R.Player, payload: Record<string, unknown>) => Outcome
    ) => {
      socket.on(event, (payload: unknown, ack?: unknown) => {
        try {
          const { room, player } = ctx();
          if (!room || !player) return reply(ack, { error: 'انضم للغرفة أول' });
          const res = fn(
            room,
            player,
            (payload && typeof payload === 'object' ? payload : {}) as Record<string, unknown>
          );
          if (res && 'error' in res) return reply(ack, { error: res.error });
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
        if (player.connected === 0) player.offlineSince = Date.now();
        scheduleOwnerCheck(room);
        broadcast(room);
      }
      socket.data = {};
    };

    socket.on(
      'room:join',
      (
        payload: { code?: unknown; token?: unknown; name?: unknown; seenIds?: unknown } = {},
        ack?: unknown
      ) => {
        const room = R.getRoom(payload?.code);
        if (!room) return reply(ack, { error: 'الغرفة غير موجودة أو انتهت' });
        const res = R.joinRoom(room, payload.token, payload.name, payload.seenIds);
        if ('error' in res) return reply(ack, res);
        const already = data().code === room.code && data().token === res.player.token;
        if (!already) {
          leaveCurrent();
          res.player.connected += 1;
          res.player.offlineSince = null;
          socket.data = { code: room.code, token: res.player.token } satisfies SocketData;
          socket.join(room.code);
        }
        reply(ack, { ok: true, token: res.player.token, serverNow: Date.now() });
        broadcast(room);
      }
    );

    socket.on('room:watch', (payload: { code?: unknown } = {}, ack?: unknown) => {
      const room = R.getRoom(payload?.code);
      if (!room) return reply(ack, { error: 'الغرفة غير موجودة أو انتهت' });
      leaveCurrent();
      socket.data = { code: room.code, display: true } satisfies SocketData;
      socket.join(room.code);
      reply(ack, { ok: true, serverNow: Date.now() });
      socket.emit('room:state', R.viewFor(room, null));
    });

    socket.on('disconnect', leaveCurrent);

    on('seat:set', (room, player, p) => R.setSeat(room, player, p.seat));
    on('settings:update', ownerOnly((room, _player, p) => R.updateSettings(room, p)));
    on('teams:shuffle', ownerOnly((room) => R.shuffleTeams(room)));
    on(
      'player:seat',
      ownerOnly((room, _player, p) => R.movePlayer(room, p.id, p.seat))
    );
    on('game:start', ownerOnly((room) => R.startGame(room)));
    on('game:lobby', ownerOnly((room) => R.backToLobby(room)));
    on(
      'owner:transfer',
      ownerOnly((room, _player, p) => R.transferOwner(room, p.id))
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
      })
    );

    on(
      'cell:pick',
      withGame((g, room, player, p) => {
        if (!R.canPick(room, player)) {
          const picker = R.currentPicker(room);
          return { error: picker ? `الدور على ${picker.name} يختار الحرف` : 'مو دورك تختار' };
        }
        return G.pickCell(g, String(p.cellId ?? ''), Date.now(), R.onlineRosters(room));
      })
    );
    on(
      'q:buzz',
      withGame((g, room, player) =>
        R.isPresenter(room, player)
          ? { error: 'المقدم ما يضغط الجرس' }
          : G.buzz(g, player, Date.now(), R.onlineRosters(room))
      )
    );
    on(
      'q:claimSteal',
      withGame((g, _room, player) => G.claimSteal(g, player))
    );
    on(
      'q:answer',
      withGame((g, room, player, p) =>
        G.answer(g, player, String(p.text ?? ''), Date.now(), R.onlineRosters(room))
      )
    );
    on(
      'q:judge',
      withGame((g, room, player, p) => {
        if (!R.isPresenter(room, player)) return { error: 'الحكم للمقدم فقط' };
        const answeringId = g.q?.answeringPlayerId;
        const answeredBy = answeringId
          ? [...room.players.values()].find((x) => x.id === answeringId) ?? null
          : null;
        const team = p.team === 'green' || p.team === 'orange' ? p.team : null;
        return G.judge(g, p.correct === true, answeredBy, Date.now(), team, R.onlineRosters(room));
      })
    );
    on(
      'q:swap',
      withGame((g, room, player) => {
        if (R.isPresenter(room, player)) return G.swapQuestion(g, Date.now());
        if (g.judging === 'auto') return G.voteSwap(g, player, Date.now());
        return { error: 'تبديل السؤال بيد المقدم فقط' };
      })
    );
    on(
      'q:openBuzz',
      withGame((g, room, player) =>
        R.isPresenter(room, player) ? G.openBuzzer(g, Date.now()) : { error: 'فتح الجرس للمقدّم فقط' }
      )
    );
    on(
      'q:reveal',
      withGame((g, room, player) =>
        R.isPresenter(room, player) ? G.revealQuestion(g) : { error: 'للمقدّم فقط' }
      )
    );
    on(
      'cell:set',
      withGame((g, room, player, p) =>
        R.isPresenter(room, player)
          ? G.setCellOwner(g, String(p.cellId ?? ''), p.owner)
          : { error: 'تعديل اللوحة للمقدّم فقط' }
      )
    );
    on(
      'q:skip',
      withGame((g, room, player) => {
        if (!R.isPresenter(room, player)) {
          return { error: 'تخطي السؤال المباشر متاح للمقدم فقط' };
        }
        return G.skip(g, Date.now());
      })
    );
  });

  const cleanup = setInterval(() => R.cleanupRooms(), 10 * 60 * 1000);
  cleanup.unref();
}
