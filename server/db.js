import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import bcrypt from 'bcryptjs';
import { ROLES } from './constants.js';

const NOW_SQL = "(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))";

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  created_at TEXT NOT NULL DEFAULT ${NOW_SQL}
);

CREATE TABLE IF NOT EXISTS rooms (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  capacity INTEGER NOT NULL CHECK (capacity > 0),
  floor INTEGER NOT NULL,
  price_per_hour INTEGER NOT NULL DEFAULT 0 CHECK (price_per_hour >= 0),
  equipment TEXT NOT NULL DEFAULT '[]',
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT ${NOW_SQL},
  updated_at TEXT NOT NULL DEFAULT ${NOW_SQL}
);

CREATE TABLE IF NOT EXISTS bookings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  room_id INTEGER NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  starts_at TEXT NOT NULL,
  ends_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'cancelled')),
  comment TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT ${NOW_SQL},
  updated_at TEXT NOT NULL DEFAULT ${NOW_SQL},
  CHECK (ends_at > starts_at)
);

CREATE INDEX IF NOT EXISTS idx_bookings_room_time ON bookings (room_id, starts_at, ends_at);
CREATE INDEX IF NOT EXISTS idx_bookings_user ON bookings (user_id);
CREATE INDEX IF NOT EXISTS idx_bookings_status ON bookings (status);
`;

export const DEMO_ROOMS = [
  {
    name: 'Север',
    description: 'Светлая переговорная для небольших совещаний и созвонов с командой.',
    capacity: 6,
    floor: 3,
    pricePerHour: 900,
    equipment: ['Проектор', 'Флипчарт', 'Wi-Fi'],
  },
  {
    name: 'Юг',
    description: 'Компактная комната для встреч один на один и интервью.',
    capacity: 4,
    floor: 3,
    pricePerHour: 600,
    equipment: ['Телевизор', 'Wi-Fi'],
  },
  {
    name: 'Альфа',
    description: 'Просторный зал с системой видеоконференции для больших команд.',
    capacity: 12,
    floor: 4,
    pricePerHour: 1800,
    equipment: ['Проектор', 'Видеоконференция', 'Микрофон', 'Wi-Fi'],
  },
  {
    name: 'Бета',
    description: 'Переговорная с интерактивной доской для презентаций и воркшопов.',
    capacity: 8,
    floor: 4,
    pricePerHour: 1200,
    equipment: ['Проектор', 'Интерактивная доска', 'Wi-Fi'],
  },
  {
    name: 'Гамма',
    description: 'Комната для гибридных встреч с качественным оборудованием.',
    capacity: 10,
    floor: 2,
    pricePerHour: 1500,
    equipment: ['Видеоконференция', 'Телевизор', 'Wi-Fi'],
  },
  {
    name: 'Дельта',
    description: 'Тихий кабинет для коротких звонков и фокус-сессий.',
    capacity: 2,
    floor: 2,
    pricePerHour: 400,
    equipment: ['Wi-Fi'],
  },
  {
    name: 'Омега',
    description: 'Большой конференц-зал для собраний и защиты проектов.',
    capacity: 20,
    floor: 5,
    pricePerHour: 2500,
    equipment: [
      'Проектор',
      'Видеоконференция',
      'Микрофон',
      'Интерактивная доска',
      'Флипчарт',
      'Wi-Fi',
    ],
  },
  {
    name: 'Звёздный',
    description: 'Зал для мероприятий, лекций и открытых обсуждений.',
    capacity: 16,
    floor: 5,
    pricePerHour: 2000,
    equipment: ['Проектор', 'Микрофон', 'Флипчарт', 'Wi-Fi'],
  },
  {
    name: 'Кабинет 101',
    description: 'Небольшой кабинет рядом с ресепшеном.',
    capacity: 3,
    floor: 1,
    pricePerHour: 500,
    equipment: ['Телевизор'],
  },
  {
    name: 'Хаб',
    description: 'Открытое пространство для командных сессий и брейнштормов.',
    capacity: 14,
    floor: 1,
    pricePerHour: 1600,
    equipment: ['Проектор', 'Видеоконференция', 'Wi-Fi'],
  },
];

export function openDatabase(dbPath) {
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(path.resolve(dbPath)), { recursive: true });
  }
  const db = new Database(dbPath);
  db.pragma('foreign_keys = ON');
  if (dbPath !== ':memory:') {
    db.pragma('journal_mode = WAL');
  }
  db.exec(SCHEMA);
  db.function('ci_contains', { deterministic: true }, (text, needle) =>
    String(text ?? '')
      .toLowerCase()
      .includes(String(needle ?? '').toLowerCase())
      ? 1
      : 0,
  );
  return db;
}

export function seedAdmin(db, config) {
  const email = config.adminEmail.trim().toLowerCase();
  if (!email || !config.adminPassword) {
    return null;
  }
  const existing = db.prepare('SELECT id, role FROM users WHERE email = ?').get(email);
  if (existing) {
    if (existing.role !== ROLES.ADMIN) {
      db.prepare('UPDATE users SET role = ? WHERE id = ?').run(ROLES.ADMIN, existing.id);
    }
    return existing.id;
  }
  const passwordHash = bcrypt.hashSync(config.adminPassword, config.bcryptRounds);
  const info = db
    .prepare('INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)')
    .run(config.adminName.trim() || 'Администратор', email, passwordHash, ROLES.ADMIN);
  return Number(info.lastInsertRowid);
}

export function seedRooms(db) {
  const { count } = db.prepare('SELECT COUNT(*) AS count FROM rooms').get();
  if (count > 0) {
    return 0;
  }
  const insert = db.prepare(
    'INSERT INTO rooms (name, description, capacity, floor, price_per_hour, equipment) VALUES (?, ?, ?, ?, ?, ?)',
  );
  const insertMany = db.transaction((rooms) => {
    for (const room of rooms) {
      insert.run(
        room.name,
        room.description,
        room.capacity,
        room.floor,
        room.pricePerHour,
        JSON.stringify(room.equipment),
      );
    }
  });
  insertMany(DEMO_ROOMS);
  return DEMO_ROOMS.length;
}

export function initializeDatabase(db, config) {
  const adminId = seedAdmin(db, config);
  const seededRooms = config.seedDemo ? seedRooms(db) : 0;
  return { adminId, seededRooms };
}
