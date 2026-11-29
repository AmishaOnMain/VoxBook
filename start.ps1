Write-Host "Starting VoxBook Backend and Frontend..." -ForegroundColor Yellow

$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$backendDir = Join-Path $root "backend"
$frontendDir = Join-Path $root "frontend"

$backendProc = Start-Process -FilePath (Join-Path $backendDir ".venv\Scripts\python.exe") `
    -ArgumentList "-m", "uvicorn", "app.main:app", "--reload", "--port", "8000" `
    -WorkingDirectory $backendDir -PassThru

$frontendProc = Start-Process -FilePath "npm.cmd" `
    -ArgumentList "run", "dev" `
    -WorkingDirectory $frontendDir -PassThru

Write-Host "Backend PID: $($backendProc.Id) | Frontend PID: $($frontendProc.Id)"
Write-Host "Open http://localhost:5173 in your browser. Press Ctrl+C to stop."

try {
    Wait-Process -Id $backendProc.Id, $frontendProc.Id
} finally {
    if (!$backendProc.HasExited) { Stop-Process -Id $backendProc.Id -Force -ErrorAction SilentlyContinue }
    if (!$frontendProc.HasExited) { Stop-Process -Id $frontendProc.Id -Force -ErrorAction SilentlyContinue }
}
