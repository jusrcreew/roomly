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

describe('Бронирования: CRUD, конфликты, права, фильтры', () => {
  let ctx;
  let baseUrl;
  let adminToken;
  let aliceToken;
  let bobToken;
  let alice;
  let bob;
  let roomA;
  let roomB;

  before(async () => {
    ctx = await startServer();
    baseUrl = ctx.baseUrl;
    adminToken = await authToken(baseUrl, ADMIN.email, ADMIN.password);

    const aliceReg = await registerUser(baseUrl, { name: 'Алиса', email: 'alice@example.com' });
    aliceToken = aliceReg.body.data.token;
    alice = aliceReg.body.data.user;

    const bobReg = await registerUser(baseUrl, { name: 'Боб', email: 'bob@example.com' });
    bobToken = bobReg.body.data.token;
    bob = bobReg.body.data.user;

    roomA = await createRoom(baseUrl, adminToken, { name: 'Комната A', capacity: 6 });
    roomB = await createRoom(baseUrl, adminToken, { name: 'Комната B', capacity: 8 });
  });

  after(async () => {
    await ctx.close();
  });

  it('FR-06: создаёт бронь и возвращает её с данными комнаты и пользователя', async () => {
    const created = await createBooking(baseUrl, aliceToken, {
      roomId: roomA.id,
      title: 'Планёрка команды',
      comment: 'Обсудить спринт',
      startsAt: '2099-06-15T10:00',
      endsAt: '2099-06-15T11:00',
    });
    assert.equal(created.status, 201);
    const booking = created.body.data;
    assert.equal(booking.status, 'active');
    assert.equal(booking.title, 'Планёрка команды');
    assert.equal(booking.comment, 'Обсудить спринт');
    assert.equal(booking.room.id, roomA.id);
    assert.equal(booking.room.name, 'Комната A');
    assert.equal(booking.user.id, alice.id);
    assert.equal(booking.user.email, 'alice@example.com');

    const mine = await request(baseUrl, 'GET', '/api/bookings', { token: aliceToken });
    assert.equal(mine.status, 200);
    assert.ok(mine.body.data.some((b) => b.id === booking.id));
    assert.equal(mine.body.meta.scope, 'mine');
    assert.ok(mine.body.data.every((b) => b.user.id === alice.id));

    const detail = await request(baseUrl, 'GET', `/api/bookings/${booking.id}`, {
      token: aliceToken,
    });
    assert.equal(detail.status, 200);
    assert.equal(detail.body.data.id, booking.id);
  });

  it('FR-06: требует авторизацию для создания брони', async () => {
    const res = await createBooking(baseUrl, undefined, { roomId: roomA.id });
    assert.equal(res.status, 401);
    assert.equal(res.body.error.code, 'UNAUTHORIZED');
  });

  it('FR-15: валидирует поля брони (время, рабочее окно, тема)', async () => {
    const cases = [
      { startsAt: '2099-06-15T12:00', endsAt: '2099-06-15T11:00', field: 'endsAt' },
      {
        startsAt: '2099-06-15T08:30',
        endsAt: '2099-06-15T09:00',
        field: 'startsAt',
        override: true,
      },
      { startsAt: '2099-06-15T07:00', endsAt: '2099-06-15T08:30', field: 'startsAt' },
      { startsAt: '2099-06-15T21:30', endsAt: '2099-06-15T22:30', field: 'endsAt' },
      { startsAt: '2099-06-15T22:00', endsAt: '2099-06-16T01:00', field: 'endsAt' },
      { startsAt: '2020-01-01T10:00', endsAt: '2020-01-01T11:00', field: 'startsAt' },
      { startsAt: '2099-06-15T10:00', endsAt: '2099-06-15T10:10', field: 'endsAt' },
      { startsAt: '2099-06-15 10:00', endsAt: '2099-06-15T11:00', field: 'startsAt' },
    ];
    for (const item of cases) {
      if (item.override) continue;
      const res = await createBooking(baseUrl, aliceToken, {
        roomId: roomB.id,
        startsAt: item.startsAt,
        endsAt: item.endsAt,
      });
      assert.equal(
        res.status,
        400,
        `Ожидалась ошибка валидации для ${item.startsAt}–${item.endsAt}`,
      );
      assert.equal(res.body.error.code, 'VALIDATION_ERROR');
      assert.ok(res.body.error.fields[item.field], `Ожидалась ошибка поля ${item.field}`);
    }

    const shortTitle = await createBooking(baseUrl, aliceToken, {
      roomId: roomB.id,
      title: 'A',
      startsAt: '2099-06-15T10:00',
      endsAt: '2099-06-15T11:00',
    });
    assert.equal(shortTitle.status, 400);
    assert.ok(shortTitle.body.error.fields.title);

    const missingRoom = await createBooking(baseUrl, aliceToken, { roomId: 99999 });
    assert.equal(missingRoom.status, 404);
    assert.equal(missingRoom.body.error.code, 'ROOM_NOT_FOUND');

    const wrongRoomType = await createBooking(baseUrl, aliceToken, { roomId: 'abc' });
    assert.equal(wrongRoomType.status, 400);
    assert.ok(wrongRoomType.body.error.fields.roomId);
  });

  it('FR-09: запрещает пересечение активных броней в одной комнате', async () => {
    const first = await createBooking(baseUrl, aliceToken, {
      roomId: roomA.id,
      title: 'Первая',
      startsAt: '2099-06-20T10:00',
      endsAt: '2099-06-20T12:00',
    });
    assert.equal(first.status, 201);

    const exact = await createBooking(baseUrl, bobToken, {
      roomId: roomA.id,
      title: 'Точное совпадение',
      startsAt: '2099-06-20T10:00',
      endsAt: '2099-06-20T12:00',
    });
    assert.equal(exact.status, 409);
    assert.equal(exact.body.error.code, 'BOOKING_OVERLAP');

    const partial = await createBooking(baseUrl, bobToken, {
      roomId: roomA.id,
      title: 'Частичное пересечение',
      startsAt: '2099-06-20T11:30',
      endsAt: '2099-06-20T13:00',
    });
    assert.equal(partial.status, 409);

    const inside = await createBooking(baseUrl, bobToken, {
      roomId: roomA.id,
      title: 'Внутри интервала',
      startsAt: '2099-06-20T10:30',
      endsAt: '2099-06-20T11:00',
    });
    assert.equal(inside.status, 409);

    const before = await createBooking(baseUrl, bobToken, {
      roomId: roomA.id,
      title: 'Встык до',
      startsAt: '2099-06-20T09:00',
      endsAt: '2099-06-20T10:00',
    });
    assert.equal(before.status, 201);

    const after = await createBooking(baseUrl, bobToken, {
      roomId: roomA.id,
      title: 'Встык после',
      startsAt: '2099-06-20T12:00',
      endsAt: '2099-06-20T13:00',
    });
    assert.equal(after.status, 201);

    const otherRoom = await createBooking(baseUrl, bobToken, {
      roomId: roomB.id,
      title: 'Другая комната',
      startsAt: '2099-06-20T10:00',
      endsAt: '2099-06-20T12:00',
    });
    assert.equal(otherRoom.status, 201);
  });

  it('FR-07, FR-12: пользователь не может читать, менять и отменять чужую бронь', async () => {
    const created = await createBooking(baseUrl, aliceToken, {
      roomId: roomA.id,
      title: 'Личная бронь Алисы',
      startsAt: '2099-06-21T10:00',
      endsAt: '2099-06-21T11:00',
    });
    assert.equal(created.status, 201);
    const id = created.body.data.id;

    const bobList = await request(baseUrl, 'GET', '/api/bookings', { token: bobToken });
    assert.ok(!bobList.body.data.some((b) => b.id === id));

    const read = await request(baseUrl, 'GET', `/api/bookings/${id}`, { token: bobToken });
    assert.equal(read.status, 403);
    assert.equal(read.body.error.code, 'FORBIDDEN');

    const update = await request(baseUrl, 'PUT', `/api/bookings/${id}`, {
      token: bobToken,
      body: { title: 'Захват', startsAt: '2099-06-21T10:00', endsAt: '2099-06-21T11:00' },
    });
    assert.equal(update.status, 403);

    const remove = await request(baseUrl, 'DELETE', `/api/bookings/${id}`, { token: bobToken });
    assert.equal(remove.status, 403);

    const stillActive = await request(baseUrl, 'GET', `/api/bookings/${id}`, { token: aliceToken });
    assert.equal(stillActive.body.data.status, 'active');
    assert.equal(stillActive.body.data.title, 'Личная бронь Алисы');
  });

  it('FR-07: пользователь редактирует свою бронь, конфликт при переносе отклоняется', async () => {
    const first = await createBooking(baseUrl, aliceToken, {
      roomId: roomA.id,
      title: 'Редактируемая',
      startsAt: '2099-06-22T10:00',
      endsAt: '2099-06-22T11:00',
    });
    const blocker = await createBooking(baseUrl, bobToken, {
      roomId: roomA.id,
      title: 'Занято Бобом',
      startsAt: '2099-06-22T13:00',
      endsAt: '2099-06-22T14:00',
    });
    assert.equal(first.status, 201);
    assert.equal(blocker.status, 201);

    const updated = await request(baseUrl, 'PUT', `/api/bookings/${first.body.data.id}`, {
      token: aliceToken,
      body: {
        title: 'Обновлённая встреча',
        comment: 'Новый комментарий',
        startsAt: '2099-06-22T11:00',
        endsAt: '2099-06-22T12:30',
      },
    });
    assert.equal(updated.status, 200);
    assert.equal(updated.body.data.title, 'Обновлённая встреча');
    assert.equal(updated.body.data.comment, 'Новый комментарий');
    assert.equal(updated.body.data.startsAt, '2099-06-22T11:00');
    assert.equal(updated.body.data.endsAt, '2099-06-22T12:30');

    const conflict = await request(baseUrl, 'PUT', `/api/bookings/${first.body.data.id}`, {
      token: aliceToken,
      body: {
        title: 'Конфликтная',
        startsAt: '2099-06-22T13:30',
        endsAt: '2099-06-22T14:30',
      },
    });
    assert.equal(conflict.status, 409);
    assert.equal(conflict.body.error.code, 'BOOKING_OVERLAP');

    const ownSlot = await request(baseUrl, 'PUT', `/api/bookings/${first.body.data.id}`, {
      token: aliceToken,
      body: {
        title: 'Сдвиг внутри себя',
        startsAt: '2099-06-22T11:30',
        endsAt: '2099-06-22T12:45',
      },
    });
    assert.equal(ownSlot.status, 200);

    const statusChange = await request(baseUrl, 'PUT', `/api/bookings/${first.body.data.id}`, {
      token: aliceToken,
      body: {
        title: 'Попытка смены статуса',
        startsAt: '2099-06-22T11:30',
        endsAt: '2099-06-22T12:45',
        status: 'cancelled',
      },
    });
    assert.equal(statusChange.status, 400);
    assert.ok(statusChange.body.error.fields.status);
  });

  it('FR-07: отмена брони освобождает слот и блокирует дальнейшее редактирование', async () => {
    const created = await createBooking(baseUrl, aliceToken, {
      roomId: roomB.id,
      title: 'Отменяемая',
      startsAt: '2099-06-23T10:00',
      endsAt: '2099-06-23T11:00',
    });
    const id = created.body.data.id;

    const cancelled = await request(baseUrl, 'DELETE', `/api/bookings/${id}`, {
      token: aliceToken,
    });
    assert.equal(cancelled.status, 200);
    assert.equal(cancelled.body.data.status, 'cancelled');

    const repeated = await request(baseUrl, 'DELETE', `/api/bookings/${id}`, { token: aliceToken });
    assert.equal(repeated.status, 200);
    assert.equal(repeated.body.data.status, 'cancelled');

    const rebook = await createBooking(baseUrl, bobToken, {
      roomId: roomB.id,
      title: 'Новая бронь на освободившееся время',
      startsAt: '2099-06-23T10:00',
      endsAt: '2099-06-23T11:00',
    });
    assert.equal(rebook.status, 201);

    const editCancelled = await request(baseUrl, 'PUT', `/api/bookings/${id}`, {
      token: aliceToken,
      body: { title: 'Вернуть', startsAt: '2099-06-23T10:00', endsAt: '2099-06-23T11:00' },
    });
    assert.equal(editCancelled.status, 409);
    assert.equal(editCancelled.body.error.code, 'BOOKING_CANCELLED');
  });

  it('FR-08: фильтрует мои брони по статусу, дате и комнате, поддерживает пагинацию', async () => {
    const date = '2099-07-01';
    for (let i = 0; i < 5; i += 1) {
      const res = await createBooking(baseUrl, aliceToken, {
        roomId: i % 2 === 0 ? roomA.id : roomB.id,
        title: `Встреча ${i + 1}`,
        startsAt: `${date}T${String(9 + i).padStart(2, '0')}:00`,
        endsAt: `${date}T${String(9 + i).padStart(2, '0')}:45`,
      });
      assert.equal(res.status, 201);
    }

    const byDate = await request(baseUrl, 'GET', `/api/bookings?date=${date}&sort=date_asc`, {
      token: aliceToken,
    });
    assert.equal(byDate.status, 200);
    assert.equal(byDate.body.meta.total, 5);
    assert.deepEqual(
      byDate.body.data.map((b) => b.title),
      ['Встреча 1', 'Встреча 2', 'Встреча 3', 'Встреча 4', 'Встреча 5'],
    );

    const cancelledOne = byDate.body.data[0].id;
    await request(baseUrl, 'DELETE', `/api/bookings/${cancelledOne}`, { token: aliceToken });

    const activeOnly = await request(baseUrl, 'GET', `/api/bookings?date=${date}&status=active`, {
      token: aliceToken,
    });
    assert.equal(activeOnly.body.meta.total, 4);
    assert.ok(activeOnly.body.data.every((b) => b.status === 'active'));

    const cancelledOnly = await request(
      baseUrl,
      'GET',
      `/api/bookings?date=${date}&status=cancelled`,
      { token: aliceToken },
    );
    assert.equal(cancelledOnly.body.meta.total, 1);
    assert.equal(cancelledOnly.body.data[0].status, 'cancelled');

    const byRoom = await request(baseUrl, 'GET', `/api/bookings?date=${date}&roomId=${roomB.id}`, {
      token: aliceToken,
    });
    assert.ok(byRoom.body.data.length > 0);
    assert.ok(byRoom.body.data.every((b) => b.roomId === roomB.id));

    const page = await request(
      baseUrl,
      'GET',
      `/api/bookings?date=${date}&sort=date_asc&page=2&limit=2`,
      { token: aliceToken },
    );
    assert.equal(page.body.data.length, 2);
    assert.equal(page.body.meta.total, 5);
    assert.equal(page.body.meta.totalPages, 3);
    assert.equal(page.body.meta.page, 2);
    assert.deepEqual(
      page.body.data.map((b) => b.title),
      ['Встреча 3', 'Встреча 4'],
    );

    const invalid = await request(baseUrl, 'GET', '/api/bookings?status=deleted&date=bad&page=0', {
      token: aliceToken,
    });
    assert.equal(invalid.status, 400);
    assert.ok(invalid.body.error.fields.status);
    assert.ok(invalid.body.error.fields.date);
    assert.ok(invalid.body.error.fields.page);
  });

  it('FR-11, FR-12: администратор видит все брони, фильтрует по пользователю и управляет статусом', async () => {
    const all = await request(baseUrl, 'GET', '/api/bookings?limit=50', { token: adminToken });
    assert.equal(all.status, 200);
    assert.equal(all.body.meta.scope, 'all');
    const userIds = new Set(all.body.data.map((b) => b.user.id));
    assert.ok(userIds.has(alice.id));
    assert.ok(userIds.has(bob.id));

    const onlyBob = await request(baseUrl, 'GET', `/api/bookings?limit=50&userId=${bob.id}`, {
      token: adminToken,
    });
    assert.ok(onlyBob.body.data.length > 0);
    assert.ok(onlyBob.body.data.every((b) => b.user.id === bob.id));

    const bobBooking = onlyBob.body.data.find((b) => b.status === 'active');
    const adminCancel = await request(baseUrl, 'DELETE', `/api/bookings/${bobBooking.id}`, {
      token: adminToken,
    });
    assert.equal(adminCancel.status, 200);
    assert.equal(adminCancel.body.data.status, 'cancelled');

    const restore = await request(baseUrl, 'PUT', `/api/bookings/${bobBooking.id}`, {
      token: adminToken,
      body: {
        title: bobBooking.title,
        comment: bobBooking.comment,
        startsAt: bobBooking.startsAt,
        endsAt: bobBooking.endsAt,
        status: 'active',
      },
    });
    assert.equal(restore.status, 200);
    assert.equal(restore.body.data.status, 'active');

    const statsForbidden = await request(baseUrl, 'GET', '/api/admin/stats', { token: aliceToken });
    assert.equal(statsForbidden.status, 403);

    const stats = await request(baseUrl, 'GET', '/api/admin/stats', { token: adminToken });
    assert.equal(stats.status, 200);
    assert.ok(stats.body.data.users.total >= 3);
    assert.ok(stats.body.data.rooms.total >= 2);
    assert.ok(stats.body.data.bookings.total >= 1);
    assert.ok(Array.isArray(stats.body.data.popularRooms));
    assert.ok(stats.body.data.popularRooms.length > 0);
    assert.ok(typeof stats.body.data.popularRooms[0].bookingsCount === 'number');
  });
});
