import {
  BOOKING_LIMITS,
  PAGINATION,
  WORKING_HOURS,
} from './constants.js';
import { isValidDateTime, minutesBetween, nowLocalDateTime } from './time.js';

export function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function isEmail(value) {
  return (
    typeof value === 'string' &&
    value.length <= 254 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value)
  );
}

export function normalizeEmail(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

export function parseIntegerQuery(raw, { min, max, fallback }) {
  if (raw === undefined || raw === '') {
    return { value: fallback, error: false };
  }
  if (Array.isArray(raw) || !/^-?\d+$/.test(String(raw))) {
    return { value: fallback, error: true };
  }
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed < min || parsed > max) {
    return { value: fallback, error: true };
  }
  return { value: parsed, error: false };
}

export function parseIdParam(raw) {
  if (typeof raw !== 'string' || !/^\d+$/.test(raw)) {
    return null;
  }
  const parsed = Number(raw);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

export function parsePagination(query, defaultLimit) {
  const fields = {};
  const page = parseIntegerQuery(query.page, { min: 1, max: 100000, fallback: 1 });
  const limit = parseIntegerQuery(query.limit, {
    min: 1,
    max: PAGINATION.maxLimit,
    fallback: defaultLimit,
  });
  if (page.error) {
    fields.page = 'Номер страницы должен быть целым числом больше нуля';
  }
  if (limit.error) {
    fields.limit = `Размер страницы должен быть целым числом от 1 до ${PAGINATION.maxLimit}`;
  }
  return { page: page.value, limit: limit.value, fields };
}

export function validateBookingTimes(fields, payload) {
  const startsAt = payload.startsAt;
  const endsAt = payload.endsAt;
  const startValid = isValidDateTime(startsAt);
  const endValid = isValidDateTime(endsAt);

  if (!startValid) {
    fields.startsAt = 'Укажите дату и время начала в формате ГГГГ-ММ-ДДTЧЧ:ММ';
  }
  if (!endValid) {
    fields.endsAt = 'Укажите дату и время окончания в формате ГГГГ-ММ-ДДTЧЧ:ММ';
  }
  if (!startValid || !endValid) {
    return;
  }
  if (startsAt.slice(0, 10) !== endsAt.slice(0, 10)) {
    fields.endsAt = 'Бронь должна начинаться и заканчиваться в один день';
    return;
  }
  if (startsAt.slice(11) < WORKING_HOURS.start) {
    fields.startsAt = `Бронирование доступно с ${WORKING_HOURS.start}`;
  }
  if (endsAt.slice(11) > WORKING_HOURS.end) {
    fields.endsAt = `Бронирование доступно до ${WORKING_HOURS.end}`;
  }
  const duration = minutesBetween(startsAt, endsAt);
  if (duration <= 0) {
    fields.endsAt = 'Время окончания должно быть позже времени начала';
    return;
  }
  if (duration < BOOKING_LIMITS.minDurationMinutes) {
    fields.endsAt = `Минимальная длительность брони — ${BOOKING_LIMITS.minDurationMinutes} минут`;
  }
  if (duration > BOOKING_LIMITS.maxDurationMinutes) {
    fields.endsAt = `Максимальная длительность брони — ${BOOKING_LIMITS.maxDurationMinutes / 60} часов`;
  }
  if (startsAt < nowLocalDateTime()) {
    fields.startsAt = 'Нельзя бронировать время в прошлом';
  }
}
