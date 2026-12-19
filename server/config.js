import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function toInt(value, fallback) {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function loadConfig(env = process.env) {
  const nodeEnv = env.NODE_ENV || 'development';
  const jwtSecret = env.JWT_SECRET || '';
  if (jwtSecret.length < 16) {
    throw new Error(
      'Переменная окружения JWT_SECRET должна быть задана и содержать не менее 16 символов. Скопируйте .env.example в .env и заполните значения.',
    );
  }
  return {
    rootDir,
    nodeEnv,
    isProduction: nodeEnv === 'production',
    isTest: nodeEnv === 'test',
    port: toInt(env.PORT, 3000),
    dbPath: env.DB_PATH || path.join(rootDir, 'data', 'roomly.db'),
    jwtSecret,
    jwtExpiresIn: env.JWT_EXPIRES_IN || '7d',
    adminEmail: env.ADMIN_EMAIL || '',
    adminPassword: env.ADMIN_PASSWORD || '',
    adminName: env.ADMIN_NAME || 'Администратор',
    seedDemo: env.SEED_DEMO !== 'false',
    clientDist: env.CLIENT_DIST || path.join(rootDir, 'client', 'dist'),
    bcryptRounds: toInt(env.BCRYPT_ROUNDS, 10),
  };
}
