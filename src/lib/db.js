import Database from 'better-sqlite3';
import path from 'path';
import pg from 'pg';

const { Pool } = pg;
const isPostgres = !!process.env.DATABASE_URL;

let sqliteDb = null;
let pgPool = null;

if (isPostgres) {
  pgPool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: {
      rejectUnauthorized: false // Required for Render Postgres
    }
  });
} else {
  const dbPath = path.join(process.cwd(), 'database.db');
  if (process.env.NODE_ENV === 'production') {
    sqliteDb = new Database(dbPath);
  } else {
    if (!global.db) {
      global.db = new Database(dbPath);
    }
    sqliteDb = global.db;
  }
}

// Helper to translate SQLite query parameters (?) to PostgreSQL ($1, $2, ...)
function translateSql(sql) {
  if (!isPostgres) return sql;
  let index = 1;
  return sql.replace(/\?/g, () => `$${index++}`);
}

// Database wrapper interface
const db = {
  run: async (sql, params = []) => {
    if (isPostgres) {
      const pgSql = translateSql(sql);
      const res = await pgPool.query(pgSql, params);
      return { lastInsertRowid: res.rows[0]?.id || null, changes: res.rowCount };
    } else {
      const stmt = sqliteDb.prepare(sql);
      const res = stmt.run(params);
      return { lastInsertRowid: res.lastInsertRowid, changes: res.changes };
    }
  },

  get: async (sql, params = []) => {
    if (isPostgres) {
      const pgSql = translateSql(sql);
      const res = await pgPool.query(pgSql, params);
      return res.rows[0] || null;
    } else {
      const stmt = sqliteDb.prepare(sql);
      return stmt.get(params) || null;
    }
  },

  all: async (sql, params = []) => {
    if (isPostgres) {
      const pgSql = translateSql(sql);
      const res = await pgPool.query(pgSql, params);
      return res.rows;
    } else {
      const stmt = sqliteDb.prepare(sql);
      return stmt.all(params);
    }
  },

  prepare: (sql) => {
    return {
      run: async (...params) => {
        const flatParams = params.length === 1 && Array.isArray(params[0]) ? params[0] : params;
        return await db.run(sql, flatParams);
      },
      get: async (...params) => {
        const flatParams = params.length === 1 && Array.isArray(params[0]) ? params[0] : params;
        return await db.get(sql, flatParams);
      },
      all: async (...params) => {
        const flatParams = params.length === 1 && Array.isArray(params[0]) ? params[0] : params;
        return await db.all(sql, flatParams);
      }
    };
  }
};

// Initialize schema asynchronously
(async () => {
  try {
    if (isPostgres) {
      // 1. Create tables in PostgreSQL
      await pgPool.query(`
        CREATE TABLE IF NOT EXISTS messages (
          id SERIAL PRIMARY KEY,
          sender VARCHAR(50) NOT NULL,
          recipient VARCHAR(50) NOT NULL,
          content TEXT NOT NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS anniversaries (
          id SERIAL PRIMARY KEY,
          title VARCHAR(255) NOT NULL,
          date VARCHAR(50) NOT NULL,
          icon VARCHAR(50) DEFAULT '💖',
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS reward_punishment (
          key VARCHAR(100) PRIMARY KEY,
          value TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS notification_queue (
          id SERIAL PRIMARY KEY,
          type VARCHAR(50) NOT NULL,
          recipient VARCHAR(255) NOT NULL,
          subject VARCHAR(255),
          body TEXT NOT NULL,
          status VARCHAR(50) DEFAULT 'PENDING',
          attempts INTEGER DEFAULT 0,
          error_message TEXT,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS rewards (
          id SERIAL PRIMARY KEY,
          content TEXT NOT NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS punishments (
          id SERIAL PRIMARY KEY,
          content TEXT NOT NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS anniversary_reminders_log (
          anniversary_id INTEGER,
          year INTEGER,
          PRIMARY KEY (anniversary_id, year)
        );
      `);

      // Seed config values if not present
      const insertConfig = async (key, val) => {
        await pgPool.query('INSERT INTO reward_punishment (key, value) VALUES ($1, $2) ON CONFLICT (key) DO NOTHING', [key, val]);
      };
      await insertConfig('heart_level', '0');
      await insertConfig('bomb_level', '0');
      await insertConfig('last_heart_clicker', '');
      await insertConfig('last_bomb_clicker', '');
      await insertConfig('heart_clicks_user1', '0');
      await insertConfig('heart_clicks_user2', '0');
      await insertConfig('bomb_clicks_user1', '0');
      await insertConfig('bomb_clicks_user2', '0');
      await insertConfig('last_anniversary_check', '');

      // Seed default anniversary
      const countAnniv = await pgPool.query('SELECT count(*) as count FROM anniversaries WHERE title = $1', ['Ngày chúng mình chính thức bên nhau']);
      if (parseInt(countAnniv.rows[0].count) === 0) {
        await pgPool.query('INSERT INTO anniversaries (title, date, icon) VALUES ($1, $2, $3)', ['Ngày chúng mình chính thức bên nhau', '2025-02-14', '🌹']);
      }

      // Seed default rewards
      const countRewards = await pgPool.query('SELECT count(*) as count FROM rewards');
      if (parseInt(countRewards.rows[0].count) === 0) {
        const insertReward = async (content) => {
          await pgPool.query('INSERT INTO rewards (content) VALUES ($1)', [content]);
        };
        await insertReward('Một cái ôm ấm áp 🫂');
        await insertReward('Một buổi hẹn hò ăn kem 🍦');
        await insertReward('Được massage vai 15 phút 💆');
        await insertReward('Một nụ hôn ngọt ngào lên má 💋');
        await insertReward('Đối phương tự tay làm một bữa tối lãng mạn 🍝');
      }

      // Seed default punishments
      const countPunishments = await pgPool.query('SELECT count(*) as count FROM punishments');
      if (parseInt(countPunishments.rows[0].count) === 0) {
        const insertPunishment = async (content) => {
          await pgPool.query('INSERT INTO punishments (content) VALUES ($1)', [content]);
        };
        await insertPunishment('Nấu cơm và rửa bát hôm nay 🍳');
        await insertPunishment('Mua trà sữa cho đối phương 🧋');
        await insertPunishment('Làm biểu cảm cute làm hòa 🥺');
        await insertPunishment('Đấm bóp chân tay cho đối phương 10 phút 💆‍♂️');
        await insertPunishment('Không được dỗi trong vòng 24 giờ tiếp theo 🤫');
      }
    } else {
      // 2. Initialize SQLite
      sqliteDb.exec(`
        CREATE TABLE IF NOT EXISTS messages (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          sender TEXT NOT NULL,
          recipient TEXT NOT NULL,
          content TEXT NOT NULL,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS anniversaries (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          title TEXT NOT NULL,
          date TEXT NOT NULL,
          icon TEXT DEFAULT '💖',
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS reward_punishment (
          key TEXT PRIMARY KEY,
          value TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS notification_queue (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          type TEXT NOT NULL,
          recipient TEXT NOT NULL,
          subject TEXT,
          body TEXT NOT NULL,
          status TEXT DEFAULT 'PENDING',
          attempts INTEGER DEFAULT 0,
          error_message TEXT,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS rewards (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          content TEXT NOT NULL,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS punishments (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          content TEXT NOT NULL,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS anniversary_reminders_log (
          anniversary_id INTEGER,
          year INTEGER,
          PRIMARY KEY (anniversary_id, year)
        );
      `);

      const insertConfig = sqliteDb.prepare('INSERT OR IGNORE INTO reward_punishment (key, value) VALUES (?, ?)');
      insertConfig.run('heart_level', '0');
      insertConfig.run('bomb_level', '0');
      insertConfig.run('last_heart_clicker', '');
      insertConfig.run('last_bomb_clicker', '');
      insertConfig.run('heart_clicks_user1', '0');
      insertConfig.run('heart_clicks_user2', '0');
      insertConfig.run('bomb_clicks_user1', '0');
      insertConfig.run('bomb_clicks_user2', '0');
      insertConfig.run('last_anniversary_check', '');

      const countAnniv = sqliteDb.prepare('SELECT count(*) as count FROM anniversaries WHERE title = ?').get('Ngày chúng mình chính thức bên nhau');
      if (countAnniv.count === 0) {
        sqliteDb.prepare('INSERT INTO anniversaries (title, date, icon) VALUES (?, ?, ?)').run('Ngày chúng mình chính thức bên nhau', '2025-02-14', '🌹');
      }

      const countRewards = sqliteDb.prepare('SELECT count(*) as count FROM rewards').get();
      if (countRewards.count === 0) {
        const insertReward = sqliteDb.prepare('INSERT INTO rewards (content) VALUES (?)');
        insertReward.run('Một cái ôm ấm áp 🫂');
        insertReward.run('Một buổi hẹn hò ăn kem 🍦');
        insertReward.run('Được massage vai 15 phút 💆');
        insertReward.run('Một nụ hôn ngọt ngào lên má 💋');
        insertReward.run('Đối phương tự tay làm một bữa tối lãng mạn 🍝');
      }

      const countPunishments = sqliteDb.prepare('SELECT count(*) as count FROM punishments').get();
      if (countPunishments.count === 0) {
        const insertPunishment = sqliteDb.prepare('INSERT INTO punishments (content) VALUES (?)');
        insertPunishment.run('Nấu cơm và rửa bát hôm nay 🍳');
        insertPunishment.run('Mua trà sữa cho đối phương 🧋');
        insertPunishment.run('Làm biểu cảm cute làm hòa 🥺');
        insertPunishment.run('Đấm bóp chân tay cho đối phương 10 phút 💆‍♂️');
        insertPunishment.run('Không được dỗi trong vòng 24 giờ tiếp theo 🤫');
      }
    }
  } catch (err) {
    console.error('Database initialization error:', err);
  }
})();

export default db;
