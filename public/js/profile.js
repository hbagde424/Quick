'use strict';

function requireLogin() {
  if (!Auth.isLoggedIn()) {
    window.location.href = '/login.html?next=/profile.html';
    return false;
  }
  return true;
}

function init() {
  if (!requireLogin()) return;
  const user = Auth.getUser();
  document.getElementById('name-input').value = user.name;
  document.getElementById('email-input').value = user.email;

  document.getElementById('name-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const msg = document.getElementById('name-msg');
    msg.className = 'form-msg';
    try {
      const { user: updated } = await Api.request('PUT', '/api/me', { name: document.getElementById('name-input').value });
      const token = localStorage.getItem('qt_token');
      Auth.setSession(token, updated);
      msg.textContent = 'Name updated.';
      msg.className = 'form-msg success';
    } catch (err) {
      msg.textContent = err.message;
      msg.className = 'form-msg error';
    }
  });

  document.getElementById('password-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const msg = document.getElementById('password-msg');
    msg.className = 'form-msg';
    const fd = new FormData(e.target);
    try {
      await Api.post('/api/me/password', {
        currentPassword: fd.get('currentPassword'),
        newPassword: fd.get('newPassword'),
      });
      msg.textContent = 'Password updated.';
      msg.className = 'form-msg success';
      e.target.reset();
    } catch (err) {
      msg.textContent = err.message;
      msg.className = 'form-msg error';
    }
  });
}

document.addEventListener('DOMContentLoaded', init);
