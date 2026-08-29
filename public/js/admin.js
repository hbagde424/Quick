'use strict';

const root = document.getElementById('admin-root');

function layout() {
  root.innerHTML = `
    <div class="dash-header">
      <div>
        <p class="eyebrow">Admin</p>
        <h1>Control panel</h1>
      </div>
    </div>
    <div class="stat-grid" id="stats"></div>

    <div class="section" style="padding:0 0 40px;">
      <div class="dash-header">
        <h2>Revenue &amp; enrollments</h2>
        <button class="btn btn-sm" id="export-csv">⬇ Export CSV</button>
      </div>
      <div id="enrollments-table"></div>
    </div>

    <div class="section" style="padding:0 0 40px;">
      <h2>Add a new course</h2>
      <div class="form-msg" id="course-msg"></div>
      <form id="course-form" class="form-card" style="max-width:640px;">
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;">
          <div class="field"><label>Title</label><input type="text" name="title" required></div>
          <div class="field"><label>Category</label><input type="text" name="category" required placeholder="Maths, Reasoning…"></div>
        </div>
        <div class="field"><label>Description</label><textarea name="description" rows="2" required></textarea></div>
        <div style="display:grid;grid-template-columns:1fr 1fr 1fr 1fr;gap:16px;">
          <div class="field"><label>Price (₹)</label><input type="number" name="price" required min="0"></div>
          <div class="field"><label>MRP (₹)</label><input type="number" name="mrp" required min="0"></div>
          <div class="field"><label>Lessons</label><input type="number" name="lessons" min="0" value="0"></div>
          <div class="field"><label>Emoji</label><input type="text" name="image_emoji" value="📘" maxlength="4"></div>
        </div>
        <button class="btn btn-primary" type="submit">Add Course</button>
      </form>
    </div>

    <div class="section" style="padding:0 0 40px;">
      <h2>All courses</h2>
      <p class="muted">Click a course to edit details, manage lessons, or view enrolled students.</p>
      <div id="courses-list"></div>
    </div>

    <div class="section" style="padding:0 0 40px;">
      <h2>Coupons</h2>
      <div class="form-msg" id="coupon-msg"></div>
      <form id="coupon-form" class="form-card" style="max-width:420px;margin-bottom:20px;">
        <div style="display:grid;grid-template-columns:2fr 1fr;gap:16px;">
          <div class="field"><label>Code</label><input type="text" name="code" required placeholder="SAVE20" style="text-transform:uppercase;"></div>
          <div class="field"><label>% off</label><input type="number" name="percent_off" required min="1" max="100"></div>
        </div>
        <button class="btn btn-primary btn-sm" type="submit">Add Coupon</button>
      </form>
      <div id="coupons-table"></div>
    </div>

    <div class="section" style="padding:0 0 40px;">
      <h2>Daily Quiz — questions</h2>
      <div class="form-msg" id="quiz-msg"></div>
      <form id="quiz-form" class="form-card" style="max-width:640px;margin-bottom:20px;">
        <div class="field"><label>Question</label><input type="text" name="question" required></div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;">
          <div class="field"><label>Option A</label><input type="text" name="option_a" required></div>
          <div class="field"><label>Option B</label><input type="text" name="option_b" required></div>
          <div class="field"><label>Option C</label><input type="text" name="option_c" required></div>
          <div class="field"><label>Option D</label><input type="text" name="option_d" required></div>
        </div>
        <div class="field">
          <label>Correct option</label>
          <select name="correct_option" required>
            <option value="a">A</option><option value="b">B</option><option value="c">C</option><option value="d">D</option>
          </select>
        </div>
        <button class="btn btn-primary btn-sm" type="submit">Add Question</button>
      </form>
      <div id="quiz-table"></div>
    </div>

    <div class="section" style="padding:0 0 40px;">
      <h2>Users</h2>
      <div id="users-table"></div>
    </div>

    <div class="section" style="padding:0 0 40px;">
      <h2>Testimonials — moderation</h2>
      <div id="testimonials-table"></div>
    </div>

    <div class="section" style="padding:0 0 40px;">
      <h2>Reviews — moderation</h2>
      <div id="reviews-table"></div>
    </div>

    <div class="section" style="padding:0 0 40px;">
      <h2>Contact messages</h2>
      <div id="messages-table"></div>
    </div>
  `;
}

// ---------- Stats ----------
async function loadStats() {
  const el = document.getElementById('stats');
  try {
    const s = await Api.get('/api/admin/stats');
    el.innerHTML = `
      <div class="stat-card"><strong>${s.users}</strong><span>Total users</span></div>
      <div class="stat-card"><strong>${s.courses}</strong><span>Courses live</span></div>
      <div class="stat-card"><strong>${s.enrollments}</strong><span>Enrollments</span></div>
      <div class="stat-card"><strong>${money(s.revenue)}</strong><span>Total revenue</span></div>
      <div class="stat-card"><strong>${s.reviews}</strong><span>Reviews</span></div>
      <div class="stat-card"><strong>${s.quizAttempts}</strong><span>Quiz attempts</span></div>
      <div class="stat-card"><strong>${s.messages}</strong><span>Contact messages</span></div>
    `;
  } catch (e) {
    el.innerHTML = `<p class="muted">${e.message}</p>`;
  }
}

// ---------- Courses (list + inline edit / lessons / students) ----------
let coursesCache = [];

async function loadCourses() {
  const el = document.getElementById('courses-list');
  try {
    const { courses } = await Api.get('/api/courses');
    coursesCache = courses;
    if (!courses.length) {
      el.innerHTML = '<p class="muted">No courses yet.</p>';
      return;
    }
    el.innerHTML = courses.map(c => `
      <div class="card" style="margin-bottom:14px;">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:16px;flex-wrap:wrap;">
          <div>
            <span class="badge">${c.category}</span>
            <h3>${c.image_emoji} ${c.title}</h3>
            <p class="muted">${money(c.price)} (MRP ${money(c.mrp)})</p>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button class="btn btn-sm" data-edit="${c.id}">Edit</button>
            <button class="btn btn-sm" data-lessons="${c.id}">Lessons</button>
            <button class="btn btn-sm" data-students="${c.id}">Students</button>
            <button class="btn btn-sm btn-danger" data-del="${c.id}">Delete</button>
          </div>
        </div>
        <div id="panel-${c.id}"></div>
      </div>`).join('');

    el.querySelectorAll('[data-edit]').forEach(b => b.addEventListener('click', () => toggleEditPanel(b.dataset.edit)));
    el.querySelectorAll('[data-lessons]').forEach(b => b.addEventListener('click', () => toggleLessonsPanel(b.dataset.lessons)));
    el.querySelectorAll('[data-students]').forEach(b => b.addEventListener('click', () => toggleStudentsPanel(b.dataset.students)));
    el.querySelectorAll('[data-del]').forEach(b => b.addEventListener('click', async () => {
      if (!confirm('Delete this course? This also removes its lessons and enrollments.')) return;
      try {
        await Api.del(`/api/admin/courses/${b.dataset.del}`);
        showToast('Course deleted');
        loadCourses();
        loadStats();
      } catch (e) {
        showToast(e.message, true);
      }
    }));
  } catch (e) {
    el.innerHTML = `<p class="muted">${e.message}</p>`;
  }
}

function toggleEditPanel(id) {
  const panel = document.getElementById(`panel-${id}`);
  const c = coursesCache.find(x => String(x.id) === String(id));
  if (panel.dataset.open === 'edit') { panel.innerHTML = ''; panel.dataset.open = ''; return; }
  panel.dataset.open = 'edit';
  panel.innerHTML = `
    <form class="form-card" style="margin-top:14px;" data-edit-form="${id}">
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;">
        <div class="field"><label>Title</label><input type="text" name="title" value="${c.title}" required></div>
        <div class="field"><label>Category</label><input type="text" name="category" value="${c.category}" required></div>
      </div>
      <div class="field"><label>Description</label><textarea name="description" rows="2" required>${c.description}</textarea></div>
      <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:16px;">
        <div class="field"><label>Price</label><input type="number" name="price" value="${c.price}" required></div>
        <div class="field"><label>MRP</label><input type="number" name="mrp" value="${c.mrp}" required></div>
        <div class="field"><label>Emoji</label><input type="text" name="image_emoji" value="${c.image_emoji}" maxlength="4"></div>
      </div>
      <button class="btn btn-primary btn-sm" type="submit">Save changes</button>
    </form>`;
  panel.querySelector('form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      await Api.request('PUT', `/api/admin/courses/${id}`, {
        title: fd.get('title'), category: fd.get('category'), description: fd.get('description'),
        price: Number(fd.get('price')), mrp: Number(fd.get('mrp')), image_emoji: fd.get('image_emoji'),
      });
      showToast('Course updated');
      panel.dataset.open = '';
      loadCourses();
    } catch (err) {
      showToast(err.message, true);
    }
  });
}

async function toggleLessonsPanel(id) {
  const panel = document.getElementById(`panel-${id}`);
  if (panel.dataset.open === 'lessons') { panel.innerHTML = ''; panel.dataset.open = ''; return; }
  panel.dataset.open = 'lessons';
  panel.innerHTML = '<p class="muted" style="margin-top:14px;">Loading lessons…</p>';
  try {
    const { lessons } = await Api.get(`/api/courses/${id}/lessons`);
    panel.innerHTML = `
      <div style="margin-top:14px;">
        ${lessons.length ? `<table style="margin-bottom:14px;"><thead><tr><th>#</th><th>Title</th><th></th></tr></thead><tbody>
          ${lessons.map(l => `<tr><td>${l.order_index}</td><td>${l.title}${l.is_preview ? ' <span class="preview-badge">PREVIEW</span>' : ''}</td><td><button class="btn btn-sm btn-danger" data-del-lesson="${l.id}">Delete</button></td></tr>`).join('')}
        </tbody></table>` : '<p class="muted">No lessons yet.</p>'}
        <form class="form-card" data-add-lesson="${id}" style="max-width:520px;">
          <div class="field"><label>Lesson title</label><input type="text" name="title" required></div>
          <div class="field"><label>Content / notes</label><textarea name="content" rows="2"></textarea></div>
          <div class="field"><label><input type="checkbox" name="is_preview" style="width:auto;margin-right:6px;">Free preview (visible without enrolling)</label></div>
          <button class="btn btn-sm btn-primary" type="submit">Add Lesson</button>
        </form>
      </div>`;
    panel.querySelectorAll('[data-del-lesson]').forEach(b => b.addEventListener('click', async () => {
      try { await Api.del(`/api/admin/lessons/${b.dataset.delLesson}`); toggleLessonsPanel(id); toggleLessonsPanel(id); }
      catch (e) { showToast(e.message, true); }
    }));
    panel.querySelector('[data-add-lesson]').addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      try {
        await Api.post(`/api/admin/courses/${id}/lessons`, {
          title: fd.get('title'), content: fd.get('content'), is_preview: fd.get('is_preview') ? 1 : 0,
        });
        showToast('Lesson added');
        panel.dataset.open = '';
        toggleLessonsPanel(id);
      } catch (err) { showToast(err.message, true); }
    });
  } catch (e) {
    panel.innerHTML = `<p class="muted">${e.message}</p>`;
  }
}

async function toggleStudentsPanel(id) {
  const panel = document.getElementById(`panel-${id}`);
  if (panel.dataset.open === 'students') { panel.innerHTML = ''; panel.dataset.open = ''; return; }
  panel.dataset.open = 'students';
  panel.innerHTML = '<p class="muted" style="margin-top:14px;">Loading students…</p>';
  try {
    const { students } = await Api.get(`/api/admin/courses/${id}/students`);
    panel.innerHTML = `<div style="margin-top:14px;">${students.length ? `
      <div class="table-scroll"><table><thead><tr><th>Name</th><th>Email</th><th>Enrolled</th><th>Coupon</th></tr></thead><tbody>
        ${students.map(s => `<tr><td>${s.name}</td><td>${s.email}</td><td>${new Date(s.enrolled_at).toLocaleDateString('en-IN')}</td><td>${s.coupon_code || '—'}</td></tr>`).join('')}
      </tbody></table></div>` : '<p class="muted">No students enrolled yet.</p>'}</div>`;
  } catch (e) {
    panel.innerHTML = `<p class="muted">${e.message}</p>`;
  }
}

function wireCourseForm() {
  const form = document.getElementById('course-form');
  const msg = document.getElementById('course-msg');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    msg.className = 'form-msg';
    const fd = new FormData(form);
    try {
      await Api.post('/api/admin/courses', {
        title: fd.get('title'), category: fd.get('category'), description: fd.get('description'),
        price: Number(fd.get('price')), mrp: Number(fd.get('mrp')), lessons: Number(fd.get('lessons')), image_emoji: fd.get('image_emoji'),
      });
      msg.textContent = 'Course added.';
      msg.className = 'form-msg success';
      form.reset();
      loadCourses();
      loadStats();
    } catch (err) {
      msg.textContent = err.message;
      msg.className = 'form-msg error';
    }
  });
}

// ---------- Coupons ----------
async function loadCoupons() {
  const el = document.getElementById('coupons-table');
  try {
    const { coupons } = await Api.get('/api/admin/coupons');
    if (!coupons.length) { el.innerHTML = '<p class="muted">No coupons yet.</p>'; return; }
    el.innerHTML = `<div class="table-scroll"><table><thead><tr><th>Code</th><th>Discount</th><th></th></tr></thead><tbody>
      ${coupons.map(c => `<tr><td>${c.code}</td><td>${c.percent_off}%</td><td><button class="btn btn-sm btn-danger" data-del-coupon="${c.id}">Delete</button></td></tr>`).join('')}
    </tbody></table></div>`;
    el.querySelectorAll('[data-del-coupon]').forEach(b => b.addEventListener('click', async () => {
      try { await Api.del(`/api/admin/coupons/${b.dataset.delCoupon}`); loadCoupons(); }
      catch (e) { showToast(e.message, true); }
    }));
  } catch (e) {
    el.innerHTML = `<p class="muted">${e.message}</p>`;
  }
}

function wireCouponForm() {
  const form = document.getElementById('coupon-form');
  const msg = document.getElementById('coupon-msg');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    msg.className = 'form-msg';
    const fd = new FormData(form);
    try {
      await Api.post('/api/admin/coupons', { code: fd.get('code'), percent_off: Number(fd.get('percent_off')) });
      msg.textContent = 'Coupon added.';
      msg.className = 'form-msg success';
      form.reset();
      loadCoupons();
    } catch (err) {
      msg.textContent = err.message;
      msg.className = 'form-msg error';
    }
  });
}

// ---------- Quiz questions ----------
async function loadQuizQuestions() {
  const el = document.getElementById('quiz-table');
  try {
    const { questions } = await Api.get('/api/admin/quiz-questions');
    if (!questions.length) { el.innerHTML = '<p class="muted">No questions yet.</p>'; return; }
    el.innerHTML = `<div class="table-scroll"><table><thead><tr><th>#</th><th>Question</th><th>Correct</th><th></th></tr></thead><tbody>
      ${questions.map(q => `<tr><td>${q.order_index}</td><td>${q.question}</td><td>${q.correct_option.toUpperCase()}</td><td><button class="btn btn-sm btn-danger" data-del-q="${q.id}">Delete</button></td></tr>`).join('')}
    </tbody></table></div>`;
    el.querySelectorAll('[data-del-q]').forEach(b => b.addEventListener('click', async () => {
      try { await Api.del(`/api/admin/quiz-questions/${b.dataset.delQ}`); loadQuizQuestions(); }
      catch (e) { showToast(e.message, true); }
    }));
  } catch (e) {
    el.innerHTML = `<p class="muted">${e.message}</p>`;
  }
}

function wireQuizForm() {
  const form = document.getElementById('quiz-form');
  const msg = document.getElementById('quiz-msg');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    msg.className = 'form-msg';
    const fd = new FormData(form);
    try {
      await Api.post('/api/admin/quiz-questions', {
        question: fd.get('question'), option_a: fd.get('option_a'), option_b: fd.get('option_b'),
        option_c: fd.get('option_c'), option_d: fd.get('option_d'), correct_option: fd.get('correct_option'),
      });
      msg.textContent = 'Question added.';
      msg.className = 'form-msg success';
      form.reset();
      loadQuizQuestions();
    } catch (err) {
      msg.textContent = err.message;
      msg.className = 'form-msg error';
    }
  });
}

// ---------- Users ----------
async function loadUsers() {
  const el = document.getElementById('users-table');
  try {
    const { users } = await Api.get('/api/admin/users');
    el.innerHTML = `<div class="table-scroll"><table><thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Joined</th><th></th></tr></thead><tbody>
      ${users.map(u => `<tr>
        <td>${u.name}</td><td>${u.email}</td><td>${u.is_admin ? 'Admin' : 'Student'}</td>
        <td>${new Date(u.created_at).toLocaleDateString('en-IN')}</td>
        <td><button class="btn btn-sm" data-toggle-admin="${u.id}">${u.is_admin ? 'Remove admin' : 'Make admin'}</button></td>
      </tr>`).join('')}
    </tbody></table></div>`;
    el.querySelectorAll('[data-toggle-admin]').forEach(b => b.addEventListener('click', async () => {
      try { await Api.post(`/api/admin/users/${b.dataset.toggleAdmin}/toggle-admin`); loadUsers(); }
      catch (e) { showToast(e.message, true); }
    }));
  } catch (e) {
    el.innerHTML = `<p class="muted">${e.message}</p>`;
  }
}

// ---------- Revenue / enrollments ----------
let enrollmentsCache = [];

async function loadEnrollments() {
  const el = document.getElementById('enrollments-table');
  try {
    const { enrollments } = await Api.get('/api/admin/enrollments');
    enrollmentsCache = enrollments;
    if (!enrollments.length) { el.innerHTML = '<p class="muted">No enrollments yet.</p>'; return; }
    el.innerHTML = `<div class="table-scroll"><table><thead><tr><th>Student</th><th>Email</th><th>Course</th><th>Paid</th><th>Coupon</th><th>Date</th></tr></thead><tbody>
      ${enrollments.map(e => `<tr>
        <td>${e.student_name}</td><td>${e.student_email}</td><td>${e.course_title}</td>
        <td>${money(e.amount_paid || 0)}</td><td>${e.coupon_code || '—'}</td>
        <td>${new Date(e.enrolled_at).toLocaleDateString('en-IN')}</td>
      </tr>`).join('')}
    </tbody></table></div>`;
  } catch (e) {
    el.innerHTML = `<p class="muted">${e.message}</p>`;
  }
}

function exportEnrollmentsCSV() {
  if (!enrollmentsCache.length) { showToast('Nothing to export', true); return; }
  const header = ['Student', 'Email', 'Course', 'Amount Paid', 'Coupon', 'Enrolled At'];
  const rows = enrollmentsCache.map(e => [
    e.student_name, e.student_email, e.course_title, e.amount_paid || 0, e.coupon_code || '', e.enrolled_at,
  ]);
  const csv = [header, ...rows]
    .map(row => row.map(v => `"${String(v).replace(/"/g, '""')}"`).join(','))
    .join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'enrollments.csv';
  a.click();
  URL.revokeObjectURL(url);
}

// ---------- Testimonials moderation ----------
async function loadTestimonialsAdmin() {
  const el = document.getElementById('testimonials-table');
  try {
    const { testimonials } = await Api.get('/api/testimonials');
    if (!testimonials.length) { el.innerHTML = '<p class="muted">No testimonials yet.</p>'; return; }
    el.innerHTML = `<div class="table-scroll"><table><thead><tr><th>Name</th><th>Message</th><th>Date</th><th></th></tr></thead><tbody>
      ${testimonials.map(t => `<tr><td>${t.name}</td><td>${t.message}</td><td>${new Date(t.created_at).toLocaleDateString('en-IN')}</td>
        <td><button class="btn btn-sm btn-danger" data-del-testi="${t.id}">Delete</button></td></tr>`).join('')}
    </tbody></table></div>`;
    el.querySelectorAll('[data-del-testi]').forEach(b => b.addEventListener('click', async () => {
      if (!confirm('Delete this testimonial?')) return;
      try { await Api.del(`/api/admin/testimonials/${b.dataset.delTesti}`); loadTestimonialsAdmin(); }
      catch (e) { showToast(e.message, true); }
    }));
  } catch (e) {
    el.innerHTML = `<p class="muted">${e.message}</p>`;
  }
}

// ---------- Reviews moderation ----------
async function loadReviewsAdmin() {
  const el = document.getElementById('reviews-table');
  try {
    const { reviews } = await Api.get('/api/admin/reviews');
    if (!reviews.length) { el.innerHTML = '<p class="muted">No reviews yet.</p>'; return; }
    el.innerHTML = `<div class="table-scroll"><table><thead><tr><th>Student</th><th>Course</th><th>Rating</th><th>Comment</th><th></th></tr></thead><tbody>
      ${reviews.map(r => `<tr><td>${r.user_name}</td><td>${r.course_title}</td><td>${'★'.repeat(r.rating)}</td><td>${r.comment || '—'}</td>
        <td><button class="btn btn-sm btn-danger" data-del-review="${r.id}">Delete</button></td></tr>`).join('')}
    </tbody></table></div>`;
    el.querySelectorAll('[data-del-review]').forEach(b => b.addEventListener('click', async () => {
      if (!confirm('Delete this review?')) return;
      try { await Api.del(`/api/admin/reviews/${b.dataset.delReview}`); loadReviewsAdmin(); }
      catch (e) { showToast(e.message, true); }
    }));
  } catch (e) {
    el.innerHTML = `<p class="muted">${e.message}</p>`;
  }
}

// ---------- Contact messages ----------
async function loadMessages() {
  const el = document.getElementById('messages-table');
  try {
    const { messages } = await Api.get('/api/admin/messages');
    if (!messages.length) { el.innerHTML = '<p class="muted">No messages yet.</p>'; return; }
    el.innerHTML = `<div class="table-scroll"><table><thead><tr><th>Name</th><th>Email</th><th>Message</th><th>Date</th></tr></thead><tbody>
      ${messages.map(m => `<tr><td>${m.name}</td><td>${m.email}</td><td>${m.message}</td><td>${new Date(m.created_at).toLocaleDateString('en-IN')}</td></tr>`).join('')}
    </tbody></table></div>`;
  } catch (e) {
    el.innerHTML = `<p class="muted">${e.message}</p>`;
  }
}

async function init() {
  const user = Auth.getUser();
  if (!Auth.isLoggedIn() || !user || !user.is_admin) {
    root.innerHTML = `<div class="empty-state"><div class="emoji">🔒</div><p>Admin access required.</p><a href="/login.html" class="btn btn-primary">Log in as admin</a></div>`;
    return;
  }
  layout();
  wireCourseForm();
  wireCouponForm();
  wireQuizForm();
  loadStats();
  loadCourses();
  loadEnrollments();
  loadCoupons();
  loadQuizQuestions();
  loadUsers();
  loadTestimonialsAdmin();
  loadReviewsAdmin();
  loadMessages();
  document.getElementById('export-csv').addEventListener('click', exportEnrollmentsCSV);
}

document.addEventListener('DOMContentLoaded', init);
