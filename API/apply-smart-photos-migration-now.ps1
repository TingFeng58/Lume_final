# Script to manually apply SmartPhotosEnabled migration
# IMPORTANT: Stop the API server before running this script!

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "Applying SmartPhotosEnabled Migration" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

$dbPath = "datingapp.db"

if (-not (Test-Path $dbPath)) {
    Write-Host "ERROR: Database file not found at: $dbPath" -ForegroundColor Red
    Write-Host "Current directory: $(Get-Location)" -ForegroundColor Yellow
    exit 1
}

Write-Host "Database found at: $dbPath" -ForegroundColor Green

# Check if column already exists
Write-Host "Checking if column already exists..." -ForegroundColor Yellow

# Use System.Data.SQLite via .NET to check and add column
$sqlCheck = "SELECT COUNT(*) FROM pragma_table_info('AspNetUsers') WHERE name='SmartPhotosEnabled';"
$sqlAdd = "ALTER TABLE AspNetUsers ADD COLUMN SmartPhotosEnabled INTEGER NOT NULL DEFAULT 0;"

try {
    # Load System.Data.SQLite assembly
    Add-Type -Path "System.Data.SQLite.dll" -ErrorAction SilentlyContinue
    
    $connectionString = "Data Source=$dbPath;Version=3;"
    $connection = New-Object System.Data.SQLite.SQLiteConnection($connectionString)
    $connection.Open()
    
    # Check if column exists
    $checkCmd = $connection.CreateCommand()
    $checkCmd.CommandText = $sqlCheck
    $exists = $checkCmd.ExecuteScalar()
    
    if ($exists -eq 0) {
        Write-Host "Column does not exist. Adding column..." -ForegroundColor Yellow
        
        # Add the column
        $addCmd = $connection.CreateCommand()
        $addCmd.CommandText = $sqlAdd
        $addCmd.ExecuteNonQuery()
        
        Write-Host "✓ Column 'SmartPhotosEnabled' added successfully!" -ForegroundColor Green
        
        # Verify
        $verifyCmd = $connection.CreateCommand()
        $verifyCmd.CommandText = $sqlCheck
        $verified = $verifyCmd.ExecuteScalar()
        
        if ($verified -eq 1) {
            Write-Host "✓ Verification successful! Column exists." -ForegroundColor Green
        } else {
            Write-Host "⚠ Warning: Column may not have been added correctly." -ForegroundColor Yellow
        }
    } else {
        Write-Host "✓ Column 'SmartPhotosEnabled' already exists. No changes needed." -ForegroundColor Green
    }
    
    $connection.Close()
    Write-Host ""
    Write-Host "Migration completed! You can now restart your API server." -ForegroundColor Cyan
    
} catch {
    Write-Host ""
    Write-Host "ERROR: Could not apply migration using System.Data.SQLite" -ForegroundColor Red
    Write-Host "Error: $($_.Exception.Message)" -ForegroundColor Red
    Write-Host ""
    Write-Host "Alternative method: Use sqlite3 command-line tool:" -ForegroundColor Yellow
    Write-Host "  sqlite3 datingapp.db `"ALTER TABLE AspNetUsers ADD COLUMN SmartPhotosEnabled INTEGER NOT NULL DEFAULT 0;`"" -ForegroundColor Cyan
    Write-Host ""
    Write-Host "Or restart the API server - migrations will apply automatically on startup." -ForegroundColor Yellow
    exit 1
}


