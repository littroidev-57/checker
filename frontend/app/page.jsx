'use client';

import { useEffect, useState } from 'react';



const HISTORY_STORAGE_KEY = 'email-checker-history';
const MAX_HISTORY_ITEMS = 100;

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
  const [historyReady, setHistoryReady] = useState(false);
  const [backendStatus, setBackendStatus] = useState({
    state: 'checking',
    text: 'Checking backend...',
  });

  useEffect(() => {
    try {
      const saved = localStorage.getItem(HISTORY_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          setHistory(parsed.filter((item) => item && typeof item.input === 'string'));
        }
      }
    } catch {
      // Ignore storage errors (e.g. private browsing or invalid JSON).
    } finally {
      setHistoryReady(true);
    }
  }, []);

  useEffect(() => {
    if (!historyReady) return;
    try {
      if (history.length === 0) {
        localStorage.removeItem(HISTORY_STORAGE_KEY);
      } else {
        localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(history));
      }
    } catch {
      // Ignore storage quota or access errors.
    }
  }, [history, historyReady]);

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

      if (res.status === 401) {
        window.location.replace('/login');
        return;
      }

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || `Request failed with status ${res.status}`);
      }

      setResult(data);
      setHistory((prev) => [data, ...prev].slice(0, MAX_HISTORY_ITEMS));
    } catch (err) {
      setError(err.message || 'Failed to check email');
    } finally {
      setLoading(false);
    }
  }

  async function handleLogout() {
    await fetch('/api/logout', { method: 'POST' }).catch(() => {});
    window.location.replace('/login');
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
        <div className="header-actions">
          <div
            id="backend-status"
            className={`status-pill status-${backendStatus.state}`}
          >
            <span className="dot" />
            <span id="backend-status-text">{backendStatus.text}</span>
          </div>
          <button type="button" className="secondary-btn" onClick={handleLogout}>
            Log Out
          </button>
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
