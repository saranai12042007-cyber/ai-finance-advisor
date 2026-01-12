const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const DB_PATH = path.join(__dirname, 'data.sqlite');
let db = null;

function initDb() {
  return new Promise((resolve) => {
    db = new sqlite3.Database(DB_PATH, (err) => {
      if (err) {
        console.error('DB connection error:', err);
      } else {
        console.log('Database connected');
        db.serialize(() => {
          // Users table
          db.run(`
            CREATE TABLE IF NOT EXISTS users (
              id INTEGER PRIMARY KEY AUTOINCREMENT,
              name TEXT NOT NULL,
              email TEXT NOT NULL,
              password TEXT NOT NULL,
              userType TEXT NOT NULL,
              createdAt TEXT,
              UNIQUE(email, userType)
            )
          `, (err) => {
            if (err) console.error('Users table creation error:', err);
            else console.log('Users table ready');
          });

          // Expenses table
          db.run(`
            CREATE TABLE IF NOT EXISTS expenses (
              id INTEGER PRIMARY KEY AUTOINCREMENT,
              userId INTEGER NOT NULL,
              category TEXT NOT NULL,
              amount REAL NOT NULL,
              description TEXT,
              date TEXT NOT NULL,
              createdAt TEXT DEFAULT CURRENT_TIMESTAMP,
              FOREIGN KEY (userId) REFERENCES users (id)
            )
          `, (err) => {
            if (err) console.error('Expenses table creation error:', err);
            else console.log('Expenses table ready');
          });

          // Income table
          db.run(`
            CREATE TABLE IF NOT EXISTS income (
              id INTEGER PRIMARY KEY AUTOINCREMENT,
              userId INTEGER NOT NULL,
              source TEXT NOT NULL,
              amount REAL NOT NULL,
              description TEXT,
              date TEXT NOT NULL,
              createdAt TEXT DEFAULT CURRENT_TIMESTAMP,
              FOREIGN KEY (userId) REFERENCES users (id)
            )
          `, (err) => {
            if (err) console.error('Income table creation error:', err);
            else console.log('Income table ready');
          });

          // Trader preferences table
          db.run(`
            CREATE TABLE IF NOT EXISTS trader_preferences (
              id INTEGER PRIMARY KEY AUTOINCREMENT,
              userId INTEGER NOT NULL,
              traderType TEXT NOT NULL,
              tradingCategory TEXT NOT NULL,
              updatedAt TEXT DEFAULT CURRENT_TIMESTAMP,
              FOREIGN KEY (userId) REFERENCES users (id),
              UNIQUE(userId)
            )
          `, (err) => {
            if (err) console.error('Trader preferences table creation error:', err);
            else console.log('Trader preferences table ready');
          });

          // Trades table
          db.run(`
            CREATE TABLE IF NOT EXISTS trades (
              id INTEGER PRIMARY KEY AUTOINCREMENT,
              userId INTEGER NOT NULL,
              symbol TEXT NOT NULL,
              type TEXT NOT NULL,
              quantity REAL NOT NULL,
              orderType TEXT NOT NULL,
              limitPrice REAL,
              stopLoss REAL,
              takeProfit REAL,
              notes TEXT,
              status TEXT DEFAULT 'open',
              createdAt TEXT DEFAULT CURRENT_TIMESTAMP,
              FOREIGN KEY (userId) REFERENCES users (id)
            )
          `, (err) => {
            if (err) console.error('Trades table creation error:', err);
            else console.log('Trades table ready');
          });

          // Watchlist table
          db.run(`
            CREATE TABLE IF NOT EXISTS watchlist (
              id INTEGER PRIMARY KEY AUTOINCREMENT,
              userId INTEGER NOT NULL,
              symbol TEXT NOT NULL,
              alertPrice REAL,
              createdAt TEXT DEFAULT CURRENT_TIMESTAMP,
              FOREIGN KEY (userId) REFERENCES users (id),
              UNIQUE(userId, symbol)
            )
          `, (err) => {
            if (err) console.error('Watchlist table creation error:', err);
            else console.log('Watchlist table ready');
          });

          // Trading notes table
          db.run(`
            CREATE TABLE IF NOT EXISTS trading_notes (
              id INTEGER PRIMARY KEY AUTOINCREMENT,
              userId INTEGER NOT NULL,
              symbol TEXT,
              type TEXT,
              notes TEXT NOT NULL,
              pnl REAL,
              strategy TEXT,
              createdAt TEXT DEFAULT CURRENT_TIMESTAMP,
              FOREIGN KEY (userId) REFERENCES users (id)
            )
          `, (err) => {
            if (err) console.error('Trading notes table creation error:', err);
            else console.log('Trading notes table ready');
            resolve();
          });
        });
      }
    });
  });
}

function run(sql, params=[]) {
  return new Promise((resolve, reject) => {
    if (!db) return reject(new Error('Database not initialized'));
    db.run(sql, params, function(err) {
      if (err) reject(err);
      else resolve(this);
    });
  });
}

function get(sql, params=[]) {
  return new Promise((resolve, reject) => {
    if (!db) return reject(new Error('Database not initialized'));
    db.get(sql, params, (err, row) => {
      if (err) reject(err);
      else resolve(row);
    });
  });
}

function all(sql, params=[]) {
  return new Promise((resolve, reject) => {
    if (!db) return reject(new Error('Database not initialized'));
    db.all(sql, params, (err, rows) => {
      if (err) reject(err);
      else resolve(rows);
    });
  });
}

module.exports = { run, get, all, db: () => db, initDb };
