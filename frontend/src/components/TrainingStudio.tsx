import React, { useEffect, useRef, useState } from "react";
import { AnswerEvaluation, SessionPublic } from "../types";
import { submitAnswer } from "../services/api";
import {
  ArrowRightIcon,
  BrainCircuitIcon,
  CheckCircleIcon,
  ClockIcon,
  FileReportIcon,
  HelpCircleIcon,
  MicIcon,
  MicOffIcon,
  PlayIcon,
  XCircleIcon,
} from "./Icons";

interface TrainingStudioProps {
  session: SessionPublic;
  onFinishSession: () => void;
}

interface SpeechRecognitionEventLike {
  results: {
    [index: number]: {
      [index: number]: {
        transcript: string;
      };
    };
  };
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
}

declare global {
  interface Window {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  }
}

function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, totalSeconds);
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export const TrainingStudio: React.FC<TrainingStudioProps> = ({
  session,
  onFinishSession,
}) => {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answerInput, setAnswerInput] = useState("");
  const [evaluation, setEvaluation] = useState<AnswerEvaluation | null>(null);
  const [showHint, setShowHint] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [remainingSeconds, setRemainingSeconds] = useState(
    session.duration_minutes * 60
  );
  const [isListening, setIsListening] = useState(false);
  const [youtubeStartSec, setYoutubeStartSec] = useState(0);
  const [youtubeKey, setYoutubeKey] = useState(0);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const challengeStartRef = useRef<number>(Date.now());

  const currentChallenge = session.challenges[currentIndex];
  const isLastChallenge = currentIndex === session.challenges.length - 1;

  useEffect(() => {
    const timer = window.setInterval(() => {
      setRemainingSeconds((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    challengeStartRef.current = Date.now();
    setAnswerInput("");
    setEvaluation(null);
    setShowHint(false);
    setError(null);
  }, [currentIndex]);

  const jumpToClip = (startSeconds: number) => {
    if (session.source_type === "mp4" && videoRef.current) {
      videoRef.current.currentTime = startSeconds;
      void videoRef.current.play();
    } else if (session.source_type === "youtube") {
      setYoutubeStartSec(Math.floor(startSeconds));
      setYoutubeKey((k) => k + 1);
    }
  };

  const toggleSpeakingMic = () => {
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }

    const SpeechCtor = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechCtor) {
      setError(
        "Seu navegador nao suporta reconhecimento de voz nativo. Voce pode digitar o que falou no campo abaixo para testar."
      );
      return;
    }

    setError(null);
    const recognition = new SpeechCtor();
    recognition.lang = "en-US";
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript ?? "";
      setAnswerInput(transcript);
    };
    recognition.onerror = () => {
      setError("Nao foi possivel capturar sua voz. Verifique a permissao do microfone.");
      setIsListening(false);
    };
    recognition.onend = () => {
      setIsListening(false);
    };

    recognitionRef.current = recognition;
    setIsListening(true);
    recognition.start();
  };

  const handleSubmitAnswer = async (explicitAnswer?: string) => {
    const finalAnswer = (explicitAnswer ?? answerInput).trim();
    if (!finalAnswer) {
      setError("Informe ou grave uma resposta antes de enviar.");
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const elapsed = Math.round((Date.now() - challengeStartRef.current) / 1000);
      const result = await submitAnswer(
        session.session_id,
        currentChallenge.id,
        finalAnswer,
        elapsed
      );
      setEvaluation(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao enviar resposta.");
    } finally {
      setSubmitting(false);
    }
  };

  const progressPercent = Math.round(
    ((currentIndex + (evaluation ? 1 : 0)) / session.challenges.length) * 100
  );

  return (
    <section className="studio-layout">
      <div className="studio-video-col card">
        <div className="studio-meta-bar">
          <div>
            <span className="meta-label">Video em estudo</span>
            <h2>{session.title}</h2>
          </div>
          <div className="timer-badge">
            <ClockIcon size={16} />
            <span>{formatClock(remainingSeconds)}</span>
          </div>
        </div>

        <div className="player-frame">
          {session.source_type === "mp4" ? (
            <video
              ref={videoRef}
              src={session.video_url}
              controls
              playsInline
              className="video-element"
            />
          ) : (
            <iframe
              key={youtubeKey}
              src={`${session.video_url}?start=${youtubeStartSec}&rel=0`}
              title={session.title}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
              className="video-element"
            />
          )}
        </div>

        <div className="studio-footer-bar">
          <button
            type="button"
            className="btn-secondary"
            onClick={() => jumpToClip(currentChallenge.timestamp_start)}
          >
            <PlayIcon size={16} />
            <span>
              Rever trecho ({currentChallenge.timestamp_start.toFixed(0)}s -{" "}
              {currentChallenge.timestamp_end.toFixed(0)}s)
            </span>
          </button>

          <span className="engine-tag">{session.engine_mode}</span>
        </div>

        <div className="progress-track">
          <div className="progress-fill" style={{ width: `${progressPercent}%` }} />
        </div>
      </div>

      <div className="studio-mind-col card">
        <div className="mind-header">
          <div className="mind-badge">
            <BrainCircuitIcon size={16} />
            <span>Mente Virtual</span>
          </div>
          <span className="step-counter">
            Desafio {currentIndex + 1} de {session.challenges.length}
          </span>
        </div>

        <div className="skill-tag-row">
          <span className="skill-chip">{currentChallenge.skill_label}</span>
          <button
            type="button"
            className="hint-trigger"
            onClick={() => setShowHint((prev) => !prev)}
          >
            <HelpCircleIcon size={15} />
            <span>{showHint ? "Ocultar dica" : "Ver dica"}</span>
          </button>
        </div>

        <p className="challenge-prompt">{currentChallenge.prompt_pt}</p>

        <blockquote className="challenge-quote">
          {currentChallenge.question_en}
        </blockquote>

        {showHint && <div className="hint-box">{currentChallenge.hint_pt}</div>}

        {currentChallenge.type === "quiz" && (
          <div className="options-grid">
            {currentChallenge.options.map((opt) => {
              const isSelected = answerInput === opt;
              return (
                <button
                  key={opt}
                  type="button"
                  disabled={Boolean(evaluation) || submitting}
                  className={`option-btn ${isSelected ? "selected" : ""}`}
                  onClick={() => {
                    setAnswerInput(opt);
                    void handleSubmitAnswer(opt);
                  }}
                >
                  {opt}
                </button>
              );
            })}
          </div>
        )}

        {currentChallenge.type === "fill_blank" && (
          <div className="answer-input-row">
            <input
              type="text"
              placeholder="Digite a palavra em ingles..."
              value={answerInput}
              disabled={Boolean(evaluation) || submitting}
              onChange={(e) => setAnswerInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  void handleSubmitAnswer();
                }
              }}
            />
            <button
              type="button"
              className="btn-primary compact"
              disabled={Boolean(evaluation) || submitting}
              onClick={() => void handleSubmitAnswer()}
            >
              Verificar
            </button>
          </div>
        )}

        {currentChallenge.type === "speaking" && (
          <div className="speaking-box">
            <button
              type="button"
              className={`mic-button ${isListening ? "listening" : ""}`}
              disabled={Boolean(evaluation) || submitting}
              onClick={toggleSpeakingMic}
            >
              {isListening ? <MicOffIcon size={20} /> : <MicIcon size={20} />}
              <span>
                {isListening ? "Ouvindo... clique para parar" : "Falar no microfone"}
              </span>
            </button>

            <div className="answer-input-row">
              <input
                type="text"
                placeholder="Sua fala aparecera aqui (ou digite para testar)..."
                value={answerInput}
                disabled={Boolean(evaluation) || submitting}
                onChange={(e) => setAnswerInput(e.target.value)}
              />
              <button
                type="button"
                className="btn-primary compact"
                disabled={Boolean(evaluation) || submitting}
                onClick={() => void handleSubmitAnswer()}
              >
                Avaliar fala
              </button>
            </div>
          </div>
        )}

        {error && (
          <div className="alert-error" role="alert">
            {error}
          </div>
        )}

        {evaluation && (
          <div
            className={`feedback-card ${
              evaluation.is_correct ? "feedback-ok" : "feedback-warn"
            }`}
          >
            <div className="feedback-head">
              {evaluation.is_correct ? (
                <CheckCircleIcon size={19} />
              ) : (
                <XCircleIcon size={19} />
              )}
              <strong>
                {evaluation.is_correct ? "Acertou" : "Quase la"} — {evaluation.score}%
              </strong>
            </div>
            <p>{evaluation.feedback_pt}</p>
            <p className="feedback-explain">{evaluation.explanation_pt}</p>

            <button
              type="button"
              className="btn-primary"
              onClick={() => {
                if (isLastChallenge) {
                  onFinishSession();
                } else {
                  setCurrentIndex((prev) => prev + 1);
                }
              }}
            >
              {isLastChallenge ? (
                <>
                  <FileReportIcon size={17} />
                  <span>Gerar relatorio final</span>
                </>
              ) : (
                <>
                  <span>Proximo desafio</span>
                  <ArrowRightIcon size={17} />
                </>
              )}
            </button>
          </div>
        )}

        {!evaluation && (
          <div className="studio-skip-row">
            <button
              type="button"
              className="btn-ghost"
              onClick={onFinishSession}
            >
              <FileReportIcon size={15} />
              <span>Encerrar e ver relatorio</span>
            </button>
          </div>
        )}
      </div>
    </section>
  );
};
