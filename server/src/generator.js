// Deterministic PRNG (mulberry32)
function mulberry32(a) {
  return function () {
    var t = (a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function seedFromString(s) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function createPriceGenerator(tickers, options = {}) {
  const baseSeed = options.seed ? seedFromString(String(options.seed)) : 123456789;
  const rngs = {};
  const state = {}; // per-ticker state
  const history = {}; // ticker -> array of candle objects

  // Initialise each ticker
  tickers.forEach((t) => {
    const s = seedFromString(t) ^ baseSeed;
    rngs[t] = mulberry32(s);

    const rng = rngs[t];
    const initPrice = +(Math.floor(rng() * (1500 - 50) + 50) + Math.round(rng() * 100) / 100).toFixed(2);

    state[t] = {
      price: initPrice,
      open: initPrice,
      high: initPrice,
      low: initPrice,
      previousClose: initPrice,
      change: 0,
      changePercent: 0,
      volume: 0,
    };

    history[t] = [];
  });

  // Pre-generate 200 historical candle ticks for all stocks
  // Each candle represents a 1-second tick going backwards from now
  const now = Math.floor(Date.now() / 1000);
  const HISTORY_COUNT = 200;

  for (let i = 0; i < HISTORY_COUNT; i++) {
    const time = now - (HISTORY_COUNT - i);

    tickers.forEach((t) => {
      const rng = rngs[t];
      const st = state[t];
      const prevPrice = st.price;

      // simulate a candle: generate open/high/low/close within the tick
      const delta = (rng() * 2 - 1) * (0.005 * prevPrice);
      const closePrice = +(Math.max(0.01, prevPrice + delta)).toFixed(2);

      // derive intra-candle OHLC
      const spread = Math.abs(delta) + rng() * 0.002 * prevPrice;
      const candleHigh = +(Math.max(prevPrice, closePrice) + rng() * spread).toFixed(2);
      const candleLow = +(Math.min(prevPrice, closePrice) - rng() * spread).toFixed(2);
      const candleOpen = +(prevPrice + (rng() - 0.5) * spread * 0.5).toFixed(2);
      const candleVolume = Math.floor(rng() * 5000) + 100;

      history[t].push({
        time,
        open: candleOpen,
        high: candleHigh,
        low: Math.max(0.01, candleLow),
        close: closePrice,
        volume: candleVolume,
      });

      // advance the state to match historical generation
      st.price = closePrice;
      st.high = Math.max(st.high, candleHigh);
      st.low = Math.min(st.low, Math.max(0.01, candleLow));
      st.volume += candleVolume;
    });
  }

  // After history pre-generation, set session open and previousClose properly
  tickers.forEach((t) => {
    const st = state[t];
    st.open = history[t][0].open;
    st.previousClose = history[t][0].open; // treat pre-session price as previousClose
    st.change = +(st.price - st.previousClose).toFixed(2);
    st.changePercent = st.previousClose !== 0
      ? +((st.change / st.previousClose) * 100).toFixed(2)
      : 0;
  });

  function step() {
    const ts = Date.now();
    const time = Math.floor(ts / 1000);
    const trades = [];
    const prices = {};

    tickers.forEach((t) => {
      const rng = rngs[t];
      const st = state[t];

      // small price change up to ±0.5%
      const delta = (rng() * 2 - 1) * (0.005 * st.price);
      st.price = +(Math.max(0.01, st.price + delta)).toFixed(2);

      // update session high / low
      if (st.price > st.high) st.high = st.price;
      if (st.price < st.low) st.low = st.price;

      // update change from previousClose
      st.change = +(st.price - st.previousClose).toFixed(2);
      st.changePercent = st.previousClose !== 0
        ? +((st.change / st.previousClose) * 100).toFixed(2)
        : 0;

      // generate 0-3 trades per tick
      const nTrades = Math.floor(rng() * 4); // 0..3
      let tickVolume = 0;
      for (let i = 0; i < nTrades; i++) {
        const side = rng() < 0.5 ? 'buy' : 'sell';
        const volume = Math.floor(rng() * 1000) + 1;
        const priceNoise = (rng() - 0.5) * 0.01 * st.price;
        const tradePrice = +(Math.max(0.01, st.price + priceNoise)).toFixed(2);
        tickVolume += volume;
        trades.push({ ticker: t, side, volume, price: tradePrice, ts });
      }

      // accumulate session volume
      st.volume += tickVolume;

      // build price payload
      prices[t] = {
        price: st.price,
        open: st.open,
        high: st.high,
        low: st.low,
        previousClose: st.previousClose,
        change: st.change,
        changePercent: st.changePercent,
        volume: st.volume,
      };

      // push a candle tick to history
      // derive a small OHLC around the current price for the candle
      const spread = Math.abs(delta) + rng() * 0.002 * st.price;
      const candleHigh = +(Math.max(st.price, st.price + rng() * spread * 0.5)).toFixed(2);
      const candleLow = +(Math.max(0.01, Math.min(st.price, st.price - rng() * spread * 0.5))).toFixed(2);
      const candleOpen = +(st.price - delta * 0.5 + (rng() - 0.5) * spread * 0.3).toFixed(2);

      history[t].push({
        time,
        open: Math.max(0.01, candleOpen),
        high: candleHigh,
        low: candleLow,
        close: st.price,
        volume: tickVolume || Math.floor(rng() * 500) + 50,
      });

      // cap history at 2000 entries to avoid unbounded growth
      if (history[t].length > 2000) {
        history[t] = history[t].slice(-2000);
      }
    });

    return { ts, prices, trades };
  }

  function getHistory(ticker, count) {
    const arr = history[ticker];
    if (!arr) return [];
    if (count >= arr.length) return arr.slice();
    return arr.slice(-count);
  }

  function getPrices() {
    const out = {};
    tickers.forEach((t) => {
      out[t] = { ...state[t] };
    });
    return out;
  }

  return { step, getPrices, getHistory };
}

module.exports = { createPriceGenerator };
