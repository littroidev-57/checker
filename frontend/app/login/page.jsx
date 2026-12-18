'use client';

import { useState } from 'react';

export default function LoginPage() {
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    if (!password) return;
    setError('');
    setLoading(true);

    try {
      const res = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Login failed.');
      window.location.replace('/');
    } catch (err) {
      setError(err.message || 'Login failed.');
      setPassword('');
      setLoading(false);
    }
  }

  return (
    <div className="container login-container">
      <header className="header">
        <div>
          <h1>Email Checker</h1>
          <p className="subtitle">Log in to continue</p>
        </div>
      </header>

      <section className="card">
        <form onSubmit={handleSubmit}>
          <label htmlFor="password" className="input-label">
            Password
          </label>
          <div className="input-row">
            <input
              id="password"
              name="password"
              type="password"
              autoComplete="current-password"
              autoFocus
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
            <button className="submit-btn" type="submit" disabled={loading}>
              {loading ? 'Logging in...' : 'Log In'}
            </button>
          </div>
        </form>
      </section>

      {error && (
        <div className="error-banner" role="alert">
          {error}
        </div>
      )}
    </div>
  );
}
