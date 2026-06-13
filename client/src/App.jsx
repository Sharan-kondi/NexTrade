import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react'
import { io } from 'socket.io-client'
import { auth, listStocks, getStocksInfo, getHistory, getForecast, SERVER_URL } from './api'

/* ═══════════════════════════════════════════════════════════════
   CONSTANTS
   ═══════════════════════════════════════════════════════════════ */

const STOCK_META = {
  AAPL: { name: 'Apple Inc.', sector: 'Technology' },
  MSFT: { name: 'Microsoft Corp.', sector: 'Technology' },
  GOOG: { name: 'Alphabet Inc.', sector: 'Technology' },
  TSLA: { name: 'Tesla Inc.', sector: 'Automotive' },
  AMZN: { name: 'Amazon.com Inc.', sector: 'E-Commerce' },
  META: { name: 'Meta Platforms', sector: 'Social Media' },
  NVDA: { name: 'NVIDIA Corp.', sector: 'Semiconductors' },
  NFLX: { name: 'Netflix Inc.', sector: 'Entertainment' },
  INTC: { name: 'Intel Corp.', sector: 'Semiconductors' },
  AMD:  { name: 'AMD Inc.', sector: 'Semiconductors' },
  IBM:  { name: 'IBM Corp.', sector: 'Technology' },
  ORCL: { name: 'Oracle Corp.', sector: 'Cloud/DB' },
  CSCO: { name: 'Cisco Systems', sector: 'Networking' },
  BABA: { name: 'Alibaba Group', sector: 'E-Commerce' },
  SAP:  { name: 'SAP SE', sector: 'Enterprise SW' },
}

/* ═══════════════════════════════════════════════════════════════
   HELPERS
   ═══════════════════════════════════════════════════════════════ */

function formatNumber(n) {
  if (n == null || isNaN(n)) return '—'
  return Number(n).toFixed(2)
}

function formatChange(change, pct) {
  if (change == null) return '—'
  const sign = change >= 0 ? '+' : ''
  const p = pct != null ? ` (${sign}${Number(pct).toFixed(2)}%)` : ''
  return `${sign}${Number(change).toFixed(2)}${p}`
}

function formatVolume(v) {
  if (v == null || isNaN(v)) return '—'
  if (v >= 1e9) return (v / 1e9).toFixed(2) + 'B'
  if (v >= 1e6) return (v / 1e6).toFixed(2) + 'M'
  if (v >= 1e3) return (v / 1e3).toFixed(1) + 'K'
  return String(v)
}

function formatTime(ts) {
  if (!ts) return '—'
  const d = new Date(ts)
  return d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })
}

function formatClock() {
  const now = new Date()
  return now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true })
}

function formatDate() {
  const now = new Date()
  return now.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })
}

/* ═══════════════════════════════════════════════════════════════
   LOGIN SCREEN
   ═══════════════════════════════════════════════════════════════ */

function LoginScreen({ onLogin }) {
  const [email, setEmail] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const particles = useMemo(() => {
    return Array.from({ length: 18 }, (_, i) => ({
      id: i,
      top: `${Math.random() * 100}%`,
      left: `${Math.random() * 100}%`,
      animationDelay: `${Math.random() * 8}s`,
      animationDuration: `${6 + Math.random() * 10}s`,
    }))
  }, [])

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!email.trim()) return
    setLoading(true)
    setError('')
    try {
      const user = await auth(email.trim())
      onLogin(user)
    } catch (err) {
      setError(err?.response?.data?.error || 'Connection failed. Is the server running?')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="login-screen">
      <div className="login-particles">
        {particles.map((p) => (
          <div
            key={p.id}
            className="particle"
            style={{
              top: p.top,
              left: p.left,
              animationDelay: p.animationDelay,
              animationDuration: p.animationDuration,
            }}
          />
        ))}
      </div>
      <div className="login-card">
        <div className="login-logo">NexTrade</div>
        <div className="login-subtitle">Real-Time Stock Intelligence Platform</div>
        <form className="login-form" onSubmit={handleSubmit}>
          <input
            className="login-input"
            type="email"
            placeholder="Enter your email to continue"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoFocus
            required
          />
          {error && <div className="login-error">{error}</div>}
          <button className="login-btn" type="submit" disabled={loading || !email.trim()}>
            {loading ? 'Connecting…' : 'Sign In to Dashboard'}
          </button>
        </form>
      </div>
    </div>
  )
}

/* ═══════════════════════════════════════════════════════════════
   DASHBOARD HEADER
   ═══════════════════════════════════════════════════════════════ */

function DashboardHeader({ user, connected, onLogout }) {
  const [time, setTime] = useState(formatClock())
  const [date, setDate] = useState(formatDate())

  useEffect(() => {
    const interval = setInterval(() => {
      setTime(formatClock())
      setDate(formatDate())
    }, 1000)
    return () => clearInterval(interval)
  }, [])

  return (
    <header className="dashboard-header">
      <div className="header-left">
        <div className="header-brand">NexTrade</div>
        <div className="header-divider" />
        <div className="header-time">
          <span>{date}</span>
          <span style={{ margin: '0 8px', opacity: 0.3 }}>|</span>
          <span>{time}</span>
        </div>
      </div>
      <div className="header-right">
        <div className="connection-status">
          <div className={`connection-dot ${connected ? 'connected' : ''}`} />
          <span>{connected ? 'Live' : 'Offline'}</span>
        </div>
        <div className="header-user">
          <span className="header-email">{user?.email}</span>
          <button className="header-logout" onClick={onLogout}>Logout</button>
        </div>
      </div>
    </header>
  )
}

/* ═══════════════════════════════════════════════════════════════
   TICKER RIBBON (Marquee)
   ═══════════════════════════════════════════════════════════════ */

function TickerRibbon({ prices }) {
  const tickers = Object.keys(STOCK_META)

  const renderItems = () =>
    tickers.map((t) => {
      const d = prices[t]
      const change = d?.change ?? 0
      const pct = d?.changePercent ?? 0
      const up = change >= 0
      return (
        <div className="ticker-item" key={t}>
          <span className="ticker-symbol">{t}</span>
          <span className="ticker-price">${formatNumber(d?.price)}</span>
          <span className={`ticker-change ${up ? 'up' : 'down'}`}>
            {up ? '▲' : '▼'} {Math.abs(pct).toFixed(2)}%
          </span>
        </div>
      )
    })

  return (
    <div className="ticker-ribbon">
      <div className="ticker-track">
        {renderItems()}
        {renderItems()}
      </div>
    </div>
  )
}

/* ═══════════════════════════════════════════════════════════════
   GLASS PANEL
   ═══════════════════════════════════════════════════════════════ */

function GlassPanel({ title, children, style }) {
  return (
    <div className="glass-panel" style={style}>
      {title && <div className="panel-title">{title}</div>}
      {children}
    </div>
  )
}

/* ═══════════════════════════════════════════════════════════════
   STOCK CARD
   ═══════════════════════════════════════════════════════════════ */

function StockCard({ ticker, data, subscribed, onToggle }) {
  const meta = STOCK_META[ticker] || { name: ticker, sector: '' }
  const change = data?.change ?? 0
  const pct = data?.changePercent ?? 0
  const up = change >= 0

  return (
    <div className={`stock-card ${subscribed ? 'subscribed' : ''}`} onClick={() => onToggle(ticker)}>
      <span className={`subscribe-badge ${subscribed ? 'watching' : 'add'}`}>
        {subscribed ? '✓ Watching' : '+'}
      </span>
      <div className="stock-ticker">{ticker}</div>
      <div className="stock-name">{meta.name}</div>
      <div className="stock-price">${formatNumber(data?.price)}</div>
      <div className={`stock-change ${up ? 'up' : 'down'}`}>
        {up ? '▲' : '▼'} {formatChange(change, pct)}
      </div>
    </div>
  )
}

/* ═══════════════════════════════════════════════════════════════
   PRICE TABLE
   ═══════════════════════════════════════════════════════════════ */

function PriceTable({ subscriptions, prices, previousPrices }) {
  const [flashMap, setFlashMap] = useState({})
  const prevRef = useRef({})

  useEffect(() => {
    const flashes = {}
    subscriptions.forEach((t) => {
      const curr = prices[t]?.price
      const prev = prevRef.current[t]
      if (curr != null && prev != null && curr !== prev) {
        flashes[t] = curr > prev ? 'price-flash-green' : 'price-flash-red'
      }
    })

    if (Object.keys(flashes).length > 0) {
      setFlashMap(flashes)
      const timer = setTimeout(() => setFlashMap({}), 650)
      return () => clearTimeout(timer)
    }
  }, [prices, subscriptions])

  useEffect(() => {
    const next = {}
    subscriptions.forEach((t) => {
      if (prices[t]?.price != null) next[t] = prices[t].price
    })
    prevRef.current = next
  }, [prices, subscriptions])

  if (subscriptions.length === 0) {
    return (
      <div className="empty-state">
        <div className="empty-state-icon">📊</div>
        <div className="empty-state-text">
          Select stocks from the watchlist to monitor live prices
        </div>
      </div>
    )
  }

  const maxVol = Math.max(...subscriptions.map((t) => prices[t]?.volume ?? 0), 1)

  return (
    <div className="table-wrapper">
      <table className="price-table">
        <thead>
          <tr>
            <th>Ticker</th>
            <th>Company</th>
            <th>Price</th>
            <th>Change</th>
            <th>High</th>
            <th>Low</th>
            <th>Volume</th>
          </tr>
        </thead>
        <tbody>
          {subscriptions.map((t) => {
            const d = prices[t] || {}
            const change = d.change ?? 0
            const up = change >= 0
            const meta = STOCK_META[t] || { name: t }
            const volPct = Math.min(((d.volume || 0) / maxVol) * 100, 100)

            return (
              <tr key={t} className={flashMap[t] || ''}>
                <td className="cell-ticker">{t}</td>
                <td className="cell-company">{meta.name}</td>
                <td className="cell-price">${formatNumber(d.price)}</td>
                <td>
                  <span className={`cell-change ${up ? 'up' : 'down'}`}>
                    {up ? '▲' : '▼'} {formatChange(d.change, d.changePercent)}
                  </span>
                </td>
                <td className="cell-high">{formatNumber(d.high)}</td>
                <td className="cell-low">{formatNumber(d.low)}</td>
                <td className="cell-volume">
                  {formatVolume(d.volume)}
                  <span className="cell-bar" style={{ width: `${volPct}%` }} />
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

/* ═══════════════════════════════════════════════════════════════
   TRADE FEED
   ═══════════════════════════════════════════════════════════════ */

function TradeFeed({ trades }) {
  if (!trades || trades.length === 0) {
    return (
      <div className="empty-state">
        <div className="empty-state-icon">📡</div>
        <div className="empty-state-text">
          Waiting for live trade data…
        </div>
      </div>
    )
  }

  return (
    <div className="trade-feed">
      {trades.slice(0, 50).map((trade, i) => {
        const isBuy = trade.side === 'buy'
        return (
          <div key={`${trade.ts}-${trade.ticker}-${i}`} className={`trade-item ${isBuy ? 'buy' : 'sell'}`}>
            <span className="trade-time">{formatTime(trade.ts)}</span>
            <span className="trade-ticker">{trade.ticker}</span>
            <span className={`trade-badge ${isBuy ? 'buy' : 'sell'}`}>
              {isBuy ? 'BUY' : 'SELL'}
            </span>
            <span className="trade-volume">{formatVolume(trade.volume)}</span>
            <span className="trade-price">${formatNumber(trade.price)}</span>
          </div>
        )
      })}
    </div>
  )
}

/* ═══════════════════════════════════════════════════════════════
   FORECAST PANEL
   ═══════════════════════════════════════════════════════════════ */

function ForecastPanel({ forecasts, selectedTicker, prices }) {
  if (!selectedTicker) {
    return <div className="forecast-empty">Select a stock to view ML predictions</div>
  }

  const preds = forecasts[selectedTicker]
  if (!preds || preds.length === 0) {
    return <div className="forecast-empty">⏳ Awaiting ML data for {selectedTicker}…</div>
  }

  const currentPrice = prices[selectedTicker]?.price

  return (
    <div>
      <div className="forecast-ticker-label">
        <span>📈</span>
        {selectedTicker} — {STOCK_META[selectedTicker]?.name || selectedTicker}
      </div>
      <div className="forecast-values">
        {preds.slice(0, 6).map((pred, i) => {
          const val = typeof pred === 'object' ? pred.price ?? pred.close ?? pred : pred
          const numVal = Number(val)
          const up = currentPrice != null ? numVal >= currentPrice : true
          return (
            <div key={i} className={`forecast-step ${up ? 'up' : 'down'}`}>
              <div className="forecast-label">+{i + 1} min</div>
              <div className={`forecast-price ${up ? 'up' : 'down'}`}>
                ${formatNumber(numVal)}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

/* ═══════════════════════════════════════════════════════════════
   SENTIMENT GAUGE
   ═══════════════════════════════════════════════════════════════ */

function SentimentGauge({ sentiment, selectedTicker }) {
  if (!selectedTicker) {
    return (
      <div className="sentiment-container">
        <div className="sentiment-ring neutral">
          <span className="sentiment-value">—</span>
        </div>
        <span className="sentiment-label neutral">Select Stock</span>
      </div>
    )
  }

  const score = sentiment?.score ?? Math.round(40 + Math.random() * 30)
  const technical = sentiment?.technical ?? Math.round(30 + Math.random() * 50)
  const momentum = sentiment?.momentum ?? Math.round(30 + Math.random() * 50)
  const volatility = sentiment?.volatility ?? Math.round(20 + Math.random() * 60)

  const category = score >= 60 ? 'bullish' : score <= 40 ? 'bearish' : 'neutral'
  const label = category === 'bullish' ? 'Bullish' : category === 'bearish' ? 'Bearish' : 'Neutral'

  const getBarClass = (v) => (v >= 65 ? 'high' : v >= 35 ? 'medium' : 'low')

  return (
    <div className="sentiment-container">
      <div className={`sentiment-ring ${category}`}>
        <span className="sentiment-value">{score}%</span>
      </div>
      <span className={`sentiment-label ${category}`}>{label}</span>
      <div className="sentiment-signals">
        {[
          { label: 'Technical', value: technical },
          { label: 'Momentum', value: momentum },
          { label: 'Volatility', value: volatility },
        ].map((sig) => (
          <div className="signal-row" key={sig.label}>
            <span className="signal-label">{sig.label}</span>
            <div className="signal-track">
              <div
                className={`signal-bar ${getBarClass(sig.value)}`}
                style={{ width: `${sig.value}%` }}
              />
            </div>
            <span className="signal-value">{sig.value}%</span>
          </div>
        ))}
      </div>
    </div>
  )
}

/* ═══════════════════════════════════════════════════════════════
   CHART PANEL (Canvas-based)
   ═══════════════════════════════════════════════════════════════ */

function ChartPanel({ selectedTicker, onSelectTicker, subscriptions, prices }) {
  const canvasRef = useRef(null)
  const containerRef = useRef(null)
  const [historyData, setHistoryData] = useState([])
  const [loading, setLoading] = useState(false)
  const livePricesRef = useRef([])

  // Fetch history when ticker changes
  useEffect(() => {
    if (!selectedTicker) {
      setHistoryData([])
      livePricesRef.current = []
      return
    }
    setLoading(true)
    livePricesRef.current = []
    getHistory(selectedTicker)
      .then((data) => {
        setHistoryData(Array.isArray(data) ? data : [])
      })
      .catch(() => setHistoryData([]))
      .finally(() => setLoading(false))
  }, [selectedTicker])

  // Append live price updates
  useEffect(() => {
    if (!selectedTicker || !prices[selectedTicker]) return
    const p = prices[selectedTicker]
    livePricesRef.current = [
      ...livePricesRef.current.slice(-120),
      { time: Date.now() / 1000, close: p.price, open: p.open, high: p.high, low: p.low, volume: p.volume },
    ]
  }, [prices, selectedTicker])

  // Draw chart
  useEffect(() => {
    const canvas = canvasRef.current
    const container = containerRef.current
    if (!canvas || !container) return

    const draw = () => {
      const rect = container.getBoundingClientRect()
      const dpr = window.devicePixelRatio || 1
      const W = rect.width
      const H = 350
      canvas.width = W * dpr
      canvas.height = H * dpr
      canvas.style.width = W + 'px'
      canvas.style.height = H + 'px'

      const ctx = canvas.getContext('2d')
      ctx.scale(dpr, dpr)

      // Clear
      ctx.clearRect(0, 0, W, H)

      // Combine data
      const allData = [...historyData, ...livePricesRef.current]
      if (allData.length < 2) {
        ctx.fillStyle = '#64748b'
        ctx.font = '14px Inter, sans-serif'
        ctx.textAlign = 'center'
        ctx.fillText(
          loading ? 'Loading chart data…' : 'No data available',
          W / 2, H / 2
        )
        return
      }

      const closePrices = allData.map((d) => d.close ?? d.price ?? 0)
      const times = allData.map((d) => d.time ?? 0)

      const padX = 60
      const padY = 30
      const padBottom = 40
      const chartW = W - padX - 20
      const chartH = H - padY - padBottom

      const minP = Math.min(...closePrices) * 0.999
      const maxP = Math.max(...closePrices) * 1.001
      const rangeP = maxP - minP || 1
      const minT = Math.min(...times)
      const maxT = Math.max(...times)
      const rangeT = maxT - minT || 1

      const xOf = (i) => padX + ((times[i] - minT) / rangeT) * chartW
      const yOf = (v) => padY + (1 - (v - minP) / rangeP) * chartH

      // Grid lines
      ctx.strokeStyle = 'rgba(255,255,255,0.04)'
      ctx.lineWidth = 1
      const gridLines = 6
      for (let i = 0; i <= gridLines; i++) {
        const y = padY + (chartH / gridLines) * i
        ctx.beginPath()
        ctx.moveTo(padX, y)
        ctx.lineTo(padX + chartW, y)
        ctx.stroke()

        // Price labels
        const pLabel = maxP - (rangeP / gridLines) * i
        ctx.fillStyle = '#64748b'
        ctx.font = '11px JetBrains Mono, monospace'
        ctx.textAlign = 'right'
        ctx.fillText('$' + pLabel.toFixed(2), padX - 8, y + 4)
      }

      // X-axis time labels
      const timeLabels = 6
      ctx.textAlign = 'center'
      for (let i = 0; i <= timeLabels; i++) {
        const tIdx = Math.floor((closePrices.length - 1) * (i / timeLabels))
        const x = xOf(tIdx)
        const t = new Date(times[tIdx] * 1000)
        const label = t.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false })
        ctx.fillStyle = '#64748b'
        ctx.font = '10px JetBrains Mono, monospace'
        ctx.fillText(label, x, H - 10)
      }

      // Area fill
      const gradient = ctx.createLinearGradient(0, padY, 0, padY + chartH)
      gradient.addColorStop(0, 'rgba(0, 245, 212, 0.15)')
      gradient.addColorStop(0.5, 'rgba(67, 97, 238, 0.08)')
      gradient.addColorStop(1, 'rgba(67, 97, 238, 0.0)')

      ctx.beginPath()
      ctx.moveTo(xOf(0), padY + chartH)
      for (let i = 0; i < closePrices.length; i++) {
        ctx.lineTo(xOf(i), yOf(closePrices[i]))
      }
      ctx.lineTo(xOf(closePrices.length - 1), padY + chartH)
      ctx.closePath()
      ctx.fillStyle = gradient
      ctx.fill()

      // Line
      const lineGrad = ctx.createLinearGradient(padX, 0, padX + chartW, 0)
      lineGrad.addColorStop(0, '#00f5d4')
      lineGrad.addColorStop(0.5, '#4361ee')
      lineGrad.addColorStop(1, '#00f5d4')

      ctx.beginPath()
      ctx.moveTo(xOf(0), yOf(closePrices[0]))
      for (let i = 1; i < closePrices.length; i++) {
        ctx.lineTo(xOf(i), yOf(closePrices[i]))
      }
      ctx.strokeStyle = lineGrad
      ctx.lineWidth = 2
      ctx.lineJoin = 'round'
      ctx.lineCap = 'round'
      ctx.stroke()

      // Current price dot + label
      const lastPrice = closePrices[closePrices.length - 1]
      const lastX = xOf(closePrices.length - 1)
      const lastY = yOf(lastPrice)

      // Glow
      ctx.beginPath()
      ctx.arc(lastX, lastY, 8, 0, Math.PI * 2)
      ctx.fillStyle = 'rgba(0, 245, 212, 0.2)'
      ctx.fill()

      // Dot
      ctx.beginPath()
      ctx.arc(lastX, lastY, 4, 0, Math.PI * 2)
      ctx.fillStyle = '#00f5d4'
      ctx.fill()

      // Price label bg
      const labelText = '$' + lastPrice.toFixed(2)
      ctx.font = 'bold 12px JetBrains Mono, monospace'
      const metrics = ctx.measureText(labelText)
      const lblW = metrics.width + 16
      const lblH = 24
      const lblX = Math.min(lastX + 12, W - lblW - 10)
      const lblY = lastY - lblH / 2

      ctx.fillStyle = 'rgba(0, 245, 212, 0.15)'
      ctx.strokeStyle = 'rgba(0, 245, 212, 0.4)'
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.roundRect(lblX, lblY, lblW, lblH, 6)
      ctx.fill()
      ctx.stroke()

      ctx.fillStyle = '#00f5d4'
      ctx.textAlign = 'left'
      ctx.fillText(labelText, lblX + 8, lblY + 16)

      // Ticker label top-left
      ctx.font = 'bold 18px Inter, sans-serif'
      ctx.fillStyle = 'rgba(226, 232, 240, 0.3)'
      ctx.textAlign = 'left'
      ctx.fillText(selectedTicker, padX + 10, padY + 24)
    }

    draw()

    const resizeObserver = new ResizeObserver(draw)
    resizeObserver.observe(container)

    const interval = setInterval(draw, 2000)

    return () => {
      resizeObserver.disconnect()
      clearInterval(interval)
    }
  }, [historyData, selectedTicker, loading])

  return (
    <div className="chart-container">
      {subscriptions.length > 0 && (
        <div className="chart-tabs">
          {subscriptions.map((t) => (
            <button
              key={t}
              className={`chart-tab ${t === selectedTicker ? 'active' : ''}`}
              onClick={() => onSelectTicker(t)}
            >
              {t}
            </button>
          ))}
        </div>
      )}
      <div className="chart-wrapper" ref={containerRef}>
        {selectedTicker ? (
          <canvas ref={canvasRef} />
        ) : (
          <div className="chart-empty">
            <div style={{ fontSize: '2rem', opacity: 0.4 }}>📈</div>
            <div>Select a stock from the tabs above to view its chart</div>
          </div>
        )}
      </div>
    </div>
  )
}

/* ═══════════════════════════════════════════════════════════════
   DASHBOARD
   ═══════════════════════════════════════════════════════════════ */

function Dashboard({ user, onLogout }) {
  const [tickers, setTickers] = useState([])
  const [allPrices, setAllPrices] = useState({})
  const [prices, setPrices] = useState({})
  const [previousPrices, setPreviousPrices] = useState({})
  const [subscriptions, setSubscriptions] = useState([])
  const [trades, setTrades] = useState([])
  const [forecasts, setForecasts] = useState({})
  const [sentiments, setSentiments] = useState({})
  const [selectedTicker, setSelectedTicker] = useState(null)
  const [connected, setConnected] = useState(false)

  const socketRef = useRef(null)

  // Fetch initial data
  useEffect(() => {
    listStocks()
      .then((list) => setTickers(Array.isArray(list) ? list : []))
      .catch(() => setTickers(Object.keys(STOCK_META)))

    getStocksInfo()
      .then((info) => {
        if (info && typeof info === 'object') {
          setAllPrices(info)
          setPrices(info)
        }
      })
      .catch(() => {})
  }, [])

  // Fetch forecast when selected ticker changes
  useEffect(() => {
    if (!selectedTicker) return
    getForecast(selectedTicker)
      .then((data) => {
        if (data?.predictions) {
          setForecasts((prev) => ({ ...prev, [selectedTicker]: data.predictions }))
        }
        if (data?.sentiment) {
          setSentiments((prev) => ({ ...prev, [selectedTicker]: data.sentiment }))
        }
      })
      .catch(() => {})
  }, [selectedTicker])

  // Socket.IO connection
  useEffect(() => {
    const socket = io(SERVER_URL, {
      transports: ['websocket', 'polling'],
      reconnectionAttempts: 10,
      reconnectionDelay: 2000,
    })
    socketRef.current = socket

    socket.on('connect', () => {
      setConnected(true)
      socket.emit('authenticate', { userId: user.userId })
    })

    socket.on('disconnect', () => setConnected(false))

    socket.on('subscribed', (list) => {
      if (Array.isArray(list)) setSubscriptions(list)
    })

    socket.on('price_update', (payload) => {
      if (!payload?.data) return
      const updates = {}
      payload.data.forEach((item) => {
        updates[item.ticker] = {
          price: item.price,
          open: item.open,
          high: item.high,
          low: item.low,
          change: item.change,
          changePercent: item.changePercent,
          volume: item.volume,
        }
      })
      setPrices((prev) => {
        setPreviousPrices(prev)
        return { ...prev, ...updates }
      })
      setAllPrices((prev) => ({ ...prev, ...updates }))
    })

    socket.on('trade_update', (payload) => {
      if (!payload?.trades) return
      setTrades((prev) => [...payload.trades, ...prev].slice(0, 50))
    })

    socket.on('forecast_update', (payload) => {
      if (!payload?.forecasts) return
      payload.forecasts.forEach((f) => {
        if (f.ticker && f.predictions) {
          setForecasts((prev) => ({ ...prev, [f.ticker]: f.predictions }))
        }
      })
    })

    return () => {
      socket.disconnect()
    }
  }, [user.userId])

  // Subscribe / Unsubscribe handler
  const handleToggle = useCallback(
    (ticker) => {
      const socket = socketRef.current
      if (!socket) return
      if (subscriptions.includes(ticker)) {
        socket.emit('unsubscribe', { ticker })
        setSubscriptions((prev) => prev.filter((t) => t !== ticker))
      } else {
        socket.emit('subscribe', { ticker })
        setSubscriptions((prev) => [...prev, ticker])
        if (!selectedTicker) setSelectedTicker(ticker)
      }
    },
    [subscriptions, selectedTicker]
  )

  const displayTickers = tickers.length > 0 ? tickers : Object.keys(STOCK_META)

  return (
    <div className="dashboard">
      <DashboardHeader user={user} connected={connected} onLogout={onLogout} />
      <TickerRibbon prices={allPrices} />
      <div className="main-content">
        <div className="sidebar">
          <GlassPanel title="MARKET WATCHLIST">
            <div className="stock-grid">
              {displayTickers.map((t) => (
                <StockCard
                  key={t}
                  ticker={t}
                  data={allPrices[t] || prices[t]}
                  subscribed={subscriptions.includes(t)}
                  onToggle={handleToggle}
                />
              ))}
            </div>
          </GlassPanel>
          <GlassPanel title="LIVE TRADE FEED">
            <TradeFeed trades={trades} />
          </GlassPanel>
        </div>
        <div className="content-area">
          <GlassPanel title="PRICE MONITOR">
            <PriceTable
              subscriptions={subscriptions}
              prices={prices}
              previousPrices={previousPrices}
            />
          </GlassPanel>
          <GlassPanel title="PRICE CHART">
            <ChartPanel
              selectedTicker={selectedTicker}
              onSelectTicker={setSelectedTicker}
              subscriptions={subscriptions}
              prices={prices}
            />
          </GlassPanel>
          <div className="bottom-row">
            <GlassPanel title="ML FORECAST">
              <ForecastPanel
                forecasts={forecasts}
                selectedTicker={selectedTicker}
                prices={prices}
              />
            </GlassPanel>
            <GlassPanel title="SENTIMENT ANALYSIS">
              <SentimentGauge
                sentiment={sentiments[selectedTicker]}
                selectedTicker={selectedTicker}
              />
            </GlassPanel>
          </div>
        </div>
      </div>
    </div>
  )
}

/* ═══════════════════════════════════════════════════════════════
   ROOT APP
   ═══════════════════════════════════════════════════════════════ */

export default function App() {
  const [user, setUser] = useState(() => {
    try {
      const stored = localStorage.getItem('nextrade_user')
      return stored ? JSON.parse(stored) : null
    } catch {
      return null
    }
  })

  const handleLogin = useCallback((userData) => {
    setUser(userData)
    try {
      localStorage.setItem('nextrade_user', JSON.stringify(userData))
    } catch {}
  }, [])

  const handleLogout = useCallback(() => {
    setUser(null)
    try {
      localStorage.removeItem('nextrade_user')
    } catch {}
  }, [])

  if (!user) {
    return <LoginScreen onLogin={handleLogin} />
  }

  return <Dashboard user={user} onLogout={handleLogout} />
}
