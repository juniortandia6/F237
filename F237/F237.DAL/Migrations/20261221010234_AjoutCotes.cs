using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace F237.DAL.Migrations
{
    /// <inheritdoc />
    public partial class AjoutCotes : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<decimal>(
                name: "CoteDomicile",
                table: "Matchs",
                type: "decimal(6,2)",
                precision: 6,
                scale: 2,
                nullable: true);

            migrationBuilder.AddColumn<decimal>(
                name: "CoteExterieur",
                table: "Matchs",
                type: "decimal(6,2)",
                precision: 6,
                scale: 2,
                nullable: true);

            migrationBuilder.AddColumn<decimal>(
                name: "CoteNul",
                table: "Matchs",
                type: "decimal(6,2)",
                precision: 6,
                scale: 2,
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "CotesMajLe",
                table: "Matchs",
                type: "datetime2",
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "CoteDomicile",
                table: "Matchs");

            migrationBuilder.DropColumn(
                name: "CoteExterieur",
                table: "Matchs");

            migrationBuilder.DropColumn(
                name: "CoteNul",
                table: "Matchs");

            migrationBuilder.DropColumn(
                name: "CotesMajLe",
                table: "Matchs");
        }
    }
}
