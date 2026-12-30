import time
import uuid
from dataclasses import dataclass, field
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.config import settings
from app.models.schemas import (
    AnswerEvaluation,
    AnswerSubmission,
    CoachHelpRequest,
    CoachHelpResponse,
    DifficultyLevel,
    SessionCreateYouTubeRequest,
    SessionPublic,
    SessionReport,
)
from app.services.video_processor import (
    extract_mp4_transcript,
    extract_youtube_id,
    fetch_youtube_transcript,
    save_mp4_upload,
)
from app.services.virtual_mind import (
    build_session_report,
    evaluate_answer,
    generate_challenges,
    generate_extra_help,
)

app = FastAPI(title=settings.app_name, version=settings.app_version)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.mount("/uploads", StaticFiles(directory=str(settings.upload_dir)), name="uploads")


@dataclass
class ActiveSession:
    public: SessionPublic
    created_at: float = field(default_factory=time.time)
    answers: dict[str, tuple[str, AnswerEvaluation]] = field(default_factory=dict)


SESSIONS: dict[str, ActiveSession] = {}


@app.get("/api/health")
def health_check() -> dict[str, str]:
    return {"status": "ok", "app": settings.app_name, "version": settings.app_version}


@app.post("/api/sessions/youtube", response_model=SessionPublic)
async def create_youtube_session(payload: SessionCreateYouTubeRequest) -> SessionPublic:
    video_id = extract_youtube_id(payload.youtube_url)
    if not video_id:
        raise HTTPException(
            status_code=400,
            detail="Link do YouTube invalido. Cole a URL completa ou o ID do video.",
        )

    segments, transcript_source = fetch_youtube_transcript(video_id)
    title = f"YouTube ({video_id})"
    challenges, mind_engine = await generate_challenges(
        title=title,
        segments=segments,
        duration_minutes=payload.duration_minutes,
        include_speaking=payload.include_speaking,
        level=payload.level,
    )

    session_id = uuid.uuid4().hex[:12]
    yt_embed = "https" + "://www.youtube.com/embed/" + video_id
    public = SessionPublic(
        session_id=session_id,
        title=title,
        source_type="youtube",
        video_url=yt_embed,
        youtube_id=video_id,
        duration_minutes=payload.duration_minutes,
        include_speaking=payload.include_speaking,
        level=payload.level,
        engine_mode=f"{mind_engine} | {transcript_source}",
        transcript_preview=segments[:8],
        challenges=challenges,
    )
    SESSIONS[session_id] = ActiveSession(public=public)
    return public


@app.post("/api/sessions/mp4", response_model=SessionPublic)
async def create_mp4_session(
    file: UploadFile = File(...),
    duration_minutes: int = Form(10),
    include_speaking: bool = Form(False),
    level: DifficultyLevel = Form("intermediate"),
) -> SessionPublic:
    try:
        stored_name, clean_title, file_path = await save_mp4_upload(file)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    segments, transcript_source = extract_mp4_transcript(file_path, clean_title)
    safe_duration = max(3, min(60, duration_minutes))
    challenges, mind_engine = await generate_challenges(
        title=clean_title,
        segments=segments,
        duration_minutes=safe_duration,
        include_speaking=include_speaking,
        level=level,
    )

    session_id = uuid.uuid4().hex[:12]
    public = SessionPublic(
        session_id=session_id,
        title=clean_title,
        source_type="mp4",
        video_url=f"/uploads/{stored_name}",
        youtube_id=None,
        duration_minutes=safe_duration,
        include_speaking=include_speaking,
        level=level,
        engine_mode=f"{mind_engine} | {transcript_source}",
        transcript_preview=segments[:8],
        challenges=challenges,
    )
    SESSIONS[session_id] = ActiveSession(public=public)
    return public


@app.post("/api/sessions/{session_id}/answer", response_model=AnswerEvaluation)
def submit_answer(session_id: str, submission: AnswerSubmission) -> AnswerEvaluation:
    session = SESSIONS.get(session_id)
    if not session:
        raise HTTPException(status_code=404, detail="Sessao nao encontrada.")

    challenge = next(
        (c for c in session.public.challenges if c.id == submission.challenge_id), None
    )
    if not challenge:
        raise HTTPException(status_code=404, detail="Desafio nao encontrado nesta sessao.")

    evaluation = evaluate_answer(challenge, submission.user_answer)
    session.answers[challenge.id] = (submission.user_answer, evaluation)
    return evaluation


@app.post("/api/sessions/{session_id}/help", response_model=CoachHelpResponse)
async def get_coach_help(
    session_id: str, payload: CoachHelpRequest
) -> CoachHelpResponse:
    session = SESSIONS.get(session_id)
    if not session:
        raise HTTPException(status_code=404, detail="Sessao nao encontrada.")

    challenge = next(
        (c for c in session.public.challenges if c.id == payload.challenge_id), None
    )
    if not challenge:
        raise HTTPException(status_code=404, detail="Desafio nao encontrado nesta sessao.")

    return await generate_extra_help(challenge, payload.user_question)


@app.get("/api/sessions/{session_id}/report", response_model=SessionReport)
def get_session_report(session_id: str) -> SessionReport:
    session = SESSIONS.get(session_id)
    if not session:
        raise HTTPException(status_code=404, detail="Sessao nao encontrada.")

    elapsed = max(1, int(time.time() - session.created_at))
    return build_session_report(
        session_id=session_id,
        video_title=session.public.title,
        planned_minutes=session.public.duration_minutes,
        elapsed_seconds=elapsed,
        challenges=session.public.challenges,
        answers=session.answers,
    )
