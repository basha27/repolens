# Deployment Guide

RepoLens can be deployed cleanly using managed platforms (such as **Render** for the FastAPI backend + PostgreSQL and **Netlify** or **Vercel** for the React static frontend) or self-hosted via **Docker Compose**.

## Option 1: Docker Compose (Self-Hosted)

```bash
cp .env.example .env
# Optional: set GITHUB_TOKEN in .env for 5,000 GitHub API req/hr
docker compose up --build -d
```

- Frontend: `http://localhost:3000`
- Backend API: `http://localhost:8000`
- Health check: `http://localhost:8000/health`

## Option 2: Render (Backend + PostgreSQL) + Netlify / Vercel (Frontend)

### 1. Backend on Render
RepoLens includes a ready-to-use `render.yaml` Blueprint:
1. Create a new Blueprint in Render pointing to `basha27/repolens`.
2. Render provisions `repolens-db` (PostgreSQL) and `repolens-api` using `backend/Dockerfile` (which automatically runs `alembic upgrade head` on startup).
3. Configure environment variables:
   - `REPOLENS_CORS_ORIGINS`: Your frontend URL (e.g., `https://repolens.netlify.app`)
   - `GITHUB_TOKEN`: (Optional) GitHub personal access token (public-repo read only) to raise GitHub API rate limit from 60/hr to 5,000/hr.
4. Verify `GET https://<your-api-domain>/health` returns `{"status": "ok", "database": "ok"}`.

### 2. Frontend on Netlify or Vercel
RepoLens includes both `netlify.toml` and `frontend/vercel.json` with SPA routing and security headers:
1. Connect `basha27/repolens` to Netlify or Vercel.
2. Set build settings:
   - Base directory: `frontend`
   - Build command: `npm ci && npm run build`
   - Publish / Output directory: `dist`
3. Set environment variable:
   - `VITE_API_BASE_URL`: Your deployed backend URL (e.g., `https://repolens-api.onrender.com`)
4. Deploy and test scanning a public GitHub repository end to end.
