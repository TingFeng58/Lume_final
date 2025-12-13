using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace API.Data.Migrations
{
    /// <inheritdoc />
    public partial class AddPhotoDateAdded : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            // SQLite doesn't support adding non-nullable columns with defaults directly
            // Add column as nullable first
            migrationBuilder.AddColumn<DateTime>(
                name: "DateAdded",
                table: "Photos",
                type: "TEXT",
                nullable: true);

            // Set default value for existing records (use current UTC time)
            migrationBuilder.Sql("UPDATE Photos SET DateAdded = datetime('now') WHERE DateAdded IS NULL");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "DateAdded",
                table: "Photos");
        }
    }
}

