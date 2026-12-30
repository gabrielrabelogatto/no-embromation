import {
  AnswerEvaluation,
  CoachHelpResponse,
  DifficultyLevel,
  SessionPublic,
  SessionReport,
} from "../types";

const API_BASE = "";

async function handleResponse<T>(response: Response): Promise<T> {
  if (!response.ok) {
    let message = "Erro ao comunicar com o servidor.";
    try {
      const data = await response.json();
      if (data?.detail) {
        message = String(data.detail);
      }
    } catch {
      // Ignore JSON parse errors
    }
    throw new Error(message);
  }
  return response.json() as Promise<T>;
}

export async function checkBackendHealth(): Promise<boolean> {
  try {
    const res = await fetch(`${API_BASE}/api/health`);
    return res.ok;
  } catch {
    return false;
  }
}

export async function createYouTubeSession(params: {
  youtubeUrl: string;
  durationMinutes: number;
  includeSpeaking: boolean;
  level: DifficultyLevel;
}): Promise<SessionPublic> {
  const res = await fetch(`${API_BASE}/api/sessions/youtube`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      youtube_url: params.youtubeUrl,
      duration_minutes: params.durationMinutes,
      include_speaking: params.includeSpeaking,
      level: params.level,
    }),
  });
  return handleResponse<SessionPublic>(res);
}

export async function createMp4Session(params: {
  file: File;
  durationMinutes: number;
  includeSpeaking: boolean;
  level: DifficultyLevel;
}): Promise<SessionPublic> {
  const form = new FormData();
  form.append("file", params.file);
  form.append("duration_minutes", String(params.durationMinutes));
  form.append("include_speaking", String(params.includeSpeaking));
  form.append("level", params.level);

  const res = await fetch(`${API_BASE}/api/sessions/mp4`, {
    method: "POST",
    body: form,
  });
  return handleResponse<SessionPublic>(res);
}

export async function submitAnswer(
  sessionId: string,
  challengeId: string,
  userAnswer: string,
  responseSeconds: number
): Promise<AnswerEvaluation> {
  const res = await fetch(`${API_BASE}/api/sessions/${sessionId}/answer`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      challenge_id: challengeId,
      user_answer: userAnswer,
      response_seconds: responseSeconds,
    }),
  });
  return handleResponse<AnswerEvaluation>(res);
}

export async function requestCoachHelp(
  sessionId: string,
  challengeId: string,
  userQuestion = ""
): Promise<CoachHelpResponse> {
  const res = await fetch(`${API_BASE}/api/sessions/${sessionId}/help`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      challenge_id: challengeId,
      user_question: userQuestion,
    }),
  });
  return handleResponse<CoachHelpResponse>(res);
}

export async function fetchSessionReport(sessionId: string): Promise<SessionReport> {
  const res = await fetch(`${API_BASE}/api/sessions/${sessionId}/report`);
  return handleResponse<SessionReport>(res);
}
