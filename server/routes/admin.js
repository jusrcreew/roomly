import { Router } from 'express';
import { sendData } from '../http.js';
import { nowLocalDateTime } from '../time.js';

export function createAdminRouter({ db, auth }) {
  const router = Router();

  router.get('/stats', auth.requireAdmin, (req, res) => {
    const now = nowLocalDateTime();
    const today = now.slice(0, 10);

    const summary = db
      .prepare(
        `SELECT
           (SELECT COUNT(*) FROM users) AS users_total,
           (SELECT COUNT(*) FROM users WHERE role = 'admin') AS admins_total,
           (SELECT COUNT(*) FROM rooms) AS rooms_total,
           (SELECT COUNT(*) FROM rooms WHERE is_active = 1) AS rooms_active,
           (SELECT COUNT(*) FROM bookings) AS bookings_total,
           (SELECT COUNT(*) FROM bookings WHERE status = 'active') AS bookings_active,
           (SELECT COUNT(*) FROM bookings WHERE status = 'cancelled') AS bookings_cancelled,
           (SELECT COUNT(*) FROM bookings WHERE status = 'active' AND starts_at >= ?) AS bookings_upcoming,
           (SELECT COUNT(*) FROM bookings WHERE status = 'active' AND starts_at >= ? AND starts_at <= ?) AS bookings_today`,
      )
      .get(now, `${today}T00:00`, `${today}T23:59`);

    const popularRooms = db
      .prepare(
        `SELECT r.id, r.name, COUNT(b.id) AS bookings_count
         FROM rooms r
         LEFT JOIN bookings b ON b.room_id = r.id AND b.status = 'active'
         GROUP BY r.id
         ORDER BY bookings_count DESC, r.name COLLATE NOCASE ASC
         LIMIT 5`,
      )
      .all()
      .map((row) => ({ id: row.id, name: row.name, bookingsCount: row.bookings_count }));

    sendData(res, {
      users: { total: summary.users_total, admins: summary.admins_total },
      rooms: { total: summary.rooms_total, active: summary.rooms_active },
      bookings: {
        total: summary.bookings_total,
        active: summary.bookings_active,
        cancelled: summary.bookings_cancelled,
        upcoming: summary.bookings_upcoming,
        today: summary.bookings_today,
      },
      popularRooms,
    });
  });

  return router;
}
