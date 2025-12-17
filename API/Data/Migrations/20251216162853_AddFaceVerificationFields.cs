using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace API.Data.Migrations
{
    /// <inheritdoc />
    public partial class AddFaceVerificationFields : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<float>(
                name: "FaceSimilarityScore",
                table: "Photos",
                type: "REAL",
                nullable: true);

            migrationBuilder.AddColumn<bool>(
                name: "HasFaceDetected",
                table: "Photos",
                type: "INTEGER",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<string>(
                name: "VerificationStatus",
                table: "Photos",
                type: "TEXT",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "FaceEmbedding",
                table: "AspNetUsers",
                type: "TEXT",
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "FaceVerifiedAt",
                table: "AspNetUsers",
                type: "TEXT",
                nullable: true);

            migrationBuilder.AddColumn<bool>(
                name: "IsFaceVerified",
                table: "AspNetUsers",
                type: "INTEGER",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<string>(
                name: "ReferenceFacePublicId",
                table: "AspNetUsers",
                type: "TEXT",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "ReferenceFaceUrl",
                table: "AspNetUsers",
                type: "TEXT",
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "FaceSimilarityScore",
                table: "Photos");

            migrationBuilder.DropColumn(
                name: "HasFaceDetected",
                table: "Photos");

            migrationBuilder.DropColumn(
                name: "VerificationStatus",
                table: "Photos");

            migrationBuilder.DropColumn(
                name: "FaceEmbedding",
                table: "AspNetUsers");

            migrationBuilder.DropColumn(
                name: "FaceVerifiedAt",
                table: "AspNetUsers");

            migrationBuilder.DropColumn(
                name: "IsFaceVerified",
                table: "AspNetUsers");

            migrationBuilder.DropColumn(
                name: "ReferenceFacePublicId",
                table: "AspNetUsers");

            migrationBuilder.DropColumn(
                name: "ReferenceFaceUrl",
                table: "AspNetUsers");
        }
    }
}
