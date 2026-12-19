import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { createAuth } from './auth.js';
import { errorHandler, notFoundHandler } from './errors.js';
import { sendData } from './http.js';
import { createAdminRouter } from './routes/admin.js';
import { createAuthRouter } from './routes/auth.js';
import { createBookingsRouter } from './routes/bookings.js';
import { createRoomsRouter } from './routes/rooms.js';

export function createApp({ db, config, logger = console }) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '100kb' }));

  if (!config.isTest) {
    app.use((req, res, next) => {
      const startedAt = process.hrtime.bigint();
      res.on('finish', () => {
        const ms = Number(process.hrtime.bigint() - startedAt) / 1e6;
        logger.log(`${req.method} ${req.originalUrl} ${res.statusCode} ${ms.toFixed(1)}ms`);
      });
      next();
    });
  }

  const auth = createAuth({ db, config });
  app.use(auth.optionalAuth);

  const api = express.Router();
  api.get('/health', (req, res) => {
    sendData(res, { status: 'ok', uptime: Math.round(process.uptime()) });
  });
  api.use('/auth', createAuthRouter({ db, config, auth }));
  api.use('/rooms', createRoomsRouter({ db, auth }));
  api.use('/bookings', createBookingsRouter({ db, auth }));
  api.use('/admin', createAdminRouter({ db, auth }));

  app.use('/api', api);
  app.use('/api', notFoundHandler);

  const indexHtml = path.join(config.clientDist, 'index.html');
  if (fs.existsSync(indexHtml)) {
    app.use(express.static(config.clientDist, { index: false, maxAge: '1h' }));
    app.use((req, res, next) => {
      if (req.method === 'GET' && !req.path.startsWith('/api')) {
        res.sendFile(indexHtml);
        return;
      }
      next();
    });
  }

  app.use(notFoundHandler);
  app.use(errorHandler(logger));
  return app;
}
