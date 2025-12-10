# Apply AddAdminFeatures migration directly to SQLite database
# This script can run even if the API server is running (but it's better to stop it)

$dbPath = "datingapp.db"

if (-not (Test-Path $dbPath)) {
    Write-Host "ERROR: Database file not found at $dbPath" -ForegroundColor Red
    exit 1
}

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "Applying AddAdminFeatures Migration" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

# Check if sqlite3 is available
$sqlite3Path = Get-Command sqlite3 -ErrorAction SilentlyContinue

if (-not $sqlite3Path) {
    Write-Host "ERROR: sqlite3 command not found." -ForegroundColor Red
    Write-Host ""
    Write-Host "Please install SQLite or use one of these options:" -ForegroundColor Yellow
    Write-Host "1. Stop the API server (Ctrl+C) and run: dotnet ef database update" -ForegroundColor Cyan
    Write-Host "2. Download sqlite3.exe and add it to your PATH" -ForegroundColor Cyan
    Write-Host "3. Use a SQLite browser tool to run the SQL from apply-migration-direct.sql" -ForegroundColor Cyan
    exit 1
}

Write-Host "Checking current database schema..." -ForegroundColor Yellow

# Check if columns already exist
$checkIsVerified = sqlite3 $dbPath "PRAGMA table_info(AspNetUsers);" | Select-String "IsVerified"
$checkStatus = sqlite3 $dbPath "PRAGMA table_info(AspNetUsers);" | Select-String "Status"
$checkReports = sqlite3 $dbPath ".tables" | Select-String "Reports"

if ($checkIsVerified -and $checkStatus -and $checkReports) {
    Write-Host "Migration appears to already be applied!" -ForegroundColor Green
    Write-Host "IsVerified column: EXISTS" -ForegroundColor Green
    Write-Host "Status column: EXISTS" -ForegroundColor Green
    Write-Host "Reports table: EXISTS" -ForegroundColor Green
    Write-Host ""
    Write-Host "If you're still getting errors, try restarting the API server." -ForegroundColor Yellow
    exit 0
}

Write-Host "Applying migration..." -ForegroundColor Yellow
Write-Host ""

# Apply migration SQL
$sql = @"
-- Add IsVerified column
ALTER TABLE AspNetUsers ADD COLUMN IsVerified INTEGER NOT NULL DEFAULT 0;

-- Add Status column
ALTER TABLE AspNetUsers ADD COLUMN Status INTEGER NOT NULL DEFAULT 0;

-- Create Reports table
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

-- Create indexes
CREATE INDEX IF NOT EXISTS IX_Reports_ReportedUserId ON Reports(ReportedUserId);
CREATE INDEX IF NOT EXISTS IX_Reports_ReporterId ON Reports(ReporterId);
CREATE INDEX IF NOT EXISTS IX_Reports_ResolvedById ON Reports(ResolvedById);

-- Update migration history
INSERT OR IGNORE INTO __EFMigrationsHistory (MigrationId, ProductVersion)
VALUES ('20251209000000_AddAdminFeatures', '8.0.0');
"@

try {
    # Write SQL to temp file
    $tempSqlFile = [System.IO.Path]::GetTempFileName()
    $sql | Out-File -FilePath $tempSqlFile -Encoding UTF8
    
    # Execute SQL
    $output = sqlite3 $dbPath ".read $tempSqlFile" 2>&1
    
    if ($LASTEXITCODE -eq 0 -or -not $output) {
        Write-Host "Migration applied successfully!" -ForegroundColor Green
        Write-Host ""
        Write-Host "Please restart the API server for the changes to take effect." -ForegroundColor Cyan
    } else {
        # Check if error is about column already existing
        if ($output -match "duplicate column|already exists") {
            Write-Host "Some columns/tables already exist. Migration partially applied." -ForegroundColor Yellow
            Write-Host "Please restart the API server." -ForegroundColor Cyan
        } else {
            Write-Host "Error applying migration:" -ForegroundColor Red
            Write-Host $output -ForegroundColor Red
            Write-Host ""
            Write-Host "Try stopping the API server and running: dotnet ef database update" -ForegroundColor Yellow
        }
    }
    
    # Clean up temp file
    Remove-Item $tempSqlFile -ErrorAction SilentlyContinue
} catch {
    Write-Host "Error: $_" -ForegroundColor Red
    Write-Host ""
    Write-Host "Alternative: Stop the API server and run: dotnet ef database update" -ForegroundColor Yellow
}


