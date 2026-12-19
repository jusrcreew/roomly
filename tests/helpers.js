import { loadConfig } from '../server/config.js';
import { initializeDatabase, openDatabase } from '../server/db.js';
import { createApp } from '../server/app.js';

export const ADMIN = {
  email: 'admin@test.local',
  password: 'AdminPass123',
  name: 'Тест Админ',
};

export const TEST_ENV = {
  NODE_ENV: 'test',
  JWT_SECRET: 'test-secret-with-enough-length-123456',
  DB_PATH: ':memory:',
  SEED_DEMO: 'false',
  BCRYPT_ROUNDS: '4',
  ADMIN_EMAIL: ADMIN.email,
  ADMIN_PASSWORD: ADMIN.password,
  ADMIN_NAME: ADMIN.name,
};

export function createTestContext(overrides = {}) {
  const config = loadConfig({ ...TEST_ENV, ...overrides });
  const db = openDatabase(':memory:');
  initializeDatabase(db, config);
  const logger = { log() {}, error() {} };
  const app = createApp({ db, config, logger });
  return { db, config, app };
}

export async function startServer(overrides = {}) {
  const ctx = createTestContext(overrides);
  const server = await new Promise((resolve) => {
    const listener = ctx.app.listen(0, '127.0.0.1', () => resolve(listener));
  });
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  async function close() {
    await new Promise((resolve) => {
      server.close(resolve);
      server.closeAllConnections();
    });
    ctx.db.close();
  }
  return { ...ctx, server, baseUrl, close };
}

export async function request(baseUrl, method, path, { token, body, rawBody } = {}) {
  const headers = {};
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  let payload;
  if (rawBody !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = rawBody;
  } else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  const response = await fetch(`${baseUrl}${path}`, { method, headers, body: payload });
  const text = await response.text();
  let json = null;
  if (text) {
    try {
      json = JSON.parse(text);
    } catch {
      json = null;
    }
  }
  return { status: response.status, body: json, text };
}

export async function registerUser(
  baseUrl,
  { name = 'Иван Пользователь', email, password = 'Password123' } = {},
) {
  return request(baseUrl, 'POST', '/api/auth/register', { body: { name, email, password } });
}

export async function login(baseUrl, email, password) {
  return request(baseUrl, 'POST', '/api/auth/login', { body: { email, password } });
}

export async function authToken(baseUrl, email, password) {
  const res = await login(baseUrl, email, password);
  if (res.status !== 200) {
    throw new Error(`Не удалось войти как ${email}: ${res.status}`);
  }
  return res.body.data.token;
}

export async function createRoom(baseUrl, token, overrides = {}) {
  const payload = {
    name: 'Тестовая комната',
    description: 'Комната для автотестов',
    capacity: 6,
    floor: 2,
    pricePerHour: 1000,
    equipment: ['Проектор', 'Wi-Fi'],
    ...overrides,
  };
  const res = await request(baseUrl, 'POST', '/api/rooms', { token, body: payload });
  if (res.status !== 201) {
    throw new Error(`Не удалось создать комнату: ${res.status} ${res.text}`);
  }
  return res.body.data;
}

export async function createBooking(baseUrl, token, overrides = {}) {
  const payload = {
    roomId: overrides.roomId,
    title: 'Планёрка',
    comment: '',
    startsAt: '2099-06-15T10:00',
    endsAt: '2099-06-15T11:00',
    ...overrides,
  };
  return request(baseUrl, 'POST', '/api/bookings', { token, body: payload });
}
