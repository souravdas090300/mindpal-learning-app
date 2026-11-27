/**
 * Socket.IO Server for Real-Time Study Rooms
 * 
 * Provides WebSocket functionality for:
 * - Real-time chat in study rooms
 * - User presence tracking
 * - Typing indicators
 * - Room join/leave notifications
 * 
 * @module lib/socket
 */

import { Server as HTTPServer } from 'http';
import { Server as SocketIOServer, Socket } from 'socket.io';
import { verifyToken } from './auth';
import { supabase } from './supabase';
import { getAllowedOrigins } from './origins';

interface UserData {
  userId: string;
  email?: string;
  name?: string;
}

interface MessageData {
  roomId: string;
  message: string;
  userId: string;
  userName: string;
  timestamp: string;
}

interface TypingData {
  roomId: string;
  userId: string;
  userName: string;
  isTyping: boolean;
}

let io: SocketIOServer | null = null;

// Track active users in rooms
const activeUsers = new Map<string, Set<string>>(); // roomId -> Set of userIds

/**
 * Initialize Socket.IO server
 * @param httpServer - HTTP server instance
 * @returns Socket.IO server instance
 */
export function initializeSocketIO(httpServer: HTTPServer): SocketIOServer {
  io = new SocketIOServer(httpServer, {
    cors: {
      origin: getAllowedOrigins(),
      methods: ['GET', 'POST'],
      credentials: false, // No cookie-based auth is used
    },
  });

  // Authentication middleware
  io.use((socket: Socket, next) => {
    const token = socket.handshake.auth.token;

    if (!token) {
      return next(new Error('Authentication required'));
    }

    try {
      const user = verifyToken(token);
      socket.data.user = user;
      next();
    } catch (error) {
      next(new Error('Invalid token'));
    }
  });

  // Connection handler
  io.on('connection', (socket: Socket) => {
    const user = socket.data.user as UserData;
    console.log(`✅ User connected: ${user.userId} (${socket.id})`);

    /**
     * Join a study room
     */
    socket.on('join-room', async (roomId: string) => {
      try {
        // Private rooms are only joinable by their creator or a participant.
        const { data: room } = await supabase
          .from('study_rooms')
          .select('creator_id, is_public')
          .eq('id', roomId)
          .single();

        const { data: participant } = await supabase
          .from('room_participants')
          .select('user_id')
          .eq('room_id', roomId)
          .eq('user_id', user.userId)
          .maybeSingle();

        if (!room || (!room.is_public && room.creator_id !== user.userId && !participant)) {
          socket.emit('error', { message: 'You are not allowed to join this room' });
          return;
        }
      } catch (error) {
        console.error('Room authorization failed:', error);
        socket.emit('error', { message: 'Could not verify room access' });
        return;
      }

      socket.join(roomId);

      // Track active user
      if (!activeUsers.has(roomId)) {
        activeUsers.set(roomId, new Set());
      }
      activeUsers.get(roomId)?.add(user.userId);

      // Notify others in the room
      socket.to(roomId).emit('user-joined', {
        userId: user.userId,
        userName: user.email,
        timestamp: new Date().toISOString(),
      });

      // Send current active users to the joining user
      const activeUsersList = Array.from(activeUsers.get(roomId) || []);
      socket.emit('active-users', {
        roomId,
        users: activeUsersList,
        count: activeUsersList.length,
      });

      console.log(`📥 User ${user.userId} joined room: ${roomId}`);
    });

    /**
     * Leave a study room
     */
    socket.on('leave-room', (roomId: string) => {
      socket.leave(roomId);

      // Remove from active users
      activeUsers.get(roomId)?.delete(user.userId);

      // Notify others in the room
      socket.to(roomId).emit('user-left', {
        userId: user.userId,
        userName: user.email,
        timestamp: new Date().toISOString(),
      });

      console.log(`📤 User ${user.userId} left room: ${roomId}`);
    });

    /**
     * Send a chat message
     */
    socket.on('send-message', (data: MessageData) => {
      if (!socket.rooms.has(data.roomId)) {
        socket.emit('error', { message: 'Join the room before sending messages' });
        return;
      }
      const message = {
        ...data,
        userId: user.userId,
        userName: user.email,
        timestamp: new Date().toISOString(),
      };

      // Broadcast to all users in the room (including sender)
      io?.to(data.roomId).emit('new-message', message);

      console.log(`💬 Message sent in room ${data.roomId}`);
    });

    /**
     * Typing indicator
     */
    socket.on('typing', (data: TypingData) => {
      if (!socket.rooms.has(data.roomId)) return;
      socket.to(data.roomId).emit('user-typing', {
        userId: user.userId,
        userName: user.email,
        isTyping: data.isTyping,
      });
    });

    /**
     * Disconnect handler
     */
    socket.on('disconnect', () => {
      // Remove user from all rooms
      activeUsers.forEach((users, roomId) => {
        if (users.has(user.userId)) {
          users.delete(user.userId);
          
          // Notify room members
          io?.to(roomId).emit('user-left', {
            userId: user.userId,
            userName: user.email,
            timestamp: new Date().toISOString(),
          });
        }
      });

      console.log(`❌ User disconnected: ${user.userId} (${socket.id})`);
    });
  });

  console.log('🔌 Socket.IO server initialized');
  return io;
}

/**
 * Get the Socket.IO server instance
 * @returns Socket.IO server instance or null if not initialized
 */
export function getSocketIO(): SocketIOServer | null {
  return io;
}

/**
 * Get active users in a room
 * @param roomId - Study room ID
 * @returns Array of user IDs
 */
export function getActiveUsersInRoom(roomId: string): string[] {
  return Array.from(activeUsers.get(roomId) || []);
}

/**
 * Send notification to a specific room
 * @param roomId - Study room ID
 * @param event - Event name
 * @param data - Event data
 */
export function emitToRoom(roomId: string, event: string, data: any): void {
  io?.to(roomId).emit(event, data);
}
