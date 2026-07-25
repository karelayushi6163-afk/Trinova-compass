# Trinova Compass — AI Career Guidance Assistant

Built by **Team Trinova** for the IBM "Vibe Coding: Building & Deploying an AI Web Application" final project.

Compass is a domain-specific AI chat assistant that helps students and early-career
professionals with resume feedback, interview prep, career-path exploration, and
skill-gap planning — powered live by the Anthropic Claude API.

---

## 1. Tech stack

| Layer        | Choice                                              |
|--------------|------------------------------------------------------|
| Frontend     | Vanilla HTML / CSS / JavaScript (no build step)       |
| Backend      | Python, FastAPI                                       |
| LLM          | Anthropic Claude API (`claude-sonnet-5`), streamed    |
| Container    | Docker (single image serves both frontend + backend)  |
| Deployment   | Render.com (Docker-based Web Service, free tier)      |

**Note on AWS:** the original brief asks for AWS App Runner / Elastic Beanstalk.
This build deploys instead to **Render**, a non-AWS host, because AWS access
wasn't usable for this team. The app is still fully Dockerized and deployed
live over HTTPS — only the *specific cloud provider* differs. Mention this
explicitly in your Project Report's "Challenges encountered" section; it's a
legitimate, documentable decision, not something to hide.

---

## 2. Project structure

```
trinova-compass/
├── backend/
│   ├── main.py           # FastAPI app: /api/chat (streaming) + /api/health
│   └── requirements.txt
├── frontend/
│   ├── index.html
│   ├── style.css
│   └── script.js
├── Dockerfile
├── .dockerignore
├── .env.example
├── .gitignore
└── render.yaml            # Render deploy config (optional, for Blueprint deploys)
```

---

## 3. Get an Anthropic API key

1. Go to https://console.anthropic.com and sign in / sign up.
2. Open **API Keys** → **Create Key**.
3. Copy the key (starts with `sk-ant-...`). You won't be able to see it again.
4. Add a small amount of credit if required, or use free trial credit if available.

**Never** put this key in frontend code, screenshots, or a public GitHub repo.

---

## 4. Run it locally

```bash
cd trinova-compass

# 1. Create your real env file from the example
cp .env.example .env
# then edit .env and paste your real ANTHROPIC_API_KEY

# 2. Create a virtual environment (recommended)
python3 -m venv venv
source venv/bin/activate        # Windows: venv\Scripts\activate

# 3. Install dependencies
pip install -r backend/requirements.txt

# 4. Export the env vars (or use `python-dotenv` / `export $(cat .env | xargs)`)
export ANTHROPIC_API_KEY=sk-ant-xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx

# 5. Run the server
uvicorn backend.main:app --reload --port 8000
```

Open **http://localhost:8000** — you should see the Compass chat UI, and
messages should stream back live.

Quick health check: **http://localhost:8000/api/health** → `{"status": "ok", ...}`

---

## 5. Run it with Docker (recommended — matches production)

```bash
cd trinova-compass

# Build the image
docker build -t trinova-compass .

# Run it, passing the API key as an environment variable
docker run -p 8000:8000 -e ANTHROPIC_API_KEY=sk-ant-xxxxxxxxxxxxxxxxxxxxxxxxxx trinova-compass
```

Open **http://localhost:8000**.

This is exactly the container that gets deployed in the next step, so if it
works here, it will work in the cloud.

---

## 6. Deploy live (Render, free tier, no AWS needed)

### Step 1 — Push your code to GitHub
```bash
cd trinova-compass
git init
git add .
git commit -m "Trinova Compass: initial project"
```
Create a new **public or private repo** on GitHub, then:
```bash
git remote add origin https://github.com/<your-username>/trinova-compass.git
git branch -M main
git push -u origin main
```
Double-check `.env` is **not** in the repo (it's already in `.gitignore`).

### Step 2 — Create the Render web service
1. Go to https://render.com and sign in (GitHub login is easiest).
2. Click **New +** → **Web Service**.
3. Connect your `trinova-compass` GitHub repo.
4. Render should auto-detect the `Dockerfile`. Settings:
   - **Environment**: Docker
   - **Region**: closest to you
   - **Instance Type**: Free
5. Under **Environment Variables**, add:
   - `ANTHROPIC_API_KEY` = your real key
   - `ANTHROPIC_MODEL` = `claude-sonnet-5` (optional, this is already the default)
6. Click **Create Web Service**.

### Step 3 — Wait for the build
Render will build your Docker image and deploy it. First build takes a few
minutes. You'll get a public URL like:

```
https://trinova-compass.onrender.com
```

That's your live, publicly accessible HTTPS URL — paste it into your
Concept Note and Project Report as required.

> **Free tier note:** Render's free web services spin down after ~15 minutes
> of inactivity and take ~30–60 seconds to wake back up on the next request.
> This is normal — mention it in your report if the demo feels slow on first load.

### Alternative platforms (if Render doesn't work for you)
The same `Dockerfile` works unmodified on:
- **Railway** (railway.app) — connect repo, add `ANTHROPIC_API_KEY` env var, deploy.
- **Fly.io** (fly.io) — `fly launch` in this folder, then `fly secrets set ANTHROPIC_API_KEY=...`, then `fly deploy`.

---

## 7. Security checklist (matches the rubric's "Security best practices")

- [x] API key only ever read from `os.environ` on the server — never sent to the browser.
- [x] `.env` is git-ignored; `.env.example` (no real key) is committed instead.
- [x] Frontend only calls our own `/api/chat` — it never talks to Anthropic directly.
- [x] Set a budget/usage alert in the Anthropic Console if you're worried about cost.

---

## 8. What to write in your Concept Note / Report

Use this project's real details:

- **Application name:** Trinova Compass
- **Problem statement:** Students often lack fast, on-demand, judgment-free career guidance — resume feedback, interview prep, and direction-setting are usually locked behind expensive career counselors or slow office-hours queues.
- **Target user:** Students / early-career professionals.
- **LLM used:** Anthropic Claude (`claude-sonnet-5`), via the Claude Messages API, streaming mode.
- **Key features:** live streaming chat, career-focused system prompt, quick-start prompt chips, mobile-responsive UI, secure server-side key handling.
- **Architecture (for your diagram):** Browser (HTML/CSS/JS) → FastAPI backend (`/api/chat`) → Anthropic Claude API → streamed tokens → FastAPI → Browser (rendered progressively). Whole stack packaged in one Docker image, deployed as a Render Web Service.

---

## 9. Common issues

| Symptom | Likely cause | Fix |
|---|---|---|
| Chat says "Server misconfigured" | `ANTHROPIC_API_KEY` not set | Set it in Render's Environment Variables tab, then redeploy |
| Blank page / 404 on deploy | Frontend folder not copied into image | Confirm `frontend/` exists next to `backend/` in your repo |
| Streaming doesn't appear progressively, loads all at once | Some proxies buffer `text/event-stream` | Confirm you're on the Render URL directly, not through another proxy/CDN |
| 429 / rate limit errors | Anthropic account has no credit or hit rate limits | Check usage/billing at console.anthropic.com |
