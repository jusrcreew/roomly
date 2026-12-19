import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  ADMIN,
  authToken,
  login,
  registerUser,
  request,
  startServer,
} from './helpers.js';

describe('Аутентификация и служебные маршруты', () => {
  let ctx;
  let baseUrl;

  before(async () => {
    ctx = await startServer();
    baseUrl = ctx.baseUrl;
  });

  after(async () => {
    await ctx.close();
  });

  it('FR-01: регистрирует пользователя и возвращает JWT без утечки хеша пароля', async () => {
    const res = await registerUser(baseUrl, {
      name: 'Анна Смирнова',
      email: 'Anna@Example.com',
      password: 'Password123',
    });
    assert.equal(res.status, 201);
    assert.ok(res.body.data.token);
    assert.equal(res.body.data.user.email, 'anna@example.com');
    assert.equal(res.body.data.user.role, 'user');
    assert.equal(res.body.data.user.passwordHash, undefined);
    assert.equal(res.body.data.user.password_hash, undefined);
  });

  it('FR-01, FR-15: отклоняет регистрацию с некорректными полями', async () => {
    const res = await registerUser(baseUrl, {
      name: 'А',
      email: 'not-an-email',
      password: 'short',
    });
    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, 'VALIDATION_ERROR');
    assert.ok(res.body.error.fields.name);
    assert.ok(res.body.error.fields.email);
    assert.ok(res.body.error.fields.password);
  });

  it('FR-01: запрещает повторную регистрацию на тот же email в другом регистре', async () => {
    await registerUser(baseUrl, { email: 'dup@example.com' });
    const res = await registerUser(baseUrl, { email: 'DUP@example.com' });
    assert.equal(res.status, 409);
    assert.equal(res.body.error.code, 'EMAIL_TAKEN');
    assert.ok(res.body.error.fields.email);
  });

  it('FR-02: выполняет вход и отклоняет неверный пароль', async () => {
    await registerUser(baseUrl, { email: 'login@example.com', password: 'Password123' });
    const ok = await login(baseUrl, 'login@example.com', 'Password123');
    assert.equal(ok.status, 200);
    assert.ok(ok.body.data.token);
    assert.equal(ok.body.data.user.email, 'login@example.com');

    const bad = await login(baseUrl, 'login@example.com', 'WrongPassword1');
    assert.equal(bad.status, 401);
    assert.equal(bad.body.error.code, 'INVALID_CREDENTIALS');
  });

  it('FR-02, FR-03: /auth/me требует токен и возвращает текущего пользователя', async () => {
    const anonymous = await request(baseUrl, 'GET', '/api/auth/me');
    assert.equal(anonymous.status, 401);
    assert.equal(anonymous.body.error.code, 'UNAUTHORIZED');

    const invalid = await request(baseUrl, 'GET', '/api/auth/me', { token: 'broken.token' });
    assert.equal(invalid.status, 401);

    const token = await authToken(baseUrl, ADMIN.email, ADMIN.password);
    const me = await request(baseUrl, 'GET', '/api/auth/me', { token });
    assert.equal(me.status, 200);
    assert.equal(me.body.data.user.role, 'admin');
    assert.equal(me.body.data.user.email, ADMIN.email);
  });

  it('FR-04: позволяет изменить имя и пароль в личном кабинете', async () => {
    const reg = await registerUser(baseUrl, { email: 'profile@example.com' });
    const token = reg.body.data.token;

    const renamed = await request(baseUrl, 'PATCH', '/api/auth/me', {
      token,
      body: { name: 'Новое Имя' },
    });
    assert.equal(renamed.status, 200);
    assert.equal(renamed.body.data.user.name, 'Новое Имя');

    const wrong = await request(baseUrl, 'PATCH', '/api/auth/password', {
      token,
      body: { currentPassword: 'WrongPass1', newPassword: 'NewPassword123' },
    });
    assert.equal(wrong.status, 400);
    assert.equal(wrong.body.error.code, 'INVALID_PASSWORD');

    const changed = await request(baseUrl, 'PATCH', '/api/auth/password', {
      token,
      body: { currentPassword: 'Password123', newPassword: 'NewPassword123' },
    });
    assert.equal(changed.status, 200);
    assert.equal(changed.body.data.changed, true);

    const oldLogin = await login(baseUrl, 'profile@example.com', 'Password123');
    assert.equal(oldLogin.status, 401);
    const newLogin = await login(baseUrl, 'profile@example.com', 'NewPassword123');
    assert.equal(newLogin.status, 200);
  });

  it('возвращает health-check и единый формат ошибок для неизвестных маршрутов и JSON', async () => {
    const health = await request(baseUrl, 'GET', '/api/health');
    assert.equal(health.status, 200);
    assert.equal(health.body.data.status, 'ok');

    const missing = await request(baseUrl, 'GET', '/api/unknown');
    assert.equal(missing.status, 404);
    assert.equal(missing.body.error.code, 'NOT_FOUND');

    const brokenJson = await request(baseUrl, 'POST', '/api/auth/login', { rawBody: '{bad json' });
    assert.equal(brokenJson.status, 400);
    assert.equal(brokenJson.body.error.code, 'INVALID_JSON');
  });
});
