'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_BULK_LIMIT,
  DEFAULT_DELAY_MS,
  MAX_BULK_LIMIT,
  downloadCsv,
  extractEmails,
  requestEmailCheck,
  sleep,
} from '../lib/emailChecker';

const EMPTY_PROGRESS = {
  total: 0,
  done: 0,
  safe: 0,
  invalid: 0,
  risky: 0,
  unknown: 0,
  failed: 0,
  currentEmail: '',
};

export default function BulkCheckForm({
  singleLoading,
  running,
  onRunningChange,
  onResult,
  onError,
}) {
  const [bulkText, setBulkText] = useState('');
  const [uploadedFileName, setUploadedFileName] = useState('');
  const [bulkLimit, setBulkLimit] = useState(DEFAULT_BULK_LIMIT);
  const [bulkDelayMs, setBulkDelayMs] = useState(DEFAULT_DELAY_MS);
  const [progress, setProgress] = useState(EMPTY_PROGRESS);
  const [bulkResults, setBulkResults] = useState([]);
  const [statusNote, setStatusNote] = useState('');

  const abortRef = useRef(null);
  const fileInputRef = useRef(null);

  const parsedBulk = useMemo(() => extractEmails(bulkText), [bulkText]);
  const effectiveLimit = useMemo(() => {
    const n = Number(bulkLimit);
    if (!Number.isFinite(n) || n < 1) return 1;
    return Math.min(Math.floor(n), MAX_BULK_LIMIT);
  }, [bulkLimit]);
  const emailsToCheck = useMemo(
    () => parsedBulk.emails.slice(0, effectiveLimit),
    [parsedBulk.emails, effectiveLimit]
  );

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  async function handleCsvUpload(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    onError('');
    try {
      const text = await file.text();
      setBulkText(text);
      setUploadedFileName(file.name);
      setStatusNote('');
    } catch {
      onError('Could not read the selected file.');
    } finally {
      e.target.value = '';
    }
  }

  function handleClear() {
    setBulkText('');
    setUploadedFileName('');
    setStatusNote('');
    setBulkResults([]);
    setProgress(EMPTY_PROGRESS);
    if (fileInputRef.current) fileInputRef.current.value = '';
  }

  function handleStop() {
    abortRef.current?.abort();
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (running) return;

    if (emailsToCheck.length === 0) {
      onError('No valid email addresses found. Paste emails or upload a CSV file.');
      return;
    }

    onError('');
    setStatusNote('');
    setBulkResults([]);

    const controller = new AbortController();
    abortRef.current = controller;
    onRunningChange(true);

    const delayMs = Math.max(0, Math.min(10_000, Number(bulkDelayMs) || 0));
    const nextProgress = { ...EMPTY_PROGRESS, total: emailsToCheck.length };
    setProgress({ ...nextProgress });

    let stoppedByUser = false;
    let stoppedByRateLimit = false;

    for (let i = 0; i < emailsToCheck.length; i += 1) {
      if (controller.signal.aborted) {
        stoppedByUser = true;
        break;
      }

      const target = emailsToCheck[i];
      nextProgress.currentEmail = target;
      setProgress({ ...nextProgress });

      try {
        const data = await requestEmailCheck(target, controller.signal);
        onResult(data);
        setBulkResults((prev) => [...prev, data]);

        const reach = data.is_reachable || 'unknown';
        if (reach === 'safe') nextProgress.safe += 1;
        else if (reach === 'invalid') nextProgress.invalid += 1;
        else if (reach === 'risky') nextProgress.risky += 1;
        else nextProgress.unknown += 1;
      } catch (err) {
        if (err.isAuth) {
          abortRef.current = null;
          onRunningChange(false);
          return;
        }
        if (err.name === 'AbortError') {
          stoppedByUser = true;
          break;
        }
        if (err.status === 429) {
          stoppedByRateLimit = true;
          onError(err.message || 'Rate limit reached. Paused bulk check.');
          break;
        }

        nextProgress.failed += 1;
        setBulkResults((prev) => [
          ...prev,
          { input: target, error: err.message || 'Verification failed' },
        ]);
      }

      nextProgress.done += 1;
      setProgress({ ...nextProgress });

      if (i < emailsToCheck.length - 1 && delayMs > 0 && !controller.signal.aborted) {
        await sleep(delayMs, controller.signal);
        if (controller.signal.aborted) {
          stoppedByUser = true;
          break;
        }
      }
    }

    nextProgress.currentEmail = '';
    setProgress({ ...nextProgress });
    onRunningChange(false);
    abortRef.current = null;

    if (stoppedByUser) {
      setStatusNote(`Stopped at ${nextProgress.done} of ${nextProgress.total}.`);
    } else if (stoppedByRateLimit) {
      setStatusNote(
        `Paused at ${nextProgress.done} of ${nextProgress.total} due to rate limit.`
      );
    } else {
      setStatusNote(`Completed ${nextProgress.done} of ${nextProgress.total}.`);
    }
  }

  const percentDone = progress.total
    ? Math.round((progress.done / progress.total) * 100)
    : 0;

  return (
    <form onSubmit={handleSubmit} className="bulk-form">
      <div className="bulk-label-row">
        <label htmlFor="bulk-emails" className="input-label">
          Paste emails or upload a CSV file
        </label>
        <div className="bulk-file-actions">
          <input
            ref={fileInputRef}
            id="csv-upload"
            type="file"
            accept=".csv,.txt,text/csv,text/plain"
            className="sr-only"
            onChange={handleCsvUpload}
            disabled={running}
          />
          <label
            htmlFor="csv-upload"
            className={`secondary-btn file-btn ${running ? 'disabled-btn' : ''}`}
          >
            Upload CSV
          </label>
          {(bulkText || uploadedFileName) && !running && (
            <button type="button" className="secondary-btn" onClick={handleClear}>
              Clear
            </button>
          )}
        </div>
      </div>

      {uploadedFileName && (
        <div className="file-pill">Loaded: {uploadedFileName}</div>
      )}

      <textarea
        id="bulk-emails"
        className="bulk-textarea"
        placeholder={'alice@example.com\nbob@example.com, carol@example.com'}
        value={bulkText}
        onChange={(e) => {
          setBulkText(e.target.value);
          if (uploadedFileName) setUploadedFileName('');
        }}
        disabled={running}
        rows={5}
      />

      <div className="bulk-options">
        <label className="option-field" htmlFor="bulk-limit">
          <span>Max emails limit</span>
          <input
            id="bulk-limit"
            type="number"
            min={1}
            max={MAX_BULK_LIMIT}
            step={1}
            value={bulkLimit}
            onChange={(e) => setBulkLimit(e.target.value)}
            disabled={running}
          />
        </label>

        <label className="option-field" htmlFor="bulk-delay">
          <span>Delay between checks</span>
          <select
            id="bulk-delay"
            value={bulkDelayMs}
            onChange={(e) => setBulkDelayMs(Number(e.target.value))}
            disabled={running}
          >
            <option value={0}>No delay</option>
            <option value={500}>0.5 sec</option>
            <option value={1000}>1 sec (recommended)</option>
            <option value={2000}>2 sec</option>
            <option value={5000}>5 sec</option>
          </select>
        </label>
      </div>

      <div className="bulk-meta">
        <span>
          {parsedBulk.emails.length === 0
            ? 'Supports newline, comma, space-separated lists or CSV columns.'
            : `${parsedBulk.emails.length} unique email${parsedBulk.emails.length === 1 ? '' : 's'} found${
                parsedBulk.duplicateCount > 0
                  ? ` (${parsedBulk.duplicateCount} duplicate${parsedBulk.duplicateCount === 1 ? '' : 's'} removed)`
                  : ''
              } · will check ${emailsToCheck.length}${
                parsedBulk.emails.length > effectiveLimit
                  ? ` (limited from ${parsedBulk.emails.length})`
                  : ''
              }.`}
        </span>
        <span className="rate-note">Server limit: 60/min · 500/hr</span>
      </div>

      <div className="bulk-actions">
        {!running ? (
          <button
            id="bulk-submit-btn"
            className="submit-btn"
            type="submit"
            disabled={singleLoading || emailsToCheck.length === 0}
          >
            {emailsToCheck.length > 0
              ? `Check ${emailsToCheck.length} Email${emailsToCheck.length === 1 ? '' : 's'}`
              : 'Check Emails'}
          </button>
        ) : (
          <button
            id="bulk-stop-btn"
            className="stop-btn"
            type="button"
            onClick={handleStop}
          >
            Stop ({progress.done}/{progress.total})
          </button>
        )}

        {bulkResults.length > 0 && !running && (
          <button
            type="button"
            className="secondary-btn export-btn"
            onClick={() => downloadCsv(bulkResults, 'bulk-email-checks')}
          >
            Download Batch CSV ({bulkResults.length})
          </button>
        )}
      </div>

      {(running || progress.total > 0) && (
        <div className="bulk-progress">
          <div className="progress-track">
            <div className="progress-fill" style={{ width: `${percentDone}%` }} />
          </div>
          <div className="progress-stats">
            <span>
              {running && progress.currentEmail
                ? `Checking ${progress.currentEmail}... (${progress.done}/${progress.total})`
                : statusNote || `${progress.done}/${progress.total}`}
            </span>
            <span className="stat-pills">
              <span className="stat-safe">{progress.safe} working</span>
              <span className="stat-invalid">{progress.invalid} not working</span>
              <span className="stat-risky">{progress.risky} risky</span>
              {progress.unknown > 0 && (
                <span className="stat-unknown">{progress.unknown} unknown</span>
              )}
              {progress.failed > 0 && (
                <span className="stat-invalid">{progress.failed} failed</span>
              )}
            </span>
          </div>
        </div>
      )}
    </form>
  );
}
