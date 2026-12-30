export type SourceType = "mp4" | "youtube";
export type DifficultyLevel = "beginner" | "intermediate" | "advanced";
export type ChallengeType = "quiz" | "fill_blank" | "speaking";

export interface TranscriptSegment {
  start: number;
  duration: number;
  text: string;
}

export interface Challenge {
  id: string;
  order: number;
  type: ChallengeType;
  skill_label: string;
  timestamp_start: number;
  timestamp_end: number;
  clip_excerpt: string;
  prompt_pt: string;
  question_en: string;
  options: string[];
  expected_answer: string;
  hint_pt: string;
  explanation_pt: string;
}

export interface SessionPublic {
  session_id: string;
  title: string;
  source_type: SourceType;
  video_url: string;
  youtube_id: string | null;
  duration_minutes: number;
  include_speaking: boolean;
  level: DifficultyLevel;
  engine_mode: string;
  transcript_preview: TranscriptSegment[];
  challenges: Challenge[];
}

export interface AnswerEvaluation {
  challenge_id: string;
  is_correct: boolean;
  score: number;
  feedback_pt: string;
  ideal_answer: string;
  explanation_pt: string;
}

export interface SkillBreakdown {
  skill: string;
  average_score: number;
  completed: number;
}

export interface ReportReviewItem {
  challenge_id: string;
  skill_label: string;
  question_en: string;
  user_answer: string;
  ideal_answer: string;
  score: number;
  is_correct: boolean;
  feedback_pt: string;
}

export interface SessionReport {
  session_id: string;
  video_title: string;
  total_score: number;
  accuracy_percent: number;
  completed_challenges: number;
  total_challenges: number;
  elapsed_seconds: number;
  planned_minutes: number;
  summary_pt: string;
  strengths_pt: string[];
  next_steps_pt: string[];
  key_expressions: string[];
  skills: SkillBreakdown[];
  review: ReportReviewItem[];
}
