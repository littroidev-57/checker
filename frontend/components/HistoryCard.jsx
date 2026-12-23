'use client';

import { downloadCsv, getVerdict } from '../lib/emailChecker';

export default function HistoryCard({ history, onSelect, onClear }) {
  if (!history.length) return null;

  return (
    <section id="history-section" className="card history-card">
      <div className="raw-header">
        <h2>Recent Checks ({history.length})</h2>
        <div className="history-actions">
          <button
            id="export-history-btn"
            type="button"
            className="secondary-btn"
            onClick={() => downloadCsv(history, 'recent-email-checks')}
          >
            Download CSV
          </button>
          <button
            id="clear-history-btn"
            type="button"
            className="secondary-btn"
            onClick={onClear}
          >
            Clear
          </button>
        </div>
      </div>
      <div id="history-list" className="history-list">
        {history.map((item, idx) => {
          const itemVerdict = getVerdict(item);
          return (
            <button
              key={`${item.input}-${idx}`}
              type="button"
              className="history-item"
              onClick={() => onSelect(item)}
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
  );
}
