'use strict';

function getCourseId() {
  return new URLSearchParams(window.location.search).get('courseId');
}

async function init() {
  const mount = document.getElementById('cert-mount');
  if (!Auth.isLoggedIn()) {
    window.location.href = '/login.html';
    return;
  }
  const courseId = getCourseId();
  if (!courseId) {
    mount.innerHTML = '<p class="muted">No course specified.</p>';
    return;
  }
  try {
    const cert = await Api.get(`/api/courses/${courseId}/certificate`);
    if (!cert.eligible) {
      mount.innerHTML = `
        <div class="empty-state">
          <div class="emoji">🎓</div>
          <p>Not eligible yet — you've completed ${cert.lesson_done}/${cert.lesson_total} lessons.</p>
          <a href="/course.html?id=${courseId}" class="btn btn-primary">Continue course</a>
        </div>`;
      return;
    }
    const date = cert.completed_at ? new Date(cert.completed_at).toLocaleDateString('en-IN', { year: 'numeric', month: 'long', day: 'numeric' }) : '';
    mount.innerHTML = `
      <div class="certificate">
        <p class="cert-eyebrow">CERTIFICATE OF COMPLETION</p>
        <p class="muted">Quick Tricks by Sahil Sir</p>
        <h1>This is to certify that</h1>
        <div class="cert-name">${cert.student_name}</div>
        <p>has successfully completed the course</p>
        <p class="cert-course">${cert.course_title}</p>
        <p class="muted">Completed on ${date}</p>
      </div>
      <div class="center no-print" style="margin-top:24px;">
        <button class="btn btn-primary" onclick="window.print()">🖨️ Print / Save as PDF</button>
      </div>`;
  } catch (e) {
    mount.innerHTML = `<p class="muted">${e.message}</p>`;
  }
}

document.addEventListener('DOMContentLoaded', init);
