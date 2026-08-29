'use strict';

let allCourses = [];
let activeCategory = 'All';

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

function render(list) {
  const grid = document.getElementById('course-grid');
  if (!list.length) {
    grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1;"><div class="emoji">🔍</div><p>No courses match your search.</p></div>`;
    return;
  }
  grid.innerHTML = list.map(courseCard).join('');
}

function applyFilters() {
  const q = document.getElementById('search').value.toLowerCase().trim();
  const filtered = allCourses.filter(c => {
    const matchesCategory = activeCategory === 'All' || c.category === activeCategory;
    const matchesSearch =
      c.title.toLowerCase().includes(q) ||
      c.category.toLowerCase().includes(q) ||
      c.description.toLowerCase().includes(q);
    return matchesCategory && matchesSearch;
  });
  render(filtered);
}

function renderFilters() {
  const categories = ['All', ...new Set(allCourses.map(c => c.category))];
  const mount = document.getElementById('category-filters');
  mount.innerHTML = categories.map(cat =>
    `<button class="chip${cat === activeCategory ? ' active' : ''}" data-cat="${cat}">${cat}</button>`
  ).join('');
  mount.querySelectorAll('.chip').forEach(btn => {
    btn.addEventListener('click', () => {
      activeCategory = btn.dataset.cat;
      mount.querySelectorAll('.chip').forEach(b => b.classList.toggle('active', b === btn));
      applyFilters();
    });
  });
}

async function init() {
  const grid = document.getElementById('course-grid');
  try {
    const { courses } = await Api.get('/api/courses');
    allCourses = courses;
    renderFilters();
    render(allCourses);
  } catch (e) {
    grid.innerHTML = `<p class="muted">Could not load courses (${e.message})</p>`;
  }

  document.getElementById('search').addEventListener('input', applyFilters);
}

document.addEventListener('DOMContentLoaded', init);
