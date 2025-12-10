# Simple script to apply SmartPhotosEnabled migration
# Run this AFTER stopping the API server

$dbPath = "datingapp.db"

if (-not (Test-Path $dbPath)) {
    Write-Host "ERROR: Database not found at $dbPath" -ForegroundColor Red
    exit 1
}

Write-Host "Applying migration to add SmartPhotosEnabled column..." -ForegroundColor Yellow

# Try using sqlite3 command if available
$sqlite3Path = (Get-Command sqlite3 -ErrorAction SilentlyContinue).Source

if ($sqlite3Path) {
    Write-Host "Using sqlite3 command-line tool..." -ForegroundColor Cyan
    $sql = "ALTER TABLE AspNetUsers ADD COLUMN SmartPhotosEnabled INTEGER NOT NULL DEFAULT 0;"
    
    # Check if column exists first
    $checkSql = "SELECT COUNT(*) FROM pragma_table_info('AspNetUsers') WHERE name='SmartPhotosEnabled';"
    $exists = & sqlite3 $dbPath $checkSql
    
    if ($exists -eq "0") {
        & sqlite3 $dbPath $sql
        Write-Host "✓ Migration applied successfully!" -ForegroundColor Green
    } else {
        Write-Host "✓ Column already exists. No changes needed." -ForegroundColor Green
    }
} else {
    Write-Host "sqlite3 command not found. Using .NET SQLite..." -ForegroundColor Yellow
    
    # Use .NET to apply migration
    $assemblyPath = Join-Path $PSScriptRoot "bin\Debug\net8.0\System.Data.SQLite.dll"
    
    if (Test-Path $assemblyPath) {
        Add-Type -Path $assemblyPath
        $conn = New-Object System.Data.SQLite.SQLiteConnection("Data Source=$dbPath;Version=3;")
        $conn.Open()
        
        $cmd = $conn.CreateCommand()
        $cmd.CommandText = "ALTER TABLE AspNetUsers ADD COLUMN SmartPhotosEnabled INTEGER NOT NULL DEFAULT 0;"
        try {
            $cmd.ExecuteNonQuery()
            Write-Host "✓ Migration applied successfully!" -ForegroundColor Green
        } catch {
            if ($_.Exception.Message -like "*duplicate column*" -or $_.Exception.Message -like "*already exists*") {
                Write-Host "✓ Column already exists. No changes needed." -ForegroundColor Green
            } else {
                Write-Host "ERROR: $($_.Exception.Message)" -ForegroundColor Red
            }
        }
        $conn.Close()
    } else {
        Write-Host "ERROR: Cannot apply migration automatically." -ForegroundColor Red
        Write-Host "Please stop the API server and restart it - migrations will apply automatically." -ForegroundColor Yellow
        Write-Host ""
        Write-Host "Or manually run:" -ForegroundColor Yellow
        Write-Host "  sqlite3 datingapp.db `"ALTER TABLE AspNetUsers ADD COLUMN SmartPhotosEnabled INTEGER NOT NULL DEFAULT 0;`"" -ForegroundColor Cyan
    }
}

Write-Host ""
Write-Host "Done! You can now restart your API server." -ForegroundColor Cyan


