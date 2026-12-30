import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AnswerEvaluation,
  CoachHelpResponse,
  SessionPublic,
} from "../types";
import { requestCoachHelp, submitAnswer } from "../services/api";
import {
  ArrowRightIcon,
  BookOpenIcon,
  BrainCircuitIcon,
  CheckCircleIcon,
  ClockIcon,
  FileReportIcon,
  FlameIcon,
  HelpCircleIcon,
  MicIcon,
  MicOffIcon,
  PlayIcon,
  RotateCcwIcon,
  SparkIcon,
  VolumeIcon,
  XCircleIcon,
} from "./Icons";

interface TrainingStudioProps {
  session: SessionPublic;
  onFinishSession: () => void;
}

type LessonStage = "watch" | "ask" | "animate" | "coach";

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

function playFeedbackChime(success: boolean): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const notes = success ? [523.25, 659.25, 783.99] : [330, 293.66];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + i * 0.085);
      gain.gain.setValueAtTime(0.001, now + i * 0.085);
      gain.gain.exponentialRampToValueAtTime(0.08, now + i * 0.085 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.085 + 0.24);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.085);
      osc.stop(now + i * 0.085 + 0.26);
    });
  } catch {
    // Ignore audio context restrictions
  }
}

function speakEnglish(text: string, rate = 1.0): void {
  if (!("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();
  const utter = new SpeechSynthesisUtterance(text);
  utter.lang = "en-US";
  utter.rate = rate;
  window.speechSynthesis.speak(utter);
}

export const TrainingStudio: React.FC<TrainingStudioProps> = ({
  session,
  onFinishSession,
}) => {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [stage, setStage] = useState<LessonStage>("watch");
  const [playbackRate, setPlaybackRate] = useState<0.75 | 1>(1);
  const [clipWatched, setClipWatched] = useState(false);
  const [clipPlaying, setClipPlaying] = useState(false);

  const [answerInput, setAnswerInput] = useState("");
  const [evaluation, setEvaluation] = useState<AnswerEvaluation | null>(null);
  const [showHint, setShowHint] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [totalXp, setTotalXp] = useState(0);
  const [streak, setStreak] = useState(0);
  const [remainingSeconds, setRemainingSeconds] = useState(
    session.duration_minutes * 60
  );

  const [isListening, setIsListening] = useState(false);
  const [youtubeStartSec, setYoutubeStartSec] = useState(0);
  const [youtubeKey, setYoutubeKey] = useState(0);

  const [helpQuestion, setHelpQuestion] = useState("");
  const [helpData, setHelpData] = useState<CoachHelpResponse | null>(null);
  const [helpLoading, setHelpLoading] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const challengeStartRef = useRef<number>(Date.now());

  const currentChallenge = session.challenges[currentIndex];
  const isLastChallenge = currentIndex === session.challenges.length - 1;

  // Countdown session clock
  useEffect(() => {
    const timer = window.setInterval(() => {
      setRemainingSeconds((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const playCurrentClip = useCallback(
    (rateOverride?: 0.75 | 1) => {
      const rate = rateOverride ?? playbackRate;
      const start = currentChallenge.timestamp_start;
      if (session.source_type === "mp4" && videoRef.current) {
        const video = videoRef.current;
        video.playbackRate = rate;
        video.currentTime = start;
        setClipPlaying(true);
        void video.play().catch(() => {
          setClipPlaying(false);
        });
      } else if (session.source_type === "youtube") {
        setYoutubeStartSec(Math.floor(start));
        setYoutubeKey((k) => k + 1);
        setClipWatched(true);
      }
    },
    [currentChallenge.timestamp_start, playbackRate, session.source_type]
  );

  // Reset per challenge and start automatically in "watch" stage
  useEffect(() => {
    challengeStartRef.current = Date.now();
    setStage("watch");
    setClipWatched(false);
    setAnswerInput("");
    setEvaluation(null);
    setShowHint(false);
    setError(null);
    setHelpData(null);
    setHelpQuestion("");
    const timer = window.setTimeout(() => {
      playCurrentClip();
    }, 180);
    return () => window.clearTimeout(timer);
  }, [currentIndex, playCurrentClip]);

  // Auto-pause MP4 clip right at timestamp_end and invite to answer
  const handleTimeUpdate = () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.currentTime >= currentChallenge.timestamp_end && !video.paused) {
      video.pause();
      setClipPlaying(false);
      setClipWatched(true);
      if (stage === "watch") {
        setStage("ask");
      }
    }
  };

  // Auto-advance from short celebration animation into real coaching lesson
  useEffect(() => {
    if (stage !== "animate") return;
    const timer = window.setTimeout(() => {
      setStage("coach");
    }, 1450);
    return () => window.clearTimeout(timer);
  }, [stage]);

  const toggleSpeed = () => {
    const nextRate: 0.75 | 1 = playbackRate === 1 ? 0.75 : 1;
    setPlaybackRate(nextRate);
    if (videoRef.current) {
      videoRef.current.playbackRate = nextRate;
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
        "Seu navegador nao suporta reconhecimento de voz nativo. Voce pode digitar o que falou abaixo para testar."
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
      setTotalXp((prev) => prev + result.xp_earned);
      setStreak((prev) => (result.is_correct ? prev + 1 : 0));
      playFeedbackChime(result.is_correct);
      setStage("animate");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao enviar resposta.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleAskExtraHelp = async (customPrompt?: string) => {
    setHelpLoading(true);
    try {
      const res = await requestCoachHelp(
        session.session_id,
        currentChallenge.id,
        customPrompt ?? helpQuestion
      );
      setHelpData(res);
    } catch {
      setError("Nao foi possivel carregar ajuda extra agora.");
    } finally {
      setHelpLoading(false);
    }
  };

  const progressPercent = Math.round(
    ((currentIndex + (stage === "coach" ? 1 : 0)) / session.challenges.length) * 100
  );

  const stageStepNumber =
    stage === "watch" ? 1 : stage === "ask" ? 2 : 3;

  return (
    <section className="studio-layout">
      <div className="studio-video-col card">
        <div className="studio-meta-bar">
          <div>
            <span className="meta-label">
              Trecho {currentIndex + 1} de {session.challenges.length} —{" "}
              {currentChallenge.timestamp_start.toFixed(0)}s ate{" "}
              {currentChallenge.timestamp_end.toFixed(0)}s
            </span>
            <h2>{session.title}</h2>
          </div>

          <div className="studio-stats-row">
            <div className="stat-pill xp-pill">
              <SparkIcon size={15} />
              <span>{totalXp} XP</span>
            </div>
            {streak > 0 && (
              <div className="stat-pill streak-pill">
                <FlameIcon size={15} />
                <span>x{streak}</span>
              </div>
            )}
            <div className="timer-badge">
              <ClockIcon size={15} />
              <span>{formatClock(remainingSeconds)}</span>
            </div>
          </div>
        </div>

        <div className={`player-frame ${clipPlaying ? "player-active" : ""}`}>
          {session.source_type === "mp4" ? (
            <video
              ref={videoRef}
              src={session.video_url}
              controls
              playsInline
              onTimeUpdate={handleTimeUpdate}
              onPlay={() => setClipPlaying(true)}
              onPause={() => setClipPlaying(false)}
              className="video-element"
            />
          ) : (
            <iframe
              key={youtubeKey}
              src={`${session.video_url}?start=${youtubeStartSec}&autoplay=1&rel=0`}
              title={session.title}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
              className="video-element"
            />
          )}
        </div>

        <div className="studio-footer-bar">
          <div className="clip-controls">
            <button
              type="button"
              className="btn-secondary"
              onClick={() => playCurrentClip()}
            >
              <PlayIcon size={15} />
              <span>Rever trecho</span>
            </button>

            {session.source_type === "mp4" && (
              <button
                type="button"
                className={`btn-secondary ${playbackRate === 0.75 ? "btn-active-soft" : ""}`}
                onClick={toggleSpeed}
              >
                <span>Velocidade {playbackRate}x</span>
              </button>
            )}
          </div>

          <span className="engine-tag">{session.engine_mode}</span>
        </div>

        <div className="progress-track">
          <div className="progress-fill" style={{ width: `${progressPercent}%` }} />
        </div>
      </div>

      <div className="studio-mind-col card">
        <div className="mind-header">
          <div className="mind-badge">
            <BrainCircuitIcon size={17} />
            <span>Mente Virtual</span>
          </div>

          <div className="stage-stepper" aria-label="Etapas do trecho">
            <span className={`step-dot ${stageStepNumber >= 1 ? "done" : ""}`}>
              1. Assistir
            </span>
            <span className={`step-dot ${stageStepNumber >= 2 ? "done" : ""}`}>
              2. Pergunta
            </span>
            <span className={`step-dot ${stageStepNumber >= 3 ? "done" : ""}`}>
              3. Aprender
            </span>
          </div>
        </div>

        {/* ETAPA 1: ASSISTIR AO TRECHO */}
        {stage === "watch" && (
          <div className="stage-panel anim-slide-up">
            <div className="watch-wave-card">
              <div className="wave-bars" aria-hidden="true">
                <span />
                <span />
                <span />
                <span />
                <span />
              </div>
              <div>
                <strong>Assista ao trecho com atencao</strong>
                <p>
                  {session.source_type === "mp4"
                    ? "O video vai pausar automaticamente no final do trecho para a pergunta."
                    : "Ouca a cena no player ao lado e clique abaixo quando estiver pronto."}
                </p>
              </div>
            </div>

            <div className="watch-actions">
              <button
                type="button"
                className="btn-primary"
                onClick={() => {
                  videoRef.current?.pause();
                  setClipWatched(true);
                  setStage("ask");
                }}
              >
                <span>
                  {clipWatched ? "Responder pergunta agora" : "Ja ouvi, pode perguntar"}
                </span>
                <ArrowRightIcon size={17} />
              </button>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => playCurrentClip(0.75)}
              >
                <RotateCcwIcon size={15} />
                <span>Ouvir mais devagar</span>
              </button>
            </div>
          </div>
        )}

        {/* ETAPA 2: PERGUNTA SIMPLES */}
        {stage === "ask" && (
          <div className="stage-panel anim-slide-up">
            <div className="skill-tag-row">
              <span className="skill-chip">{currentChallenge.skill_label}</span>
              <button
                type="button"
                className="hint-trigger"
                onClick={() => setShowHint((prev) => !prev)}
              >
                <HelpCircleIcon size={15} />
                <span>{showHint ? "Ocultar dica" : "Preciso de uma dica"}</span>
              </button>
            </div>

            <p className="challenge-prompt">{currentChallenge.prompt_pt}</p>

            <blockquote className="challenge-quote">
              {currentChallenge.question_en}
            </blockquote>

            {showHint && <div className="hint-box">{currentChallenge.hint_pt}</div>}

            {currentChallenge.type === "quiz" && (
              <div className="options-grid">
                {currentChallenge.options.map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    disabled={submitting}
                    className={`option-btn ${answerInput === opt ? "selected" : ""}`}
                    onClick={() => {
                      setAnswerInput(opt);
                      void handleSubmitAnswer(opt);
                    }}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            )}

            {currentChallenge.type === "fill_blank" && (
              <div className="answer-input-row">
                <input
                  type="text"
                  placeholder="Digite a palavra que voce ouviu..."
                  value={answerInput}
                  disabled={submitting}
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
                  disabled={submitting}
                  onClick={() => void handleSubmitAnswer()}
                >
                  Responder
                </button>
              </div>
            )}

            {currentChallenge.type === "speaking" && (
              <div className="speaking-box">
                <button
                  type="button"
                  className={`mic-button ${isListening ? "listening" : ""}`}
                  disabled={submitting}
                  onClick={toggleSpeakingMic}
                >
                  {isListening ? <MicOffIcon size={20} /> : <MicIcon size={20} />}
                  <span>
                    {isListening
                      ? "Ouvindo voce... clique para parar"
                      : "Ativar microfone e falar"}
                  </span>
                </button>

                <div className="answer-input-row">
                  <input
                    type="text"
                    placeholder="Sua fala aparecera aqui (ou digite para testar)..."
                    value={answerInput}
                    disabled={submitting}
                    onChange={(e) => setAnswerInput(e.target.value)}
                  />
                  <button
                    type="button"
                    className="btn-primary compact"
                    disabled={submitting}
                    onClick={() => void handleSubmitAnswer()}
                  >
                    Avaliar
                  </button>
                </div>
              </div>
            )}

            {error && (
              <div className="alert-error" role="alert">
                {error}
              </div>
            )}
          </div>
        )}

        {/* ETAPA 3: ANIMACAO DE REACAO */}
        {stage === "animate" && evaluation && (
          <div
            className={`reaction-stage ${
              evaluation.is_correct ? "reaction-success" : "reaction-retry"
            }`}
          >
            <div className="reaction-orb">
              <div className="reaction-ring" />
              <div className="reaction-icon">
                {evaluation.is_correct ? (
                  <CheckCircleIcon size={44} />
                ) : (
                  <XCircleIcon size={44} />
                )}
              </div>
            </div>
            <h3 className="reaction-title">{evaluation.reaction_title_pt}</h3>
            <div className="xp-pop">+{evaluation.xp_earned} XP</div>
            <p className="reaction-sub">Abrindo explicacao da Mente Virtual...</p>
          </div>
        )}

        {/* ETAPA 4: AJUDA REAL / MICRO-AULA */}
        {stage === "coach" && evaluation && (
          <div className="stage-panel anim-slide-up">
            <div
              className={`coach-verdict ${
                evaluation.is_correct ? "feedback-ok" : "feedback-warn"
              }`}
            >
              <div className="feedback-head">
                {evaluation.is_correct ? (
                  <CheckCircleIcon size={18} />
                ) : (
                  <XCircleIcon size={18} />
                )}
                <strong>
                  {evaluation.reaction_title_pt} ({evaluation.score}%)
                </strong>
                <span className="xp-mini">+{evaluation.xp_earned} XP</span>
              </div>
              <p>{evaluation.feedback_pt}</p>
            </div>

            <div className="coach-lesson-card">
              <div className="coach-lesson-head">
                <div className="coach-title-row">
                  <BookOpenIcon size={16} />
                  <strong>Entenda o trecho de verdade</strong>
                </div>
                <div className="audio-btn-group">
                  <button
                    type="button"
                    className="btn-mini"
                    onClick={() => speakEnglish(currentChallenge.clip_excerpt, 1.0)}
                  >
                    <VolumeIcon size={14} />
                    <span>Ouvir</span>
                  </button>
                  <button
                    type="button"
                    className="btn-mini"
                    onClick={() => speakEnglish(currentChallenge.clip_excerpt, 0.72)}
                  >
                    <span>Devagar</span>
                  </button>
                </div>
              </div>

              <p className="lesson-original">{currentChallenge.clip_excerpt}</p>
              <p className="lesson-translation">
                {currentChallenge.lesson.translation_pt}
              </p>

              <div className="lesson-focus-box">
                <span className="focus-badge">
                  Foco: {currentChallenge.lesson.focus_expression}
                </span>
                <p>
                  <strong>Significado:</strong>{" "}
                  {currentChallenge.lesson.focus_meaning_pt}
                </p>
                <p>
                  <strong>Como nativos usam:</strong>{" "}
                  {currentChallenge.lesson.why_natives_use_it_pt}
                </p>
                <p>
                  <strong>Dica de pronuncia:</strong>{" "}
                  {currentChallenge.lesson.pronunciation_tip_pt}
                </p>
              </div>

              <div className="lesson-example-box">
                <span className="example-label">Exemplo no dia a dia</span>
                <p className="example-en">{currentChallenge.lesson.extra_example_en}</p>
                <p className="example-pt">{currentChallenge.lesson.extra_example_pt}</p>
              </div>
            </div>

            <div className="coach-help-area">
              {!helpData ? (
                <div className="help-ask-row">
                  <input
                    type="text"
                    placeholder="Ficou com alguma duvida? Pergunte a Mente Virtual..."
                    value={helpQuestion}
                    onChange={(e) => setHelpQuestion(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        void handleAskExtraHelp();
                      }
                    }}
                  />
                  <button
                    type="button"
                    className="btn-secondary"
                    disabled={helpLoading}
                    onClick={() => void handleAskExtraHelp()}
                  >
                    {helpLoading ? "Explicando..." : "Me ajuda"}
                  </button>
                </div>
              ) : (
                <div className="help-response-box anim-slide-up">
                  <strong>Ajuda extra da Mente Virtual</strong>
                  <p>{helpData.reply_pt}</p>
                  {helpData.breakdown_items.length > 0 && (
                    <ul>
                      {helpData.breakdown_items.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>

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
                  <span>Concluir e abrir relatorio final</span>
                </>
              ) : (
                <>
                  <span>Ir para o proximo trecho</span>
                  <ArrowRightIcon size={17} />
                </>
              )}
            </button>
          </div>
        )}

        {stage !== "coach" && stage !== "animate" && (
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
