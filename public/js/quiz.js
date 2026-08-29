'use strict';

let currentQuiz = null;
let currentQuestions = [];
const selectedAnswers = {};

function renderQuestions() {
  const mount = document.getElementById('quiz-mount');
  const optLabels = { a: 'option_a', b: 'option_b', c: 'option_c', d: 'option_d' };
  mount.innerHTML = currentQuestions.map((q, i) => `
    <div class="quiz-q" data-q="${q.id}">
      <h3>${i + 1}. ${q.question}</h3>
      ${['a', 'b', 'c', 'd'].map(opt => `
        <label class="quiz-opt" data-opt="${opt}">
          <input type="radio" name="q${q.id}" value="${opt}"> ${q[optLabels[opt]]}
        </label>`).join('')}
    </div>`).join(`
    `) + `<button class="btn btn-primary" id="submit-quiz">Submit Quiz</button>`;

  mount.querySelectorAll('.quiz-opt').forEach(label => {
    label.addEventListener('click', () => {
      const qId = label.closest('.quiz-q').dataset.q;
      selectedAnswers[qId] = label.dataset.opt;
      label.closest('.quiz-q').querySelectorAll('.quiz-opt').forEach(l => l.classList.remove('selected'));
      label.classList.add('selected');
      label.querySelector('input').checked = true;
    });
  });

  document.getElementById('submit-quiz').addEventListener('click', submitQuiz);
}

async function submitQuiz() {
  if (!Auth.isLoggedIn()) {
    window.location.href = '/login.html?next=/quiz.html';
    return;
  }
  const btn = document.getElementById('submit-quiz');
  btn.disabled = true;
  btn.textContent = 'Submitting…';
  try {
    const res = await Api.post(`/api/quiz/${currentQuiz.id}/attempt`, { answers: selectedAnswers });
    showToast(`You scored ${res.score}/${res.total}!`);
    res.breakdown.forEach(b => {
      const qDiv = document.querySelector(`.quiz-q[data-q="${b.questionId}"]`);
      if (!qDiv) return;
      qDiv.querySelectorAll('.quiz-opt').forEach(l => {
        l.style.pointerEvents = 'none';
        if (l.dataset.opt === b.correctOption) l.classList.add('correct');
        else if (l.dataset.opt === b.given) l.classList.add('incorrect');
      });
    });
    btn.textContent = `Score: ${res.score}/${res.total}`;
    loadLeaderboard();
  } catch (e) {
    showToast(e.message, true);
    btn.disabled = false;
    btn.textContent = 'Submit Quiz';
  }
}

async function loadLeaderboard() {
  const mount = document.getElementById('leaderboard-mount');
  try {
    const { leaderboard } = await Api.get('/api/quiz/leaderboard');
    if (!leaderboard.length) {
      mount.innerHTML = '<p class="muted">No attempts yet — be the first!</p>';
      return;
    }
    mount.innerHTML = leaderboard.map((row, i) => `
      <div class="leaderboard-row">
        <span><span class="rank">#${i + 1}</span>${row.name}</span>
        <span>${row.score}/${row.total}</span>
      </div>`).join('');
  } catch {
    mount.innerHTML = '<p class="muted">Could not load leaderboard.</p>';
  }
}

async function init() {
  const mount = document.getElementById('quiz-mount');
  try {
    const { quiz, questions } = await Api.get('/api/quiz');
    currentQuiz = quiz;
    currentQuestions = questions;
    document.getElementById('quiz-title').textContent = quiz.title;
    document.getElementById('quiz-desc').textContent = quiz.description;
    if (!questions.length) {
      mount.innerHTML = '<p class="muted">No questions yet — check back soon.</p>';
      return;
    }
    if (!Auth.isLoggedIn()) {
      mount.innerHTML = `<div class="empty-state"><div class="emoji">🔒</div><p>Log in to attempt the quiz and appear on the leaderboard.</p><a href="/login.html?next=/quiz.html" class="btn btn-primary">Log in</a></div>`;
    } else {
      renderQuestions();
    }
  } catch (e) {
    mount.innerHTML = `<p class="muted">${e.message}</p>`;
  }
  loadLeaderboard();
}

document.addEventListener('DOMContentLoaded', init);
