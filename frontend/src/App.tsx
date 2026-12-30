import React, { useEffect, useState } from "react";
import { Header } from "./components/Header";
import { SetupPanel } from "./components/SetupPanel";
import { TrainingStudio } from "./components/TrainingStudio";
import { SessionReport } from "./components/SessionReport";
import {
  checkBackendHealth,
  createMp4Session,
  createYouTubeSession,
  fetchSessionReport,
} from "./services/api";
import {
  DifficultyLevel,
  SessionPublic,
  SessionReport as SessionReportType,
} from "./types";

export const App: React.FC = () => {
  const [backendOnline, setBackendOnline] = useState<boolean | null>(null);
  const [session, setSession] = useState<SessionPublic | null>(null);
  const [report, setReport] = useState<SessionReportType | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void checkBackendHealth().then(setBackendOnline);
  }, []);

  const handleStartMp4 = async (params: {
    file: File;
    durationMinutes: number;
    includeSpeaking: boolean;
    level: DifficultyLevel;
  }) => {
    setLoading(true);
    setError(null);
    try {
      const created = await createMp4Session(params);
      setSession(created);
      setReport(null);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Nao foi possivel iniciar a sessao com o video .mp4."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleStartYouTube = async (params: {
    youtubeUrl: string;
    durationMinutes: number;
    includeSpeaking: boolean;
    level: DifficultyLevel;
  }) => {
    setLoading(true);
    setError(null);
    try {
      const created = await createYouTubeSession(params);
      setSession(created);
      setReport(null);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Nao foi possivel iniciar a sessao com o link do YouTube."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleFinishSession = async () => {
    if (!session) return;
    setLoading(true);
    try {
      const data = await fetchSessionReport(session.session_id);
      setReport(data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Nao foi possivel gerar o relatorio."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleReset = () => {
    setSession(null);
    setReport(null);
    setError(null);
  };

  return (
    <div className="app-shell">
      <Header
        backendOnline={backendOnline}
        inSession={Boolean(session)}
        onReset={handleReset}
      />

      <main className="main-container">
        {!session && (
          <SetupPanel
            loading={loading}
            error={error}
            onStartMp4={handleStartMp4}
            onStartYouTube={handleStartYouTube}
          />
        )}

        {session && !report && (
          <TrainingStudio
            session={session}
            onFinishSession={() => void handleFinishSession()}
          />
        )}

        {report && <SessionReport report={report} onStartNew={handleReset} />}
      </main>
    </div>
  );
};

export default App;
