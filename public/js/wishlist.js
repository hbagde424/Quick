'use strict';

function requireLogin() {
  if (!Auth.isLoggedIn()) {
    window.location.href = '/login.html?next=/wishlist.html';
    return false;
  }
  return true;
}

function courseCard(c) {
  const off = Math.round(((c.mrp - c.price) / c.mrp) * 100);
  return `
    <div class="card">
      <button class="wishlist-btn active" data-remove="${c.id}" title="Remove from wishlist">♥</button>
      <a href="/course.html?id=${c.id}">
        <span class="badge">${c.category}</span>
        <div class="emoji">${c.image_emoji}</div>
        <h3>${c.title}</h3>
        <p>${c.description}</p>
        <div class="price-row">
          <span class="price-now">${money(c.price)}</span>
          <span class="price-mrp">${money(c.mrp)}</span>
          <span class="price-off">${off}% off</span>
        </div>
      </a>
    </div>`;
}

async function loadWishlist() {
  const grid = document.getElementById('wishlist-grid');
  try {
    const { courses } = await Api.get('/api/wishlist');
    if (!courses.length) {
      grid.innerHTML = `
        <div class="empty-state" style="grid-column:1/-1;">
          <div class="emoji">💔</div>
          <p>Your wishlist is empty.</p>
          <a href="/courses.html" class="btn btn-primary">Browse courses</a>
        </div>`;
      return;
    }
    grid.innerHTML = courses.map(courseCard).join('');
    grid.querySelectorAll('[data-remove]').forEach(btn => {
      btn.addEventListener('click', async (e) => {
        e.preventDefault();
        try {
          await Api.del(`/api/wishlist/${btn.dataset.remove}`);
          showToast('Removed from wishlist');
          loadWishlist();
        } catch (err) {
          showToast(err.message, true);
        }
      });
    });
  } catch (e) {
    grid.innerHTML = `<p class="muted">${e.message}</p>`;
  }
}

document.addEventListener('DOMContentLoaded', () => {
  if (!requireLogin()) return;
  loadWishlist();
});
