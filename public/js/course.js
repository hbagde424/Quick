'use strict';

function getCourseId() {
  const params = new URLSearchParams(window.location.search);
  return params.get('id');
}

let appliedCoupon = null;

async function validateCoupon() {
  const input = document.getElementById('coupon-input');
  const msg = document.getElementById('coupon-msg');
  const code = input.value.trim();
  if (!code) return;
  try {
    const res = await Api.post('/api/coupons/validate', { code });
    appliedCoupon = res;
    msg.textContent = `"${res.code}" applied — ${res.percent_off}% off`;
    msg.className = 'coupon-applied';
    updatePriceDisplay();
  } catch (e) {
    appliedCoupon = null;
    msg.textContent = e.message;
    msg.className = 'coupon-applied';
    msg.style.color = 'var(--pen-red)';
  }
}

function updatePriceDisplay() {
  const priceEl = document.getElementById('display-price');
  if (!priceEl) return;
  const base = Number(priceEl.dataset.base);
  if (appliedCoupon) {
    const final = Math.round(base * (1 - appliedCoupon.percent_off / 100));
    priceEl.innerHTML = `<span style="text-decoration:line-through;color:var(--ink-soft);font-size:1rem;">${money(base)}</span> ${money(final)}`;
  } else {
    priceEl.textContent = money(base);
  }
}

async function enroll(courseId, btn) {
  if (!Auth.isLoggedIn()) {
    window.location.href = `/login.html?next=/course.html?id=${courseId}`;
    return;
  }
  btn.disabled = true;
  btn.textContent = 'Enrolling…';
  try {
    const res = await Api.post(`/api/enroll/${courseId}`, appliedCoupon ? { couponCode: appliedCoupon.code } : {});
    showToast(res.message || 'Enrolled successfully!');
    btn.textContent = '✓ Enrolled — Go to My Courses';
    btn.onclick = () => (window.location.href = '/dashboard.html');
    btn.disabled = false;
    loadLessons(courseId, true);
    checkCertificate(courseId);
  } catch (e) {
    showToast(e.message, true);
    btn.textContent = 'Enroll Now';
    btn.disabled = false;
  }
}

async function loadLessons(courseId) {
  const mount = document.getElementById('lessons-mount');
  if (!mount) return;
  try {
    const { lessons, enrolled } = await Api.get(`/api/courses/${courseId}/lessons`);
    if (!lessons.length) {
      mount.innerHTML = '<p class="muted">Lessons for this batch will be added soon.</p>';
      return;
    }
    mount.innerHTML = `<div class="lesson-list">${lessons.map(l => `
      <div class="lesson-item ${l.completed ? 'done' : ''} ${l.unlocked ? '' : 'locked'}" data-lesson="${l.id}">
        <div class="lesson-check ${l.completed ? 'done' : ''} ${l.unlocked && enrolled ? '' : 'lock'}" ${l.unlocked && enrolled ? `data-toggle="${l.id}"` : ''}>${l.completed ? '✓' : (l.unlocked ? '' : '🔒')}</div>
        <div>
          <div class="lesson-title">${l.title}${l.is_preview ? '<span class="preview-badge">FREE PREVIEW</span>' : ''}</div>
          ${l.unlocked ? (l.content ? `<p class="lesson-content">${l.content}</p>` : '') : `<p class="lesson-content">Enroll to unlock this lesson.</p>`}
        </div>
      </div>`).join('')}</div>`;
    if (enrolled) {
      mount.querySelectorAll('[data-toggle]').forEach(el => {
        el.addEventListener('click', async () => {
          if (el.classList.contains('done')) return;
          try {
            await Api.post(`/api/lessons/${el.dataset.toggle}/complete`);
            el.classList.add('done');
            el.textContent = '✓';
            el.closest('.lesson-item').classList.add('done');
            showToast('Marked complete');
            checkCertificate(courseId);
          } catch (e) {
            showToast(e.message, true);
          }
        });
      });
    }
  } catch {
    mount.innerHTML = '<p class="muted">Could not load lessons.</p>';
  }
}

async function checkCertificate(courseId) {
  const mount = document.getElementById('certificate-mount');
  if (!mount || !Auth.isLoggedIn()) return;
  try {
    const cert = await Api.get(`/api/courses/${courseId}/certificate`);
    if (cert.eligible) {
      mount.innerHTML = `<a href="/certificate.html?courseId=${courseId}" class="btn btn-accent btn-block">🎓 Get Your Certificate</a>`;
    } else if (cert.lesson_total > 0) {
      mount.innerHTML = `<p class="muted">${cert.lesson_done}/${cert.lesson_total} lessons done — finish all to unlock your certificate.</p>`;
    }
  } catch { /* not enrolled yet — ignore */ }
}

async function loadWishlistState(courseId, btn) {
  if (!Auth.isLoggedIn()) return;
  try {
    const { courses } = await Api.get('/api/wishlist');
    const isSaved = courses.some(c => c.id === courseId);
    btn.classList.toggle('active', isSaved);
    btn.textContent = isSaved ? '♥' : '♡';
    btn.dataset.saved = isSaved ? '1' : '0';
  } catch { /* ignore */ }
}

function setupWishlistButton(courseId) {
  const btn = document.getElementById('wishlist-btn');
  if (!btn) return;
  if (!Auth.isLoggedIn()) {
    btn.addEventListener('click', () => (window.location.href = `/login.html?next=/course.html?id=${courseId}`));
    return;
  }
  loadWishlistState(courseId, btn);
  btn.addEventListener('click', async () => {
    const saved = btn.dataset.saved === '1';
    try {
      if (saved) await Api.del(`/api/wishlist/${courseId}`);
      else await Api.post(`/api/wishlist/${courseId}`);
      btn.dataset.saved = saved ? '0' : '1';
      btn.classList.toggle('active', !saved);
      btn.textContent = saved ? '♡' : '♥';
      showToast(saved ? 'Removed from wishlist' : 'Added to wishlist');
    } catch (e) {
      showToast(e.message, true);
    }
  });
}

function renderStarInput() {
  const mount = document.getElementById('star-input');
  if (!mount) return;
  let selected = 0;
  mount.innerHTML = [1, 2, 3, 4, 5].map(n => `<span data-n="${n}">★</span>`).join('');
  const spans = mount.querySelectorAll('span');
  spans.forEach(s => {
    s.addEventListener('click', () => {
      selected = Number(s.dataset.n);
      spans.forEach(x => x.classList.toggle('active', Number(x.dataset.n) <= selected));
      mount.dataset.selected = selected;
    });
  });
}

async function loadReviews(courseId) {
  const mount = document.getElementById('reviews-mount');
  if (!mount) return;
  try {
    const { reviews } = await Api.get(`/api/courses/${courseId}/reviews`);
    if (!reviews.length) {
      mount.innerHTML = '<p class="muted">No reviews yet — be the first to review after enrolling.</p>';
      return;
    }
    mount.innerHTML = reviews.map(r => `
      <div class="review-card">
        <div class="review-stars">${'★'.repeat(r.rating)}${'☆'.repeat(5 - r.rating)}</div>
        ${r.comment ? `<p style="margin:6px 0;">${r.comment}</p>` : ''}
        <div class="muted">${r.user_name} · ${new Date(r.created_at).toLocaleDateString('en-IN')}</div>
      </div>`).join('');
  } catch {
    mount.innerHTML = '<p class="muted">Could not load reviews.</p>';
  }
}

function setupReviewForm(courseId) {
  const form = document.getElementById('review-form');
  if (!form) return;
  const msg = document.getElementById('review-msg');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    msg.className = 'form-msg';
    const rating = Number(document.getElementById('star-input').dataset.selected || 0);
    if (!rating) {
      msg.textContent = 'Please select a star rating.';
      msg.className = 'form-msg error';
      return;
    }
    const comment = new FormData(form).get('comment');
    try {
      await Api.post(`/api/courses/${courseId}/reviews`, { rating, comment });
      msg.textContent = 'Thanks for your review!';
      msg.className = 'form-msg success';
      form.reset();
      loadReviews(courseId);
    } catch (err) {
      msg.textContent = err.message;
      msg.className = 'form-msg error';
    }
  });
}

async function init() {
  const mount = document.getElementById('course-detail');
  const id = getCourseId();
  if (!id) {
    mount.innerHTML = '<p class="muted">No course specified.</p>';
    return;
  }
  try {
    const { course: c } = await Api.get(`/api/courses/${id}`);
    const off = Math.round(((c.mrp - c.price) / c.mrp) * 100);
    mount.innerHTML = `
      <p class="eyebrow">${c.category}</p>
      <div style="display:grid;grid-template-columns:1fr 320px;gap:40px;align-items:start;">
        <div>
          <div style="font-size:3rem;margin-bottom:8px;">${c.image_emoji}</div>
          <h1>${c.title}</h1>
          <p class="lead">${c.description}</p>
          <div class="mb-6">${stars(c.rating_avg, c.rating_count)}</div>
          <p class="muted">${c.lessons} lessons · Lifetime access</p>

          <div class="section" style="padding:24px 0 0;">
            <h2>Lessons</h2>
            <div id="lessons-mount"><p class="muted">Loading…</p></div>
          </div>

          <div class="section" style="padding:24px 0 0;">
            <h2>Reviews</h2>
            <div id="reviews-mount"><p class="muted">Loading…</p></div>
            <div class="form-card" style="margin-top:20px;max-width:480px;">
              <p class="eyebrow">Leave a review</p>
              <div class="form-msg" id="review-msg"></div>
              <form id="review-form">
                <div class="star-input" id="star-input"></div>
                <div class="field"><textarea name="comment" rows="2" placeholder="Optional comment"></textarea></div>
                <button class="btn btn-primary" type="submit">Submit Review</button>
                <p class="muted" style="margin-top:8px;">You need to be enrolled in this course to review it.</p>
              </form>
            </div>
          </div>
        </div>

        <div class="form-card">
          <button class="wishlist-btn" id="wishlist-btn" type="button" style="position:static;margin-bottom:14px;width:100%;border-radius:8px;">♡ Save to Wishlist</button>
          <div class="price-row" style="margin-bottom:4px;">
            <span class="price-now" style="font-size:1.6rem;" id="display-price" data-base="${c.price}">${money(c.price)}</span>
            <span class="price-mrp">${money(c.mrp)}</span>
          </div>
          <p class="price-off" style="margin-bottom:18px;">${off}% off — limited time</p>
          <div class="coupon-row">
            <input type="text" id="coupon-input" placeholder="Coupon code">
            <button class="btn btn-sm" type="button" id="coupon-btn">Apply</button>
          </div>
          <p id="coupon-msg"></p>
          <button class="btn btn-primary btn-block" id="enroll-btn">Enroll Now</button>
          <div id="certificate-mount" style="margin-top:14px;"></div>
        </div>
      </div>
    `;
    document.getElementById('enroll-btn').addEventListener('click', (e) => enroll(c.id, e.target));
    document.getElementById('coupon-btn').addEventListener('click', validateCoupon);
    renderStarInput();
    loadLessons(c.id);
    loadReviews(c.id);
    setupReviewForm(c.id);
    setupWishlistButton(c.id);
    checkCertificate(c.id);
  } catch (e) {
    mount.innerHTML = `<p class="muted">Course not found.</p>`;
  }
}

document.addEventListener('DOMContentLoaded', init);
