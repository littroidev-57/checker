'use client';

import { useState } from 'react';
import { requestEmailCheck } from '../lib/emailChecker';

export default function SingleCheckForm({
  disabled,
  loading,
  onLoadingChange,
  onResult,
  onError,
}) {
  const [email, setEmail] = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    const cleanEmail = email.trim();
    if (!cleanEmail) return;

    onError('');
    onLoadingChange(true);

    try {
      const data = await requestEmailCheck(cleanEmail);
      onResult(data);
    } catch (err) {
      if (err.isAuth) return;
      onError(err.message || 'Failed to check email');
    } finally {
      onLoadingChange(false);
    }
  }

  return (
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
        <button
          id="submit-btn"
          className="submit-btn"
          type="submit"
          disabled={loading || disabled}
        >
          {loading ? 'Checking...' : 'Check Email'}
        </button>
      </div>
    </form>
  );
}
