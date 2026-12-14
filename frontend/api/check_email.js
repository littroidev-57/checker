module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const backendUrl = (process.env.BACKEND_URL || '').replace(/\/+$/, '');
  if (!backendUrl) {
    return res.status(500).json({ error: 'BACKEND_URL environment variable is not set.' });
  }

  try {
    const payload = typeof req.body === 'string' ? req.body : JSON.stringify(req.body || {});
    const upstream = await fetch(`${backendUrl}/v0/check_email`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: payload,
    });
    const data = await upstream.text();
    res.status(upstream.status).setHeader('Content-Type', 'application/json');
    return res.send(data);
  } catch (err) {
    return res.status(502).json({ error: `Backend unreachable: ${err.message}` });
  }
}
