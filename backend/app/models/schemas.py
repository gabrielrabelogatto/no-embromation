from typing import Literal
from pydantic import BaseModel, Field


SourceType = Literal["mp4", "youtube"]
DifficultyLevel = Literal["beginner", "intermediate", "advanced"]
ChallengeType = Literal["quiz", "fill_blank", "speaking"]


class TranscriptSegment(BaseModel):
    start: float
    duration: float
    text: str


class CoachLesson(BaseModel):
    translation_pt: str
    focus_expression: str
    focus_meaning_pt: str
    why_natives_use_it_pt: str
    pronunciation_tip_pt: str
    extra_example_en: str
    extra_example_pt: str


class Challenge(BaseModel):
    id: str
    order: int
    type: ChallengeType
    skill_label: str
    timestamp_start: float
    timestamp_end: float
    clip_excerpt: str
    prompt_pt: str
    question_en: str
    options: list[str] = Field(default_factory=list)
    expected_answer: str
    hint_pt: str
    explanation_pt: str
    lesson: CoachLesson


class SessionCreateYouTubeRequest(BaseModel):
    youtube_url: str
    duration_minutes: int = Field(default=10, ge=3, le=60)
    include_speaking: bool = False
    level: DifficultyLevel = "intermediate"


class SessionPublic(BaseModel):
    session_id: str
    title: str
    source_type: SourceType
    video_url: str
    youtube_id: str | None = None
    duration_minutes: int
    include_speaking: bool
    level: DifficultyLevel
    engine_mode: str
    transcript_preview: list[TranscriptSegment]
    challenges: list[Challenge]


class AnswerSubmission(BaseModel):
    challenge_id: str
    user_answer: str
    response_seconds: int = Field(default=0, ge=0)


class AnswerEvaluation(BaseModel):
    challenge_id: str
    is_correct: bool
    score: int = Field(ge=0, le=100)
    xp_earned: int = Field(default=0, ge=0)
    reaction_title_pt: str
    feedback_pt: str
    ideal_answer: str
    explanation_pt: str


class CoachHelpRequest(BaseModel):
    challenge_id: str
    user_question: str = ""


class CoachHelpResponse(BaseModel):
    challenge_id: str
    reply_pt: str
    breakdown_items: list[str] = Field(default_factory=list)


class SkillBreakdown(BaseModel):
    skill: str
    average_score: int
    completed: int


class ReportReviewItem(BaseModel):
    challenge_id: str
    skill_label: str
    question_en: str
    user_answer: str
    ideal_answer: str
    score: int
    is_correct: bool
    feedback_pt: str


class SessionReport(BaseModel):
    session_id: str
    video_title: str
    total_score: int
    accuracy_percent: int
    completed_challenges: int
    total_challenges: int
    elapsed_seconds: int
    planned_minutes: int
    summary_pt: str
    strengths_pt: list[str]
    next_steps_pt: list[str]
    key_expressions: list[str]
    skills: list[SkillBreakdown]
    review: list[ReportReviewItem]
