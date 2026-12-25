import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import { loadSeenQuestionIds, recordSeenQuestionId } from '../utils/seenQuestions';
import type { RoomView } from './protocol';

type Ack = { ok?: boolean; error?: string; token?: string; serverNow?: number };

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
    /* private mode: player re-enters name after refresh */
  }
}

export function savedName(): string {
  return storageGet(NAME_KEY) ?? '';
}

export type ConnectionState = 'connecting' | 'online' | 'offline';

/**
 * Connects to an online room, syncs RTT-compensated server clock so buzzers unlock
 * simultaneously across phones, and persists recently seen questions to prevent repeats.
 */
export function useRoom(code: string, display: boolean) {
  const socketRef = useRef<Socket | null>(null);
  const [state, setState] = useState<RoomView | null>(null);
  const [connection, setConnection] = useState<ConnectionState>('connecting');
  const [needsName, setNeedsName] = useState(false);
  const [fatal, setFatal] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [clockOffset, setClockOffset] = useState(0);
  const bestRttRef = useRef<number>(Infinity);
  const joinedNameRef = useRef<string | null>(null);
  const toastTimer = useRef<number | null>(null);

  const flash = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3000);
  }, []);

  const syncClock = useCallback((socket: Socket) => {
    const t0 = Date.now();
    socket.emit('clock:ping', {}, (res: { serverNow?: number }) => {
      if (typeof res?.serverNow !== 'number') return;
      const t1 = Date.now();
      const rtt = Math.max(0, t1 - t0);
      if (rtt <= bestRttRef.current + 40) {
        bestRttRef.current = Math.min(bestRttRef.current, rtt);
        const estimatedServerNow = res.serverNow + rtt / 2;
        setClockOffset(estimatedServerNow - t1);
      }
    });
  }, []);

  const join = useCallback(
    (name: string): Promise<string | null> =>
      new Promise((resolve) => {
        const socket = socketRef.current;
        if (!socket) return resolve('ما فيه اتصال');
        const seenIds = loadSeenQuestionIds();
        socket.emit(
          'room:join',
          { code, token: storageGet(tokenKey(code)), name, seenIds },
          (res: Ack) => {
            if (res?.error) return resolve(res.error);
            if (res?.token) storageSet(tokenKey(code), res.token);
            storageSet(NAME_KEY, name);
            joinedNameRef.current = name;
            setNeedsName(false);
            syncClock(socket);
            resolve(null);
          }
        );
      }),
    [code, syncClock]
  );

  useEffect(() => {
    const socket = io();
    socketRef.current = socket;
    bestRttRef.current = Infinity;

    const enter = () => {
      setConnection('online');
      syncClock(socket);
      window.setTimeout(() => {
        if (socket.connected) syncClock(socket);
      }, 600);

      if (display) {
        socket.emit('room:watch', { code }, (res: Ack) => res?.error && setFatal(res.error));
        return;
      }
      const name = joinedNameRef.current ?? (storageGet(tokenKey(code)) ? savedName() : null);
      if (!name) {
        setNeedsName(true);
        return;
      }
      socket.emit(
        'room:join',
        { code, token: storageGet(tokenKey(code)), name, seenIds: loadSeenQuestionIds() },
        (res: Ack) => {
          if (res?.error) {
            if (res.error.includes('غير موجودة')) setFatal(res.error);
            else setNeedsName(true);
            return;
          }
          if (res?.token) storageSet(tokenKey(code), res.token);
          joinedNameRef.current = name;
        }
      );
    };

    const pingInterval = window.setInterval(() => {
      if (socket.connected) syncClock(socket);
    }, 20_000);

    socket.on('connect', enter);
    socket.on('disconnect', () => setConnection('offline'));
    socket.on('connect_error', () => setConnection('offline'));
    socket.on('room:state', (view: RoomView) => {
      setState(view);
      if (bestRttRef.current === Infinity) {
        setClockOffset(view.serverNow - Date.now());
      }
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
      window.clearInterval(pingInterval);
      socket.removeAllListeners();
      socket.disconnect();
      socketRef.current = null;
    };
  }, [code, display, syncClock]);

  // Persist every played question ID locally so future rooms avoid repeating it
  const activeQuestionId = state?.game?.question?.id ?? null;
  useEffect(() => {
    // null while the presenter alone holds the question; it arrives once the question is resolved
    if (activeQuestionId) {
      recordSeenQuestionId(activeQuestionId);
    }
  }, [activeQuestionId]);

  // Tell everyone when the presenter takes a step back, since the board changes under them
  const undoCount = state?.game?.undoCount ?? null;
  const seenUndoCount = useRef(undoCount);
  useEffect(() => {
    if (undoCount !== null && seenUndoCount.current !== null && undoCount > seenUndoCount.current)
      flash('↩️ المقدّم تراجع عن آخر حركة');
    seenUndoCount.current = undoCount;
  }, [undoCount, flash]);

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
    [flash]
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
      startReading: () => send('q:startReading'),
      openToAll: () => send('q:openToAll'),
      undo: (id: number) => send('q:undo', { id }),
      buzz: () => send('q:buzz'),
      answer: (text: string) => send('q:answer', { text }),
      judge: (correct: boolean, team?: string) => send('q:judge', { correct, team }),
      swap: () => send('q:swap'),
      skip: () => send('q:skip'),
    }),
    [send]
  );

  return { state, connection, needsName, fatal, toast, clockOffset, join, actions };
}

/**
 * High-precision countdown hook (updates every 60ms) so reading-time unlock
 * and answer timers render smoothly and simultaneously across all devices.
 */
export function usePreciseTimer(deadline: number | null, clockOffset: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (deadline === null) return;
    setNow(Date.now());
    const t = window.setInterval(() => setNow(Date.now()), 60);
    return () => window.clearInterval(t);
  }, [deadline]);

  if (deadline === null) {
    return { seconds: null as number | null, msLeft: 0 };
  }
  const msLeft = Math.max(0, deadline - (now + clockOffset));
  return {
    seconds: Math.ceil(msLeft / 1000),
    msLeft,
  };
}
