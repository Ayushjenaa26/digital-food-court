const env = require('./config/env');
const connectDB = require('./config/db');
const app = require('./app');
const socket = require('./config/socket');

async function start() {
  try {
    await connectDB();
  } catch {
    process.exit(1);
  }
  const server = app.listen(env.port, () => console.log(`API listening on http://localhost:${env.port}`));
  socket.init(server);

  const shutdown = () => server.close(() => process.exit(0));
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

start();
