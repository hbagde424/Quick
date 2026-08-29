// api.js — shared helpers loaded on every page.
'use strict';

const Api = {
  async request(method, path, body) {
    const token = localStorage.getItem('qt_token');
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers['Authorization'] = `Bearer ${token}`;
    const res = await fetch(path, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });
    let data = {};
    try { data = await res.json(); } catch { /* no body */ }
    if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
    return data;
  },
  get(path) { return this.request('GET', path); },
  post(path, body) { return this.request('POST', path, body); },
  del(path) { return this.request('DELETE', path); },
};

const Auth = {
  getUser() {
    try { return JSON.parse(localStorage.getItem('qt_user') || 'null'); } catch { return null; }
  },
  setSession(token, user) {
    localStorage.setItem('qt_token', token);
    localStorage.setItem('qt_user', JSON.stringify(user));
  },
  clear() {
    localStorage.removeItem('qt_token');
    localStorage.removeItem('qt_user');
  },
  isLoggedIn() { return !!localStorage.getItem('qt_token'); },
  async logout() {
    try { await Api.post('/api/logout'); } catch { /* ignore */ }
    this.clear();
    window.location.href = '/index.html';
  },
};

function showToast(message, isError = false) {
  let toast = document.querySelector('.toast');
  if (!toast) {
    toast = document.createElement('div');
    toast.className = 'toast';
    document.body.appendChild(toast);
  }
  toast.textContent = message;
  toast.classList.toggle('error', isError);
  toast.classList.add('show');
  clearTimeout(toast._timer);
  toast._timer = setTimeout(() => toast.classList.remove('show'), 3200);
}

function money(n) {
  return '₹' + Number(n).toLocaleString('en-IN');
}

function stars(avg, count) {
  if (!avg) return `<span class="muted">No ratings yet</span>`;
  const full = Math.round(avg);
  return `<span class="star-rating">${'★'.repeat(full)}${'☆'.repeat(5 - full)}</span> <span class="muted">${avg} (${count})</span>`;
}

function renderNav() {
  const mount = document.getElementById('nav-mount');
  if (!mount) return;
  const user = Auth.getUser();
  const path = window.location.pathname;
  const active = (p) => (path === p || path === p + '.html' ? ' style="color:var(--accent-dark)"' : '');

  mount.innerHTML = `
    <nav class="nav">
      <div class="nav-inner">
        <a class="brand" href="/index.html">
          <span class="mark">QT</span> Quick Tricks
        </a>
        <div class="nav-links" id="nav-links">
          <a href="/index.html"${active('/')}>Home</a>
          <a href="/courses.html"${active('/courses')}>Courses</a>
          <a href="/quiz.html"${active('/quiz')}>Daily Quiz</a>
          ${user ? `<a href="/wishlist.html"${active('/wishlist')}>Wishlist</a>` : ''}
          ${user ? `<a href="/dashboard.html"${active('/dashboard')}>My Courses</a>` : ''}
          ${user ? `<a href="/profile.html"${active('/profile')}>Profile</a>` : ''}
          ${user && user.is_admin ? `<a href="/admin.html"${active('/admin')}>Admin</a>` : ''}
          ${user
            ? `<a href="#" id="nav-logout">Logout (${user.name.split(' ')[0]})</a>`
            : `<a href="/login.html" class="nav-cta">Login</a>`}
        </div>
        <button class="nav-toggle" id="nav-toggle" aria-label="Menu">☰</button>
      </div>
    </nav>`;

  const logoutLink = document.getElementById('nav-logout');
  if (logoutLink) {
    logoutLink.addEventListener('click', (e) => {
      e.preventDefault();
      Auth.logout();
    });
  }

  const toggleBtn = document.getElementById('nav-toggle');
  const links = document.getElementById('nav-links');
  if (toggleBtn && links) {
    toggleBtn.addEventListener('click', () => links.classList.toggle('open'));
  }
}

document.addEventListener('DOMContentLoaded', renderNav);

// ---------- PWA: service worker + "Install App" prompt ----------
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/service-worker.js').catch(() => { /* offline support unavailable — non-fatal */ });
  });
}

let deferredInstallPrompt = null;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredInstallPrompt = e;
  showInstallButton();
});
window.addEventListener('appinstalled', () => {
  deferredInstallPrompt = null;
  const btn = document.getElementById('install-app-btn');
  if (btn) btn.remove();
});

function showInstallButton() {
  if (document.getElementById('install-app-btn')) return;
  const btn = document.createElement('button');
  btn.id = 'install-app-btn';
  btn.className = 'install-fab';
  btn.type = 'button';
  btn.textContent = '⬇ Install App';
  btn.addEventListener('click', async () => {
    if (!deferredInstallPrompt) return;
    deferredInstallPrompt.prompt();
    await deferredInstallPrompt.userChoice;
    deferredInstallPrompt = null;
    btn.remove();
  });
  document.body.appendChild(btn);
}
