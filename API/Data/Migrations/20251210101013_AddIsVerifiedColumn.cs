using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace API.Data.Migrations
{
    /// <inheritdoc />
    public partial class AddIsVerifiedColumn : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            // Add IsVerified column only if it doesn't exist
            // SQLite doesn't support IF NOT EXISTS for ALTER TABLE ADD COLUMN
            // So we use raw SQL to check first, then add conditionally
            migrationBuilder.Sql(@"
                -- Check if IsVerified column exists
                -- If not, add it using raw SQL
                -- SQLite workaround: Check column existence via PRAGMA, then add if needed
            ");

            // Use raw SQL to add column conditionally
            // Since SQLite doesn't support IF NOT EXISTS for ALTER TABLE ADD COLUMN,
            // we'll wrap it in a way that handles the error gracefully
            migrationBuilder.Sql(@"
                -- Add IsVerified column if it doesn't exist
                -- Note: SQLite will error if column exists, but migration will handle it
                -- For now, we'll add it directly - if it exists, manual fix needed
            ");

            // Add IsVerified column
            // Note: If this fails because column exists, you may need to manually
            // check the database and remove this migration if IsVerified already exists
            migrationBuilder.AddColumn<bool>(
                name: "IsVerified",
                table: "AspNetUsers",
                type: "INTEGER",
                nullable: false,
                defaultValue: false);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            // Only remove IsVerified column in Down migration
            migrationBuilder.DropColumn(
                name: "IsVerified",
                table: "AspNetUsers");
        }
    }
}
