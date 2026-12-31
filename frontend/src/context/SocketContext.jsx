import { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import { io } from 'socket.io-client';
import { useAuth } from './AuthContext.jsx';
import { useToast } from './ToastContext.jsx';
import { getToken } from '../services/api.js';
import { chatsApi, notificationsApi } from '../services/endpoints.js';
import { triggerDesktopAlert } from '../utils/alerts.js';

const SocketContext = createContext(null);

function readBoolPref(key, fallback) {
  try {
    const v = localStorage.getItem(key);
    if (v === 'true') return true;
    if (v === 'false') return false;
  } catch { /* ignore */ }
  return fallback;
}

export function SocketProvider({ children }) {
  const { user, isAuthed } = useAuth();
  const toast = useToast();
  const [socket, setSocket] = useState(null);
  const [connected, setConnected] = useState(false);
  const [unreadChats, setUnreadChats] = useState(0);
  const [unreadNotifs, setUnreadNotifs] = useState(0);
  const [onlineIds, setOnlineIds] = useState(() => new Set());
  const [lfgIds, setLfgIds] = useState(() => new Set());

  const [soundAlerts, setSoundAlertsState] = useState(() => readBoolPref('gamerin.alerts.sound', true));
  const [desktopAlerts, setDesktopAlertsState] = useState(() => readBoolPref('gamerin.alerts.desktop', false));
  const prefsRef = useRef({ soundAlerts, desktopAlerts });
  prefsRef.current = { soundAlerts, desktopAlerts };

  const setSoundAlerts = useCallback((val) => {
    const next = Boolean(val);
    setSoundAlertsState(next);
    try { localStorage.setItem('gamerin.alerts.sound', String(next)); } catch { /* ignore */ }
  }, []);

  const setDesktopAlerts = useCallback(async (val) => {
    const next = Boolean(val);
    if (next && typeof Notification !== 'undefined' && Notification.permission === 'default') {
      try { await Notification.requestPermission(); } catch { /* ignore */ }
    }
    setDesktopAlertsState(next);
    try { localStorage.setItem('gamerin.alerts.desktop', String(next)); } catch { /* ignore */ }
  }, []);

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
      setOnlineIds(new Set());
      setLfgIds(new Set());
      return undefined;
    }

    const client = io('/', {
      auth: { token },
      transports: ['websocket', 'polling'],
      reconnectionAttempts: 8,
    });

    client.on('connect', () => {
      setConnected(true);
      if (user?._id) {
        setOnlineIds((prev) => new Set([...prev, String(user._id)]));
      }
    });
    client.on('disconnect', () => setConnected(false));

    client.on('presence:update', ({ userId, online, lfg }) => {
      if (!userId) return;
      const key = String(userId);
      setOnlineIds((prev) => {
        const next = new Set(prev);
        if (online) next.add(key);
        else next.delete(key);
        return next;
      });
      setLfgIds((prev) => {
        const next = new Set(prev);
        if (lfg && online) next.add(key);
        else next.delete(key);
        return next;
      });
    });

    client.on('dm:notify', (payload) => {
      if (typeof payload?.unreadTotal === 'number') {
        setUnreadChats(payload.unreadTotal);
      } else {
        refreshCounts();
      }
      const msg = payload?.message;
      const sender = msg?.sender;
      if (sender && String(sender._id) !== String(user?._id)) {
        const { soundAlerts: s, desktopAlerts: d } = prefsRef.current;
        triggerDesktopAlert({
          title: `DM from ${sender.displayName || sender.username}`,
          body: msg.content || 'Sent an attachment or shared clip',
          url: `/chats/${payload.conversationId || ''}`,
          sound: s,
          desktop: d,
        });
      }
    });

    client.on('notification:new', (payload) => {
      if (typeof payload?.unread === 'number') {
        setUnreadNotifs(payload.unread);
      } else {
        refreshCounts();
      }
      const { soundAlerts: s, desktopAlerts: d } = prefsRef.current;
      triggerDesktopAlert({
        title: 'GameRIN Alert',
        body: payload?.notification?.text || 'You have a new notification',
        url: '/notifications',
        sound: s,
        desktop: d,
      });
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

  const seedPresence = useCallback((users = []) => {
    const addOnline = [];
    const addLfg = [];
    for (const u of users) {
      if (!u?._id) continue;
      if (u.isOnline) addOnline.push(String(u._id));
      if (u.lfgStatus && u.isOnline !== false) addLfg.push(String(u._id));
    }
    if (addOnline.length) setOnlineIds((prev) => new Set([...prev, ...addOnline]));
    if (addLfg.length) setLfgIds((prev) => new Set([...prev, ...addLfg]));
  }, []);

  const isOnline = useCallback(
    (u) => {
      if (!u) return false;
      const id = String(typeof u === 'object' ? u._id : u);
      if (onlineIds.has(id)) return true;
      return Boolean(typeof u === 'object' && u.isOnline);
    },
    [onlineIds]
  );

  const isLfg = useCallback(
    (u) => {
      if (!u) return false;
      const id = String(typeof u === 'object' ? u._id : u);
      if (lfgIds.has(id)) return true;
      return Boolean(typeof u === 'object' && u.lfgStatus);
    },
    [lfgIds]
  );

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
        soundAlerts,
        setSoundAlerts,
        desktopAlerts,
        setDesktopAlerts,
        seedPresence,
        isOnline,
        isLfg,
      }}
    >
      {children}
    </SocketContext.Provider>
  );
}

export function useSocket() {
  return useContext(SocketContext);
}

export default SocketContext;
