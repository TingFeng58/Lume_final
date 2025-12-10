# Fix Admin Migration Error

The error `SQLite Error 1: 'no such column: a.IsVerified'` indicates that the migration `AddAdminFeatures` hasn't been applied to the database.

## Solution

**Option 1: Restart the API Server (Recommended)**
1. Stop the currently running API server (press Ctrl+C in the terminal where it's running)
2. Restart it with `dotnet run`
3. The migration will be applied automatically on startup (see Program.cs line 47)

**Option 2: Apply Migration Manually**
If you can't restart the server, you can apply the migration manually:

1. Stop the API server first
2. Run: `dotnet ef database update`
3. Restart the API server

The migration `20251209000000_AddAdminFeatures` adds:
- `IsVerified` column (bool, default false) to AspNetUsers
- `Status` column (int, default 0) to AspNetUsers  
- `Reports` table with all necessary columns and foreign keys

After applying the migration, restart the API server and the error should be resolved.


