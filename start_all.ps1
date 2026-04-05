# ============================================================
#  Rent-Sure — Full Stack Startup Script
#  Starts ML Service, Backend, and Frontend in new windows
# ============================================================

$ROOT = Split-Path -Parent $MyInvocation.MyCommand.Path
$ML   = Join-Path $ROOT "ml-service"
$BE   = Join-Path $ROOT "backend"
$FE   = Join-Path $ROOT "frontend"

Write-Host ""
Write-Host "================================================" -ForegroundColor Cyan
Write-Host "   Rent-Sure Full Stack Launcher" -ForegroundColor Cyan
Write-Host "================================================" -ForegroundColor Cyan
Write-Host ""

# ── Step 1: Train models if not already trained ───────────────
$riskModel  = Join-Path $ML "model\model.pkl"
$claimModel = Join-Path $ML "model\claim_classifier.pkl"

if (-Not (Test-Path $riskModel)) {
    Write-Host "[1/3] Training Risk Model (first-time setup)..." -ForegroundColor Yellow
    & "$ML\venv\Scripts\python.exe" "$ML\train.py"
    Write-Host "      ✅ Risk model trained" -ForegroundColor Green
} else {
    Write-Host "[1/3] Risk model already exists — skipping training" -ForegroundColor Green
}

if (-Not (Test-Path $claimModel)) {
    Write-Host "[2/3] Training Claim Classifier (first-time setup)..." -ForegroundColor Yellow
    & "$ML\venv\Scripts\python.exe" "$ML\train_claim_model.py"
    Write-Host "      ✅ Claim classifier trained" -ForegroundColor Green
} else {
    Write-Host "[2/3] Claim classifier already exists — skipping training" -ForegroundColor Green
}

Write-Host ""

# ── Step 2: Start ML Service in a new window ─────────────────
Write-Host "[3/3] Starting all services..." -ForegroundColor Cyan
Write-Host ""

Start-Process powershell -ArgumentList @(
    "-NoExit",
    "-Command",
    "cd '$ML'; Write-Host '=== ML SERVICE (Port 8000) ===' -ForegroundColor Magenta; Write-Host ''; & '$ML\venv\Scripts\python.exe' -m uvicorn main:app --port 8000 --reload"
) -WindowStyle Normal

Start-Sleep -Milliseconds 1500

# ── Step 3: Start Backend in a new window ────────────────────
Start-Process powershell -ArgumentList @(
    "-NoExit",
    "-Command",
    "cd '$BE'; Write-Host '=== BACKEND (Port 5000) ===' -ForegroundColor Blue; Write-Host ''; node index.js"
) -WindowStyle Normal

Start-Sleep -Milliseconds 1000

# ── Step 4: Start Frontend in a new window ───────────────────
Start-Process powershell -ArgumentList @(
    "-NoExit",
    "-Command",
    "cd '$FE'; Write-Host '=== FRONTEND (Port 5173) ===' -ForegroundColor Green; Write-Host ''; npm run dev"
) -WindowStyle Normal

# ── Summary ──────────────────────────────────────────────────
Write-Host ""
Write-Host "================================================" -ForegroundColor Cyan
Write-Host "  All services launched in separate windows!" -ForegroundColor Green
Write-Host "================================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "  Frontend   →  http://localhost:5173" -ForegroundColor White
Write-Host "  Backend    →  http://localhost:5000" -ForegroundColor White
Write-Host "  ML Service →  http://localhost:8000" -ForegroundColor White
Write-Host "  Health     →  http://localhost:5000/api/health" -ForegroundColor DarkGray
Write-Host "  ML Health  →  http://localhost:8000/health" -ForegroundColor DarkGray
Write-Host ""
Write-Host "  Open your browser at: http://localhost:5173" -ForegroundColor Yellow
Write-Host ""
