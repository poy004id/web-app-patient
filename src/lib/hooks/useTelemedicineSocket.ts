'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import { requestTelemedicineSocketToken } from '@/lib/hooks/useTelemedicine';

export interface TelemedicineSocketState {
  socket: Socket | null;
  isConnected: boolean;
  isConnecting: boolean;
  errorMessage: string | null;
  reconnect: () => void;
}

/**
 * Browser-safe Socket.IO connection for RSA UGM livechat.
 * - Requests short-lived JWT (10 min) from backend BFF (`POST /api/bff/telemedicine/socket/token`).
 * - Sends `Authorization: Bearer <token>` over polling/upgrade (`extraHeaders` + `auth.token`) without
 *   setting forbidden browser headers (`Origin`, `Host`, `User-Agent`).
 * - Automatically refreshes the token once when livechat rejects with `Token expired`.
 */
export function useTelemedicineSocket(
  patientId: number | null,
  roomId: string,
  enabled: boolean,
): TelemedicineSocketState {
  const [socket, setSocket] = useState<Socket | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [connectSeq, setConnectSeq] = useState(0);

  const socketRef = useRef<Socket | null>(null);
  const attemptRef = useRef(0);

  const teardownSocketRef = useCallback(() => {
    attemptRef.current += 1;
    const current = socketRef.current;
    if (current) {
      try {
        current.emit('leaveRoom');
      } catch {
        // Ignore emit errors during teardown
      }
      current.removeAllListeners();
      current.disconnect();
      socketRef.current = null;
    }
  }, []);

  const reconnect = useCallback(() => {
    setConnectSeq((n) => n + 1);
  }, []);

  useEffect(() => {
    teardownSocketRef();
    if (!enabled || !patientId || !roomId) {
      return;
    }

    const attempt = attemptRef.current;
    let isRefreshing = false;

    const connect = async () => {
      setIsConnecting(true);
      setErrorMessage(null);

      try {
        const res = await requestTelemedicineSocketToken(patientId, roomId);
        if (attempt !== attemptRef.current) return;

        if (!res.accessToken || !res.socketUrl) {
          throw new Error('Gagal menyiapkan koneksi ruang konsultasi.');
        }

        const rawUrl = res.socketUrl.trim().replace(/\/+$/, '');
        const parsed = new URL(rawUrl);
        const basePath = parsed.pathname.replace(/\/+$/, '');
        const socketPath = `${basePath}/socket.io`;

        const newSocket = io(parsed.origin, {
          path: socketPath,
          transports: ['polling', 'websocket'],
          auth: { token: res.accessToken },
          extraHeaders: {
            Authorization: `Bearer ${res.accessToken}`,
          },
          reconnection: true,
          reconnectionAttempts: 5,
          reconnectionDelay: 2000,
        });

        newSocket.on('connect', () => {
          if (attempt !== attemptRef.current) return;
          setIsConnected(true);
          setIsConnecting(false);
          setErrorMessage(null);
          newSocket.emit('joinRoom', { roomId });
        });

        newSocket.on('disconnect', () => {
          if (attempt !== attemptRef.current) return;
          setIsConnected(false);
        });

        newSocket.on('connect_error', async (err) => {
          if (attempt !== attemptRef.current) return;
          setIsConnected(false);

          if (err.message === 'Token expired' && !isRefreshing) {
            isRefreshing = true;
            try {
              const fresh = await requestTelemedicineSocketToken(patientId, roomId);
              if (attempt !== attemptRef.current || socketRef.current !== newSocket) return;
              newSocket.auth = { token: fresh.accessToken };
              newSocket.io.opts.extraHeaders = {
                Authorization: `Bearer ${fresh.accessToken}`,
              };
              newSocket.connect();
              return;
            } catch {
              // Fall through to disconnected state
            } finally {
              isRefreshing = false;
            }
          }

          setIsConnecting(false);
          setErrorMessage('Koneksi ke ruang chat terputus. Klik "Sambungkan" untuk mencoba lagi.');
        });

        socketRef.current = newSocket;
        setSocket(newSocket);
      } catch (err) {
        if (attempt !== attemptRef.current) return;
        setIsConnecting(false);
        setIsConnected(false);
        setErrorMessage(
          err instanceof Error ? err.message : 'Gagal terhubung ke ruang konsultasi.',
        );
      }
    };

    const timer = setTimeout(() => {
      void connect();
    }, 0);

    return () => {
      clearTimeout(timer);
      teardownSocketRef();
    };
  }, [enabled, patientId, roomId, connectSeq, teardownSocketRef]);

  return {
    socket: enabled ? socket : null,
    isConnected: enabled ? isConnected : false,
    isConnecting: enabled ? isConnecting : false,
    errorMessage: enabled ? errorMessage : null,
    reconnect,
  };
}
