"""
Trinova Compass — AI Career Guidance Assistant
Backend: FastAPI + Anthropic Claude API (streaming)

This server does two jobs:
1. Serves the static frontend (HTML/CSS/JS) from ../frontend
2. Exposes POST /api/chat which streams a live response from Claude

The API key is read from the ANTHROPIC_API_KEY environment variable and is
NEVER exposed to the browser — the frontend only ever talks to our own
/api/chat endpoint.
"""

import os
import json
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.responses import StreamingResponse
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
import anthropic

# ---------------------------------------------------------------------------
# Config
# ---------------------------------------------------------------------------

API_KEY = os.environ.get("ANTHROPIC_API_KEY")
MODEL_NAME = os.environ.get("ANTHROPIC_MODEL", "claude-sonnet-5")
MAX_TOKENS = int(os.environ.get("MAX_TOKENS", "1024"))
# Max number of prior turns we keep to bound cost/latency
MAX_HISTORY_MESSAGES = 20

SYSTEM_PROMPT = """You are Compass, the AI career guidance assistant built by \
Team Trinova. You help students and early-career professionals think through \
career decisions: choosing a direction, improving a resume, preparing for \
interviews, identifying skill gaps, and planning next steps.

Style rules:
- Be warm, direct, and practical. No filler, no generic motivational speeches.
- Ask at most one clarifying question at a time, only when it materially \
changes your advice.
- When giving action steps, use short numbered or bulleted lists.
- Keep answers focused — a few tight paragraphs, not an essay, unless the \
user explicitly asks for depth.
- You are not a recruiter or guaranteed placement service; be honest about \
uncertainty in job markets and outcomes.
"""

if not API_KEY:
    # We don't crash at import time (so the container still starts and the
    # frontend loads), but every chat call will fail fast with a clear error.
    print("WARNING: ANTHROPIC_API_KEY is not set. /api/chat will return 500.")

client = anthropic.Anthropic(api_key=API_KEY) if API_KEY else None

# ---------------------------------------------------------------------------
# App
# ---------------------------------------------------------------------------

app = FastAPI(title="Trinova Compass API")

# CORS is permissive here because the frontend is served from the same
# origin in production; this just keeps local dev (frontend on a different
# port) friction-free. Tighten allow_origins if you split frontend/backend.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


class ChatMessage(BaseModel):
    role: str  # "user" | "assistant"
    content: str


class ChatRequest(BaseModel):
    messages: list[ChatMessage] = Field(..., min_length=1)


@app.get("/api/health")
def health():
    return {"status": "ok", "model": MODEL_NAME, "key_configured": bool(API_KEY)}


@app.post("/api/chat")
def chat(req: ChatRequest):
    if not client:
        raise HTTPException(
            status_code=500,
            detail="Server misconfigured: ANTHROPIC_API_KEY is not set.",
        )

    # Keep only the last N messages to bound token usage
    trimmed = req.messages[-MAX_HISTORY_MESSAGES:]
    anthropic_messages = [{"role": m.role, "content": m.content} for m in trimmed]

    def event_stream():
        try:
            with client.messages.stream(
                model=MODEL_NAME,
                max_tokens=MAX_TOKENS,
                system=SYSTEM_PROMPT,
                messages=anthropic_messages,
            ) as stream:
                for text in stream.text_stream:
                    # Server-Sent-Events style chunk: one JSON object per line
                    yield f"data: {json.dumps({'delta': text})}\n\n"
            yield f"data: {json.dumps({'done': True})}\n\n"
        except anthropic.APIError as e:
            yield f"data: {json.dumps({'error': str(e)})}\n\n"

    return StreamingResponse(event_stream(), media_type="text/event-stream")


# ---------------------------------------------------------------------------
# Static frontend (must be mounted AFTER the API routes above)
# ---------------------------------------------------------------------------

FRONTEND_DIR = Path(__file__).resolve().parent.parent / "frontend"
if FRONTEND_DIR.exists():
    app.mount("/", StaticFiles(directory=str(FRONTEND_DIR), html=True), name="frontend")
