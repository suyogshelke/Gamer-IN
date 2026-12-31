import mongoose from 'mongoose';
import { Server } from 'socket.io';
import env from '../config/env.js';
import { User, Squad, Conversation } from '../models/index.js';
import { verifyToken } from '../utils/token.js';

let io = null;
// Map<userId, Set<socketId>> for real-time online presence tracking across devices.
const onlineSockets = new Map();

export function isUserOnline(userId) {
  if (!userId) return false;
  const set = onlineSockets.get(String(userId));
  return Boolean(set && set.size > 0);
}

export function getOnlineUserIds(candidateIds = []) {
  if (!Array.isArray(candidateIds) || !candidateIds.length) {
    return [...onlineSockets.keys()];
  }
  const result = [];
  for (const id of candidateIds) {
    const key = String(id);
    if (isUserOnline(key)) result.push(key);
  }
  return result;
}

function isOriginAllowed(origin, hostHeader) {
  if (!origin) return true;
  if (env.clientOrigins.includes(origin)) return true;
  try {
    const parsed = new URL(origin);
    if (
      (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
      parsed.host === String(hostHeader || '')
    ) {
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

export function initSocketServer(httpServer) {
  io = new Server(httpServer, {
    cors: {
      origin(origin, callback) {
        if (isOriginAllowed(origin, '')) return callback(null, true);
        try {
          const u = new URL(origin);
          if (u.hostname === 'localhost' || u.hostname === '127.0.0.1') {
            return callback(null, true);
          }
        } catch {
          // ignore
        }
        return callback(new Error('Origin not allowed by Socket.IO CORS'));
      },
      credentials: true,
    },
    pingTimeout: 20000,
    pingInterval: 25000,
  });

  io.use(async (socket, next) => {
    try {
      const token = String(socket.handshake.auth?.token || '').replace(/^Bearer\s+/i, '').trim();
      if (!token) return next(new Error('Authentication required'));

      const payload = verifyToken(token);
      if (payload.scope === 'owner') return next(new Error('Owner tokens cannot join user sockets'));

      const user = await User.findById(payload.sub)
        .select('tokenVersion isSuspended onboardingCompleted lfgStatus')
        .lean();
      if (!user) return next(new Error('User not found'));
      if (user.isSuspended) return next(new Error('Account suspended'));
      if (user.onboardingCompleted === false) return next(new Error('Finish onboarding first'));
      if ((payload.tv ?? 0) !== (user.tokenVersion ?? 0)) {
        return next(new Error('Session invalidated'));
      }

      socket.userId = String(user._id);
      socket.lfgStatus = Boolean(user.lfgStatus);
      next();
    } catch {
      next(new Error('Invalid authentication token'));
    }
  });

  io.on('connection', (socket) => {
    const uid = socket.userId;
    socket.join(`user:${uid}`);

    let userSockets = onlineSockets.get(uid);
    const wasOffline = !userSockets || userSockets.size === 0;
    if (!userSockets) {
      userSockets = new Set();
      onlineSockets.set(uid, userSockets);
    }
    userSockets.add(socket.id);

    if (wasOffline) {
      io.emit('presence:update', { userId: uid, online: true, lfg: Boolean(socket.lfgStatus) });
    }

    socket.on('disconnect', () => {
      const set = onlineSockets.get(uid);
      if (set) {
        set.delete(socket.id);
        if (set.size === 0) {
          onlineSockets.delete(uid);
          io.emit('presence:update', { userId: uid, online: false, lfg: false });
        }
      }
    });

    socket.on('squad:join_room', async (squadId, ack) => {
      try {
        if (!mongoose.isValidObjectId(squadId)) {
          return ack?.({ ok: false, message: 'Invalid squad id' });
        }
        const squad = await Squad.findById(squadId).select('creator currentPlayers status').lean();
        if (!squad) return ack?.({ ok: false, message: 'Squad not found' });

        const isMember =
          String(squad.creator) === uid ||
          (squad.currentPlayers || []).some((id) => String(id) === uid);
        if (!isMember) return ack?.({ ok: false, message: 'Join the squad to access lobby chat' });

        socket.join(`squad:${squadId}`);
        ack?.({ ok: true });
      } catch {
        ack?.({ ok: false, message: 'Could not join lobby room' });
      }
    });

    socket.on('squad:leave_room', (squadId) => {
      if (squadId) socket.leave(`squad:${squadId}`);
    });

    socket.on('dm:join_room', async (conversationId, ack) => {
      try {
        if (!mongoose.isValidObjectId(conversationId)) {
          return ack?.({ ok: false, message: 'Invalid conversation id' });
        }
        const conv = await Conversation.findById(conversationId).select('participants').lean();
        if (!conv) return ack?.({ ok: false, message: 'Conversation not found' });
        const isMember = (conv.participants || []).some((id) => String(id) === uid);
        if (!isMember) return ack?.({ ok: false, message: 'Not authorized for this chat' });

        socket.join(`dm:${conversationId}`);
        ack?.({ ok: true });
      } catch {
        ack?.({ ok: false, message: 'Could not join DM room' });
      }
    });

    socket.on('dm:leave_room', (conversationId) => {
      if (conversationId) socket.leave(`dm:${conversationId}`);
    });

    socket.on('dm:typing', ({ conversationId, isTyping }) => {
      if (!conversationId || !socket.rooms.has(`dm:${conversationId}`)) return;
      socket.to(`dm:${conversationId}`).emit('dm:typing', {
        conversationId,
        userId: uid,
        isTyping: Boolean(isTyping),
      });
    });
  });

  return io;
}

export function emitGlobal(event, payload) {
  if (io && event) io.emit(event, payload);
}

export function emitToUser(userId, event, payload) {
  if (io && userId) io.to(`user:${String(userId)}`).emit(event, payload);
}

export function emitToSquad(squadId, event, payload) {
  if (io && squadId) io.to(`squad:${String(squadId)}`).emit(event, payload);
}

export function emitToConversation(conversationId, event, payload) {
  if (io && conversationId) io.to(`dm:${String(conversationId)}`).emit(event, payload);
}

export default {
  initSocketServer,
  isUserOnline,
  getOnlineUserIds,
  emitGlobal,
  emitToUser,
  emitToSquad,
  emitToConversation,
};
