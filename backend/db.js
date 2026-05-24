const sqlite3 = require('sqlite3');
const { open } = require('sqlite');

async function initDb() {
  const db = await open({
    filename: process.env.DATABASE_PATH || './health.db',
    driver: sqlite3.Database
  });

  await db.exec(`
    CREATE TABLE IF NOT EXISTS websites (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      url TEXT NOT NULL,
      status TEXT DEFAULT 'unknown',
      last_checked DATETIME
    );

    CREATE TABLE IF NOT EXISTS uptime_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      website_id INTEGER,
      status TEXT NOT NULL,
      response_time INTEGER,
      cpu_usage REAL,
      memory_usage REAL,
      active_users INTEGER,
      version TEXT,
      checked_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(website_id) REFERENCES websites(id)
    );
  `);
  
  // Try to add new columns if they don't exist (migrations)
  const columnsToAdd = ['cpu_usage REAL', 'memory_usage REAL', 'active_users INTEGER', 'version TEXT'];
  for (const col of columnsToAdd) {
    try {
      await db.exec(`ALTER TABLE uptime_logs ADD COLUMN ${col}`);
    } catch (e) {
      // Column probably already exists
    }
  }

  return db;
}

module.exports = { initDb };
