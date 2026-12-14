const form = document.getElementById('check-form');
const emailInput = document.getElementById('to-email');
const submitBtn = document.getElementById('submit-btn');
const submitLabel = document.getElementById('submit-label');
const errorBanner = document.getElementById('error-banner');
const resultSection = document.getElementById('result-section');
const statusPill = document.getElementById('backend-status');
const statusText = document.getElementById('backend-status-text');
const historySection = document.getElementById('history-section');
const historyList = document.getElementById('history-list');

const history = [];

async function checkBackendHealth() {
  try {
    const res = await fetch('/api/version');
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    statusPill.className = 'status-pill status-online';
    statusText.textContent = `Backend Online · v${data.version}`;
  } catch {
    statusPill.className = 'status-pill status-offline';
    statusText.textContent = 'Backend Offline';
  }
}

function getVerdict(data) {
  const reach = data.is_reachable || 'unknown';

  if (reach === 'safe') {
    return {
      cls: 'safe',
      label: 'Working',
      badge: 'WORKING',
      reason: 'Email is deliverable and safe to send to.',
    };
  }

  if (reach === 'invalid') {
    return {
      cls: 'invalid',
      label: 'Not Working',
      badge: 'NOT WORKING',
      reason: 'Email does not exist, is disabled, or cannot receive mail.',
    };
  }

  if (reach === 'risky') {
    const reasons = [];
    if (data.smtp?.is_catch_all) reasons.push('catch-all domain');
    if (data.smtp?.has_full_inbox) reasons.push('full inbox');
    if (data.misc?.is_disposable) reasons.push('disposable email');
    if (data.misc?.is_role_account) reasons.push('role account');
    const detail = reasons.length ? ` (${reasons.join(', ')})` : '';
    return {
      cls: 'risky',
      label: 'Not Confirmed',
      badge: 'RISKY',
      reason: `Cannot confirm if this mailbox works${detail}.`,
    };
  }

  return {
    cls: 'unknown',
    label: 'Unable to Verify',
    badge: 'UNKNOWN',
    reason: 'Mail server blocked or timed out during verification.',
  };
}

function renderResult(data) {
  resultSection.classList.remove('hidden');
  const verdict = getVerdict(data);

  const card = document.getElementById('verdict-card');
  card.className = `card verdict-card verdict-${verdict.cls}`;

  document.getElementById('verdict-email').textContent = data.input || '';
  document.getElementById('verdict-status').textContent = verdict.label;

  const badge = document.getElementById('verdict-badge');
  badge.className = `badge badge-${verdict.cls}`;
  badge.textContent = verdict.badge;

  document.getElementById('verdict-reason').textContent = verdict.reason;
}

function renderHistory() {
  if (!history.length) {
    historySection.classList.add('hidden');
    return;
  }
  historySection.classList.remove('hidden');
  historyList.innerHTML = '';

  for (const item of history) {
    const verdict = getVerdict(item);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'history-item';

    const emailSpan = document.createElement('span');
    emailSpan.textContent = item.input;

    const badge = document.createElement('span');
    badge.className = `badge badge-${verdict.cls}`;
    badge.textContent = verdict.label;

    btn.appendChild(emailSpan);
    btn.appendChild(badge);
    btn.addEventListener('click', () => renderResult(item));
    historyList.appendChild(btn);
  }
}

async function runCheck(email) {
  errorBanner.classList.add('hidden');
  submitBtn.disabled = true;
  submitLabel.textContent = 'Checking...';

  try {
    const res = await fetch('/api/check_email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ to_email: email }),
    });

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || `Request failed with status ${res.status}`);
    }

    renderResult(data);
    history.unshift(data);
    if (history.length > 10) history.pop();
    renderHistory();
  } catch (err) {
    errorBanner.textContent = err.message;
    errorBanner.classList.remove('hidden');
  } finally {
    submitBtn.disabled = false;
    submitLabel.textContent = 'Check Email';
  }
}

form.addEventListener('submit', (e) => {
  e.preventDefault();
  const email = emailInput.value.trim();
  if (email) runCheck(email);
});

for (const chip of document.querySelectorAll('.chip')) {
  chip.addEventListener('click', () => {
    emailInput.value = chip.dataset.email;
    runCheck(chip.dataset.email);
  });
}

document.getElementById('clear-history-btn').addEventListener('click', () => {
  history.length = 0;
  renderHistory();
});

checkBackendHealth();
