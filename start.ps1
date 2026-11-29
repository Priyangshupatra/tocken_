Write-Host "======================================================================" -ForegroundColor Cyan
Write-Host "   GOVERNMENT CITIZEN SERVICE CENTER - QUEUE MANAGEMENT SYSTEM" -ForegroundColor Yellow
Write-Host "======================================================================" -ForegroundColor Cyan
Write-Host ""

# Check Node.js
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    Write-Host "[ERROR] Node.js is not installed or not in PATH." -ForegroundColor Red
    Write-Host "Please install Node.js from https://nodejs.org/" -ForegroundColor Yellow
    exit 1
}

# Free port 3000 if occupied
$conn = Get-NetTCPConnection -LocalPort 3000 -ErrorAction SilentlyContinue
if ($conn) {
    Write-Host "Freeing port 3000 from previous processes..." -ForegroundColor Yellow
    $conn | ForEach-Object {
        try {
            Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue
        } catch {}
    }
    Start-Sleep -Milliseconds 800
}

Write-Host "Starting web server on http://localhost:3000..." -ForegroundColor Green
Start-Process "http://localhost:3000"
node server.js
