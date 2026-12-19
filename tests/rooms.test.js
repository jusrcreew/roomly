import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  ADMIN,
  authToken,
  createBooking,
  createRoom,
  registerUser,
  request,
  startServer,
} from './helpers.js';

describe('Переговорные: CRUD, поиск, фильтры, пагинация, роли', () => {
  let ctx;
  let baseUrl;
  let adminToken;
  let userToken;

  before(async () => {
    ctx = await startServer();
    baseUrl = ctx.baseUrl;
    adminToken = await authToken(baseUrl, ADMIN.email, ADMIN.password);
    const user = await registerUser(baseUrl, { email: 'rooms-user@example.com' });
    userToken = user.body.data.token;

    const rooms = [
      {
        name: 'Север',
        capacity: 6,
        floor: 3,
        pricePerHour: 900,
        equipment: ['Проектор', 'Wi-Fi'],
        description: 'Светлая комната',
      },
      { name: 'Юг', capacity: 4, floor: 3, pricePerHour: 600, equipment: ['Телевизор', 'Wi-Fi'] },
      {
        name: 'Альфа',
        capacity: 12,
        floor: 4,
        pricePerHour: 1800,
        equipment: ['Проектор', 'Видеоконференция'],
      },
      {
        name: 'Бета',
        capacity: 8,
        floor: 4,
        pricePerHour: 1200,
        equipment: ['Проектор', 'Интерактивная доска'],
      },
      {
        name: 'Гамма',
        capacity: 10,
        floor: 2,
        pricePerHour: 1500,
        equipment: ['Видеоконференция', 'Телевизор'],
      },
      {
        name: 'Омега',
        capacity: 20,
        floor: 5,
        pricePerHour: 2500,
        equipment: ['Проектор', 'Микрофон'],
      },
      { name: 'Дельта', capacity: 2, floor: 2, pricePerHour: 400, equipment: [] },
    ];
    for (const room of rooms) {
      await createRoom(baseUrl, adminToken, room);
    }
  });

  after(async () => {
    await ctx.close();
  });

  it('FR-05: отдаёт список переговорных с пагинацией и метаданными', async () => {
    const first = await request(baseUrl, 'GET', '/api/rooms?page=1&limit=3');
    assert.equal(first.status, 200);
    assert.equal(first.body.data.length, 3);
    assert.deepEqual(
      {
        page: first.body.meta.page,
        perPage: first.body.meta.perPage,
        total: first.body.meta.total,
        totalPages: first.body.meta.totalPages,
      },
      { page: 1, perPage: 3, total: 7, totalPages: 3 },
    );

    const last = await request(baseUrl, 'GET', '/api/rooms?page=3&limit=3');
    assert.equal(last.body.data.length, 1);
    assert.equal(last.body.meta.page, 3);

    const defaultPage = await request(baseUrl, 'GET', '/api/rooms');
    assert.equal(defaultPage.body.meta.perPage, 6);
    assert.equal(defaultPage.body.meta.totalPages, 2);
  });

  it('FR-08: ищет без учёта регистра (включая кириллицу) и фильтрует по вместимости', async () => {
    const byName = await request(baseUrl, 'GET', '/api/rooms?search=сев');
    assert.equal(byName.status, 200);
    assert.deepEqual(
      byName.body.data.map((r) => r.name),
      ['Север'],
    );

    const byDescription = await request(
      baseUrl,
      'GET',
      `/api/rooms?search=${encodeURIComponent('светлая')}`,
    );
    assert.deepEqual(
      byDescription.body.data.map((r) => r.name),
      ['Север'],
    );

    const byCapacity = await request(baseUrl, 'GET', '/api/rooms?minCapacity=10&sort=capacity');
    assert.deepEqual(
      byCapacity.body.data.map((r) => r.name),
      ['Гамма', 'Альфа', 'Омега'],
    );

    const combined = await request(
      baseUrl,
      'GET',
      `/api/rooms?minCapacity=8&equipment=${encodeURIComponent('Проектор')}&sort=price_desc`,
    );
    assert.deepEqual(
      combined.body.data.map((r) => r.name),
      ['Омега', 'Альфа', 'Бета'],
    );
  });

  it('FR-08, FR-15: отклоняет некорректные параметры фильтрации и пагинации', async () => {
    const badSort = await request(baseUrl, 'GET', '/api/rooms?sort=unknown');
    assert.equal(badSort.status, 400);
    assert.ok(badSort.body.error.fields.sort);

    const badEquipment = await request(baseUrl, 'GET', '/api/rooms?equipment=Бассейн');
    assert.equal(badEquipment.status, 400);
    assert.ok(badEquipment.body.error.fields.equipment);

    const badPage = await request(baseUrl, 'GET', '/api/rooms?page=0&limit=999');
    assert.equal(badPage.status, 400);
    assert.ok(badPage.body.error.fields.page);
    assert.ok(badPage.body.error.fields.limit);
  });

  it('FR-05: возвращает переговорную по id и 404 для несуществующей', async () => {
    const list = await request(baseUrl, 'GET', '/api/rooms?search=Омега');
    const room = list.body.data[0];
    const detail = await request(baseUrl, 'GET', `/api/rooms/${room.id}`);
    assert.equal(detail.status, 200);
    assert.equal(detail.body.data.name, 'Омега');
    assert.deepEqual(detail.body.data.equipment, ['Проектор', 'Микрофон']);

    const missing = await request(baseUrl, 'GET', '/api/rooms/99999');
    assert.equal(missing.status, 404);
    assert.equal(missing.body.error.code, 'ROOM_NOT_FOUND');

    const malformed = await request(baseUrl, 'GET', '/api/rooms/abc');
    assert.equal(malformed.status, 404);
  });

  it('FR-03, FR-11: управлять переговорными может только администратор', async () => {
    const payload = {
      name: 'Новая',
      description: '',
      capacity: 5,
      floor: 1,
      pricePerHour: 100,
      equipment: [],
    };

    const anon = await request(baseUrl, 'POST', '/api/rooms', { body: payload });
    assert.equal(anon.status, 401);

    const forbidden = await request(baseUrl, 'POST', '/api/rooms', {
      token: userToken,
      body: payload,
    });
    assert.equal(forbidden.status, 403);
    assert.equal(forbidden.body.error.code, 'FORBIDDEN');

    const created = await request(baseUrl, 'POST', '/api/rooms', {
      token: adminToken,
      body: payload,
    });
    assert.equal(created.status, 201);
    assert.equal(created.body.data.name, 'Новая');
    assert.equal(created.body.data.isActive, true);

    const id = created.body.data.id;
    const userUpdate = await request(baseUrl, 'PUT', `/api/rooms/${id}`, {
      token: userToken,
      body: payload,
    });
    assert.equal(userUpdate.status, 403);

    const updated = await request(baseUrl, 'PUT', `/api/rooms/${id}`, {
      token: adminToken,
      body: { ...payload, name: 'Новая-2', capacity: 9, isActive: false },
    });
    assert.equal(updated.status, 200);
    assert.equal(updated.body.data.name, 'Новая-2');
    assert.equal(updated.body.data.capacity, 9);
    assert.equal(updated.body.data.isActive, false);

    const hiddenList = await request(baseUrl, 'GET', '/api/rooms?limit=50');
    assert.ok(!hiddenList.body.data.some((r) => r.id === id));

    const adminList = await request(baseUrl, 'GET', '/api/rooms?limit=50&includeInactive=true', {
      token: adminToken,
    });
    assert.ok(adminList.body.data.some((r) => r.id === id));

    const publicDetail = await request(baseUrl, 'GET', `/api/rooms/${id}`);
    assert.equal(publicDetail.status, 404);

    const adminDelete = await request(baseUrl, 'DELETE', `/api/rooms/${id}`, { token: adminToken });
    assert.equal(adminDelete.status, 204);

    const afterDelete = await request(baseUrl, 'GET', `/api/rooms/${id}`, { token: adminToken });
    assert.equal(afterDelete.status, 404);
  });

  it('FR-15: валидирует данные переговорной на сервере', async () => {
    const res = await request(baseUrl, 'POST', '/api/rooms', {
      token: adminToken,
      body: {
        name: 'X',
        capacity: 0,
        floor: 'abc',
        pricePerHour: -5,
        equipment: ['Бассейн'],
        isActive: 'yes',
      },
    });
    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, 'VALIDATION_ERROR');
    assert.deepEqual(
      Object.keys(res.body.error.fields).sort(),
      ['capacity', 'equipment', 'floor', 'isActive', 'name', 'pricePerHour'].sort(),
    );
  });

  it('FR-09, FR-11: запрещает удалять переговорную с активными бронями', async () => {
    const room = await createRoom(baseUrl, adminToken, { name: 'Занятая', capacity: 4 });
    const booking = await createBooking(baseUrl, userToken, { roomId: room.id });
    assert.equal(booking.status, 201);

    const res = await request(baseUrl, 'DELETE', `/api/rooms/${room.id}`, { token: adminToken });
    assert.equal(res.status, 409);
    assert.equal(res.body.error.code, 'ROOM_IN_USE');

    const cancel = await request(baseUrl, 'DELETE', `/api/bookings/${booking.body.data.id}`, {
      token: userToken,
    });
    assert.equal(cancel.status, 200);

    const retry = await request(baseUrl, 'DELETE', `/api/rooms/${room.id}`, { token: adminToken });
    assert.equal(retry.status, 204);
  });

  it('FR-09: расписание комнаты показывает активные брони на выбранную дату', async () => {
    const room = await createRoom(baseUrl, adminToken, { name: 'Расписание', capacity: 4 });
    const first = await createBooking(baseUrl, userToken, {
      roomId: room.id,
      title: 'Утренняя встреча',
      startsAt: '2099-06-15T09:00',
      endsAt: '2099-06-15T10:00',
    });
    const second = await createBooking(baseUrl, userToken, {
      roomId: room.id,
      title: 'Дневная встреча',
      startsAt: '2099-06-15T14:00',
      endsAt: '2099-06-15T15:00',
    });
    const otherDay = await createBooking(baseUrl, userToken, {
      roomId: room.id,
      title: 'Другой день',
      startsAt: '2099-06-16T14:00',
      endsAt: '2099-06-16T15:00',
    });
    assert.equal(first.status, 201);
    assert.equal(second.status, 201);
    assert.equal(otherDay.status, 201);
    await request(baseUrl, 'DELETE', `/api/bookings/${second.body.data.id}`, { token: userToken });

    const schedule = await request(
      baseUrl,
      'GET',
      `/api/rooms/${room.id}/schedule?date=2099-06-15`,
      { token: userToken },
    );
    assert.equal(schedule.status, 200);
    assert.equal(schedule.body.data.length, 1);
    assert.equal(schedule.body.data[0].title, 'Утренняя встреча');
    assert.equal(schedule.body.data[0].mine, true);
    assert.equal(schedule.body.meta.date, '2099-06-15');

    const anonymous = await request(
      baseUrl,
      'GET',
      `/api/rooms/${room.id}/schedule?date=2099-06-15`,
    );
    assert.equal(anonymous.body.data[0].mine, false);

    const badDate = await request(baseUrl, 'GET', `/api/rooms/${room.id}/schedule?date=15-06-2099`);
    assert.equal(badDate.status, 400);
    assert.ok(badDate.body.error.fields.date);
  });
});
