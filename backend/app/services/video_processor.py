import re
import uuid
from pathlib import Path
from fastapi import UploadFile

from app.config import settings
from app.models.schemas import TranscriptSegment

try:
    from youtube_transcript_api import YouTubeTranscriptApi
except ImportError:
    YouTubeTranscriptApi = None


YOUTUBE_PATTERNS = [
    r"(?:v=|/v/|youtu\.be/|/embed/|/shorts/)([A-Za-z0-9_-]{11})",
]


def extract_youtube_id(url: str) -> str | None:
    cleaned = url.strip()
    for pattern in YOUTUBE_PATTERNS:
        match = re.search(pattern, cleaned)
        if match:
            return match.group(1)
    if re.fullmatch(r"[A-Za-z0-9_-]{11}", cleaned):
        return cleaned
    return None


def fetch_youtube_transcript(video_id: str) -> tuple[list[TranscriptSegment], str]:
    """Fetch English captions from YouTube or fall back cleanly if unavailable."""
    if YouTubeTranscriptApi is not None:
        try:
            raw_segments = YouTubeTranscriptApi.get_transcript(
                video_id, languages=["en", "en-US", "en-GB"]
            )
            segments = [
                TranscriptSegment(
                    start=round(float(item.get("start", 0.0)), 2),
                    duration=round(float(item.get("duration", 4.0)), 2),
                    text=re.sub(
                        r"\s+", " ", str(item.get("text", "")).replace("\n", " ")
                    ).strip(),
                )
                for item in raw_segments
                if str(item.get("text", "")).strip()
            ]
            if segments:
                return segments[:40], "youtube-captions"
        except Exception:
            pass

    return build_fallback_segments("YouTube Video"), "fallback-demo"


async def save_mp4_upload(file: UploadFile) -> tuple[str, str, Path]:
    """Validate and store an uploaded .mp4 file on disk."""
    filename = file.filename or "clip.mp4"
    ext = Path(filename).suffix.lower()
    if ext != ".mp4":
        raise ValueError("Envie um arquivo com extensao .mp4.")

    max_bytes = settings.max_upload_mb * 1024 * 1024
    content = await file.read()
    if not content:
        raise ValueError("O arquivo .mp4 enviado esta vazio.")
    if len(content) > max_bytes:
        raise ValueError(f"O video ultrapassa o limite de {settings.max_upload_mb} MB.")

    file_id = f"{uuid.uuid4().hex}.mp4"
    dest = settings.upload_dir / file_id
    dest.write_bytes(content)

    clean_title = (
        Path(filename).stem.replace("_", " ").replace("-", " ").strip() or "Trecho MP4"
    )
    return file_id, clean_title, dest


def extract_mp4_transcript(
    video_path: Path, title: str
) -> tuple[list[TranscriptSegment], str]:
    """Use faster-whisper when installed; otherwise fall back to structured practice segments."""
    try:
        from faster_whisper import WhisperModel  # type: ignore

        model = WhisperModel("base", device="cpu", compute_type="int8")
        segments_iter, _ = model.transcribe(str(video_path), language="en")
        segments = [
            TranscriptSegment(
                start=round(float(seg.start), 2),
                duration=round(max(1.0, float(seg.end - seg.start)), 2),
                text=seg.text.strip(),
            )
            for seg in segments_iter
            if seg.text and seg.text.strip()
        ]
        if segments:
            return segments[:40], "faster-whisper"
    except Exception:
        pass

    return build_fallback_segments(title), "fallback-demo"


def build_fallback_segments(title: str) -> list[TranscriptSegment]:
    return [
        TranscriptSegment(
            start=0.0,
            duration=6.0,
            text="I used to think learning a new language meant memorizing endless grammar rules.",
        ),
        TranscriptSegment(
            start=6.5,
            duration=6.5,
            text="Turns out, your brain picks up natural expressions way faster when you actually enjoy what you are watching.",
        ),
        TranscriptSegment(
            start=13.5,
            duration=6.0,
            text="Whenever a speaker drops a phrase you do not recognize, pause right there and repeat it out loud.",
        ),
        TranscriptSegment(
            start=20.0,
            duration=6.5,
            text="Even ten focused minutes a day beats cramming for three hours once a month.",
        ),
        TranscriptSegment(
            start=27.0,
            duration=6.0,
            text="Stick with it, pay attention to rhythm, and you will stop translating word by word in your head.",
        ),
        TranscriptSegment(
            start=33.5,
            duration=6.0,
            text=f"Let us break down the key moments from {title} and put them into practice right now.",
        ),
    ]
