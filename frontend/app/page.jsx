'use client';

import { useEffect, useState } from 'react';

const SAMPLE_EMAILS = [
  'mohsinansari4843@gmail.com',
  'thevamp97@gmail.com',
  'vsm@littroi.com',
];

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

export default function HomePage() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const [history, setHistory] = useState([]);
  const [backendStatus, setBackendStatus] = useState({
    state: 'checking',
    text: 'Checking backend...',
  });

  useEffect(() => {
    let cancelled = false;
    async function checkBackend() {
      try {
        const res = await fetch('/api/version', { cache: 'no-store' });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (!cancelled) {
          setBackendStatus({
            state: 'online',
            text: `Backend Online · v${data.version}`,
          });
        }
      } catch {
        if (!cancelled) {
          setBackendStatus({
            state: 'offline',
            text: 'Backend Offline',
          });
        }
      }
    }
    checkBackend();
    return () => {
      cancelled = true;
    };
  }, []);

  async function runCheck(targetEmail) {
    const cleanEmail = targetEmail.trim();
    if (!cleanEmail) return;

    setError('');
    setLoading(true);

    try {
      const res = await fetch('/api/check_email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ to_email: cleanEmail }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || `Request failed with status ${res.status}`);
      }

      setResult(data);
      setHistory((prev) => [data, ...prev].slice(0, 10));
    } catch (err) {
      setError(err.message || 'Failed to check email');
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(e) {
    e.preventDefault();
    runCheck(email);
  }

  const verdict = result ? getVerdict(result) : null;

  return (
    <div className="container">
      <header className="header">
        <div>
          <h1>Email Checker</h1>
          <p className="subtitle">Check if an email address is working</p>
        </div>
        <div
          id="backend-status"
          className={`status-pill status-${backendStatus.state}`}
        >
          <span className="dot" />
          <span id="backend-status-text">{backendStatus.text}</span>
        </div>
      </header>

      <section className="card search-card">
        <form onSubmit={handleSubmit}>
          <label htmlFor="to-email" className="input-label">
            Email address
          </label>
          <div className="input-row">
            <input
              id="to-email"
              name="to_email"
              type="text"
              inputMode="email"
              placeholder="someone@gmail.com"
              autoComplete="off"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
            <button id="submit-btn" className="submit-btn" type="submit" disabled={loading}>
              {loading ? 'Checking...' : 'Check Email'}
            </button>
          </div>

          <div className="samples">
            <span>Try sample:</span>
            {SAMPLE_EMAILS.map((sample) => (
              <button
                key={sample}
                type="button"
                className="chip"
                onClick={() => {
                  setEmail(sample);
                  runCheck(sample);
                }}
              >
                {sample}
              </button>
            ))}
          </div>
        </form>
      </section>

      {error && (
        <div id="error-banner" className="error-banner" role="alert">
          {error}
        </div>
      )}

      {verdict && (
        <section id="result-section">
          <div id="verdict-card" className={`card verdict-card verdict-${verdict.cls}`}>
            <div className="verdict-top">
              <div>
                <div id="verdict-email" className="verdict-email">
                  {result.input}
                </div>
                <div id="verdict-status" className="verdict-status">
                  {verdict.label}
                </div>
              </div>
              <span id="verdict-badge" className={`badge badge-${verdict.cls}`}>
                {verdict.badge}
              </span>
            </div>
            <p id="verdict-reason" className="verdict-reason">
              {verdict.reason}
            </p>
          </div>
        </section>
      )}

      {history.length > 0 && (
        <section id="history-section" className="card history-card">
          <div className="raw-header">
            <h2>Recent Checks</h2>
            <button
              id="clear-history-btn"
              type="button"
              className="secondary-btn"
              onClick={() => setHistory([])}
            >
              Clear
            </button>
          </div>
          <div id="history-list" className="history-list">
            {history.map((item, idx) => {
              const itemVerdict = getVerdict(item);
              return (
                <button
                  key={`${item.input}-${idx}`}
                  type="button"
                  className="history-item"
                  onClick={() => setResult(item)}
                >
                  <span>{item.input}</span>
                  <span className={`badge badge-${itemVerdict.cls}`}>
                    {itemVerdict.label}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
