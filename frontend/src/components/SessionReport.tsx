import React from "react";
import { SessionReport as SessionReportType } from "../types";
import {
  CheckCircleIcon,
  DownloadIcon,
  RotateCcwIcon,
  XCircleIcon,
} from "./Icons";

interface SessionReportProps {
  report: SessionReportType;
  onStartNew: () => void;
}

export const SessionReport: React.FC<SessionReportProps> = ({
  report,
  onStartNew,
}) => {
  const handleDownloadJson = () => {
    const blob = new Blob([JSON.stringify(report, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `relatorio-no-embromation-${report.session_id}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const minutesSpent = Math.max(1, Math.round(report.elapsed_seconds / 60));

  return (
    <section className="report-wrap">
      <div className="card report-hero">
        <div className="report-head">
          <div>
            <span className="eyebrow">Relatorio da Mente Virtual</span>
            <h1>{report.video_title}</h1>
            <p>{report.summary_pt}</p>
          </div>
          <div className="score-ring">
            <strong>{report.total_score}%</strong>
            <span>Pontuacao</span>
          </div>
        </div>

        <div className="kpi-grid">
          <div className="kpi-card">
            <span className="kpi-label">Precisao</span>
            <strong>{report.accuracy_percent}%</strong>
          </div>
          <div className="kpi-card">
            <span className="kpi-label">Desafios concluidos</span>
            <strong>
              {report.completed_challenges} / {report.total_challenges}
            </strong>
          </div>
          <div className="kpi-card">
            <span className="kpi-label">Tempo de treino</span>
            <strong>{minutesSpent} min</strong>
          </div>
        </div>

        <div className="report-actions">
          <button type="button" className="btn-primary" onClick={onStartNew}>
            <RotateCcwIcon size={17} />
            <span>Treinar outro video</span>
          </button>
          <button
            type="button"
            className="btn-secondary"
            onClick={handleDownloadJson}
          >
            <DownloadIcon size={17} />
            <span>Baixar relatorio (.json)</span>
          </button>
        </div>
      </div>

      <div className="report-two-col">
        <div className="card">
          <h3>Desempenho por habilidade</h3>
          <div className="skill-bars">
            {report.skills.map((item) => (
              <div key={item.skill} className="skill-bar-row">
                <div className="skill-bar-label">
                  <span>{item.skill}</span>
                  <strong>{item.average_score}%</strong>
                </div>
                <div className="progress-track">
                  <div
                    className="progress-fill"
                    style={{ width: `${item.average_score}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          <h3 className="subhead">Pontos fortes</h3>
          <ul className="clean-list">
            {report.strengths_pt.map((point) => (
              <li key={point}>{point}</li>
            ))}
          </ul>

          <h3 className="subhead">Proximos passos</h3>
          <ul className="clean-list">
            {report.next_steps_pt.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ul>
        </div>

        <div className="card">
          <h3>Expressoes do video</h3>
          <ul className="expression-list">
            {report.key_expressions.map((expr) => (
              <li key={expr}>{expr}</li>
            ))}
          </ul>
        </div>
      </div>

      <div className="card">
        <h3>Revisao dos desafios</h3>
        <div className="review-list">
          {report.review.map((item) => (
            <div key={item.challenge_id} className="review-item">
              <div className="review-item-head">
                <span className="skill-chip">{item.skill_label}</span>
                <span
                  className={`review-status ${
                    item.is_correct ? "ok" : "warn"
                  }`}
                >
                  {item.is_correct ? (
                    <CheckCircleIcon size={15} />
                  ) : (
                    <XCircleIcon size={15} />
                  )}
                  <span>{item.score}%</span>
                </span>
              </div>
              <p className="review-question">{item.question_en}</p>
              <div className="review-answers">
                <span>
                  Sua resposta: <strong>{item.user_answer}</strong>
                </span>
                <span>
                  Ideal: <strong>{item.ideal_answer}</strong>
                </span>
              </div>
              <p className="review-feedback">{item.feedback_pt}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};
