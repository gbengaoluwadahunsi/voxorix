# Start Voxorix full stack locally (FastAPI + Go Gateway + React Vite)
$root = Split-Path -Parent $MyInvocation.MyCommand.Path

Write-Host "Starting Voxorix FastAPI inference engine on :8000..." -ForegroundColor Cyan
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$root\services\inference-py'; uv run uvicorn main:app --host 127.0.0.1 --port 8000 --reload"

Write-Host "Starting Voxorix Go edge gateway on :8080..." -ForegroundColor Cyan
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$root\services\gateway-go'; go run ."

Write-Host "Starting Voxorix React frontend on :5173..." -ForegroundColor Green
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$root\frontend'; npm run dev"
