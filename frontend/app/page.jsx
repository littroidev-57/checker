'use client';

import { useCallback, useEffect, useState } from 'react';
import Header from '../components/Header';
import SingleCheckForm from '../components/SingleCheckForm';
import BulkCheckForm from '../components/BulkCheckForm';
import VerdictCard from '../components/VerdictCard';
import HistoryCard from '../components/HistoryCard';
import { HISTORY_STORAGE_KEY, MAX_HISTORY_ITEMS } from '../lib/emailChecker';

export default function HomePage() {
  const [mode, setMode] = useState('single');
  const [singleLoading, setSingleLoading] = useState(false);
  const [bulkRunning, setBulkRunning] = useState(false);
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

  const handleResult = useCallback((data) => {
    setResult(data);
    setHistory((prev) => [data, ...prev].slice(0, MAX_HISTORY_ITEMS));
  }, []);

  async function handleLogout() {
    await fetch('/api/logout', { method: 'POST' }).catch(() => {});
    window.location.replace('/login');
  }

  return (
    <div className="container">
      <Header backendStatus={backendStatus} onLogout={handleLogout} />

      <section className="card search-card">
        <div className="mode-tabs" role="tablist" aria-label="Check mode">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'single'}
            className={`mode-tab ${mode === 'single' ? 'mode-tab-active' : ''}`}
            onClick={() => setMode('single')}
          >
            Single Email
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'bulk'}
            className={`mode-tab ${mode === 'bulk' ? 'mode-tab-active' : ''}`}
            onClick={() => setMode('bulk')}
          >
            Bulk (Paste / CSV)
          </button>
        </div>

        <div hidden={mode !== 'single'}>
          <SingleCheckForm
            disabled={bulkRunning}
            loading={singleLoading}
            onLoadingChange={setSingleLoading}
            onResult={handleResult}
            onError={setError}
          />
        </div>

        <div hidden={mode !== 'bulk'}>
          <BulkCheckForm
            singleLoading={singleLoading}
            running={bulkRunning}
            onRunningChange={setBulkRunning}
            onResult={handleResult}
            onError={setError}
          />
        </div>
      </section>

      {error && (
        <div id="error-banner" className="error-banner" role="alert">
          {error}
        </div>
      )}

      <VerdictCard result={result} />

      <HistoryCard
        history={history}
        onSelect={setResult}
        onClear={() => setHistory([])}
      />
    </div>
  );
}
