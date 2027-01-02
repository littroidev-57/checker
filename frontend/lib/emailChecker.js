export const HISTORY_STORAGE_KEY = 'email-checker-history';
export const MAX_HISTORY_ITEMS = 500;
export const DEFAULT_BULK_LIMIT = 50;
export const MAX_BULK_LIMIT = 500;
export const DEFAULT_DELAY_MS = 1000;

const EMAIL_EXTRACT_PATTERN = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
const EMAIL_VALID_PATTERN = /^[^\s@<>()[\]\\,;:"']+@[^\s@<>()[\]\\,;:"']+\.[^\s@<>()[\]\\,;:"']{2,}$/;

export function extractEmails(rawText) {
  if (!rawText) return { emails: [], duplicateCount: 0 };
  const matches = rawText.match(EMAIL_EXTRACT_PATTERN) || [];
  const seen = new Set();
  const emails = [];
  let duplicateCount = 0;

  for (const match of matches) {
    const cleaned = match.trim().toLowerCase();
    if (!cleaned || cleaned.length > 254 || !EMAIL_VALID_PATTERN.test(cleaned)) {
      continue;
    }
    if (seen.has(cleaned)) {
      duplicateCount += 1;
    } else {
      seen.add(cleaned);
      emails.push(cleaned);
    }
  }

  return { emails, duplicateCount };
}

export function getVerdict(data) {
  const reach = data.is_reachable || 'unknown';
  const catchAllVerifier = data.catch_all_verifier;
  const vResult = catchAllVerifier?.result;
  const fallbackContext = data.smtp?.is_catch_all ? 'catch-all domain' : 'security gateway';

  if (reach === 'safe') {
    const reason =
      vResult === 'valid'
        ? `Email is deliverable (${fallbackContext} verified via OptimaVerifier).`
        : 'Email is deliverable and safe to send to.';
    return {
      cls: 'safe',
      label: 'Working',
      badge: 'WORKING',
      reason,
    };
  }

  if (reach === 'invalid') {
    const reason =
      vResult === 'invalid'
        ? `Email does not exist or cannot receive mail (${fallbackContext} verified via OptimaVerifier).`
        : 'Email does not exist, is disabled, or cannot receive mail.';
    return {
      cls: 'invalid',
      label: 'Not Working',
      badge: 'NOT WORKING',
      reason,
    };
  }

  if (reach === 'risky') {
    const reasons = [];
    if (data.smtp?.is_catch_all) reasons.push('catch-all domain');
    if (data.smtp?.has_full_inbox) reasons.push('full inbox');
    if (data.misc?.is_disposable) reasons.push('disposable email');
    if (data.misc?.is_role_account) reasons.push('role account');
    if (vResult === 'timeout') {
      reasons.push('OptimaVerifier timed out');
    } else if (vResult === 'rate_limited') {
      reasons.push('OptimaVerifier rate limit reached');
    } else if (vResult === 'error') {
      reasons.push('OptimaVerifier check failed');
    } else if (
      vResult === 'unknown' ||
      vResult === 'catch-all' ||
      vResult === 'out-of-storage'
    ) {
      reasons.push(`OptimaVerifier: ${vResult}`);
    }
    const detail = reasons.length ? ` (${reasons.join(', ')})` : '';
    return {
      cls: 'risky',
      label: 'Not Confirmed',
      badge: 'RISKY',
      reason: `Cannot confirm if this mailbox works${detail}.`,
    };
  }

  let unknownDetail = '';
  if (vResult === 'timeout') {
    unknownDetail = ' (OptimaVerifier timed out)';
  } else if (vResult === 'rate_limited') {
    unknownDetail = ' (OptimaVerifier rate limit reached)';
  } else if (vResult === 'error') {
    unknownDetail = ' (OptimaVerifier check failed)';
  } else if (vResult === 'unknown') {
    unknownDetail = ' (OptimaVerifier: unknown)';
  }

  return {
    cls: 'unknown',
    label: 'Unable to Verify',
    badge: 'UNKNOWN',
    reason: `Mail server blocked or timed out during verification${unknownDetail}.`,
  };
}

function csvCell(value) {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function downloadCsv(items, filenamePrefix = 'email-checks') {
  if (!items.length) return;
  const header = [
    'email',
    'status',
    'verdict',
    'is_reachable',
    'is_disposable',
    'is_role_account',
    'is_catch_all',
    'has_full_inbox',
    'catch_all_verifier_result',
    'reason',
  ];

  const rows = items.map((item) => {
    const v = item.error
      ? { label: 'Error', badge: 'ERROR', reason: item.error }
      : getVerdict(item);
    return [
      item.input,
      v.label,
      v.badge,
      item.is_reachable || (item.error ? 'error' : 'unknown'),
      item.misc?.is_disposable ?? '',
      item.misc?.is_role_account ?? '',
      item.smtp?.is_catch_all ?? '',
      item.smtp?.has_full_inbox ?? '',
      item.catch_all_verifier?.result ?? '',
      v.reason,
    ]
      .map(csvCell)
      .join(',');
  });

  const csv = [header.join(','), ...rows].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
  link.href = url;
  link.download = `${filenamePrefix}-${stamp}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function sleep(ms, signal) {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, ms);
    if (signal) {
      signal.addEventListener(
        'abort',
        () => {
          clearTimeout(timer);
          resolve();
        },
        { once: true }
      );
    }
  });
}

export async function requestEmailCheck(cleanEmail, signal) {
  const res = await fetch('/api/check_email', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ to_email: cleanEmail }),
    signal,
  });

  if (res.status === 401) {
    window.location.replace('/login');
    const authErr = new Error('Session expired.');
    authErr.isAuth = true;
    throw authErr;
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const reqErr = new Error(data.error || `Request failed with status ${res.status}`);
    reqErr.status = res.status;
    throw reqErr;
  }

  return data;
}
