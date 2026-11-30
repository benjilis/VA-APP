using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ProjectManagement.Api.Data.Migrations
{
    /// <inheritdoc />
    public partial class Comptes : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "comptes",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    identifiant = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: false),
                    hash_mot_de_passe = table.Column<string>(type: "text", nullable: false),
                    role = table.Column<string>(type: "character varying(30)", maxLength: 30, nullable: false),
                    personne_id = table.Column<Guid>(type: "uuid", nullable: true),
                    actif = table.Column<bool>(type: "boolean", nullable: false),
                    doit_changer_mot_de_passe = table.Column<bool>(type: "boolean", nullable: false),
                    cree_le = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_comptes", x => x.id);
                    table.ForeignKey(
                        name: "fk_comptes_personnes_personne_id",
                        column: x => x.personne_id,
                        principalTable: "personnes",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "ix_comptes_personne_id",
                table: "comptes",
                column: "personne_id");

            // Unicité insensible à la casse de l'identifiant (même technique que lower(email) de la migration Initial).
            migrationBuilder.Sql("CREATE UNIQUE INDEX ux_comptes_identifiant_lower ON comptes (lower(identifiant));");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "comptes");
        }
    }
}
