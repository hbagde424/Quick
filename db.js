// db.js — Database layer using Node's built-in node:sqlite module.
// No external packages required (Node.js v22.5+).
'use strict';

const { DatabaseSync } = require('node:sqlite');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const dataDir = path.join(__dirname, '.data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}
const DB_PATH = path.join(dataDir, 'quicktricks.db');
const db = new DatabaseSync(DB_PATH);

db.exec('PRAGMA foreign_keys = ON;');

// ---------- Schema ----------
db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  name          TEXT NOT NULL,
  email         TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  salt          TEXT NOT NULL,
  is_admin      INTEGER NOT NULL DEFAULT 0,
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS sessions (
  token       TEXT PRIMARY KEY,
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS courses (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  title        TEXT NOT NULL,
  category     TEXT NOT NULL,
  description  TEXT NOT NULL,
  price        INTEGER NOT NULL,
  mrp          INTEGER NOT NULL,
  image_emoji  TEXT NOT NULL DEFAULT '📘',
  lessons      INTEGER NOT NULL DEFAULT 0,
  created_at   TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS enrollments (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  course_id    INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  enrolled_at  TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(user_id, course_id)
);

CREATE TABLE IF NOT EXISTS testimonials (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id      INTEGER REFERENCES users(id) ON DELETE SET NULL,
  name         TEXT NOT NULL,
  message      TEXT NOT NULL,
  created_at   TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS contact_messages (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  name         TEXT NOT NULL,
  email        TEXT NOT NULL,
  message      TEXT NOT NULL,
  created_at   TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS lessons (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  course_id    INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  title        TEXT NOT NULL,
  content      TEXT NOT NULL DEFAULT '',
  order_index  INTEGER NOT NULL DEFAULT 0,
  is_preview   INTEGER NOT NULL DEFAULT 0,
  created_at   TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS lesson_progress (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id       INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  lesson_id     INTEGER NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
  completed_at  TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(user_id, lesson_id)
);

CREATE TABLE IF NOT EXISTS reviews (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  course_id    INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  rating       INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment      TEXT NOT NULL DEFAULT '',
  created_at   TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(user_id, course_id)
);

CREATE TABLE IF NOT EXISTS quizzes (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  title        TEXT NOT NULL,
  description  TEXT NOT NULL DEFAULT '',
  created_at   TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS quiz_questions (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  quiz_id        INTEGER NOT NULL REFERENCES quizzes(id) ON DELETE CASCADE,
  question       TEXT NOT NULL,
  option_a       TEXT NOT NULL,
  option_b       TEXT NOT NULL,
  option_c       TEXT NOT NULL,
  option_d       TEXT NOT NULL,
  correct_option TEXT NOT NULL CHECK (correct_option IN ('a','b','c','d')),
  order_index    INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS quiz_attempts (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  quiz_id      INTEGER NOT NULL REFERENCES quizzes(id) ON DELETE CASCADE,
  score        INTEGER NOT NULL,
  total        INTEGER NOT NULL,
  taken_at     TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS coupons (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  code         TEXT NOT NULL UNIQUE,
  percent_off  INTEGER NOT NULL CHECK (percent_off BETWEEN 1 AND 100),
  active       INTEGER NOT NULL DEFAULT 1,
  created_at   TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS wishlist (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  course_id    INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  created_at   TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(user_id, course_id)
);
`);

// Additive column migrations for databases created before these columns existed.
// Each is wrapped so re-running on an already-migrated database is a safe no-op.
const migrations = [
  `ALTER TABLE enrollments ADD COLUMN coupon_code TEXT`,
  `ALTER TABLE enrollments ADD COLUMN amount_paid INTEGER`,
  `ALTER TABLE lessons ADD COLUMN is_preview INTEGER NOT NULL DEFAULT 0`,
];
for (const sql of migrations) {
  try { db.exec(sql); } catch { /* column already exists — ignore */ }
}

// ---------- Password helpers ----------
function hashPassword(password, salt) {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function createUser({ name, email, password, isAdmin = false }) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = hashPassword(password, salt);
  const stmt = db.prepare(
    `INSERT INTO users (name, email, password_hash, salt, is_admin) VALUES (?, ?, ?, ?, ?)`
  );
  const info = stmt.run(name, email.toLowerCase().trim(), hash, salt, isAdmin ? 1 : 0);
  return Number(info.lastInsertRowid);
}

function verifyUser(email, password) {
  const user = db.prepare(`SELECT * FROM users WHERE email = ?`).get(email.toLowerCase().trim());
  if (!user) return null;
  const hash = hashPassword(password, user.salt);
  if (hash !== user.password_hash) return null;
  return user;
}

function updateUserPassword(userId, newPassword) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = hashPassword(newPassword, salt);
  db.prepare(`UPDATE users SET password_hash = ?, salt = ? WHERE id = ?`).run(hash, salt, userId);
}

function verifyUserById(userId, password) {
  const user = db.prepare(`SELECT * FROM users WHERE id = ?`).get(userId);
  if (!user) return null;
  const hash = hashPassword(password, user.salt);
  return hash === user.password_hash;
}

// ---------- Seed data (only runs once, when tables are empty) ----------
function seed() {
  const { count } = db.prepare(`SELECT COUNT(*) AS count FROM users`).get();
  if (count === 0) {
    createUser({ name: 'Admin', email: 'admin@quicktricks.local', password: 'admin123', isAdmin: true });
    console.log('Seeded admin user -> admin@quicktricks.local / admin123');
  }

  const { count: courseCount } = db.prepare(`SELECT COUNT(*) AS count FROM courses`).get();
  if (courseCount === 0) {
    const insert = db.prepare(
      `INSERT INTO courses (title, category, description, price, mrp, image_emoji, lessons) VALUES (?, ?, ?, ?, ?, ?, ?)`
    );
    const rows = [
      ['Railway Prime Batch (2026-27)', 'Railway', 'Complete Maths + Reasoning + GK for RRB NTPC, Group D & ALP exams.', 1399, 3999, '🚆', 120],
      ['Maths Prime Batch (2026-27)', 'Maths', 'Speed maths tricks for all competitive exams — arithmetic to advanced.', 699, 1999, '➗', 85],
      ['Reasoning Prime Batch (2026-27)', 'Reasoning', 'Logical & analytical reasoning shortcuts for SSC, Railway & bank exams.', 499, 1999, '🧩', 60],
      ['Science Prime Batch (2026-27)', 'Science', 'General Science crash course covering Physics, Chemistry & Biology basics.', 449, 999, '🔬', 45],
      ['GK Combo Prime Batch (2026-27)', 'GK', 'Current affairs + static GK combo for all government exams.', 599, 1999, '🌍', 70],
      ['Maths + Reasoning Prime Batch', 'Combo', 'Best-selling combo — Maths and Reasoning together at a special price.', 899, 3499, '📊', 150],
    ];
    for (const r of rows) insert.run(...r);
    console.log(`Seeded ${rows.length} courses`);

    // Seed a few sample lessons for the first course so the "My Courses" progress view has real data.
    const lessonInsert = db.prepare(
      `INSERT INTO lessons (course_id, title, content, order_index, is_preview) VALUES (?, ?, ?, ?, ?)`
    );
    const sampleLessons = [
      [1, 'Welcome & how to use speed tricks', 'Introduction to the batch, how to practice daily, and the marking scheme for Railway exams.', 1, 1],
      [1, 'Squaring numbers ending in 5', 'The classic trick: multiply the leading digit(s) by the next number, then append 25.', 2, 0],
      [1, 'Multiplying near a base of 100', 'Vedic-style base method for fast multiplication of numbers close to 100.', 3, 0],
      [1, 'Percentage shortcuts', 'Converting common fractions to percentages instantly without long division.', 4, 0],
      [1, 'Practice set 1 — Timed drill', '20 questions, 10 minutes. Simulates real exam pressure.', 5, 0],
    ];
    for (const l of sampleLessons) lessonInsert.run(...l);
    console.log(`Seeded ${sampleLessons.length} lessons for course #1 (lesson 1 is a free preview)`);
  }

  const { count: testiCount } = db.prepare(`SELECT COUNT(*) AS count FROM testimonials`).get();
  if (testiCount === 0) {
    const insert = db.prepare(`INSERT INTO testimonials (name, message) VALUES (?, ?)`);
    const rows = [
      ['Bijendra Kumar', 'Best maths teacher — the tricks actually save time in the real exam.'],
      ['Vidhi Bansal', 'I was very weak in maths. This platform changed how I think about numbers.'],
      ['Sourav Parihar', 'Coming from a non-math background, I never thought I could solve DI this fast.'],
    ];
    for (const r of rows) insert.run(...r);
    console.log(`Seeded ${rows.length} testimonials`);
  }

  const { count: quizCount } = db.prepare(`SELECT COUNT(*) AS count FROM quizzes`).get();
  if (quizCount === 0) {
    const info = db
      .prepare(`INSERT INTO quizzes (title, description) VALUES (?, ?)`)
      .run('Daily Free Quiz', 'A quick 5-question quiz to test your speed maths & GK. New attempts anytime.');
    const quizId = Number(info.lastInsertRowid);
    const qInsert = db.prepare(
      `INSERT INTO quiz_questions (quiz_id, question, option_a, option_b, option_c, option_d, correct_option, order_index)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const questions = [
      ['What is 35²?', '1025', '1225', '1125', '1325', 'b', 1],
      ['15% of 200 is?', '20', '25', '30', '35', 'c', 2],
      ['Which is the fastest way to multiply 98 × 97?', 'Long multiplication', 'Base method (100 - 2)(100 - 3)', 'Guessing', 'Calculator only', 'b', 3],
      ['1st Vande Bharat train started from which year (approx)?', '2019', '2021', '2023', '2025', 'a', 4],
      ['What is the square of 45?', '2025', '1925', '2125', '2225', 'a', 5],
    ];
    for (const q of questions) qInsert.run(quizId, ...q);
    console.log('Seeded Daily Free Quiz with 5 questions');
  }

  const { count: couponCount } = db.prepare(`SELECT COUNT(*) AS count FROM coupons`).get();
  if (couponCount === 0) {
    const insert = db.prepare(`INSERT INTO coupons (code, percent_off) VALUES (?, ?)`);
    insert.run('WELCOME10', 10);
    insert.run('RAILWAY20', 20);
    console.log('Seeded coupons: WELCOME10, RAILWAY20');
  }
}

seed();

// ---------- Session helpers ----------
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

function createSession(userId) {
  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString();
  db.prepare(`INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)`).run(token, userId, expiresAt);
  return token;
}

function getUserByToken(token) {
  if (!token) return null;
  const session = db.prepare(`SELECT * FROM sessions WHERE token = ?`).get(token);
  if (!session) return null;
  if (new Date(session.expires_at) < new Date()) {
    db.prepare(`DELETE FROM sessions WHERE token = ?`).run(token);
    return null;
  }
  return db.prepare(`SELECT id, name, email, is_admin, created_at FROM users WHERE id = ?`).get(session.user_id);
}

function destroySession(token) {
  db.prepare(`DELETE FROM sessions WHERE token = ?`).run(token);
}

module.exports = {
  db,
  createUser,
  verifyUser,
  verifyUserById,
  updateUserPassword,
  createSession,
  getUserByToken,
  destroySession,
};
