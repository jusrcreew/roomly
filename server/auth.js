import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { ApiError } from './errors.js';
import { ROLES } from './constants.js';

export function hashPassword(password, rounds = 10) {
  return bcrypt.hash(password, rounds);
}

export function verifyPassword(password, passwordHash) {
  return bcrypt.compareSync(password, passwordHash);
}

export function signToken(userId, config) {
  return jwt.sign({ sub: String(userId) }, config.jwtSecret, {
    expiresIn: config.jwtExpiresIn,
  });
}

export function toPublicUser(row) {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    createdAt: row.created_at,
  };
}

export function createAuth({ db, config }) {
  const findUser = db.prepare(
    'SELECT id, name, email, role, created_at FROM users WHERE id = ?',
  );

  function resolveUser(req) {
    const header = req.headers.authorization || '';
    if (!header.startsWith('Bearer ')) {
      return undefined;
    }
    const token = header.slice(7).trim();
    if (!token) {
      return undefined;
    }
    try {
      const payload = jwt.verify(token, config.jwtSecret);
      const id = Number(payload.sub);
      if (!Number.isInteger(id)) {
        return undefined;
      }
      const row = findUser.get(id);
      return row ? toPublicUser(row) : undefined;
    } catch {
      return undefined;
    }
  }

  function optionalAuth(req, res, next) {
    req.user = resolveUser(req);
    next();
  }

  function requireAuth(req, res, next) {
    if (!req.user) {
      next(new ApiError(401, 'UNAUTHORIZED', 'Требуется авторизация'));
      return;
    }
    next();
  }

  function requireAdmin(req, res, next) {
    if (!req.user) {
      next(new ApiError(401, 'UNAUTHORIZED', 'Требуется авторизация'));
      return;
    }
    if (req.user.role !== ROLES.ADMIN) {
      next(new ApiError(403, 'FORBIDDEN', 'Недостаточно прав для выполнения операции'));
      return;
    }
    next();
  }

  return { optionalAuth, requireAuth, requireAdmin };
}
