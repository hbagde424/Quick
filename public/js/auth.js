'use strict';

function getNextUrl() {
  const params = new URLSearchParams(window.location.search);
  return params.get('next') || '/dashboard.html';
}

function wireLoginForm() {
  const form = document.getElementById('login-form');
  if (!form) return;
  const msg = document.getElementById('msg');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    msg.className = 'form-msg';
    const fd = new FormData(form);
    try {
      const { token, user } = await Api.post('/api/login', {
        email: fd.get('email'), password: fd.get('password'),
      });
      Auth.setSession(token, user);
      window.location.href = getNextUrl();
    } catch (err) {
      msg.textContent = err.message;
      msg.className = 'form-msg error';
    }
  });
}

function wireRegisterForm() {
  const form = document.getElementById('register-form');
  if (!form) return;
  const msg = document.getElementById('msg');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    msg.className = 'form-msg';
    const fd = new FormData(form);
    try {
      const { token, user } = await Api.post('/api/register', {
        name: fd.get('name'), email: fd.get('email'), password: fd.get('password'),
      });
      Auth.setSession(token, user);
      window.location.href = '/dashboard.html';
    } catch (err) {
      msg.textContent = err.message;
      msg.className = 'form-msg error';
    }
  });
}

document.addEventListener('DOMContentLoaded', () => {
  wireLoginForm();
  wireRegisterForm();
});
