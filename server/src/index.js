const path = require('path');
const express = require('express');
const http = require('http');
const cors = require('cors');
const { Server } = require('socket.io');
const axios = require('axios');
const stocks = require('../../config/stocks.json');
const { createPriceGenerator } = require('./generator');

const app = express();
app.use(cors({ origin: '*' }));
app.use(express.json());

const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: '*' },
});

// In-memory user store: userId -> { email, subscriptions: Set }
const users = new Map();

// ---------- REST endpoints ----------

// POST /auth — deterministic userId from email; idempotent
app.post('/auth', (req, res) => {
  const { email } = req.body || {};
  if (!email) return res.status(400).json({ error: 'email required' });

  const userId = 'u_' + Buffer.from(email).toString('hex').slice(0, 16);

  if (users.has(userId)) {
    // Already exists — just return it
    const existing = users.get(userId);
    return res.json({ userId, email: existing.email });
  }

  users.set(userId, { email, subscriptions: new Set() });
  res.json({ userId, email });
});

// GET /stocks — list of supported tickers
app.get('/stocks', (_req, res) => {
  res.json(stocks);
});

// GET /stocks/info — initial prices for all stocks (keyed by ticker)
app.get('/stocks/info', (_req, res) => {
  const prices = generator.getPrices();
  res.json(prices);
});

// GET /history/:ticker — last 200 candle data points
app.get('/history/:ticker', (req, res) => {
  const ticker = req.params.ticker.toUpperCase();
  if (!stocks.includes(ticker)) {
    return res.status(404).json({ error: 'unknown ticker' });
  }
  const count = parseInt(req.query.count, 10) || 200;
  const candles = generator.getHistory(ticker, count);
  res.json(candles);
});

// Proxy to ML microservice forecast
const ML_BASE = process.env.ML_BASE || 'http://localhost:5000';
app.get('/forecast/:ticker', async (req, res) => {
  const ticker = req.params.ticker;
  const horizon = req.query.horizon || 5;
  try {
    const r = await axios.get(`${ML_BASE}/forecast`, { params: { ticker, horizon } });
    res.json(r.data);
  } catch (err) {
    res.status(500).json({ error: 'ml service error', detail: err.message });
  }
});

// Serve static (optional) — can build client and place in client/dist
app.use('/static', express.static(path.join(__dirname, '..', '..', 'client', 'dist')));

// ---------- Socket.IO ----------

io.on('connection', (socket) => {
  console.log('socket connected', socket.id);

  socket.on('authenticate', (payload) => {
    const { userId } = payload || {};
    if (!userId || !users.has(userId)) return;
    socket.data.userId = userId;
    socket.join(userId);
    const user = users.get(userId);
    socket.emit('subscribed', Array.from(user.subscriptions));
  });

  socket.on('subscribe', ({ ticker }) => {
    const uid = socket.data.userId;
    if (!uid) return;
    const user = users.get(uid);
    if (!user) return;
    user.subscriptions.add(ticker);
    socket.emit('subscribed', Array.from(user.subscriptions));
  });

  socket.on('unsubscribe', ({ ticker }) => {
    const uid = socket.data.userId;
    if (!uid) return;
    const user = users.get(uid);
    if (!user) return;
    user.subscriptions.delete(ticker);
    socket.emit('subscribed', Array.from(user.subscriptions));
  });

  socket.on('disconnect', () => {
    console.log('socket disconnected', socket.id);
  });
});

// ---------- Price generator ----------

const generator = createPriceGenerator(stocks);

// Emit price + trade updates every second
setInterval(() => {
  const { ts, prices, trades } = generator.step();

  for (const [userId, user] of users.entries()) {
    const tickerSet = user.subscriptions;
    if (!tickerSet || tickerSet.size === 0) continue;

    // Build per-user price payload with full stock data
    const pricePayload = [];
    tickerSet.forEach((t) => {
      if (prices[t] !== undefined) {
        pricePayload.push({ ticker: t, ...prices[t] });
      }
    });

    if (pricePayload.length > 0) {
      io.to(userId).emit('price_update', { ts, data: pricePayload });
    }

    // Filter trades for user's subscribed tickers
    if (Array.isArray(trades) && trades.length > 0) {
      const userTrades = trades.filter((tr) => tickerSet.has(tr.ticker));
      if (userTrades.length > 0) {
        io.to(userId).emit('trade_update', { ts, trades: userTrades });
      }
    }
  }
}, 1000);

// Periodic forecast push: every 10s
setInterval(async () => {
  for (const [userId, user] of users.entries()) {
    const tickerSet = user.subscriptions;
    if (!tickerSet || tickerSet.size === 0) continue;
    try {
      const forecasts = [];
      for (const t of tickerSet) {
        try {
          const r = await axios.get(`${ML_BASE}/forecast`, { params: { ticker: t, horizon: 5 } });
          forecasts.push({ ticker: t, predictions: r.data.predictions });
        } catch (_e) {
          // skip individual failures — ML service may be unreachable
        }
      }
      if (forecasts.length > 0) {
        io.to(userId).emit('forecast_update', { ts: Date.now(), forecasts });
      }
    } catch (_e) {
      // gracefully ignore
    }
  }
}, 10000);

// ---------- Start ----------

const PORT = process.env.PORT || 4000;
server.listen(PORT, () => console.log('Server listening on', PORT));
