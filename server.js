const express = require('express');
const cors = require('cors');
const myaql = require('mysql2/promise'); // Changed to use promises directly
const jsonwebtoken = require('jsonwebtoken');

const app = express();
app.use(cors());
app.use(express.json());

const dbConfig = {
  host: 'localhost',
  user: 'root',
  password: '', // Leave empty if your local XAMPP/WAMP MySQL has no password
  database: 'login',
};

let db; // This will hold our active database connection pool

async function initializeDatabase() {
  try {
    // 1. Connect to MySQL server without a database first
    const initConnection = await mysql.createConnection({
      host: dbConfig.host,
      user: dbConfig.user,
      password: dbConfig.password,
    });

    // 2. Create the database if it doesn't exist
    await initConnection.query(`CREATE DATABASE IF NOT EXISTS \`${dbConfig.database}\`;`);
    await initConnection.end(); // Close temporary connection

    // 3. Create a reusable connection pool bound to our database
    db = mysql.createPool({
      host: dbConfig.host,
      user: dbConfig.user,
      password: dbConfig.password,
      database: dbConfig.database,
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0,
    });

    // 4. Create the table structure if missing
    const createTableSql = `
      CREATE TABLE IF NOT EXISTS users (
        id INT AUTO_INCREMENT PRIMARY KEY,
        full_name VARCHAR(255) NOT NULL,
        location VARCHAR(255) NOT NULL,
        email VARCHAR(255) NOT NULL UNIQUE,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `;
    await db.query(createTableSql);
    console.log('MySQL database and users table are ready.');

  } catch (err) {
    console.error('Database initialization failed:', err.message);
    process.exit(1); // Stop the server if the database fails
  }
}

// Root Route
app.get('/', (req, res) => {
  res.json({ message: 'Backend CRUD API is running' });
});

// Get All Users
app.get('/users', async (req, res) => {
  try {
    const [rows] = await db.query('SELECT * FROM users ORDER BY id DESC');
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get Single User
app.get('/users/:id', async (req, res) => {
  try {
    const [rows] = await db.query('SELECT * FROM users WHERE id = ?', [req.params.id]);
    if (rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Create User
app.post('/users', async (req, res) => {
  const { full_name, location, email } = req.body;

  if (!full_name || !location || !email) {
    return res.status(400).json({ error: 'full_name, location, and email are required' });
  }

  try {
    const [result] = await db.query(
      'INSERT INTO users (full_name, location, email) VALUES (?, ?, ?)',
      [full_name, location, email]
    );

    const [rows] = await db.query('SELECT * FROM users WHERE id = ?', [result.insertId]);
    res.status(201).json(rows[0]);
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'Email already exists' });
    }
    res.status(500).json({ error: err.message });
  }
});

// Update User
app.put('/users/:id', async (req, res) => {
  const { full_name, location, email } = req.body;

  if (!full_name || !location || !email) {
    return res.status(400).json({ error: 'full_name, location, and email are required' });
  }

  try {
    const [result] = await db.query(
      'UPDATE users SET full_name = ?, location = ?, email = ? WHERE id = ?',
      [full_name, location, email, req.params.id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    const [rows] = await db.query('SELECT * FROM users WHERE id = ?', [req.params.id]);
    res.json(rows[0]);
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'Email already exists' });
    }
    res.status(500).json({ error: err.message });
  }
});

// Delete User
app.delete('/users/:id', async (req, res) => {
  try {
    const [result] = await db.query('DELETE FROM users WHERE id = ?', [req.params.id]);
    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'User not found' });
    }
    res.json({ message: 'User deleted successfully' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Start DB first, then spin up the API server
const port = process.env.PORT || 3000;
initializeDatabase().then(() => {
  app.listen(port, () => {
    console.log(`Backend server running on http://localhost:${port}`);
  });
});
