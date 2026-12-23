'use client';

import { getVerdict } from '../lib/emailChecker';

export default function VerdictCard({ result }) {
  if (!result) return null;
  const verdict = getVerdict(result);

  return (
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
  );
}
