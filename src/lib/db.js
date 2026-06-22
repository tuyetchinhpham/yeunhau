import Database from 'better-sqlite3';
import path from 'path';

const dbPath = path.join(process.cwd(), 'database.db');

let db;
if (process.env.NODE_ENV === 'production') {
  db = new Database(dbPath);
} else {
  if (!global.db) {
    global.db = new Database(dbPath);
  }
  db = global.db;
}

// Initialize tables
db.exec(`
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

// Insert default state for reward & punishment
const insertConfig = db.prepare('INSERT OR IGNORE INTO reward_punishment (key, value) VALUES (?, ?)');
insertConfig.run('heart_level', '0');
insertConfig.run('bomb_level', '0');
insertConfig.run('last_heart_clicker', '');
insertConfig.run('last_bomb_clicker', '');
insertConfig.run('heart_clicks_user1', '0');
insertConfig.run('heart_clicks_user2', '0');
insertConfig.run('bomb_clicks_user1', '0');
insertConfig.run('bomb_clicks_user2', '0');
insertConfig.run('last_anniversary_check', '');

// Seed a default anniversary with the specific title
const countAnniv = db.prepare('SELECT count(*) as count FROM anniversaries WHERE title = ?').get('Ngày chúng mình chính thức bên nhau');
if (countAnniv.count === 0) {
  const insertAnniv = db.prepare('INSERT INTO anniversaries (title, date, icon) VALUES (?, ?, ?)');
  insertAnniv.run('Ngày chúng mình chính thức bên nhau', '2025-02-14', '🌹');
}

// Seed default rewards if empty
const countRewards = db.prepare('SELECT count(*) as count FROM rewards').get();
if (countRewards.count === 0) {
  const insertReward = db.prepare('INSERT INTO rewards (content) VALUES (?)');
  insertReward.run('Một cái ôm ấm áp 🫂');
  insertReward.run('Một buổi hẹn hò ăn kem 🍦');
  insertReward.run('Được massage vai 15 phút 💆');
  insertReward.run('Một nụ hôn ngọt ngào lên má 💋');
  insertReward.run('Đối phương tự tay làm một bữa tối lãng mạn 🍝');
}

// Seed default punishments if empty
const countPunishments = db.prepare('SELECT count(*) as count FROM punishments').get();
if (countPunishments.count === 0) {
  const insertPunishment = db.prepare('INSERT INTO punishments (content) VALUES (?)');
  insertPunishment.run('Nấu cơm và rửa bát hôm nay 🍳');
  insertPunishment.run('Mua trà sữa cho đối phương 🧋');
  insertPunishment.run('Làm biểu cảm cute làm hòa 🥺');
  insertPunishment.run('Đấm bóp chân tay cho đối phương 10 phút 💆‍♂️');
  insertPunishment.run('Không được dỗi trong vòng 24 giờ tiếp theo 🤫');
}

export default db;
