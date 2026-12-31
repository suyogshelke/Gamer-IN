import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { io } from 'socket.io-client';
import { useAuth } from './AuthContext.jsx';
import { useToast } from './ToastContext.jsx';
import { getToken } from '../services/api.js';
import { chatsApi, notificationsApi } from '../services/endpoints.js';

const SocketContext = createContext(null);

export function SocketProvider({ children }) {
  const { user, isAuthed } = useAuth();
  const toast = useToast();
  const [socket, setSocket] = useState(null);
  const [connected, setConnected] = useState(false);
  const [unreadChats, setUnreadChats] = useState(0);
  const [unreadNotifs, setUnreadNotifs] = useState(0);

  const refreshCounts = useCallback(async () => {
    if (!isAuthed || user?.onboardingCompleted === false) {
      setUnreadChats(0);
      setUnreadNotifs(0);
      return;
    }
    try {
      const [c, n] = await Promise.all([
        chatsApi.unreadCount().catch(() => ({ unread: 0 })),
        notificationsApi.unreadCount().catch(() => ({ unread: 0 })),
      ]);
      setUnreadChats(c?.unread || 0);
      setUnreadNotifs(n?.unread || 0);
    } catch {
      // Ignore transient errors
    }
  }, [isAuthed, user?.onboardingCompleted]);

  useEffect(() => {
    refreshCounts();
  }, [refreshCounts]);

  useEffect(() => {
    const token = getToken();
    if (!isAuthed || !token || user?.onboardingCompleted === false) {
      setSocket(null);
      setConnected(false);
      return undefined;
    }

    const client = io('/', {
      auth: { token },
      transports: ['websocket', 'polling'],
      reconnectionAttempts: 8,
    });

    client.on('connect', () => setConnected(true));
    client.on('disconnect', () => setConnected(false));

    client.on('dm:notify', (payload) => {
      if (typeof payload?.unreadTotal === 'number') {
        setUnreadChats(payload.unreadTotal);
      } else {
        refreshCounts();
      }
    });

    client.on('notification:new', (payload) => {
      if (typeof payload?.unread === 'number') {
        setUnreadNotifs(payload.unread);
      } else {
        refreshCounts();
      }
    });

    client.on('squad:kicked', () => {
      toast.info('You were removed from a squad lobby');
      refreshCounts();
    });

    setSocket(client);
    return () => {
      client.disconnect();
      setSocket(null);
      setConnected(false);
    };
  }, [isAuthed, user?._id, user?.onboardingCompleted, refreshCounts, toast]);

  return (
    <SocketContext.Provider
      value={{
        socket,
        connected,
        unreadChats,
        setUnreadChats,
        unreadNotifs,
        setUnreadNotifs,
        refreshCounts,
      }}
    >
      {children}
    </SocketContext.Provider>
  );
}

export function useSocket() {
  const ctx = useContext(SocketContext);
  if (!ctx) throw new Error('useSocket must be used inside SocketProvider');
  return ctx;
}

export default SocketContext;

