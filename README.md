# ToonFilm AI — Cloud-First Starter Repository

Complete 3-part starter kit for **ToonFilm AI** (Frontend on Vercel, Backend on Render + MongoDB Atlas + Gemini API, 3D Render Worker on Hugging Face Spaces / Modal + Cloudflare R2).

## Folder Structure
- `frontend/` — Next.js 14 + Tailwind CSS (Deploy on **Vercel**)
- `backend/` — Node.js + Express + MongoDB + Gemini API + 24h cleanup worker (Deploy on **Render.com**)
- `render-worker/` — FastAPI + Edge-TTS + Headless Three.js + FFmpeg (Deploy on **Hugging Face Spaces / Modal / Docker**)
- `shared/schemas/scene.schema.json` — Validated Scene JSON contract

## Step-by-Step Cloud Deployment (Zero Local PC Needed)

### 1. Push to GitHub
Create a new repo `toonfilm-ai` on GitHub and upload all files from this ZIP.

### 2. Setup Free Cloud Accounts & Keys
- **MongoDB Atlas (Free M0):** Create cluster -> copy `MONGODB_URI`.
- **Google AI Studio:** Create free API key -> copy `GEMINI_API_KEY`.
- **Cloudflare R2 (10GB Free):** Create bucket `toonfilm-temp` -> copy `R2_ENDPOINT`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_PUBLIC_URL`.

### 3. Deploy Render Worker (Hugging Face Spaces / Docker)
- Create a new Docker Space on Hugging Face Spaces pointing to `render-worker/`.
- Add env vars (`R2_*` and `WORKER_SECRET`).
- Copy your worker URL (e.g. `https://your-space.hf.space`).

### 4. Deploy Backend (Render.com)
- New Web Service -> connect `toonfilm-ai` repo -> Root Directory: `backend`
- Build Command: `npm install`
- Start Command: `npm start`
- Add env vars from `backend/.env.example` (including `RENDER_WORKER_URL`).
- Copy your backend URL (e.g. `https://toonfilm-api.onrender.com`).

### 5. Deploy Frontend (Vercel)
- Import `toonfilm-ai` repo -> Root Directory: `frontend`
- Add env var: `NEXT_PUBLIC_API_URL=https://toonfilm-api.onrender.com`
- Click Deploy!
