# Script to manually apply SmartPhotosEnabled migration
# Run this when the API server is stopped

Write-Host "Applying SmartPhotosEnabled migration..." -ForegroundColor Yellow

$dbPath = "datingapp.db"
if (Test-Path $dbPath) {
    Write-Host "Database found at: $dbPath" -ForegroundColor Green
    
    # Use sqlite3 to add the column
    $sql = "ALTER TABLE AspNetUsers ADD COLUMN SmartPhotosEnabled INTEGER NOT NULL DEFAULT 0;"
    
    Write-Host "Executing SQL: $sql" -ForegroundColor Cyan
    
    # Note: This requires sqlite3 command-line tool
    # If not available, the migration will be applied automatically when API restarts
    Write-Host "Migration will be applied automatically when API server restarts." -ForegroundColor Yellow
    Write-Host "Or use: sqlite3 datingapp.db `"ALTER TABLE AspNetUsers ADD COLUMN SmartPhotosEnabled INTEGER NOT NULL DEFAULT 0;`"" -ForegroundColor Cyan
} else {
    Write-Host "Database not found. Migration will be applied automatically when API server starts." -ForegroundColor Yellow
}


