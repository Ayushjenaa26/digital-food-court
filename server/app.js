const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const env = require('./config/env');
const routes = require('./routes');
const { notFound, errorHandler } = require('./middleware/error');

const { UPLOAD_DIR } = require('./middleware/upload');
const sanitize = require('./middleware/sanitize');

const app = express();
if (env.trustProxy) app.set('trust proxy', env.trustProxy); // needed for per-IP rate limits behind a reverse proxy

app.use(helmet());
app.use(cors({ origin: env.clientUrl, credentials: true }));
// Uploaded images are public; allow the client origin to embed them (helmet defaults to same-origin).
app.use('/uploads', express.static(UPLOAD_DIR, { maxAge: '7d', setHeaders: (res) => res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin') }));
app.use(express.json({ limit: '100kb' }));
app.use(cookieParser());
app.use(sanitize);

app.use('/api', routes);
app.use(notFound);
app.use(errorHandler);

module.exports = app;
