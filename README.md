# checker

Email verification backend (`check-if-email-exists`) and Next.js web frontend (`frontend`).

## How it is protected

- **Backend secret:** the backend only accepts requests that carry the `x-reacher-secret` header. Only the frontend's server code knows the secret, so nobody can call the backend directly.
- **Login page:** every page and API route requires logging in with `APP_PASSWORD`. Failed logins are limited to 5 per IP every 15 minutes.
- **API route:** forwards only `to_email` to the backend, validates it, and limits each IP to 60 checks a minute and 500 an hour.

## Run Backend (Docker)

Generate a secret once (`openssl rand -hex 32`) and use the same value for the backend's `RCH__HEADER_SECRET` and the frontend's `BACKEND_SECRET`.

```bash
docker run -d --name reacher-backend --restart unless-stopped -p 8080:8080 \
  -e RCH__HEADER_SECRET='<your-secret>' \
  -e RCH__SMTP_TIMEOUT=30 \
  reacherhq/backend:latest
```

Check it is locked (both should fail with a missing-header error):

```bash
curl -X POST http://<server>:8080/v0/check_email -H 'Content-Type: application/json' -d '{"to_email":"test@example.com"}'
curl -X POST http://<server>:8080/v1/check_email -H 'Content-Type: application/json' -d '{"to_email":"test@example.com"}'
```

Recommended: put the backend behind HTTPS (for example a Cloudflare Tunnel or Caddy), so the secret is not sent in plain text, and set `BACKEND_URL` to the `https://` address.

## Run Next.js Frontend Locally

```bash
cd frontend
cp .env.example .env   # then fill in the values
npm install
npm run dev
```

Open http://localhost:3000 in your browser.

## Deploy Frontend to Vercel

1. Import this repository in Vercel with **Root Directory** set to `frontend` and **Framework Preset** set to `Next.js`.
2. Add these environment variables (Project Settings → Environment Variables):
   - `BACKEND_URL`: your backend URL, e.g. `https://api.yourdomain.com`
   - `BACKEND_SECRET`: same value as the backend's `RCH__HEADER_SECRET`
   - `APP_PASSWORD`: the login password
   - `SESSION_SECRET`: a random string of at least 32 characters (`openssl rand -hex 32`)
   - `OPTIMAVERIFIER_API_KEY` *(optional)*: OptimaVerifier API key (`sk_live_...`) used as a fallback only when Reacher flags a domain as catch-all (`smtp.is_catch_all = true`)
3. Deploy.
