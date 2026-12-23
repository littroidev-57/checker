'use client';

export default function Header({ backendStatus, onLogout }) {
  return (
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
        <button type="button" className="secondary-btn" onClick={onLogout}>
          Log Out
        </button>
      </div>
    </header>
  );
}
