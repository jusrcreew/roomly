import { Router } from 'express';
import { BOOKING_STATUSES, PAGINATION, ROLES } from '../constants.js';
import { ApiError, assertNoErrors } from '../errors.js';
import { sendCreated, sendData } from '../http.js';
import { isValidDate, nowIso, nowLocalDateTime } from '../time.js';
import {
  isPlainObject,
  parseIdParam,
  parseIntegerQuery,
  parsePagination,
  validateBookingTimes,
} from '../validation.js';

const BOOKING_SELECT = `
  SELECT b.id, b.user_id, b.room_id, b.title, b.comment, b.starts_at, b.ends_at, b.status,
         b.created_at, b.updated_at,
         r.name AS room_name, r.floor AS room_floor, r.capacity AS room_capacity,
         u.name AS user_name, u.email AS user_email
  FROM bookings b
  JOIN rooms r ON r.id = b.room_id
  JOIN users u ON u.id = b.user_id
`;

const BOOKING_SORTS = {
  date_desc: 'b.starts_at DESC, b.id DESC',
  date_asc: 'b.starts_at ASC, b.id ASC',
  created_desc: 'b.created_at DESC, b.id DESC',
};

export function serializeBooking(row) {
  return {
    id: row.id,
    title: row.title,
    comment: row.comment,
    startsAt: row.starts_at,
    endsAt: row.ends_at,
    status: row.status,
    roomId: row.room_id,
    room: {
      id: row.room_id,
      name: row.room_name,
      floor: row.room_floor,
      capacity: row.room_capacity,
    },
    user: {
      id: row.user_id,
      name: row.user_name,
      email: row.user_email,
    },
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function validateBookingFields(body, { requireStatus = false } = {}) {
  const fields = {};
  const input = isPlainObject(body) ? body : {};

  const title = typeof input.title === 'string' ? input.title.trim() : '';
  if (title.length < 2) {
    fields.title = 'Укажите тему встречи (минимум 2 символа)';
  } else if (title.length > 100) {
    fields.title = 'Тема встречи не должна превышать 100 символов';
  }

  const comment = typeof input.comment === 'string' ? input.comment.trim() : '';
  if (comment.length > 500) {
    fields.comment = 'Комментарий не должен превышать 500 символов';
  }

  validateBookingTimes(fields, input);

  if (requireStatus && input.status !== undefined && !BOOKING_STATUSES.includes(input.status)) {
    fields.status = `Допустимые значения статуса: ${BOOKING_STATUSES.join(', ')}`;
  }

  return { fields, value: { title, comment } };
}

export function createBookingsRouter({ db, auth }) {
  const router = Router();

  const findBookingRow = db.prepare(`${BOOKING_SELECT} WHERE b.id = ?`);
  const findRoom = db.prepare('SELECT id, is_active FROM rooms WHERE id = ?');
  const findConflict = db.prepare(
    `SELECT id, title, starts_at, ends_at
     FROM bookings
     WHERE room_id = ? AND status = 'active' AND starts_at < ? AND ends_at > ? AND id != ?
     ORDER BY starts_at ASC
     LIMIT 1`,
  );

  function getBookingOrFail(rawId) {
    const id = parseIdParam(rawId);
    const row = id ? findBookingRow.get(id) : undefined;
    if (!row) {
      throw new ApiError(404, 'BOOKING_NOT_FOUND', 'Бронь не найдена');
    }
    return row;
  }

  function assertCanManage(booking, user) {
    if (user.role !== ROLES.ADMIN && booking.user_id !== user.id) {
      throw new ApiError(403, 'FORBIDDEN', 'Нет доступа к этой брони');
    }
  }

  function ensureNoOverlap({ roomId, startsAt, endsAt, excludeId = 0 }) {
    const conflict = findConflict.get(roomId, endsAt, startsAt, excludeId);
    if (conflict) {
      throw new ApiError(
        409,
        'BOOKING_OVERLAP',
        `Это время уже занято: «${conflict.title}» (${conflict.starts_at.slice(11)}–${conflict.ends_at.slice(11)})`,
        {
          startsAt: 'Пересекается с существующей бронью',
          endsAt: 'Пересекается с существующей бронью',
        },
      );
    }
  }

  router.get('/', auth.requireAuth, (req, res) => {
    const query = req.query;
    const isAdmin = req.user.role === ROLES.ADMIN;
    const { page, limit, fields } = parsePagination(query, PAGINATION.defaultBookingsLimit);

    const status = query.status === undefined || query.status === '' ? 'all' : query.status;
    if (!['all', ...BOOKING_STATUSES].includes(status)) {
      fields.status = 'Допустимые значения: all, active, cancelled';
    }

    const date = query.date === undefined ? '' : query.date;
    if (date && !isValidDate(date)) {
      fields.date = 'Дата должна быть в формате ГГГГ-ММ-ДД';
    }

    const roomId = parseIntegerQuery(query.roomId, { min: 1, max: 1000000, fallback: null });
    if (roomId.error) {
      fields.roomId = 'Идентификатор переговорной должен быть положительным целым числом';
    }

    let userId = null;
    if (isAdmin) {
      const parsedUser = parseIntegerQuery(query.userId, {
        min: 1,
        max: 1000000,
        fallback: null,
      });
      if (parsedUser.error) {
        fields.userId = 'Идентификатор пользователя должен быть положительным целым числом';
      }
      userId = parsedUser.value;
    } else {
      userId = req.user.id;
    }

    const sortKey = typeof query.sort === 'string' && query.sort ? query.sort : 'date_desc';
    if (!BOOKING_SORTS[sortKey]) {
      fields.sort = `Допустимые значения: ${Object.keys(BOOKING_SORTS).join(', ')}`;
    }

    const upcoming = query.upcoming === 'true';
    assertNoErrors(fields);

    const where = [];
    const params = [];
    if (userId) {
      where.push('b.user_id = ?');
      params.push(userId);
    }
    if (status !== 'all') {
      where.push('b.status = ?');
      params.push(status);
    }
    if (date) {
      where.push('b.starts_at >= ? AND b.starts_at <= ?');
      params.push(`${date}T00:00`, `${date}T23:59`);
    }
    if (roomId.value) {
      where.push('b.room_id = ?');
      params.push(roomId.value);
    }
    if (upcoming) {
      where.push('b.starts_at >= ?');
      params.push(nowLocalDateTime());
    }
    const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';

    const { total } = db
      .prepare(`SELECT COUNT(*) AS total FROM bookings b ${whereSql}`)
      .get(...params);
    const rows = db
      .prepare(
        `${BOOKING_SELECT} ${whereSql} ORDER BY ${BOOKING_SORTS[sortKey]} LIMIT ? OFFSET ?`,
      )
      .all(...params, limit, (page - 1) * limit);

    sendData(res, rows.map(serializeBooking), {
      page,
      perPage: limit,
      total,
      totalPages: Math.ceil(total / limit),
      sort: sortKey,
      scope: isAdmin && !userId ? 'all' : 'mine',
    });
  });

  router.get('/:id', auth.requireAuth, (req, res) => {
    const booking = getBookingOrFail(req.params.id);
    assertCanManage(booking, req.user);
    sendData(res, serializeBooking(booking));
  });

  router.post('/', auth.requireAuth, (req, res) => {
    const body = isPlainObject(req.body) ? req.body : {};
    const fields = {};
    const roomId = body.roomId;
    if (!Number.isInteger(roomId) || roomId < 1) {
      fields.roomId = 'Выберите переговорную';
    }
    const { fields: fieldErrors, value } = validateBookingFields(body);
    Object.assign(fields, fieldErrors);
    assertNoErrors(fields);

    const room = findRoom.get(roomId);
    if (!room || !room.is_active) {
      throw new ApiError(404, 'ROOM_NOT_FOUND', 'Переговорная не найдена или недоступна', {
        roomId: 'Переговорная не найдена',
      });
    }

    ensureNoOverlap({ roomId, startsAt: body.startsAt, endsAt: body.endsAt });

    const timestamp = nowIso();
    const info = db
      .prepare(
        `INSERT INTO bookings (user_id, room_id, title, comment, starts_at, ends_at, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, 'active', ?, ?)`,
      )
      .run(
        req.user.id,
        roomId,
        value.title,
        value.comment,
        body.startsAt,
        body.endsAt,
        timestamp,
        timestamp,
      );
    sendCreated(res, serializeBooking(findBookingRow.get(Number(info.lastInsertRowid))));
  });

  router.put('/:id', auth.requireAuth, (req, res) => {
    const booking = getBookingOrFail(req.params.id);
    assertCanManage(booking, req.user);
    const isAdmin = req.user.role === ROLES.ADMIN;
    if (booking.status === 'cancelled' && !isAdmin) {
      throw new ApiError(409, 'BOOKING_CANCELLED', 'Отменённую бронь нельзя редактировать');
    }

    const body = isPlainObject(req.body) ? req.body : {};
    const { fields, value } = validateBookingFields(body, { requireStatus: true });
    if (body.status !== undefined && !isAdmin) {
      fields.status = 'Только администратор может менять статус брони';
    }
    assertNoErrors(fields);

    const nextStatus = isAdmin && body.status !== undefined ? body.status : booking.status;
    if (nextStatus === 'active') {
      ensureNoOverlap({
        roomId: booking.room_id,
        startsAt: body.startsAt,
        endsAt: body.endsAt,
        excludeId: booking.id,
      });
    }

    db.prepare(
      `UPDATE bookings
       SET title = ?, comment = ?, starts_at = ?, ends_at = ?, status = ?, updated_at = ?
       WHERE id = ?`,
    ).run(
      value.title,
      value.comment,
      body.startsAt,
      body.endsAt,
      nextStatus,
      nowIso(),
      booking.id,
    );
    sendData(res, serializeBooking(findBookingRow.get(booking.id)));
  });

  router.delete('/:id', auth.requireAuth, (req, res) => {
    const booking = getBookingOrFail(req.params.id);
    assertCanManage(booking, req.user);
    if (booking.status !== 'cancelled') {
      db.prepare(
        "UPDATE bookings SET status = 'cancelled', updated_at = ? WHERE id = ?",
      ).run(nowIso(), booking.id);
    }
    sendData(res, serializeBooking(findBookingRow.get(booking.id)));
  });

  return router;
}
