const OPTIMAVERIFIER_API_BASE = 'https://app.optimaverifier.com/api/v1';
const DEFAULT_TIMEOUT_MS = 20_000;
const MIN_REQUEST_TIMEOUT_MS = 2_000;

const KNOWN_STATUSES = new Set([
  'valid',
  'invalid',
  'catch-all',
  'unknown',
  'out-of-storage',
]);

const SECURITY_GATEWAY_MX_SUFFIXES = [
  '.sophos.com',
  '.pphosted.com',
  '.ppe-hosted.com',
  '.mimecast.com',
  '.barracudanetworks.com',
];

export function isSecurityGatewayMx(records) {
  if (!Array.isArray(records) || records.length === 0) return false;
  return records.some((record) => {
    const host = String(record || '').trim().toLowerCase().replace(/\.$/, '');
    return SECURITY_GATEWAY_MX_SUFFIXES.some(
      (suffix) => host.endsWith(suffix) || host === suffix.slice(1)
    );
  });
}

export function shouldVerifyCatchAll(reacherData) {
  if (reacherData?.misc?.is_disposable || reacherData?.smtp?.has_full_inbox) {
    return false;
  }

  // Catch-all domains: SMTP accepts all addresses so Reacher can't tell.
  if (reacherData?.is_reachable === 'risky' && reacherData?.smtp?.is_catch_all === true) {
    return true;
  }

  // Known Secure Email Gateways (e.g. Sophos, Proofpoint, Mimecast, Barracuda)
  // often reject direct SMTP probes with 554 5.7.1 (misread as invalid) or
  // block/greylist/time out (returned as unknown). Re-check only these
  // valid-syntax, mail-accepting SEG domains so regular emails still cost 0 credits.
  const isUnverifiedSegResult =
    reacherData?.is_reachable === 'invalid' || reacherData?.is_reachable === 'unknown';

  return (
    isUnverifiedSegResult &&
    reacherData?.syntax?.is_valid_syntax === true &&
    reacherData?.mx?.accepts_mail === true &&
    isSecurityGatewayMx(reacherData?.mx?.records)
  );
}

/**
 * Verifies a catch-all email address synchronously using OptimaVerifier.
 * Never throws: returns a sanitized result object or null if skipped.
 */
export async function verifyWithOptimaVerifier(
  email,
  apiKey,
  { timeoutMs = DEFAULT_TIMEOUT_MS, fetchImpl = fetch } = {}
) {
  const trimmedKey = (apiKey || '').trim();
  if (!trimmedKey || !email || timeoutMs < MIN_REQUEST_TIMEOUT_MS) {
    return null;
  }

  try {
    const res = await fetchImpl(`${OPTIMAVERIFIER_API_BASE}/verifications/single`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${trimmedKey}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({ email }),
      cache: 'no-store',
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (res.status === 429) {
      console.error('OptimaVerifier returned HTTP 429 (rate or usage limit reached)');
      return {
        provider: 'optimaverifier',
        result: 'rate_limited',
      };
    }

    const data = await res.json().catch(() => null);
    if (!res.ok || !data) {
      console.error(`OptimaVerifier returned HTTP ${res.status}`);
      return {
        provider: 'optimaverifier',
        result: 'error',
        error: `OptimaVerifier returned status ${res.status}`,
      };
    }

    const status = typeof data.status === 'string' ? data.status.toLowerCase() : 'unknown';
    const meta = {
      provider: 'optimaverifier',
      result: KNOWN_STATUSES.has(status) ? status : 'unknown',
    };

    if (typeof data.catch_all === 'boolean') meta.catch_all = data.catch_all;
    if (typeof data.role === 'boolean') meta.role = data.role;
    if (typeof data.disposable === 'boolean') meta.disposable = data.disposable;
    if (typeof data.did_you_mean === 'string' && data.did_you_mean) {
      meta.did_you_mean = data.did_you_mean;
    }
    if (typeof data.verified_at === 'string' && data.verified_at) {
      meta.verified_at = data.verified_at;
    }

    return meta;
  } catch (err) {
    console.error('OptimaVerifier verification failed:', err?.name || err?.message || err);
    return {
      provider: 'optimaverifier',
      result: err?.name === 'TimeoutError' ? 'timeout' : 'error',
    };
  }
}

/**
 * Merges an OptimaVerifier outcome into a Reacher CheckEmailOutput object
 * without mutating the original object.
 */
export function applyOptimaVerifierResult(reacherData, verifierResult) {
  if (!verifierResult) return reacherData;

  const next = {
    ...reacherData,
    smtp: reacherData.smtp ? { ...reacherData.smtp } : reacherData.smtp,
    syntax: reacherData.syntax ? { ...reacherData.syntax } : reacherData.syntax,
    catch_all_verifier: verifierResult,
  };

  if (next.syntax && !next.syntax.suggestion && verifierResult.did_you_mean) {
    next.syntax.suggestion = verifierResult.did_you_mean;
  }

  if (verifierResult.result === 'invalid') {
    next.is_reachable = 'invalid';
    if (next.smtp) {
      next.smtp.is_deliverable = false;
    }
    return next;
  }

  if (verifierResult.result === 'valid') {
    const isRole = verifierResult.role ?? reacherData.misc?.is_role_account;
    next.is_reachable = isRole ? 'risky' : 'safe';
    if (next.smtp) {
      next.smtp.is_deliverable = true;
      next.smtp.is_disabled = false;
    }
    return next;
  }

  if (verifierResult.result === 'out-of-storage') {
    next.is_reachable = 'risky';
    if (next.smtp) {
      next.smtp.is_deliverable = false;
      next.smtp.has_full_inbox = true;
    }
    return next;
  }

  if (verifierResult.result === 'catch-all') {
    next.is_reachable = 'risky';
    if (next.smtp) {
      next.smtp.is_catch_all = true;
    }
    return next;
  }

  return next;
}
