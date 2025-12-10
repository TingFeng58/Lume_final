# Script to manually apply AddAdminFeatures migration to SQLite database
# This should be run when the API server is stopped

$dbPath = "datingapp.db"

if (-not (Test-Path $dbPath)) {
    Write-Host "Database file not found at $dbPath" -ForegroundColor Red
    exit 1
}

Write-Host "Applying AddAdminFeatures migration to database..." -ForegroundColor Yellow

# Load System.Data.SQLite assembly
Add-Type -Path "C:\Program Files\dotnet\shared\Microsoft.NETCore.App\8.0.0\System.Data.SQLite.dll" -ErrorAction SilentlyContinue

# Use sqlite3 command if available, otherwise use .NET SQLite
$sqlite3Available = Get-Command sqlite3 -ErrorAction SilentlyContinue

if ($sqlite3Available) {
    Write-Host "Using sqlite3 command..." -ForegroundColor Green
    
    # Check if IsVerified column already exists
    $checkColumn = sqlite3 $dbPath "PRAGMA table_info(AspNetUsers);" | Select-String "IsVerified"
    
    if ($checkColumn) {
        Write-Host "IsVerified column already exists. Migration may have already been applied." -ForegroundColor Yellow
    } else {
        Write-Host "Adding IsVerified column..." -ForegroundColor Green
        sqlite3 $dbPath "ALTER TABLE AspNetUsers ADD COLUMN IsVerified INTEGER NOT NULL DEFAULT 0;"
        
        Write-Host "Adding Status column..." -ForegroundColor Green
        sqlite3 $dbPath "ALTER TABLE AspNetUsers ADD COLUMN Status INTEGER NOT NULL DEFAULT 0;"
        
        Write-Host "Creating Reports table..." -ForegroundColor Green
        sqlite3 $dbPath @"
CREATE TABLE IF NOT EXISTS Reports (
    Id INTEGER PRIMARY KEY AUTOINCREMENT,
    ReporterId INTEGER NOT NULL,
    ReportedUserId INTEGER NOT NULL,
    Reason TEXT,
    Description TEXT,
    Status INTEGER NOT NULL,
    Created TEXT NOT NULL,
    ResolvedAt TEXT,
    ResolvedById INTEGER,
    FOREIGN KEY (ReporterId) REFERENCES AspNetUsers(Id) ON DELETE RESTRICT,
    FOREIGN KEY (ReportedUserId) REFERENCES AspNetUsers(Id) ON DELETE RESTRICT,
    FOREIGN KEY (ResolvedById) REFERENCES AspNetUsers(Id) ON DELETE RESTRICT
);
"@
        
        Write-Host "Creating indexes..." -ForegroundColor Green
        sqlite3 $dbPath "CREATE INDEX IF NOT EXISTS IX_Reports_ReportedUserId ON Reports(ReportedUserId);"
        sqlite3 $dbPath "CREATE INDEX IF NOT EXISTS IX_Reports_ReporterId ON Reports(ReporterId);"
        sqlite3 $dbPath "CREATE INDEX IF NOT EXISTS IX_Reports_ResolvedById ON Reports(ResolvedById);"
        
        Write-Host "Migration applied successfully!" -ForegroundColor Green
    }
} else {
    Write-Host "sqlite3 command not found. Please install SQLite or use dotnet ef database update after stopping the API server." -ForegroundColor Red
    Write-Host ""
    Write-Host "To apply migration manually:" -ForegroundColor Yellow
    Write-Host "1. Stop the API server (Ctrl+C)" -ForegroundColor Yellow
    Write-Host "2. Run: dotnet ef database update" -ForegroundColor Yellow
    Write-Host "3. Restart the API server: dotnet run" -ForegroundColor Yellow
}


