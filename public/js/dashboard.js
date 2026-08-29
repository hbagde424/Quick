'use strict';

function requireLogin() {
  if (!Auth.isLoggedIn()) {
    window.location.href = '/login.html?next=/dashboard.html';
    return false;
  }
  return true;
}

function courseCard(c) {
  const pct = c.lesson_total ? Math.round((c.lesson_done / c.lesson_total) * 100) : 0;
  return `
    <a class="card" href="/course.html?id=${c.id}">
      <span class="badge">${c.category}</span>
      <div class="emoji">${c.image_emoji}</div>
      <h3>${c.title}</h3>
      <p class="muted">Enrolled ${new Date(c.enrolled_at).toLocaleDateString('en-IN')}</p>
      ${c.lesson_total ? `
        <div class="progress-bar"><div style="width:${pct}%"></div></div>
        <p class="muted">${c.lesson_done}/${c.lesson_total} lessons complete (${pct}%)</p>
        ${c.certificate_eligible ? `<span class="badge" style="border-color:var(--pen-green);color:var(--pen-green);">🎓 Certificate ready</span>` : ''}
      ` : `<p class="muted">Lessons coming soon</p>`}
    </a>`;
}

async function loadMyCourses() {
  const grid = document.getElementById('my-courses');
  try {
    const { courses } = await Api.get('/api/my-courses');
    if (!courses.length) {
      grid.innerHTML = `
        <div class="empty-state" style="grid-column:1/-1;">
          <div class="emoji">📭</div>
          <p>You haven't enrolled in any course yet.</p>
          <a href="/courses.html" class="btn btn-primary">Browse courses</a>
        </div>`;
      return;
    }
    grid.innerHTML = courses.map(courseCard).join('');
  } catch (e) {
    grid.innerHTML = `<p class="muted">${e.message}</p>`;
  }
}

function setupTestimonialForm() {
  const form = document.getElementById('testi-form');
  const msg = document.getElementById('testi-msg');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    msg.className = 'form-msg';
    const fd = new FormData(form);
    try {
      await Api.post('/api/testimonials', { message: fd.get('message') });
      msg.textContent = 'Thanks for sharing! Your testimonial is posted.';
      msg.className = 'form-msg success';
      form.reset();
    } catch (err) {
      msg.textContent = err.message;
      msg.className = 'form-msg error';
    }
  });
}

async function loadOrders() {
  const mount = document.getElementById('orders-mount');
  if (!mount) return;
  try {
    const { orders } = await Api.get('/api/my-orders');
    if (!orders.length) {
      mount.innerHTML = '<p class="muted">No orders yet.</p>';
      return;
    }
    mount.innerHTML = `<div class="table-scroll"><table><thead><tr><th>Course</th><th>Amount Paid</th><th>Coupon</th><th>Date</th></tr></thead><tbody>
      ${orders.map(o => `<tr>
        <td>${o.image_emoji} ${o.title}</td>
        <td>${money(o.amount_paid != null ? o.amount_paid : o.list_price)}</td>
        <td>${o.coupon_code || '—'}</td>
        <td>${new Date(o.enrolled_at).toLocaleDateString('en-IN')}</td>
      </tr>`).join('')}
    </tbody></table></div>`;
  } catch (e) {
    mount.innerHTML = `<p class="muted">${e.message}</p>`;
  }
}

document.addEventListener('DOMContentLoaded', () => {
  if (!requireLogin()) return;
  const user = Auth.getUser();
  const greeting = document.getElementById('greeting');
  if (greeting && user) greeting.textContent = `Welcome back, ${user.name.split(' ')[0]}`;
  loadMyCourses();
  loadOrders();
  setupTestimonialForm();
});
