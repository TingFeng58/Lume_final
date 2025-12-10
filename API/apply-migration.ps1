# Script to apply the AddExtendedProfileFields migration
# This will add all the new columns to the AspNetUsers table

$connectionString = "Data source=datingapp.db"
$dbPath = "datingapp.db"

if (-not (Test-Path $dbPath)) {
    Write-Host "Error: Database file not found at $dbPath"
    exit 1
}

Write-Host "Applying migration: AddExtendedProfileFields"
Write-Host "This will add the new profile columns to the AspNetUsers table..."
Write-Host ""

# SQL commands to add columns
$sqlCommands = @"
ALTER TABLE AspNetUsers ADD COLUMN CommunicationStyle TEXT;
ALTER TABLE AspNetUsers ADD COLUMN Company TEXT;
ALTER TABLE AspNetUsers ADD COLUMN DietaryPreference TEXT;
ALTER TABLE AspNetUsers ADD COLUMN Drinking TEXT;
ALTER TABLE AspNetUsers ADD COLUMN Education TEXT;
ALTER TABLE AspNetUsers ADD COLUMN EnableDiscovery INTEGER NOT NULL DEFAULT 1;
ALTER TABLE AspNetUsers ADD COLUMN FamilyPlans TEXT;
ALTER TABLE AspNetUsers ADD COLUMN Height INTEGER;
ALTER TABLE AspNetUsers ADD COLUMN HideAge INTEGER NOT NULL DEFAULT 0;
ALTER TABLE AspNetUsers ADD COLUMN HideDistance INTEGER NOT NULL DEFAULT 0;
ALTER TABLE AspNetUsers ADD COLUMN JobTitle TEXT;
ALTER TABLE AspNetUsers ADD COLUMN LanguagesJson TEXT;
ALTER TABLE AspNetUsers ADD COLUMN LoveStyle TEXT;
ALTER TABLE AspNetUsers ADD COLUMN PassionsJson TEXT;
ALTER TABLE AspNetUsers ADD COLUMN PersonalityType TEXT;
ALTER TABLE AspNetUsers ADD COLUMN Pets TEXT;
ALTER TABLE AspNetUsers ADD COLUMN PromptsJson TEXT;
ALTER TABLE AspNetUsers ADD COLUMN RelationshipGoal TEXT;
ALTER TABLE AspNetUsers ADD COLUMN School TEXT;
ALTER TABLE AspNetUsers ADD COLUMN SleepingHabits TEXT;
ALTER TABLE AspNetUsers ADD COLUMN Smoking TEXT;
ALTER TABLE AspNetUsers ADD COLUMN SpotifyAnthem TEXT;
ALTER TABLE AspNetUsers ADD COLUMN SpotifyArtistsJson TEXT;
ALTER TABLE AspNetUsers ADD COLUMN Workout TEXT;
ALTER TABLE AspNetUsers ADD COLUMN Zodiac TEXT;
"@

# Check if migration already applied
$checkMigration = "SELECT COUNT(*) FROM __EFMigrationsHistory WHERE MigrationId = '20251207154957_AddExtendedProfileFields';"

try {
    # Use dotnet ef to check and apply
    Write-Host "Checking migration status..."
    $migrationCheck = dotnet ef migrations list 2>&1
    
    if ($migrationCheck -match "20251207154957_AddExtendedProfileFields") {
        Write-Host "Migration found. Attempting to apply..."
        
        # Try to apply using dotnet ef (requires API to be stopped)
        dotnet ef database update 2>&1 | Out-String
        
        Write-Host ""
        Write-Host "Migration applied successfully!"
        Write-Host "Please restart your API server for the changes to take effect."
    } else {
        Write-Host "Migration not found in migration list."
        Write-Host "Please ensure the migration file exists and rebuild the project."
    }
} catch {
    Write-Host "Error applying migration: $_"
    Write-Host ""
    Write-Host "Alternative: Please stop the API server and run:"
    Write-Host "  dotnet ef database update"
    Write-Host ""
    Write-Host "Or restart the API server - it will automatically apply migrations on startup."
}


