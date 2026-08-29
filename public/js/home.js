'use strict';

function courseCard(c) {
  const off = Math.round(((c.mrp - c.price) / c.mrp) * 100);
  return `
    <a class="card" href="/course.html?id=${c.id}">
      <span class="badge">${c.category}</span>
      <div class="emoji">${c.image_emoji}</div>
      <h3>${c.title}</h3>
      <p>${c.description}</p>
      <div class="mb-6">${stars(c.rating_avg, c.rating_count)}</div>
      <div class="price-row">
        <span class="price-now">${money(c.price)}</span>
        <span class="price-mrp">${money(c.mrp)}</span>
        <span class="price-off">${off}% off</span>
      </div>
    </a>`;
}

async function loadCourses() {
  const grid = document.getElementById('course-grid');
  try {
    const { courses } = await Api.get('/api/courses');
    if (!courses.length) {
      grid.innerHTML = '<p class="muted">No courses yet.</p>';
      return;
    }
    grid.innerHTML = courses.slice(0, 6).map(courseCard).join('');
    const statEl = document.getElementById('stat-courses');
    if (statEl) statEl.textContent = courses.length + '+';
  } catch (e) {
    grid.innerHTML = `<p class="muted">Could not load courses (${e.message})</p>`;
  }
}

async function loadTestimonials() {
  const grid = document.getElementById('testi-grid');
  try {
    const { testimonials } = await Api.get('/api/testimonials');
    if (!testimonials.length) {
      grid.innerHTML = '<p class="muted">No testimonials yet.</p>';
      return;
    }
    grid.innerHTML = testimonials.slice(0, 6).map(t => `
      <div class="testi-card">
        <p>"${t.message.replace(/</g, '&lt;')}"</p>
        <div class="testi-name">— ${t.name}</div>
      </div>`).join('');
  } catch (e) {
    grid.innerHTML = `<p class="muted">Could not load testimonials.</p>`;
  }
}

function setupContactForm() {
  const form = document.getElementById('contact-form');
  const msg = document.getElementById('contact-msg');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    msg.className = 'form-msg';
    const fd = new FormData(form);
    try {
      await Api.post('/api/contact', {
        name: fd.get('name'), email: fd.get('email'), message: fd.get('message'),
      });
      msg.textContent = 'Thanks — we\u2019ll get back to you soon.';
      msg.className = 'form-msg success';
      form.reset();
    } catch (err) {
      msg.textContent = err.message;
      msg.className = 'form-msg error';
    }
  });
}

// Signature interactive element: instant "square a number ending in 5" trick.
function setupTrickDemo() {
  const input = document.getElementById('trick-input');
  const btn = document.getElementById('trick-btn');
  const steps = document.getElementById('trick-steps');

  btn.addEventListener('click', () => {
    const n = parseInt(input.value, 10);
    steps.innerHTML = '';
    if (isNaN(n) || n < 5 || n % 10 !== 5) {
      steps.innerHTML = `<div class="step" style="animation-delay:0s">Try a number ending in 5, like 25, 35, or 65.</div>`;
      return;
    }
    const firstDigits = Math.floor(n / 10); // e.g. 35 -> 3
    const product = firstDigits * (firstDigits + 1);
    const result = `${product}25`;
    const lines = [
      `Step 1 — Take the digit(s) before 5: ${firstDigits}`,
      `Step 2 — Multiply it by the next number: ${firstDigits} × ${firstDigits + 1} = ${product}`,
      `Step 3 — Stick "25" on the end → ${product}25`,
    ];
    lines.forEach((line, i) => {
      const div = document.createElement('div');
      div.className = 'step';
      div.style.animationDelay = `${i * 0.28}s`;
      div.textContent = line;
      steps.appendChild(div);
    });
    const resDiv = document.createElement('div');
    resDiv.className = 'step result';
    resDiv.style.animationDelay = `${lines.length * 0.28}s`;
    resDiv.textContent = `${n}² = ${result}`;
    steps.appendChild(resDiv);
  });
}

document.addEventListener('DOMContentLoaded', () => {
  loadCourses();
  loadTestimonials();
  setupContactForm();
  setupTrickDemo();
});
