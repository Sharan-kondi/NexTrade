# NexTrade — Stock Broker Client Web Dashboard

An industry-grade, real-time stock broker dashboard featuring 15 synthetic stocks, live WebSocket price updates, ML-powered forecasting, and a premium dark neon UI.

## Features

- **Email-based login** — Multi-user support with per-user subscriptions
- **15 supported stocks**: AAPL, MSFT, GOOG, TSLA, AMZN, META, NVDA, NFLX, INTC, AMD, IBM, ORCL, CSCO, BABA, SAP
- **Real-time price updates** via Socket.IO — no page refresh needed
- **Subscribe/unsubscribe** to individual stocks by ticker code
- **Canvas-based price charts** with gradient fill and live updates
- **Live trade feed** with buy/sell indicators
- **ML Forecast** (Linear Regression, ARIMA, optional LSTM) — pushed every 10 seconds
- **Sentiment Analysis** — synthetic ML-powered sentiment gauge per stock
- **Multi-user async** — two users in separate tabs see independent dashboards

## Architecture

```
┌────────────┐     ┌──────────────┐     ┌──────────────┐
│  React UI  │◄───►│  Node Server │◄───►│  ML Service   │
│  (Vite)    │     │  (Express +  │     │  (Flask +     │
│  :5173     │     │  Socket.IO)  │     │  scikit-learn) │
│            │     │  :4000       │     │  :5000         │
└────────────┘     └──────────────┘     └──────────────┘
```

## Quick Start

### 1. Server (Terminal 1)
```powershell
cd server
npm install
npm run dev
```

### 2. Client (Terminal 2)
```powershell
cd client
npm install
npm run dev
```

### 3. ML Service (Terminal 3, optional)
```powershell
cd ml
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python app.py
```

### 4. Open Dashboard
- Open `http://localhost:5173` in your browser
- Login with any email (e.g., `alice@example.com`)
- Subscribe to stocks and watch live prices!

### Multi-User Testing
- Open a second tab/browser and login with a different email (e.g., `bob@example.com`)
- Each user's subscriptions and price updates are independent and async

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | React 18 + Vite + Socket.IO Client |
| Backend | Node.js + Express + Socket.IO |
| ML | Python + Flask + scikit-learn + statsmodels |
| Styling | Vanilla CSS (dark neon glassmorphism theme) |
| Charts | Canvas API (custom-built) |
