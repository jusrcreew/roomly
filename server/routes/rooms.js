import { Router } from 'express';
import { EQUIPMENT_OPTIONS, PAGINATION, ROLES } from '../constants.js';
import { ApiError, assertNoErrors } from '../errors.js';
import { sendCreated, sendData, sendNoContent } from '../http.js';
import { isValidDate, nowIso, nowLocalDateTime, todayLocalDate } from '../time.js';
import {
  isPlainObject,
  parseIdParam,
  parseIntegerQuery,
  parsePagination,
} from '../validation.js';

const SORTS = {
  name: 'r.name COLLATE NOCASE ASC',
  name_desc: 'r.name COLLATE NOCASE DESC',
  capacity: 'r.capacity ASC, r.name COLLATE NOCASE ASC',
  capacity_desc: 'r.capacity DESC, r.name COLLATE NOCASE ASC',
  price: 'r.price_per_hour ASC, r.name COLLATE NOCASE ASC',
  price_desc: 'r.price_per_hour DESC, r.name COLLATE NOCASE ASC',
};

export function serializeRoom(row) {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    capacity: row.capacity,
    floor: row.floor,
    pricePerHour: row.price_per_hour,
    equipment: JSON.parse(row.equipment),
    isActive: Boolean(row.is_active),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function validateRoomPayload(body) {
  const fields = {};
  const input = isPlainObject(body) ? body : {};

  const name = typeof input.name === 'string' ? input.name.trim() : '';
  if (name.length < 2) {
    fields.name = 'Название должно содержать минимум 2 символа';
  } else if (name.length > 80) {
    fields.name = 'Название не должно превышать 80 символов';
  }

  const description = typeof input.description === 'string' ? input.description.trim() : '';
  if (description.length > 600) {
    fields.description = 'Описание не должно превышать 600 символов';
  }

  const capacity = input.capacity;
  if (!Number.isInteger(capacity) || capacity < 1 || capacity > 200) {
    fields.capacity = 'Вместимость — целое число от 1 до 200';
  }

  const floor = input.floor;
  if (!Number.isInteger(floor) || floor < -3 || floor > 100) {
    fields.floor = 'Этаж — целое число от -3 до 100';
  }

  const pricePerHour = input.pricePerHour === undefined ? 0 : input.pricePerHour;
  if (!Number.isInteger(pricePerHour) || pricePerHour < 0 || pricePerHour > 1000000) {
    fields.pricePerHour = 'Стоимость — целое число от 0 до 1 000 000';
  }

  let equipment = [];
  if (input.equipment !== undefined) {
    if (
      !Array.isArray(input.equipment) ||
      input.equipment.some((item) => typeof item !== 'string')
    ) {
      fields.equipment = 'Оборудование должно быть списком строк';
    } else {
      equipment = [...new Set(input.equipment)];
      if (equipment.some((item) => !EQUIPMENT_OPTIONS.includes(item))) {
        fields.equipment = `Допустимые значения: ${EQUIPMENT_OPTIONS.join(', ')}`;
      }
    }
  }

  let isActive = true;
  if (input.isActive !== undefined) {
    if (typeof input.isActive !== 'boolean') {
      fields.isActive = 'Поле isActive должно быть логическим значением';
    } else {
      isActive = input.isActive;
    }
  }

  return {
    fields,
    value: { name, description, capacity, floor, pricePerHour, equipment, isActive },
  };
}

export function createRoomsRouter({ db, auth }) {
  const router = Router();
  const roomById = db.prepare('SELECT * FROM rooms WHERE id = ?');

  function loadRoomOrFail(rawId, { allowInactive = false } = {}) {
    const id = parseIdParam(rawId);
    if (!id) {
      throw new ApiError(404, 'ROOM_NOT_FOUND', 'Переговорная не найдена');
    }
    const room = roomById.get(id);
    if (!room || (!allowInactive && !room.is_active)) {
      throw new ApiError(404, 'ROOM_NOT_FOUND', 'Переговорная не найдена');
    }
    return room;
  }

  router.get('/', (req, res) => {
    const query = req.query;
    const fields = {};
    const { page, limit, fields: paginationFields } = parsePagination(
      query,
      PAGINATION.defaultRoomsLimit,
    );
    Object.assign(fields, paginationFields);

    const search = typeof query.search === 'string' ? query.search.trim() : '';
    if (search.length > 100) {
      fields.search = 'Поисковая строка не должна превышать 100 символов';
    }

    const minCapacity = parseIntegerQuery(query.minCapacity, {
      min: 1,
      max: 1000,
      fallback: 0,
    });
    if (minCapacity.error) {
      fields.minCapacity = 'Минимальная вместимость должна быть целым числом больше нуля';
    }

    let equipment = '';
    if (query.equipment !== undefined && query.equipment !== '') {
      if (typeof query.equipment !== 'string' || !EQUIPMENT_OPTIONS.includes(query.equipment)) {
        fields.equipment = `Допустимые значения: ${EQUIPMENT_OPTIONS.join(', ')}`;
      } else {
        equipment = query.equipment;
      }
    }

    const sortKey = typeof query.sort === 'string' && query.sort ? query.sort : 'name';
    if (!SORTS[sortKey]) {
      fields.sort = `Допустимые значения: ${Object.keys(SORTS).join(', ')}`;
    }

    const includeInactive = query.includeInactive === 'true' && req.user?.role === ROLES.ADMIN;
    assertNoErrors(fields);

    const where = [];
    const params = [];
    if (!includeInactive) {
      where.push('r.is_active = 1');
    }
    if (search) {
      where.push('(ci_contains(r.name, ?) = 1 OR ci_contains(r.description, ?) = 1)');
      params.push(search, search);
    }
    if (minCapacity.value > 0) {
      where.push('r.capacity >= ?');
      params.push(minCapacity.value);
    }
    if (equipment) {
      where.push('EXISTS (SELECT 1 FROM json_each(r.equipment) je WHERE je.value = ?)');
      params.push(equipment);
    }
    const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';

    const { total } = db
      .prepare(`SELECT COUNT(*) AS total FROM rooms r ${whereSql}`)
      .get(...params);
    const rows = db
      .prepare(`SELECT r.* FROM rooms r ${whereSql} ORDER BY ${SORTS[sortKey]} LIMIT ? OFFSET ?`)
      .all(...params, limit, (page - 1) * limit);

    sendData(res, rows.map(serializeRoom), {
      page,
      perPage: limit,
      total,
      totalPages: Math.ceil(total / limit),
      sort: sortKey,
    });
  });

  router.get('/meta/equipment', (req, res) => {
    sendData(res, EQUIPMENT_OPTIONS);
  });

  router.get('/:id', (req, res) => {
    const room = loadRoomOrFail(req.params.id, {
      allowInactive: req.user?.role === ROLES.ADMIN,
    });
    sendData(res, serializeRoom(room));
  });

  router.get('/:id/schedule', (req, res) => {
    const room = loadRoomOrFail(req.params.id, {
      allowInactive: req.user?.role === ROLES.ADMIN,
    });
    const date =
      typeof req.query.date === 'string' && req.query.date ? req.query.date : todayLocalDate();
    if (!isValidDate(date)) {
      throw new ApiError(400, 'VALIDATION_ERROR', 'Проверьте правильность заполнения полей', {
        date: 'Дата должна быть в формате ГГГГ-ММ-ДД',
      });
    }
    const rows = db
      .prepare(
        `SELECT id, user_id, title, starts_at, ends_at
         FROM bookings
         WHERE room_id = ? AND status = 'active' AND starts_at >= ? AND starts_at <= ?
         ORDER BY starts_at ASC`,
      )
      .all(room.id, `${date}T00:00`, `${date}T23:59`);

    sendData(
      res,
      rows.map((row) => ({
        id: row.id,
        title: row.title,
        startsAt: row.starts_at,
        endsAt: row.ends_at,
        mine: Boolean(req.user && req.user.id === row.user_id),
      })),
      { date, roomId: room.id, total: rows.length },
    );
  });

  router.post('/', auth.requireAdmin, (req, res) => {
    const { fields, value } = validateRoomPayload(req.body);
    assertNoErrors(fields);
    const timestamp = nowIso();
    const info = db
      .prepare(
        `INSERT INTO rooms (name, description, capacity, floor, price_per_hour, equipment, is_active, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        value.name,
        value.description,
        value.capacity,
        value.floor,
        value.pricePerHour,
        JSON.stringify(value.equipment),
        value.isActive ? 1 : 0,
        timestamp,
        timestamp,
      );
    sendCreated(res, serializeRoom(roomById.get(Number(info.lastInsertRowid))));
  });

  router.put('/:id', auth.requireAdmin, (req, res) => {
    const room = loadRoomOrFail(req.params.id, { allowInactive: true });
    const { fields, value } = validateRoomPayload(req.body);
    assertNoErrors(fields);
    db.prepare(
      `UPDATE rooms
       SET name = ?, description = ?, capacity = ?, floor = ?, price_per_hour = ?, equipment = ?, is_active = ?, updated_at = ?
       WHERE id = ?`,
    ).run(
      value.name,
      value.description,
      value.capacity,
      value.floor,
      value.pricePerHour,
      JSON.stringify(value.equipment),
      value.isActive ? 1 : 0,
      nowIso(),
      room.id,
    );
    sendData(res, serializeRoom(roomById.get(room.id)));
  });

  router.delete('/:id', auth.requireAdmin, (req, res) => {
    const room = loadRoomOrFail(req.params.id, { allowInactive: true });
    const { count } = db
      .prepare(
        `SELECT COUNT(*) AS count FROM bookings
         WHERE room_id = ? AND status = 'active' AND ends_at > ?`,
      )
      .get(room.id, nowLocalDateTime());
    if (count > 0) {
      throw new ApiError(
        409,
        'ROOM_IN_USE',
        'Нельзя удалить переговорную, на которую есть активные брони. Сначала отмените их или архивируйте комнату.',
      );
    }
    db.prepare('DELETE FROM rooms WHERE id = ?').run(room.id);
    sendNoContent(res);
  });

  return router;
}
