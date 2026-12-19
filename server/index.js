import 'dotenv/config';
import { loadConfig } from './config.js';
import { initializeDatabase, openDatabase } from './db.js';
import { createApp } from './app.js';

function main() {
  const config = loadConfig(process.env);
  const db = openDatabase(config.dbPath);
  const { adminId, seededRooms } = initializeDatabase(db, config);
  const app = createApp({ db, config });

  const server = app.listen(config.port, () => {
    console.log(`Roomly API запущен: http://localhost:${config.port}`);
    console.log(`База данных: ${config.dbPath}`);
    if (adminId) {
      console.log(`Администратор готов: ${config.adminEmail}`);
    }
    if (seededRooms > 0) {
      console.log(`Добавлено демо-переговорных: ${seededRooms}`);
    }
  });

  function shutdown() {
    server.close(() => {
      db.close();
      process.exit(0);
    });
  }

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main();
