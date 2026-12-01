const fs = require('fs');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const DB_TYPE = (process.env.DB_TYPE || 'sqlite').toLowerCase();

let dbHelper;

if (DB_TYPE === 'mysql') {
  const mysql = require('mysql2/promise');

  const pool = mysql.createPool({
    host: process.env.DB_HOST || '127.0.0.1',
    port: parseInt(process.env.DB_PORT || '3306', 10),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'meesho_autofill',
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    multipleStatements: true
  });

  dbHelper = {
    type: 'mysql',
    raw: pool,

    init: async () => {
      const schemaPath = path.join(__dirname, '../config/schema.mysql.sql');
      if (fs.existsSync(schemaPath)) {
        const schemaSql = fs.readFileSync(schemaPath, 'utf8');
        await pool.query(schemaSql);
      }
    },

    queryOne: async (sql, params = []) => {
      try {
        const [rows] = await pool.query(sql, params);
        return rows[0] || null;
      } catch (err) {
        console.error(`MySQL queryOne Error [${sql}]:`, err.message);
        throw err;
      }
    },

    queryAll: async (sql, params = []) => {
      try {
        const [rows] = await pool.query(sql, params);
        return rows || [];
      } catch (err) {
        console.error(`MySQL queryAll Error [${sql}]:`, err.message);
        throw err;
      }
    },

    execute: async (sql, params = []) => {
      try {
        const [result] = await pool.query(sql, params);
        return {
          changes: Number(result.affectedRows || 0),
          lastInsertRowid: Number(result.insertId || 0)
        };
      } catch (err) {
        console.error(`MySQL execute Error [${sql}]:`, err.message);
        throw err;
      }
    },

    close: async () => {
      await pool.end();
    }
  };
} else {
  const { DatabaseSync } = require('node:sqlite');
  const dbPath = path.resolve(__dirname, '..', process.env.DB_PATH || './data/meesho_autofill.db');
  const dbDir = path.dirname(dbPath);

  if (!fs.existsSync(dbDir)) {
    fs.mkdirSync(dbDir, { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');

  const schemaPath = path.join(__dirname, '../config/schema.sql');
  if (fs.existsSync(schemaPath)) {
    const schemaSql = fs.readFileSync(schemaPath, 'utf8');
    db.exec(schemaSql);
  }

  dbHelper = {
    type: 'sqlite',
    raw: db,

    init: async () => {
      // Already initialized synchronously
    },

    queryOne: async (sql, params = []) => {
      try {
        const stmt = db.prepare(sql);
        return stmt.get(...params) || null;
      } catch (err) {
        console.error(`SQLite queryOne Error [${sql}]:`, err.message);
        throw err;
      }
    },

    queryAll: async (sql, params = []) => {
      try {
        const stmt = db.prepare(sql);
        return stmt.all(...params) || [];
      } catch (err) {
        console.error(`SQLite queryAll Error [${sql}]:`, err.message);
        throw err;
      }
    },

    execute: async (sql, params = []) => {
      try {
        const stmt = db.prepare(sql);
        const result = stmt.run(...params);
        return {
          changes: Number(result.changes),
          lastInsertRowid: Number(result.lastInsertRowid)
        };
      } catch (err) {
        console.error(`SQLite execute Error [${sql}]:`, err.message);
        throw err;
      }
    },

    close: async () => {
      db.close();
    }
  };
}

module.exports = dbHelper;
