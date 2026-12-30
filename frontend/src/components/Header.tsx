import React from "react";
import { BrandIconSvg } from "./BrandArt";
import { RotateCcwIcon } from "./Icons";

interface HeaderProps {
  backendOnline: boolean | null;
  inSession: boolean;
  onReset: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  backendOnline,
  inSession,
  onReset,
}) => {
  return (
    <header className="topbar">
      <div className="topbar-brand">
        <BrandIconSvg className="brand-icon" />
        <div>
          <span className="brand-title">No Embromation</span>
          <span className="brand-subtitle">Treino de ingles com videos reais</span>
        </div>
      </div>

      <div className="topbar-actions">
        <div
          className={`status-pill ${
            backendOnline === true
              ? "status-online"
              : backendOnline === false
              ? "status-offline"
              : "status-checking"
          }`}
        >
          <span className="status-dot" />
          <span>
            {backendOnline === true
              ? "Mente Virtual online"
              : backendOnline === false
              ? "Servidor offline"
              : "Conectando..."}
          </span>
        </div>

        {inSession && (
          <button type="button" className="btn-ghost" onClick={onReset}>
            <RotateCcwIcon size={16} />
            <span>Nova sessao</span>
          </button>
        )}
      </div>
    </header>
  );
};
