-- SQL script to manually apply AddAdminFeatures migration
-- Run this using: sqlite3 datingapp.db < apply-migration-direct.sql
-- Or copy and paste these commands into sqlite3

-- Add IsVerified column if it doesn't exist
ALTER TABLE AspNetUsers ADD COLUMN IsVerified INTEGER NOT NULL DEFAULT 0;

-- Add Status column if it doesn't exist  
ALTER TABLE AspNetUsers ADD COLUMN Status INTEGER NOT NULL DEFAULT 0;

-- Create Reports table if it doesn't exist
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

-- Update migration history (if __EFMigrationsHistory table exists)
INSERT OR IGNORE INTO __EFMigrationsHistory (MigrationId, ProductVersion)
VALUES ('20251209000000_AddAdminFeatures', '8.0.0');


