# No Embromation

Aprenda ingles de verdade com trechos de videos `.mp4` ou links do YouTube, sem aulas engessadas. Uma mente virtual no servidor organiza desafios interativos de listening, vocabulario e speaking (opcional), calibrados pelo tempo que voce quer treinar, e entrega um relatorio completo no final.

## Estrutura do Projeto

```text
no-embromation/
├── backend/                  # API FastAPI + processador de video + mente virtual
│   ├── app/
│   │   ├── main.py           # Endpoints REST e streaming de videos enviados
│   │   ├── config.py         # Configuracoes via variaveis de ambiente
│   │   ├── models/           # Schemas Pydantic (sessao, desafios, relatorio)
│   │   └── services/
│   │       ├── video_processor.py  # Extracao de legendas do YouTube e audio .mp4
│   │       └── virtual_mind.py     # Orquestrador de desafios, correcao e relatorio
│   ├── .env.example
│   └── requirements.txt
├── frontend/                 # Interface React + TypeScript + Vite
│   └── src/
│       ├── components/       # Header, SetupPanel, TrainingStudio, SessionReport, Icons, BrandArt
│       ├── services/         # Cliente HTTP para a API FastAPI
│       └── types.ts
├── LICENSE                   # Licenca MIT
└── README.md
```

## Como Rodar Localmente

### 1. Backend (Python + FastAPI)

```powershell
cd backend
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
copy .env.example .env
uvicorn app.main:app --reload --port 8000
```

O backend funciona imediatamente em modo local para testes. Para ativar a geracao avancada com IA, adicione sua chave `GEMINI_API_KEY` (ou configure um modelo local via `OLLAMA_HOST`) no arquivo `backend/.env`.

### 2. Frontend (React + TypeScript + Vite)

```powershell
cd frontend
npm install
npm run dev
```

Abra `localhost:5173` no navegador.

## Build de Producao

```powershell
cd frontend && npm install && npm run build
```

Os arquivos otimizados para deploy serao gerados em `frontend/dist/`.

## Licenca

Distribuido sob a licenca MIT. Veja o arquivo `LICENSE` para mais detalhes.
