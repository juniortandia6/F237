using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace F237.DAL.Migrations
{
    /// <inheritdoc />
    public partial class TempsAdditionnel : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "MinuteAdditionnelle",
                table: "EvenementsMatch",
                type: "int",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "MinuteAdditionnelle",
                table: "ButsMatch",
                type: "int",
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "MinuteAdditionnelle",
                table: "EvenementsMatch");

            migrationBuilder.DropColumn(
                name: "MinuteAdditionnelle",
                table: "ButsMatch");
        }
    }
}
