import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import type { RoomView } from './protocol';

type Ack = { ok?: boolean; error?: string; token?: string };

const tokenKey = (code: string) => `huroof:token:${code}`;
const NAME_KEY = 'huroof:name';

function storageGet(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}
function storageSet(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    /* private mode: the player just re-enters their name after a refresh */
  }
}

export function savedName(): string {
  return storageGet(NAME_KEY) ?? '';
}

export type ConnectionState = 'connecting' | 'online' | 'offline';

/**
 * Connects to a room and keeps its state in sync. On reconnect it rejoins with the saved token,
 * so a refresh or a dropped connection puts the player back in the same seat.
 */
export function useRoom(code: string, display: boolean) {
  const socketRef = useRef<Socket | null>(null);
  const [state, setState] = useState<RoomView | null>(null);
  const [connection, setConnection] = useState<ConnectionState>('connecting');
  const [needsName, setNeedsName] = useState(false);
  const [fatal, setFatal] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [clockOffset, setClockOffset] = useState(0);
  const joinedNameRef = useRef<string | null>(null);
  const toastTimer = useRef<number | null>(null);

  const flash = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3000);
  }, []);

  const join = useCallback(
    (name: string): Promise<string | null> =>
      new Promise((resolve) => {
        const socket = socketRef.current;
        if (!socket) return resolve('ما فيه اتصال');
        socket.emit('room:join', { code, token: storageGet(tokenKey(code)), name }, (res: Ack) => {
          if (res?.error) return resolve(res.error);
          if (res?.token) storageSet(tokenKey(code), res.token);
          storageSet(NAME_KEY, name);
          joinedNameRef.current = name;
          setNeedsName(false);
          resolve(null);
        });
      }),
    [code],
  );

  useEffect(() => {
    // Default transports: start on HTTP long-polling and upgrade to WebSocket when the network allows it.
    const socket = io();
    socketRef.current = socket;

    const enter = () => {
      setConnection('online');
      if (display) {
        socket.emit('room:watch', { code }, (res: Ack) => res?.error && setFatal(res.error));
        return;
      }
      const name = joinedNameRef.current ?? (storageGet(tokenKey(code)) ? savedName() : null);
      if (!name) {
        setNeedsName(true);
        return;
      }
      socket.emit('room:join', { code, token: storageGet(tokenKey(code)), name }, (res: Ack) => {
        if (res?.error) {
          if (res.error.includes('غير موجودة')) setFatal(res.error);
          else setNeedsName(true);
          return;
        }
        if (res?.token) storageSet(tokenKey(code), res.token);
        joinedNameRef.current = name;
      });
    };

    socket.on('connect', enter);
    socket.on('disconnect', () => setConnection('offline'));
    socket.on('connect_error', () => setConnection('offline'));
    socket.on('room:state', (view: RoomView) => {
      setState(view);
      setClockOffset(view.serverNow - Date.now());
    });
    socket.on('room:kicked', () => {
      try {
        window.localStorage.removeItem(tokenKey(code));
      } catch {
        /* ignore */
      }
      setFatal('صاحب الغرفة أخرجك منها');
      socket.disconnect();
    });

    return () => {
      socket.removeAllListeners();
      socket.disconnect();
      socketRef.current = null;
    };
  }, [code, display]);

  const send = useCallback(
    (event: string, payload: Record<string, unknown> = {}) =>
      new Promise<boolean>((resolve) => {
        const socket = socketRef.current;
        if (!socket || !socket.connected) {
          flash('الاتصال مقطوع، ننتظر يرجع…');
          return resolve(false);
        }
        socket.emit(event, payload, (res: Ack) => {
          if (res?.error) {
            flash(res.error);
            resolve(false);
          } else resolve(true);
        });
      }),
    [flash],
  );

  const actions = useMemo(
    () => ({
      setSeat: (seat: string) => send('seat:set', { seat }),
      updateSettings: (s: Record<string, unknown>) => send('settings:update', s),
      shuffleTeams: () => send('teams:shuffle'),
      start: () => send('game:start'),
      toLobby: () => send('game:lobby'),
      kick: (id: string) => send('player:kick', { id }),
      transferOwner: (id: string) => send('owner:transfer', { id }),
      pick: (cellId: string) => send('cell:pick', { cellId }),
      buzz: () => send('q:buzz'),
      answer: (text: string) => send('q:answer', { text }),
      judge: (correct: boolean, team?: string) => send('q:judge', { correct, team }),
      swap: () => send('q:swap'),
      skip: () => send('q:skip'),
    }),
    [send],
  );

  return { state, connection, needsName, fatal, toast, clockOffset, join, actions };
}

/** Seconds left until a server-clock deadline, re-rendering every 250ms. */
export function useCountdown(deadline: number | null, clockOffset: number): number | null {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (deadline === null) return;
    const t = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(t);
  }, [deadline]);
  if (deadline === null) return null;
  return Math.max(0, Math.ceil((deadline - (now + clockOffset)) / 1000));
}
