from flask import Flask, request, jsonify
from flask_cors import CORS
import numpy as np
import pandas as pd
import hashlib
import time

app = Flask(__name__)
CORS(app)

# try optional imports
try:
    from sklearn.linear_model import LinearRegression
except Exception:
    LinearRegression = None

try:
    from statsmodels.tsa.arima.model import ARIMA
except Exception:
    ARIMA = None

try:
    import tensorflow as tf
    from tensorflow.keras.models import Sequential
    from tensorflow.keras.layers import LSTM, Dense
    from sklearn.preprocessing import MinMaxScaler
except Exception:
    tf = None


# Generate reproducible synthetic history per ticker
def generate_history(ticker, length=200):
    seed = int(hashlib.sha1(ticker.encode()).hexdigest()[:8], 16)
    rng = np.random.default_rng(seed)
    base = 100 + (seed % 500)
    # random walk
    steps = rng.normal(loc=0.0, scale=1.0, size=length)
    prices = np.maximum(0.1, base + np.cumsum(steps))
    dates = pd.date_range(end=pd.Timestamp.now(), periods=length, freq='1min')
    return pd.Series(prices, index=dates)


def forecast_lr(series, horizon=5, lags=10):
    if LinearRegression is None:
        raise RuntimeError('scikit-learn not available')
    # create lag features
    df = pd.DataFrame({'y': series.values})
    for i in range(1, lags + 1):
        df[f'lag_{i}'] = df['y'].shift(i)
    df = df.dropna()
    if df.empty:
        return [float(series.iloc[-1])] * horizon
    X = df[[f'lag_{i}' for i in range(1, lags + 1)]].values
    y = df['y'].values
    model = LinearRegression()
    model.fit(X, y)

    last_row = series.values[-lags:][::-1]
    preds = []
    current_feats = last_row.copy()
    for _ in range(horizon):
        pred = model.predict(current_feats.reshape(1, -1))[0]
        preds.append(float(np.round(pred, 2)))
        # shift features
        current_feats = np.roll(current_feats, 1)
        current_feats[0] = pred
    return preds


def forecast_arima(series, horizon=5):
    if ARIMA is None:
        raise RuntimeError('statsmodels not available')
    # simple ARIMA fit (small order) for quick forecasts
    try:
        model = ARIMA(series, order=(2, 1, 2))
        res = model.fit()
        preds = res.forecast(steps=horizon)
        return [float(np.round(x, 2)) for x in preds]
    except Exception:
        # fallback
        return forecast_lr(series, horizon=horizon, lags=10)


def forecast_lstm(series, horizon=5, lags=20, epochs=5):
    if tf is None:
        raise RuntimeError('tensorflow not available')
    scaler = MinMaxScaler(feature_range=(0, 1))
    vals = series.values.reshape(-1, 1)
    scaled = scaler.fit_transform(vals)

    X, y = [], []
    for i in range(lags, len(scaled)):
        X.append(scaled[i - lags:i, 0])
        y.append(scaled[i, 0])
    X = np.array(X)
    y = np.array(y)
    if X.size == 0:
        return [float(series.iloc[-1])] * horizon
    X = X.reshape((X.shape[0], X.shape[1], 1))

    model = Sequential()
    model.add(LSTM(32, input_shape=(lags, 1)))
    model.add(Dense(1))
    model.compile(optimizer='adam', loss='mse')
    model.fit(X, y, epochs=epochs, batch_size=16, verbose=0)

    last_window = scaled[-lags:, 0]
    preds = []
    current = last_window.copy()
    for _ in range(horizon):
        inp = current.reshape((1, lags, 1))
        p = model.predict(inp, verbose=0)[0, 0]
        preds.append(float(np.round(scaler.inverse_transform([[p]])[0, 0], 2)))
        current = np.roll(current, -1)
        current[-1] = p
    return preds


@app.route('/health')
def health():
    return jsonify({'status': 'ok'})


@app.route('/sentiment')
def sentiment():
    ticker = request.args.get('ticker')
    if not ticker:
        return jsonify({'error': 'ticker required'}), 400

    # Build a seed from the ticker + current minute so values shift every minute
    now = time.localtime()
    time_component = now.tm_year * 1000000 + now.tm_mon * 10000 + now.tm_mday * 100 + now.tm_hour * 60 + now.tm_min
    seed_str = f"{ticker.upper()}:{time_component}"
    seed = int(hashlib.sha256(seed_str.encode()).hexdigest()[:8], 16)
    rng = np.random.default_rng(seed)

    # Generate reproducible signals
    technical = float(np.round(rng.random(), 2))
    momentum = float(np.round(rng.random(), 2))
    volatility = float(np.round(rng.random(), 2))

    # Overall sentiment is a weighted blend
    sentiment_score = float(np.round(0.4 * technical + 0.4 * momentum + 0.2 * volatility, 2))

    if sentiment_score > 0.6:
        label = 'Bullish'
    elif sentiment_score < 0.4:
        label = 'Bearish'
    else:
        label = 'Neutral'

    return jsonify({
        'ticker': ticker.upper(),
        'sentiment': sentiment_score,
        'label': label,
        'signals': {
            'technical': technical,
            'momentum': momentum,
            'volatility': volatility,
        },
    })


@app.route('/forecast')
def forecast():
    ticker = request.args.get('ticker')
    horizon = int(request.args.get('horizon', 5))
    model = request.args.get('model', 'lr')
    if not ticker:
        return jsonify({'error': 'ticker required'}), 400
    hist = generate_history(ticker, length=300)
    try:
        if model == 'arima':
            preds = forecast_arima(hist, horizon=horizon)
        elif model == 'lstm':
            preds = forecast_lstm(hist, horizon=horizon, lags=20, epochs=5)
        else:
            preds = forecast_lr(hist, horizon=horizon, lags=20)
    except Exception as e:
        return jsonify({'error': 'model error', 'detail': str(e)}), 500

    # Return last 10 historical values alongside predictions
    history = [float(np.round(v, 2)) for v in hist.values[-10:]]

    return jsonify({
        'ticker': ticker,
        'horizon': horizon,
        'model': model,
        'predictions': preds,
        'history': history,
    })


if __name__ == '__main__':
    app.run(host='0.0.0.0', port=5000)
