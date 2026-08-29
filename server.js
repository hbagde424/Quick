// server.js — Plain Node.js HTTP server (no Express) serving a REST API + static frontend.
'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const url = require('node:url');

const {
  db,
  createUser,
  verifyUser,
  verifyUserById,
  updateUserPassword,
  createSession,
  getUserByToken,
  destroySession,
} = require('./db.js');

const PORT = process.env.PORT || 3000;
const PUBLIC_DIR = path.join(__dirname, 'public');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

// ---------- helpers ----------
function sendJSON(res, statusCode, data) {
  const body = JSON.stringify(data);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
  });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > 1e6) { // 1MB cap
        reject(new Error('Payload too large'));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => {
      if (chunks.length === 0) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(new Error('Invalid JSON body'));
      }
    });
    req.on('error', reject);
  });
}

function getToken(req) {
  const header = req.headers['authorization'] || '';
  if (header.startsWith('Bearer ')) return header.slice(7).trim();
  return null;
}

function requireAuth(req, res) {
  const user = getUserByToken(getToken(req));
  if (!user) {
    sendJSON(res, 401, { error: 'Not authenticated. Please log in.' });
    return null;
  }
  return user;
}

function requireAdmin(req, res) {
  const user = requireAuth(req, res);
  if (!user) return null;
  if (!user.is_admin) {
    sendJSON(res, 403, { error: 'Admin access required.' });
    return null;
  }
  return user;
}

function isValidEmail(email) {
  return typeof email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function isEnrolled(userId, courseId) {
  return !!db.prepare('SELECT id FROM enrollments WHERE user_id = ? AND course_id = ?').get(userId, courseId);
}

// ---------- API route handlers (exact method+path matches) ----------
const api = {};

// ---- Auth & profile ----
api['POST /api/register'] = async (req, res) => {
  const body = await readBody(req);
  const { name, email, password } = body;
  if (!name || !name.trim()) return sendJSON(res, 400, { error: 'Name is required.' });
  if (!isValidEmail(email)) return sendJSON(res, 400, { error: 'A valid email is required.' });
  if (!password || password.length < 6) return sendJSON(res, 400, { error: 'Password must be at least 6 characters.' });

  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email.toLowerCase().trim());
  if (existing) return sendJSON(res, 409, { error: 'An account with this email already exists.' });

  const userId = createUser({ name: name.trim(), email, password });
  const token = createSession(userId);
  const user = db.prepare('SELECT id, name, email, is_admin, created_at FROM users WHERE id = ?').get(userId);
  sendJSON(res, 201, { token, user });
};

api['POST /api/login'] = async (req, res) => {
  const body = await readBody(req);
  const { email, password } = body;
  if (!isValidEmail(email) || !password) {
    return sendJSON(res, 400, { error: 'Email and password are required.' });
  }
  const user = verifyUser(email, password);
  if (!user) return sendJSON(res, 401, { error: 'Invalid email or password.' });

  const token = createSession(user.id);
  sendJSON(res, 200, {
    token,
    user: { id: user.id, name: user.name, email: user.email, is_admin: !!user.is_admin, created_at: user.created_at },
  });
};

api['POST /api/logout'] = async (req, res) => {
  const token = getToken(req);
  if (token) destroySession(token);
  sendJSON(res, 200, { ok: true });
};

api['GET /api/me'] = async (req, res) => {
  const user = requireAuth(req, res);
  if (!user) return;
  sendJSON(res, 200, { user: { ...user, is_admin: !!user.is_admin } });
};

api['PUT /api/me'] = async (req, res) => {
  const user = requireAuth(req, res);
  if (!user) return;
  const body = await readBody(req);
  const name = (body.name || '').trim();
  if (!name) return sendJSON(res, 400, { error: 'Name cannot be empty.' });
  db.prepare('UPDATE users SET name = ? WHERE id = ?').run(name, user.id);
  const updated = db.prepare('SELECT id, name, email, is_admin, created_at FROM users WHERE id = ?').get(user.id);
  sendJSON(res, 200, { user: { ...updated, is_admin: !!updated.is_admin } });
};

api['POST /api/me/password'] = async (req, res) => {
  const user = requireAuth(req, res);
  if (!user) return;
  const body = await readBody(req);
  const { currentPassword, newPassword } = body;
  if (!currentPassword || !newPassword || newPassword.length < 6) {
    return sendJSON(res, 400, { error: 'Current password and a new password (min 6 chars) are required.' });
  }
  if (!verifyUserById(user.id, currentPassword)) {
    return sendJSON(res, 401, { error: 'Current password is incorrect.' });
  }
  updateUserPassword(user.id, newPassword);
  sendJSON(res, 200, { ok: true });
};

// ---- Courses ----
api['GET /api/courses'] = async (req, res) => {
  const courses = db.prepare('SELECT * FROM courses ORDER BY created_at DESC').all();
  const withRatings = courses.map((c) => {
    const r = db.prepare('SELECT COUNT(*) AS n, AVG(rating) AS avg FROM reviews WHERE course_id = ?').get(c.id);
    return { ...c, rating_count: r.n, rating_avg: r.avg ? Math.round(r.avg * 10) / 10 : null };
  });
  sendJSON(res, 200, { courses: withRatings });
};

api['POST /api/coupons/validate'] = async (req, res) => {
  const body = await readBody(req);
  const code = (body.code || '').toUpperCase().trim();
  const coupon = db.prepare('SELECT * FROM coupons WHERE code = ? AND active = 1').get(code);
  if (!coupon) return sendJSON(res, 404, { error: 'Invalid or expired coupon code.' });
  sendJSON(res, 200, { code: coupon.code, percent_off: coupon.percent_off });
};

// ---- Testimonials ----
api['GET /api/testimonials'] = async (req, res) => {
  const testimonials = db.prepare('SELECT * FROM testimonials ORDER BY created_at DESC LIMIT 20').all();
  sendJSON(res, 200, { testimonials });
};

api['POST /api/testimonials'] = async (req, res) => {
  const user = requireAuth(req, res);
  if (!user) return;
  const body = await readBody(req);
  const message = (body.message || '').trim();
  if (!message || message.length < 5) return sendJSON(res, 400, { error: 'Please write a short message first.' });
  const info = db
    .prepare('INSERT INTO testimonials (user_id, name, message) VALUES (?, ?, ?)')
    .run(user.id, user.name, message.slice(0, 500));
  const testimonial = db.prepare('SELECT * FROM testimonials WHERE id = ?').get(Number(info.lastInsertRowid));
  sendJSON(res, 201, { testimonial });
};

api['POST /api/contact'] = async (req, res) => {
  const body = await readBody(req);
  const { name, email, message } = body;
  if (!name || !isValidEmail(email) || !message || message.trim().length < 5) {
    return sendJSON(res, 400, { error: 'Please fill name, a valid email, and a message.' });
  }
  db.prepare('INSERT INTO contact_messages (name, email, message) VALUES (?, ?, ?)').run(
    name.trim(), email.toLowerCase().trim(), message.trim().slice(0, 2000)
  );
  sendJSON(res, 201, { ok: true });
};

api['GET /api/my-courses'] = async (req, res) => {
  const user = requireAuth(req, res);
  if (!user) return;
  const rows = db
    .prepare(
      `SELECT c.*, e.enrolled_at FROM enrollments e
       JOIN courses c ON c.id = e.course_id
       WHERE e.user_id = ? ORDER BY e.enrolled_at DESC`
    )
    .all(user.id);
  const withProgress = rows.map((c) => {
    const total = db.prepare('SELECT COUNT(*) AS n FROM lessons WHERE course_id = ?').get(c.id).n;
    const done = db
      .prepare(
        `SELECT COUNT(*) AS n FROM lesson_progress lp
         JOIN lessons l ON l.id = lp.lesson_id
         WHERE lp.user_id = ? AND l.course_id = ?`
      )
      .get(user.id, c.id).n;
    return { ...c, lesson_total: total, lesson_done: done, certificate_eligible: total > 0 && done === total };
  });
  sendJSON(res, 200, { courses: withProgress });
};

api['GET /api/my-orders'] = async (req, res) => {
  const user = requireAuth(req, res);
  if (!user) return;
  const rows = db
    .prepare(
      `SELECT c.title, c.image_emoji, c.price AS list_price, e.amount_paid, e.coupon_code, e.enrolled_at
       FROM enrollments e JOIN courses c ON c.id = e.course_id
       WHERE e.user_id = ? ORDER BY e.enrolled_at DESC`
    )
    .all(user.id);
  sendJSON(res, 200, { orders: rows });
};

// ---- Wishlist ----
api['GET /api/wishlist'] = async (req, res) => {
  const user = requireAuth(req, res);
  if (!user) return;
  const rows = db
    .prepare(
      `SELECT c.* FROM wishlist w JOIN courses c ON c.id = w.course_id
       WHERE w.user_id = ? ORDER BY w.created_at DESC`
    )
    .all(user.id);
  sendJSON(res, 200, { courses: rows });
};

// ---- Quiz (general "Daily Free Quiz") ----
api['GET /api/quiz'] = async (req, res) => {
  const quiz = db.prepare('SELECT * FROM quizzes ORDER BY id ASC LIMIT 1').get();
  if (!quiz) return sendJSON(res, 404, { error: 'No quiz available yet.' });
  const questions = db
    .prepare('SELECT id, question, option_a, option_b, option_c, option_d, order_index FROM quiz_questions WHERE quiz_id = ? ORDER BY order_index ASC')
    .all(quiz.id);
  sendJSON(res, 200, { quiz, questions });
};

api['GET /api/quiz/leaderboard'] = async (req, res) => {
  const rows = db
    .prepare(
      `SELECT u.name, qa.score, qa.total, qa.taken_at
       FROM quiz_attempts qa JOIN users u ON u.id = qa.user_id
       ORDER BY qa.score DESC, qa.taken_at ASC LIMIT 10`
    )
    .all();
  sendJSON(res, 200, { leaderboard: rows });
};

// ---- Admin: dashboard & management ----
api['GET /api/admin/stats'] = async (req, res) => {
  const admin = requireAdmin(req, res);
  if (!admin) return;
  const users = db.prepare('SELECT COUNT(*) AS n FROM users').get().n;
  const courses = db.prepare('SELECT COUNT(*) AS n FROM courses').get().n;
  const enrollments = db.prepare('SELECT COUNT(*) AS n FROM enrollments').get().n;
  const messages = db.prepare('SELECT COUNT(*) AS n FROM contact_messages').get().n;
  const quizAttempts = db.prepare('SELECT COUNT(*) AS n FROM quiz_attempts').get().n;
  const reviews = db.prepare('SELECT COUNT(*) AS n FROM reviews').get().n;
  const revenue = db.prepare('SELECT COALESCE(SUM(amount_paid),0) AS n FROM enrollments').get().n;
  sendJSON(res, 200, { users, courses, enrollments, messages, quizAttempts, reviews, revenue });
};

api['GET /api/admin/enrollments'] = async (req, res) => {
  const admin = requireAdmin(req, res);
  if (!admin) return;
  const rows = db
    .prepare(
      `SELECT u.name AS student_name, u.email AS student_email, c.title AS course_title,
              e.amount_paid, e.coupon_code, e.enrolled_at
       FROM enrollments e
       JOIN users u ON u.id = e.user_id
       JOIN courses c ON c.id = e.course_id
       ORDER BY e.enrolled_at DESC`
    )
    .all();
  sendJSON(res, 200, { enrollments: rows });
};

api['GET /api/admin/reviews'] = async (req, res) => {
  const admin = requireAdmin(req, res);
  if (!admin) return;
  const rows = db
    .prepare(
      `SELECT r.*, u.name AS user_name, c.title AS course_title
       FROM reviews r JOIN users u ON u.id = r.user_id JOIN courses c ON c.id = r.course_id
       ORDER BY r.created_at DESC LIMIT 100`
    )
    .all();
  sendJSON(res, 200, { reviews: rows });
};

api['GET /api/admin/messages'] = async (req, res) => {
  const admin = requireAdmin(req, res);
  if (!admin) return;
  const messages = db.prepare('SELECT * FROM contact_messages ORDER BY created_at DESC LIMIT 100').all();
  sendJSON(res, 200, { messages });
};

api['POST /api/admin/courses'] = async (req, res) => {
  const admin = requireAdmin(req, res);
  if (!admin) return;
  const body = await readBody(req);
  const { title, category, description, price, mrp, image_emoji, lessons } = body;
  if (!title || !category || !description || price == null || mrp == null) {
    return sendJSON(res, 400, { error: 'title, category, description, price and mrp are required.' });
  }
  const info = db
    .prepare(
      `INSERT INTO courses (title, category, description, price, mrp, image_emoji, lessons) VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      String(title).trim(),
      String(category).trim(),
      String(description).trim(),
      Number(price) || 0,
      Number(mrp) || 0,
      image_emoji ? String(image_emoji).trim() : '📘',
      Number(lessons) || 0
    );
  const course = db.prepare('SELECT * FROM courses WHERE id = ?').get(Number(info.lastInsertRowid));
  sendJSON(res, 201, { course });
};

api['GET /api/admin/users'] = async (req, res) => {
  const admin = requireAdmin(req, res);
  if (!admin) return;
  const users = db.prepare('SELECT id, name, email, is_admin, created_at FROM users ORDER BY created_at DESC').all();
  sendJSON(res, 200, { users: users.map(u => ({ ...u, is_admin: !!u.is_admin })) });
};

api['GET /api/admin/coupons'] = async (req, res) => {
  const admin = requireAdmin(req, res);
  if (!admin) return;
  const coupons = db.prepare('SELECT * FROM coupons ORDER BY created_at DESC').all();
  sendJSON(res, 200, { coupons: coupons.map(c => ({ ...c, active: !!c.active })) });
};

api['POST /api/admin/coupons'] = async (req, res) => {
  const admin = requireAdmin(req, res);
  if (!admin) return;
  const body = await readBody(req);
  const code = (body.code || '').toUpperCase().trim();
  const percentOff = Number(body.percent_off);
  if (!code || !percentOff || percentOff < 1 || percentOff > 100) {
    return sendJSON(res, 400, { error: 'A code and percent_off (1-100) are required.' });
  }
  try {
    const info = db.prepare('INSERT INTO coupons (code, percent_off) VALUES (?, ?)').run(code, percentOff);
    const coupon = db.prepare('SELECT * FROM coupons WHERE id = ?').get(Number(info.lastInsertRowid));
    sendJSON(res, 201, { coupon: { ...coupon, active: !!coupon.active } });
  } catch {
    sendJSON(res, 409, { error: 'A coupon with this code already exists.' });
  }
};

api['GET /api/admin/quiz-questions'] = async (req, res) => {
  const admin = requireAdmin(req, res);
  if (!admin) return;
  const quiz = db.prepare('SELECT * FROM quizzes ORDER BY id ASC LIMIT 1').get();
  if (!quiz) return sendJSON(res, 200, { quiz: null, questions: [] });
  const questions = db.prepare('SELECT * FROM quiz_questions WHERE quiz_id = ? ORDER BY order_index ASC').all(quiz.id);
  sendJSON(res, 200, { quiz, questions });
};

api['POST /api/admin/quiz-questions'] = async (req, res) => {
  const admin = requireAdmin(req, res);
  if (!admin) return;
  const body = await readBody(req);
  let quiz = db.prepare('SELECT * FROM quizzes ORDER BY id ASC LIMIT 1').get();
  if (!quiz) {
    const info = db.prepare('INSERT INTO quizzes (title, description) VALUES (?, ?)').run('Daily Free Quiz', '');
    quiz = { id: Number(info.lastInsertRowid) };
  }
  const { question, option_a, option_b, option_c, option_d, correct_option } = body;
  if (!question || !option_a || !option_b || !option_c || !option_d || !['a', 'b', 'c', 'd'].includes(correct_option)) {
    return sendJSON(res, 400, { error: 'All options and a valid correct_option (a/b/c/d) are required.' });
  }
  const maxOrder = db.prepare('SELECT COALESCE(MAX(order_index),0) AS m FROM quiz_questions WHERE quiz_id = ?').get(quiz.id).m;
  const info = db
    .prepare(
      `INSERT INTO quiz_questions (quiz_id, question, option_a, option_b, option_c, option_d, correct_option, order_index)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(quiz.id, question.trim(), option_a.trim(), option_b.trim(), option_c.trim(), option_d.trim(), correct_option, maxOrder + 1);
  const q = db.prepare('SELECT * FROM quiz_questions WHERE id = ?').get(Number(info.lastInsertRowid));
  sendJSON(res, 201, { question: q });
};

// Dynamic-segment routes handled separately (need path parsing)
async function handleDynamic(req, res, pathname) {
  // ---- Courses ----
  let m = pathname.match(/^\/api\/courses\/(\d+)$/);
  if (m && req.method === 'GET') {
    const course = db.prepare('SELECT * FROM courses WHERE id = ?').get(Number(m[1]));
    if (!course) return sendJSON(res, 404, { error: 'Course not found.' });
    const r = db.prepare('SELECT COUNT(*) AS n, AVG(rating) AS avg FROM reviews WHERE course_id = ?').get(course.id);
    return sendJSON(res, 200, { course: { ...course, rating_count: r.n, rating_avg: r.avg ? Math.round(r.avg * 10) / 10 : null } });
  }

  // GET /api/courses/:id/lessons
  m = pathname.match(/^\/api\/courses\/(\d+)\/lessons$/);
  if (m && req.method === 'GET') {
    const courseId = Number(m[1]);
    const user = getUserByToken(getToken(req)); // optional auth
    const lessons = db.prepare('SELECT * FROM lessons WHERE course_id = ? ORDER BY order_index ASC').all(courseId);
    let doneIds = new Set();
    const enrolled = user ? isEnrolled(user.id, courseId) : false;
    if (user && enrolled) {
      const rows = db
        .prepare(
          `SELECT lp.lesson_id FROM lesson_progress lp
           JOIN lessons l ON l.id = lp.lesson_id
           WHERE lp.user_id = ? AND l.course_id = ?`
        )
        .all(user.id, courseId);
      doneIds = new Set(rows.map(r => r.lesson_id));
    }
    // Lesson content is only unlocked for enrolled students or lessons explicitly marked as a free preview.
    return sendJSON(res, 200, {
      enrolled,
      lessons: lessons.map(l => {
        const unlocked = enrolled || !!l.is_preview;
        return {
          id: l.id,
          title: l.title,
          order_index: l.order_index,
          is_preview: !!l.is_preview,
          unlocked,
          content: unlocked ? l.content : null,
          completed: doneIds.has(l.id),
        };
      }),
    });
  }

  // GET /api/courses/:id/reviews
  m = pathname.match(/^\/api\/courses\/(\d+)\/reviews$/);
  if (m && req.method === 'GET') {
    const courseId = Number(m[1]);
    const reviews = db
      .prepare(
        `SELECT r.*, u.name AS user_name FROM reviews r JOIN users u ON u.id = r.user_id
         WHERE r.course_id = ? ORDER BY r.created_at DESC`
      )
      .all(courseId);
    return sendJSON(res, 200, { reviews });
  }

  // POST /api/courses/:id/reviews
  if (m && req.method === 'POST') {
    const courseId = Number(m[1]);
    const user = requireAuth(req, res);
    if (!user) return;
    if (!isEnrolled(user.id, courseId)) {
      return sendJSON(res, 403, { error: 'Only enrolled students can review this course.' });
    }
    const body = await readBody(req);
    const rating = Number(body.rating);
    const comment = (body.comment || '').trim();
    if (!rating || rating < 1 || rating > 5) return sendJSON(res, 400, { error: 'Rating must be 1-5.' });
    db.prepare(
      `INSERT INTO reviews (user_id, course_id, rating, comment) VALUES (?, ?, ?, ?)
       ON CONFLICT(user_id, course_id) DO UPDATE SET rating = excluded.rating, comment = excluded.comment, created_at = datetime('now')`
    ).run(user.id, courseId, rating, comment.slice(0, 500));
    return sendJSON(res, 201, { ok: true });
  }

  // POST /api/enroll/:id  (body: { couponCode? })
  m = pathname.match(/^\/api\/enroll\/(\d+)$/);
  if (m && req.method === 'POST') {
    const user = requireAuth(req, res);
    if (!user) return;
    const courseId = Number(m[1]);
    const course = db.prepare('SELECT * FROM courses WHERE id = ?').get(courseId);
    if (!course) return sendJSON(res, 404, { error: 'Course not found.' });
    const already = db.prepare('SELECT id FROM enrollments WHERE user_id = ? AND course_id = ?').get(user.id, courseId);
    if (already) return sendJSON(res, 409, { error: 'You are already enrolled in this course.' });

    const body = await readBody(req);
    let couponCode = null;
    let finalPrice = course.price;
    if (body.couponCode) {
      const coupon = db.prepare('SELECT * FROM coupons WHERE code = ? AND active = 1').get(String(body.couponCode).toUpperCase().trim());
      if (!coupon) return sendJSON(res, 400, { error: 'Invalid or expired coupon code.' });
      couponCode = coupon.code;
      finalPrice = Math.round(course.price * (1 - coupon.percent_off / 100));
    }
    // Mock "payment" — in a real platform this is where a payment gateway callback would confirm payment first.
    db.prepare('INSERT INTO enrollments (user_id, course_id, coupon_code, amount_paid) VALUES (?, ?, ?, ?)').run(
      user.id, courseId, couponCode, finalPrice
    );
    return sendJSON(res, 201, {
      ok: true,
      message: couponCode
        ? `Enrolled in "${course.title}" — ${couponCode} applied, paid ₹${finalPrice}`
        : `Enrolled in "${course.title}"`,
    });
  }

  // POST /api/lessons/:id/complete
  m = pathname.match(/^\/api\/lessons\/(\d+)\/complete$/);
  if (m && req.method === 'POST') {
    const user = requireAuth(req, res);
    if (!user) return;
    const lessonId = Number(m[1]);
    const lesson = db.prepare('SELECT * FROM lessons WHERE id = ?').get(lessonId);
    if (!lesson) return sendJSON(res, 404, { error: 'Lesson not found.' });
    if (!isEnrolled(user.id, lesson.course_id)) {
      return sendJSON(res, 403, { error: 'Enroll in this course to track lesson progress.' });
    }
    db.prepare('INSERT OR IGNORE INTO lesson_progress (user_id, lesson_id) VALUES (?, ?)').run(user.id, lessonId);
    return sendJSON(res, 200, { ok: true });
  }

  // POST /api/quiz/:id/attempt  (body: { answers: { [questionId]: 'a'|'b'|'c'|'d' } })
  m = pathname.match(/^\/api\/quiz\/(\d+)\/attempt$/);
  if (m && req.method === 'POST') {
    const user = requireAuth(req, res);
    if (!user) return;
    const quizId = Number(m[1]);
    const questions = db.prepare('SELECT * FROM quiz_questions WHERE quiz_id = ?').all(quizId);
    if (!questions.length) return sendJSON(res, 404, { error: 'Quiz not found.' });
    const body = await readBody(req);
    const answers = body.answers || {};
    let score = 0;
    const breakdown = questions.map((q) => {
      const given = answers[String(q.id)];
      const correct = given === q.correct_option;
      if (correct) score += 1;
      return { questionId: q.id, correct, correctOption: q.correct_option, given: given || null };
    });
    db.prepare('INSERT INTO quiz_attempts (user_id, quiz_id, score, total) VALUES (?, ?, ?, ?)').run(
      user.id, quizId, score, questions.length
    );
    return sendJSON(res, 201, { score, total: questions.length, breakdown });
  }

  // GET /api/courses/:id/certificate
  m = pathname.match(/^\/api\/courses\/(\d+)\/certificate$/);
  if (m && req.method === 'GET') {
    const user = requireAuth(req, res);
    if (!user) return;
    const courseId = Number(m[1]);
    const course = db.prepare('SELECT * FROM courses WHERE id = ?').get(courseId);
    if (!course) return sendJSON(res, 404, { error: 'Course not found.' });
    if (!isEnrolled(user.id, courseId)) return sendJSON(res, 403, { error: 'Enroll in this course first.' });
    const total = db.prepare('SELECT COUNT(*) AS n FROM lessons WHERE course_id = ?').get(courseId).n;
    const doneRow = db
      .prepare(
        `SELECT COUNT(*) AS n, MAX(lp.completed_at) AS last FROM lesson_progress lp
         JOIN lessons l ON l.id = lp.lesson_id WHERE lp.user_id = ? AND l.course_id = ?`
      )
      .get(user.id, courseId);
    const eligible = total > 0 && doneRow.n === total;
    return sendJSON(res, 200, {
      eligible,
      lesson_done: doneRow.n,
      lesson_total: total,
      student_name: user.name,
      course_title: course.title,
      completed_at: doneRow.last,
    });
  }

  // POST/DELETE /api/wishlist/:id
  m = pathname.match(/^\/api\/wishlist\/(\d+)$/);
  if (m && req.method === 'POST') {
    const user = requireAuth(req, res);
    if (!user) return;
    const courseId = Number(m[1]);
    if (!db.prepare('SELECT id FROM courses WHERE id = ?').get(courseId)) {
      return sendJSON(res, 404, { error: 'Course not found.' });
    }
    db.prepare('INSERT OR IGNORE INTO wishlist (user_id, course_id) VALUES (?, ?)').run(user.id, courseId);
    return sendJSON(res, 201, { ok: true });
  }
  if (m && req.method === 'DELETE') {
    const user = requireAuth(req, res);
    if (!user) return;
    db.prepare('DELETE FROM wishlist WHERE user_id = ? AND course_id = ?').run(user.id, Number(m[1]));
    return sendJSON(res, 200, { ok: true });
  }

  // ---- Admin dynamic routes ----
  // PUT /api/admin/courses/:id
  m = pathname.match(/^\/api\/admin\/courses\/(\d+)$/);
  if (m && req.method === 'PUT') {
    const admin = requireAdmin(req, res);
    if (!admin) return;
    const courseId = Number(m[1]);
    const existing = db.prepare('SELECT * FROM courses WHERE id = ?').get(courseId);
    if (!existing) return sendJSON(res, 404, { error: 'Course not found.' });
    const body = await readBody(req);
    const title = body.title != null ? String(body.title).trim() : existing.title;
    const category = body.category != null ? String(body.category).trim() : existing.category;
    const description = body.description != null ? String(body.description).trim() : existing.description;
    const price = body.price != null ? Number(body.price) : existing.price;
    const mrp = body.mrp != null ? Number(body.mrp) : existing.mrp;
    const image_emoji = body.image_emoji != null ? String(body.image_emoji).trim() : existing.image_emoji;
    db.prepare(
      `UPDATE courses SET title=?, category=?, description=?, price=?, mrp=?, image_emoji=? WHERE id=?`
    ).run(title, category, description, price, mrp, image_emoji, courseId);
    const course = db.prepare('SELECT * FROM courses WHERE id = ?').get(courseId);
    return sendJSON(res, 200, { course });
  }

  // DELETE /api/admin/courses/:id
  if (m && req.method === 'DELETE') {
    const admin = requireAdmin(req, res);
    if (!admin) return;
    db.prepare('DELETE FROM courses WHERE id = ?').run(Number(m[1]));
    return sendJSON(res, 200, { ok: true });
  }

  // GET /api/admin/courses/:id/students
  m = pathname.match(/^\/api\/admin\/courses\/(\d+)\/students$/);
  if (m && req.method === 'GET') {
    const admin = requireAdmin(req, res);
    if (!admin) return;
    const students = db
      .prepare(
        `SELECT u.id, u.name, u.email, e.enrolled_at, e.coupon_code FROM enrollments e
         JOIN users u ON u.id = e.user_id WHERE e.course_id = ? ORDER BY e.enrolled_at DESC`
      )
      .all(Number(m[1]));
    return sendJSON(res, 200, { students });
  }

  // POST /api/admin/courses/:id/lessons
  m = pathname.match(/^\/api\/admin\/courses\/(\d+)\/lessons$/);
  if (m && req.method === 'POST') {
    const admin = requireAdmin(req, res);
    if (!admin) return;
    const courseId = Number(m[1]);
    const course = db.prepare('SELECT id FROM courses WHERE id = ?').get(courseId);
    if (!course) return sendJSON(res, 404, { error: 'Course not found.' });
    const body = await readBody(req);
    const title = (body.title || '').trim();
    const content = (body.content || '').trim();
    const isPreview = body.is_preview ? 1 : 0;
    if (!title) return sendJSON(res, 400, { error: 'Lesson title is required.' });
    const maxOrder = db.prepare('SELECT COALESCE(MAX(order_index),0) AS m FROM lessons WHERE course_id = ?').get(courseId).m;
    const info = db
      .prepare('INSERT INTO lessons (course_id, title, content, order_index, is_preview) VALUES (?, ?, ?, ?, ?)')
      .run(courseId, title, content, maxOrder + 1, isPreview);
    const lesson = db.prepare('SELECT * FROM lessons WHERE id = ?').get(Number(info.lastInsertRowid));
    return sendJSON(res, 201, { lesson });
  }

  // DELETE /api/admin/lessons/:id
  m = pathname.match(/^\/api\/admin\/lessons\/(\d+)$/);
  if (m && req.method === 'DELETE') {
    const admin = requireAdmin(req, res);
    if (!admin) return;
    db.prepare('DELETE FROM lessons WHERE id = ?').run(Number(m[1]));
    return sendJSON(res, 200, { ok: true });
  }

  // POST /api/admin/users/:id/toggle-admin
  m = pathname.match(/^\/api\/admin\/users\/(\d+)\/toggle-admin$/);
  if (m && req.method === 'POST') {
    const admin = requireAdmin(req, res);
    if (!admin) return;
    const targetId = Number(m[1]);
    const target = db.prepare('SELECT * FROM users WHERE id = ?').get(targetId);
    if (!target) return sendJSON(res, 404, { error: 'User not found.' });
    db.prepare('UPDATE users SET is_admin = ? WHERE id = ?').run(target.is_admin ? 0 : 1, targetId);
    return sendJSON(res, 200, { ok: true, is_admin: !target.is_admin });
  }

  // DELETE /api/admin/quiz-questions/:id
  m = pathname.match(/^\/api\/admin\/quiz-questions\/(\d+)$/);
  if (m && req.method === 'DELETE') {
    const admin = requireAdmin(req, res);
    if (!admin) return;
    db.prepare('DELETE FROM quiz_questions WHERE id = ?').run(Number(m[1]));
    return sendJSON(res, 200, { ok: true });
  }

  // DELETE /api/admin/coupons/:id
  m = pathname.match(/^\/api\/admin\/coupons\/(\d+)$/);
  if (m && req.method === 'DELETE') {
    const admin = requireAdmin(req, res);
    if (!admin) return;
    db.prepare('DELETE FROM coupons WHERE id = ?').run(Number(m[1]));
    return sendJSON(res, 200, { ok: true });
  }

  // DELETE /api/admin/testimonials/:id
  m = pathname.match(/^\/api\/admin\/testimonials\/(\d+)$/);
  if (m && req.method === 'DELETE') {
    const admin = requireAdmin(req, res);
    if (!admin) return;
    db.prepare('DELETE FROM testimonials WHERE id = ?').run(Number(m[1]));
    return sendJSON(res, 200, { ok: true });
  }

  // DELETE /api/admin/reviews/:id
  m = pathname.match(/^\/api\/admin\/reviews\/(\d+)$/);
  if (m && req.method === 'DELETE') {
    const admin = requireAdmin(req, res);
    if (!admin) return;
    db.prepare('DELETE FROM reviews WHERE id = ?').run(Number(m[1]));
    return sendJSON(res, 200, { ok: true });
  }

  return false;
}

// ---------- static file serving ----------
function serveStatic(req, res, pathname) {
  let filePath = pathname === '/' ? '/index.html' : pathname;
  filePath = path.normalize(filePath).replace(/^(\.\.[/\\])+/, '');
  let fullPath = path.join(PUBLIC_DIR, filePath);

  fs.stat(fullPath, (err, stat) => {
    if (err || !stat.isFile()) {
      // Fallback: try adding .html (clean URLs like /courses -> /courses.html)
      const htmlPath = fullPath + '.html';
      fs.readFile(htmlPath, (err2, data) => {
        if (err2) {
          res.writeHead(404, { 'Content-Type': 'text/plain' });
          res.end('404 Not Found');
          return;
        }
        res.writeHead(200, { 'Content-Type': MIME['.html'] });
        res.end(data);
      });
      return;
    }
    fs.readFile(fullPath, (err3, data) => {
      if (err3) {
        res.writeHead(500, { 'Content-Type': 'text/plain' });
        res.end('500 Internal Server Error');
        return;
      }
      const ext = path.extname(fullPath);
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      res.end(data);
    });
  });
}

// ---------- main request handler ----------
const server = http.createServer(async (req, res) => {
  const parsed = url.parse(req.url);
  const pathname = decodeURIComponent(parsed.pathname);

  if (pathname.startsWith('/api/')) {
    const key = `${req.method} ${pathname}`;
    try {
      if (api[key]) {
        await api[key](req, res);
        return;
      }
      const handled = await handleDynamic(req, res, pathname);
      if (handled === false) {
        sendJSON(res, 404, { error: 'API route not found.' });
      }
    } catch (err) {
      console.error(err);
      sendJSON(res, 400, { error: err.message || 'Bad request.' });
    }
    return;
  }

  serveStatic(req, res, pathname);
});

server.listen(PORT, () => {
  console.log(`\n  Quick Tricks Platform running at http://localhost:${PORT}\n`);
  console.log('  Admin login: admin@quicktricks.local / admin123\n');
});
