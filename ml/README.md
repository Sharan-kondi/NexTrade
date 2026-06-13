# ML Microservice

Lightweight Flask service that exposes a `/forecast?ticker=XXX&horizon=5` endpoint. It generates reproducible synthetic historical prices per ticker and supports multiple forecast backends:

- `lr` (linear regression on lag features)
- `arima` (statsmodels ARIMA)
- `lstm` (TensorFlow LSTM, optional)

Run locally:

```powershell
cd ml
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python app.py
```

Optional LSTM support:

```powershell
pip install tensorflow
```
