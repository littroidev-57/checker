# checker

Email verification backend (`check-if-email-exists`) and web frontend (`frontend`).

## Run Backend (Docker)

```bash
docker run -d --name reacher-backend -p 8080:8080 reacherhq/backend:latest
```

## Run Frontend Locally

```bash
node frontend/server.js
```

Open http://127.0.0.1:3000 in your browser.

## Deploy Frontend to Vercel

1. Import this repository in Vercel with **Root Directory** set to `frontend`.
2. Add the environment variable `BACKEND_URL` pointing to your hosted backend URL (e.g. `https://your-backend.example.com`).
3. Deploy.
