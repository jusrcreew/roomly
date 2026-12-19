import { Router } from 'express';
import { ROLES } from '../constants.js';
import { ApiError, assertNoErrors } from '../errors.js';
import { sendData } from '../http.js';
import { hashPassword, signToken, toPublicUser, verifyPassword } from '../auth.js';
import { isEmail, isPlainObject, normalizeEmail } from '../validation.js';
import { nowIso } from '../time.js';

const PASSWORD_MIN = 8;
const PASSWORD_MAX = 72;

function validatePassword(fields, password, key = 'password') {
  if (typeof password !== 'string' || password.length === 0) {
    fields[key] = 'Введите пароль';
    return;
  }
  if (password.length < PASSWORD_MIN) {
    fields[key] = `Пароль должен содержать не менее ${PASSWORD_MIN} символов`;
    return;
  }
  if (password.length > PASSWORD_MAX) {
    fields[key] = `Пароль не должен превышать ${PASSWORD_MAX} символов`;
  }
}

function validateName(fields, name) {
  if (typeof name !== 'string' || name.trim().length < 2) {
    fields.name = 'Имя должно содержать минимум 2 символа';
    return null;
  }
  if (name.trim().length > 50) {
    fields.name = 'Имя не должно превышать 50 символов';
    return null;
  }
  return name.trim();
}

export function createAuthRouter({ db, config, auth }) {
  const router = Router();
  const findById = db.prepare('SELECT id, name, email, role, created_at FROM users WHERE id = ?');
  const findByEmail = db.prepare(
    'SELECT id, name, email, role, password_hash, created_at FROM users WHERE email = ?',
  );
  const insertUser = db.prepare(
    'INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)',
  );

  router.post('/register', async (req, res) => {
    const body = isPlainObject(req.body) ? req.body : {};
    const fields = {};
    const name = validateName(fields, body.name);
    const email = normalizeEmail(body.email);
    if (!isEmail(email)) {
      fields.email = 'Укажите корректный email, например name@example.com';
    }
    validatePassword(fields, body.password);
    assertNoErrors(fields);

    if (findByEmail.get(email)) {
      throw new ApiError(409, 'EMAIL_TAKEN', 'Пользователь с таким email уже зарегистрирован', {
        email: 'Этот email уже используется',
      });
    }

    const passwordHash = await hashPassword(body.password, config.bcryptRounds);
    const info = insertUser.run(name, email, passwordHash, ROLES.USER);
    const user = toPublicUser(findById.get(Number(info.lastInsertRowid)));
    sendData(res.status(201), { user, token: signToken(user.id, config) });
  });

  router.post('/login', (req, res) => {
    const body = isPlainObject(req.body) ? req.body : {};
    const fields = {};
    const email = normalizeEmail(body.email);
    if (!email) {
      fields.email = 'Введите email';
    }
    if (typeof body.password !== 'string' || body.password.length === 0) {
      fields.password = 'Введите пароль';
    }
    assertNoErrors(fields);

    const row = findByEmail.get(email);
    if (!row || !verifyPassword(body.password, row.password_hash)) {
      throw new ApiError(401, 'INVALID_CREDENTIALS', 'Неверный email или пароль');
    }
    const user = toPublicUser(row);
    sendData(res, { user, token: signToken(user.id, config) });
  });

  router.get('/me', auth.requireAuth, (req, res) => {
    sendData(res, { user: req.user });
  });

  router.patch('/me', auth.requireAuth, (req, res) => {
    const body = isPlainObject(req.body) ? req.body : {};
    const fields = {};
    const name = validateName(fields, body.name);
    assertNoErrors(fields);

    db.prepare('UPDATE users SET name = ? WHERE id = ?').run(name, req.user.id);
    sendData(res, { user: toPublicUser(findById.get(req.user.id)) });
  });

  router.patch('/password', auth.requireAuth, async (req, res) => {
    const body = isPlainObject(req.body) ? req.body : {};
    const fields = {};
    if (typeof body.currentPassword !== 'string' || body.currentPassword.length === 0) {
      fields.currentPassword = 'Введите текущий пароль';
    }
    validatePassword(fields, body.newPassword, 'newPassword');
    if (typeof body.newPassword === 'string' && body.newPassword === body.currentPassword) {
      fields.newPassword = 'Новый пароль должен отличаться от текущего';
    }
    assertNoErrors(fields);

    const row = findByEmail.get(req.user.email);
    if (!row || !(await verifyPassword(body.currentPassword, row.password_hash))) {
      throw new ApiError(400, 'INVALID_PASSWORD', 'Текущий пароль указан неверно', {
        currentPassword: 'Неверный пароль',
      });
    }
    const passwordHash = await hashPassword(body.newPassword, config.bcryptRounds);
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(
      passwordHash,
      req.user.id,
    );
    sendData(res, { changed: true, updatedAt: nowIso() });
  });

  return router;
}
