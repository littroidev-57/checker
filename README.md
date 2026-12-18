# checker

Email verification backend (`check-if-email-exists`) and Next.js web frontend (`frontend`).

## Run Backend (Docker)

```bash
docker run -d --name reacher-backend -p 8080:8080 reacherhq/backend:latest
```

## Run Next.js Frontend Locally

```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```

Open http://localhost:3000 in your browser.

## Deploy Frontend to Vercel

1. Import this repository in Vercel with **Root Directory** set to `frontend` and **Framework Preset** set to `Next.js`.
2. Add the environment variable `BACKEND_URL` pointing to your hosted backend URL (e.g. `http://148.113.240.165:8080` or `https://api.yourdomain.com`).
3. Deploy.
