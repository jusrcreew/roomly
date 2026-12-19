export const ROLES = Object.freeze({
  USER: 'user',
  ADMIN: 'admin',
});

export const EQUIPMENT_OPTIONS = Object.freeze([
  'Проектор',
  'Интерактивная доска',
  'Видеоконференция',
  'Флипчарт',
  'Телевизор',
  'Микрофон',
  'Wi-Fi',
]);

export const WORKING_HOURS = Object.freeze({
  start: '08:00',
  end: '22:00',
});

export const BOOKING_LIMITS = Object.freeze({
  minDurationMinutes: 15,
  maxDurationMinutes: 720,
});

export const PAGINATION = Object.freeze({
  defaultRoomsLimit: 6,
  defaultBookingsLimit: 8,
  maxLimit: 50,
});

export const BOOKING_STATUSES = Object.freeze(['active', 'cancelled']);
