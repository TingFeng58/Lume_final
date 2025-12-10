# Manual Migration Application Script
# IMPORTANT: Stop the API server first (Ctrl+C in the terminal where it's running)

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "Applying AddAdminFeatures Migration" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

# Check if API is running
$apiProcess = Get-Process | Where-Object {$_.ProcessName -eq "API"} | Select-Object -First 1
if ($apiProcess) {
    Write-Host "ERROR: API server is still running (PID: $($apiProcess.Id))" -ForegroundColor Red
    Write-Host "Please stop the API server first:" -ForegroundColor Yellow
    Write-Host "  1. Go to the terminal where API is running" -ForegroundColor Yellow
    Write-Host "  2. Press Ctrl+C to stop it" -ForegroundColor Yellow
    Write-Host "  3. Then run this script again" -ForegroundColor Yellow
    Write-Host ""
    Write-Host "Or manually stop it with: Stop-Process -Id $($apiProcess.Id) -Force" -ForegroundColor Yellow
    exit 1
}

Write-Host "API server is stopped. Proceeding with migration..." -ForegroundColor Green
Write-Host ""

# Apply migration using Entity Framework
Write-Host "Applying migration using Entity Framework..." -ForegroundColor Yellow
dotnet ef database update

if ($LASTEXITCODE -eq 0) {
    Write-Host ""
    Write-Host "========================================" -ForegroundColor Green
    Write-Host "Migration applied successfully!" -ForegroundColor Green
    Write-Host "========================================" -ForegroundColor Green
    Write-Host ""
    Write-Host "You can now restart the API server with: dotnet run" -ForegroundColor Cyan
} else {
    Write-Host ""
    Write-Host "Migration failed. Check the error messages above." -ForegroundColor Red
    Write-Host ""
    Write-Host "Alternative: Apply SQL directly using sqlite3:" -ForegroundColor Yellow
    Write-Host "  sqlite3 datingapp.db < apply-migration-direct.sql" -ForegroundColor Yellow
}


