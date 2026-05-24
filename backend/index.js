const express = require('express');
const cors = require('cors');
const { initDb } = require('./db');
const { startChecker } = require('./checker');
const path = require('path');

const app = express();
app.use(cors());
app.use(express.json());

// Serve frontend static files
app.use(express.static(path.join(__dirname, '../frontend/dist')));

let db;

app.get('/api/websites', async (req, res) => {
  try {
    const websites = await db.all('SELECT * FROM websites');
    res.json(websites);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/websites', async (req, res) => {
  const { name, url } = req.body;
  if (!name || !url) {
    return res.status(400).json({ error: 'Name and URL are required' });
  }
  
  try {
    const result = await db.run('INSERT INTO websites (name, url) VALUES (?, ?)', [name, url]);
    res.json({ id: result.lastID, name, url, status: 'unknown' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/websites/:id/logs', async (req, res) => {
  const { id } = req.params;
  try {
    const logs = await db.all('SELECT * FROM uptime_logs WHERE website_id = ? ORDER BY checked_at DESC LIMIT 50', [id]);
    res.json(logs);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/websites/:id', async (req, res) => {
  const { id } = req.params;
  try {
    // Delete logs first to maintain integrity
    await db.run('DELETE FROM uptime_logs WHERE website_id = ?', [id]);
    await db.run('DELETE FROM websites WHERE id = ?', [id]);
    res.json({ success: true, id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/websites/:id', async (req, res) => {
  const { id } = req.params;
  const { name, url } = req.body;
  if (!name || !url) return res.status(400).json({ error: 'Name and URL are required' });
  
  try {
    await db.run('UPDATE websites SET name = ?, url = ? WHERE id = ?', [name, url, id]);
    res.json({ success: true, id, name, url });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Mock telemetry endpoint to demonstrate advanced metrics
app.get('/api/mock-telemetry', (req, res) => {
  // Simulate some dynamic usage numbers
  const cpu = Math.floor(Math.random() * 40) + 15; // 15% - 55%
  const mem = Math.floor(Math.random() * 2048) + 1024; // 1024MB - 3072MB
  const users = Math.floor(Math.random() * 500) + 200; // 200 - 700
  
  res.json({
    status: 'ok',
    cpu_usage: cpu,
    memory_usage: mem,
    active_users: users,
    version: '1.4.2'
  });
});

// Catch-all to serve frontend index.html
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '../frontend/dist/index.html'));
});

async function start() {
  try {
    db = await initDb();
    
    const PORT = process.env.PORT || 3001;
    
    // Add some default websites for demo purposes if empty
    const count = await db.get('SELECT COUNT(*) as c FROM websites');
    if (count.c === 0) {
      console.log('Seeding initial data...');
      await db.run("INSERT INTO websites (name, url) VALUES ('Google', 'https://google.com')");
      await db.run(`INSERT INTO websites (name, url) VALUES ('Telemetry Demo', 'http://127.0.0.1:${PORT}/api/mock-telemetry')`);
      await db.run("INSERT INTO websites (name, url) VALUES ('Example', 'https://example.com')");
      await db.run("INSERT INTO websites (name, url) VALUES ('Invalid Site', 'https://this-site-does-not-exist.test')");
    } else {
      // Ensure the Telemetry Demo is always there for the user to see the new feature
      const demoExists = await db.get(`SELECT COUNT(*) as c FROM websites WHERE url='http://127.0.0.1:${PORT}/api/mock-telemetry'`);
      if (demoExists.c === 0) {
         await db.run(`INSERT INTO websites (name, url) VALUES ('Telemetry Demo API', 'http://127.0.0.1:${PORT}/api/mock-telemetry')`);
      }
    }

    await startChecker(db);
    
    app.listen(PORT, () => {
      console.log(`Backend API running on http://localhost:${PORT}`);
    });
  } catch (error) {
    console.error('Failed to start server:', error);
  }
}

start();
