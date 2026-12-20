// Socket.IO: live delivery only. Notifications are persisted in MongoDB; the API stays the source of truth.
const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const env = require('./env');
const User = require('../models/User');
const { COOKIE_NAME } = require('../middleware/auth');
const { ROLES } = require('../utils/constants');

let io = null;

// Rooms a user may be in. The SERVER decides; there is no client "join" at all, so nobody can subscribe to
// someone else's room.
//   user:{id}              private notification channel
//   customer:{userId}      order updates for a customer's own orders
//   restaurant:{id}        order updates for the restaurant the account belongs to
//   admin                  role-wide room
function roomsFor(user) {
  const rooms = [`user:${user._id}`];
  if (user.role === ROLES.CUSTOMER) rooms.push(`customer:${user._id}`);
  if (user.role === ROLES.RESTAURANT && user.restaurantId) rooms.push(`restaurant:${user.restaurantId}`);
  if (user.role === ROLES.ADMIN) rooms.push('admin');
  return rooms;
}

function tokenFrom(socket) {
  const auth = socket.handshake.auth && socket.handshake.auth.token;
  if (typeof auth === 'string' && auth) return auth;
  const header = socket.handshake.headers.authorization;
  if (header && header.startsWith('Bearer ')) return header.slice(7);
  const cookies = socket.handshake.headers.cookie || '';
  for (const part of cookies.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === COOKIE_NAME) return decodeURIComponent(v.join('='));
  }
  return null;
}

function init(httpServer) {
  io = new Server(httpServer, { cors: { origin: env.clientUrl, credentials: true } });

  // Same JWT as the REST API; the user is re-loaded so deactivated accounts cannot connect.
  io.use(async (socket, next) => {
    try {
      const token = tokenFrom(socket);
      if (!token) return next(new Error('Not authenticated'));
      const payload = jwt.verify(token, env.jwtSecret);
      const user = await User.findById(payload.sub);
      if (!user || !user.isActive) return next(new Error('Not authenticated'));
      socket.data.user = { _id: String(user._id), role: user.role, restaurantId: user.restaurantId ? String(user.restaurantId) : null };
      next();
    } catch {
      next(new Error('Not authenticated'));
    }
  });

  io.on('connection', (socket) => {
    const rooms = roomsFor(socket.data.user);
    socket.join(rooms);
    socket.emit('ready', { rooms });
  });
  return io;
}

// Safe when sockets are not running (scripts, tests): live delivery is optional by design.
const emit = (room, event, payload) => { if (io) io.to(room).emit(event, payload); };

module.exports = { init, emit, roomsFor, getIo: () => io };
