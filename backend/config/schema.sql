-- Meesho Auto-Fill & Lister Pro - Complete Database Schema
-- Compatible with SQLite and MySQL

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  full_name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  phone TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT DEFAULT 'user', -- 'user' or 'admin'
  is_active INTEGER DEFAULT 1, -- 1 = active, 0 = deactivated
  trial_start_at TEXT NOT NULL,
  trial_ends_at TEXT NOT NULL,
  subscription_status TEXT DEFAULT 'trial', -- 'trial', 'active', 'expired', 'cancelled'
  current_plan_id INTEGER DEFAULT 1,
  subscription_expires_at TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS plans (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  price REAL NOT NULL,
  currency TEXT DEFAULT 'INR',
  duration_days INTEGER NOT NULL,
  description TEXT,
  features TEXT, -- JSON array string
  is_active INTEGER DEFAULT 1,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS payments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  plan_id INTEGER NOT NULL,
  amount REAL NOT NULL,
  currency TEXT DEFAULT 'INR',
  payment_method TEXT DEFAULT 'UPI', -- 'UPI', 'Card', 'NetBanking', 'Manual Admin'
  transaction_id TEXT NOT NULL,
  status TEXT DEFAULT 'completed', -- 'completed', 'pending', 'failed', 'refunded'
  notes TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id),
  FOREIGN KEY (plan_id) REFERENCES plans(id)
);

CREATE TABLE IF NOT EXISTS category_profiles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  profile_name TEXT NOT NULL,
  category_name TEXT NOT NULL,
  sub_category TEXT,
  form_data TEXT NOT NULL, -- JSON formatted key-values for Meesho listing
  is_default INTEGER DEFAULT 0,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS listing_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  profile_id INTEGER,
  category_name TEXT,
  fields_filled_count INTEGER DEFAULT 0,
  status TEXT DEFAULT 'success', -- 'success', 'partial', 'failed'
  details TEXT, -- JSON logs
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS system_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  description TEXT,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

-- Indices for performance
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_users_status ON users(subscription_status);
CREATE INDEX IF NOT EXISTS idx_profiles_user ON category_profiles(user_id);
CREATE INDEX IF NOT EXISTS idx_logs_user ON listing_logs(user_id);
