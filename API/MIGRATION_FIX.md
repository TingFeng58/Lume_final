# Migration Fix Guide

## Issue
The `SmartPhotosEnabled` column exists in the database, but Entity Framework Core is using a cached model that doesn't include it.

## Solution
**Restart the API server** - Entity Framework will rebuild its queries and recognize the new column.

## Steps to Fix:

1. **Stop the API Server:**
   - Press `Ctrl + C` in the terminal where the API is running
   - Or close the terminal window

2. **Restart the API Server:**
   ```powershell
   cd C:\Dating-App\API
   dotnet run
   ```

3. **Verify:**
   - The migration will be applied automatically on startup
   - Entity Framework will rebuild its model with the new column
   - The errors should disappear

## Verification
The column `SmartPhotosEnabled` already exists in the database (verified). The issue is just that the running API server needs to restart to pick up the change.

## Alternative (if restart doesn't work)
If restarting doesn't work, you can manually verify the column exists:
```powershell
sqlite3 datingapp.db "PRAGMA table_info(AspNetUsers);" | Select-String "SmartPhotosEnabled"
```

You should see: `53|SmartPhotosEnabled|INTEGER|1|0|0`


