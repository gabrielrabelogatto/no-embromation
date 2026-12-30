import React, { useRef, useState } from "react";
import { DifficultyLevel, SourceType } from "../types";
import { HeroStudioSvg } from "./BrandArt";
import {
  ArrowRightIcon,
  ClockIcon,
  LinkIcon,
  MicIcon,
  SlidersIcon,
  UploadIcon,
  VideoIcon,
} from "./Icons";

interface SetupPanelProps {
  loading: boolean;
  error: string | null;
  onStartMp4: (params: {
    file: File;
    durationMinutes: number;
    includeSpeaking: boolean;
    level: DifficultyLevel;
  }) => void;
  onStartYouTube: (params: {
    youtubeUrl: string;
    durationMinutes: number;
    includeSpeaking: boolean;
    level: DifficultyLevel;
  }) => void;
}

const DURATION_OPTIONS = [5, 10, 15, 20];

export const SetupPanel: React.FC<SetupPanelProps> = ({
  loading,
  error,
  onStartMp4,
  onStartYouTube,
}) => {
  const [sourceType, setSourceType] = useState<SourceType>("mp4");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [youtubeUrl, setYoutubeUrl] = useState("");
  const [durationMinutes, setDurationMinutes] = useState(10);
  const [includeSpeaking, setIncludeSpeaking] = useState(false);
  const [level, setLevel] = useState<DifficultyLevel>("intermediate");
  const [localError, setLocalError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null;
    setLocalError(null);
    if (file && !file.name.toLowerCase().endsWith(".mp4")) {
      setLocalError("Selecione um arquivo de video no formato .mp4.");
      setSelectedFile(null);
      return;
    }
    setSelectedFile(file);
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    setLocalError(null);

    if (sourceType === "mp4") {
      if (!selectedFile) {
        setLocalError("Escolha um trecho .mp4 antes de iniciar.");
        return;
      }
      onStartMp4({
        file: selectedFile,
        durationMinutes,
        includeSpeaking,
        level,
      });
    } else {
      if (!youtubeUrl.trim()) {
        setLocalError("Cole o link ou ID de um video do YouTube antes de iniciar.");
        return;
      }
      onStartYouTube({
        youtubeUrl: youtubeUrl.trim(),
        durationMinutes,
        includeSpeaking,
        level,
      });
    }
  };

  return (
    <section className="setup-grid">
      <div className="setup-hero card">
        <div className="hero-media-wrap">
          <HeroStudioSvg className="hero-image" />
        </div>
        <div className="hero-copy">
          <span className="eyebrow">Prototipo v0.1 — Nucleo de Video</span>
          <h1>Chega de ingles de apostila. Treine com os videos que voce curte.</h1>
          <p>
            Envie um trecho em <code>.mp4</code> ou cole um link do YouTube. A
            Mente Virtual analisa as falas, monta desafios no seu ritmo e gera
            um relatorio completo no final da sessao.
          </p>
        </div>
      </div>

      <form className="setup-form card" onSubmit={handleSubmit}>
        <div className="source-tabs" role="tablist" aria-label="Origem do video">
          <button
            type="button"
            role="tab"
            aria-selected={sourceType === "mp4"}
            className={`tab-btn ${sourceType === "mp4" ? "active" : ""}`}
            onClick={() => {
              setSourceType("mp4");
              setLocalError(null);
            }}
          >
            <UploadIcon size={17} />
            <span>Enviar .mp4</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={sourceType === "youtube"}
            className={`tab-btn ${sourceType === "youtube" ? "active" : ""}`}
            onClick={() => {
              setSourceType("youtube");
              setLocalError(null);
            }}
          >
            <LinkIcon size={17} />
            <span>Link do YouTube</span>
          </button>
        </div>

        {sourceType === "mp4" ? (
          <div
            className="dropzone"
            onClick={() => fileInputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                fileInputRef.current?.click();
              }
            }}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="video/mp4,.mp4"
              onChange={handleFileChange}
              hidden
            />
            <div className="dropzone-icon">
              <VideoIcon size={24} />
            </div>
            {selectedFile ? (
              <div className="dropzone-text">
                <strong>{selectedFile.name}</strong>
                <span>
                  {(selectedFile.size / (1024 * 1024)).toFixed(2)} MB — clique
                  para trocar
                </span>
              </div>
            ) : (
              <div className="dropzone-text">
                <strong>Clique para escolher um arquivo .mp4</strong>
                <span>Recomendado: trechos curtos de 30s a 5 minutos</span>
              </div>
            )}
          </div>
        ) : (
          <div className="field-group">
            <label htmlFor="youtube-url">Link ou ID do video no YouTube</label>
            <div className="input-with-icon">
              <LinkIcon size={17} className="input-icon" />
              <input
                id="youtube-url"
                type="text"
                placeholder="Cole a URL completa do YouTube ou o ID do video"
                value={youtubeUrl}
                onChange={(e) => setYoutubeUrl(e.target.value)}
              />
            </div>
            <span className="field-hint">
              Videos com legenda em ingles geram desafios sincronizados na hora.
            </span>
          </div>
        )}

        <div className="field-group">
          <label className="label-row">
            <ClockIcon size={16} />
            <span>Quanto tempo voce quer treinar?</span>
          </label>
          <div className="pill-row">
            {DURATION_OPTIONS.map((mins) => (
              <button
                key={mins}
                type="button"
                className={`pill-btn ${durationMinutes === mins ? "active" : ""}`}
                onClick={() => setDurationMinutes(mins)}
              >
                {mins} min
              </button>
            ))}
          </div>
        </div>

        <div className="field-group">
          <label className="label-row">
            <SlidersIcon size={16} />
            <span>Nivel dos desafios</span>
          </label>
          <div className="pill-row">
            {(
              [
                ["beginner", "Basico"],
                ["intermediate", "Intermediario"],
                ["advanced", "Avancado"],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                className={`pill-btn ${level === value ? "active" : ""}`}
                onClick={() => setLevel(value)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <label className="toggle-card">
          <div className="toggle-info">
            <div className="toggle-icon">
              <MicIcon size={18} />
            </div>
            <div>
              <strong>Ativar modo Speaking (opcional)</strong>
              <span>
                Inclui desafios de fala usando o microfone do navegador.
              </span>
            </div>
          </div>
          <input
            type="checkbox"
            checked={includeSpeaking}
            onChange={(e) => setIncludeSpeaking(e.target.checked)}
          />
        </label>

        {(localError || error) && (
          <div className="alert-error" role="alert">
            {localError || error}
          </div>
        )}

        <button type="submit" className="btn-primary" disabled={loading}>
          <span>
            {loading
              ? "Organizando desafios na Mente Virtual..."
              : "Iniciar sessao de treino"}
          </span>
          {!loading && <ArrowRightIcon size={18} />}
        </button>
      </form>
    </section>
  );
};
