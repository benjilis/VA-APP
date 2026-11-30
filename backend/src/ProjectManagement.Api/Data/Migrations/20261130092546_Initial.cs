using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ProjectManagement.Api.Data.Migrations
{
    /// <inheritdoc />
    public partial class Initial : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "competences",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    nom = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_competences", x => x.id);
                });

            migrationBuilder.CreateTable(
                name: "equipes",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    nom = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_equipes", x => x.id);
                });

            migrationBuilder.CreateTable(
                name: "lieux",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    nom = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_lieux", x => x.id);
                });

            migrationBuilder.CreateTable(
                name: "modeles_projet",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    nom = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    description = table.Column<string>(type: "character varying(2000)", maxLength: 2000, nullable: false),
                    duree_jours = table.Column<int>(type: "integer", nullable: false),
                    phases = table.Column<string>(type: "jsonb", nullable: false),
                    jalons = table.Column<string>(type: "jsonb", nullable: false),
                    taches = table.Column<string>(type: "jsonb", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_modeles_projet", x => x.id);
                });

            migrationBuilder.CreateTable(
                name: "parametres",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    jours_ouvres = table.Column<int[]>(type: "integer[]", nullable: false),
                    heures_par_jour_defaut = table.Column<decimal>(type: "numeric(10,2)", precision: 10, scale: 2, nullable: false),
                    taux_utilisation_cible = table.Column<int>(type: "integer", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_parametres", x => x.id);
                });

            migrationBuilder.CreateTable(
                name: "profils",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    nom = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_profils", x => x.id);
                });

            migrationBuilder.CreateTable(
                name: "jours_feries",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    lieu_id = table.Column<Guid>(type: "uuid", nullable: false),
                    date = table.Column<DateOnly>(type: "date", nullable: false),
                    libelle = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_jours_feries", x => x.id);
                    table.ForeignKey(
                        name: "fk_jours_feries_lieux_lieu_id",
                        column: x => x.lieu_id,
                        principalTable: "lieux",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "personnes",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    nom = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    email = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    profil_id = table.Column<Guid>(type: "uuid", nullable: false),
                    equipe_id = table.Column<Guid>(type: "uuid", nullable: true),
                    lieu_id = table.Column<Guid>(type: "uuid", nullable: true),
                    heures_par_jour = table.Column<decimal>(type: "numeric(10,2)", precision: 10, scale: 2, nullable: false),
                    taux_horaire = table.Column<decimal>(type: "numeric(10,2)", precision: 10, scale: 2, nullable: true),
                    type = table.Column<string>(type: "character varying(30)", maxLength: 30, nullable: false),
                    archive = table.Column<bool>(type: "boolean", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_personnes", x => x.id);
                    table.ForeignKey(
                        name: "fk_personnes_equipes_equipe_id",
                        column: x => x.equipe_id,
                        principalTable: "equipes",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "fk_personnes_lieux_lieu_id",
                        column: x => x.lieu_id,
                        principalTable: "lieux",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "fk_personnes_profils_profil_id",
                        column: x => x.profil_id,
                        principalTable: "profils",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "profil_competences",
                columns: table => new
                {
                    profil_id = table.Column<Guid>(type: "uuid", nullable: false),
                    competence_id = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_profil_competences", x => new { x.profil_id, x.competence_id });
                    table.ForeignKey(
                        name: "fk_profil_competences_competences_competence_id",
                        column: x => x.competence_id,
                        principalTable: "competences",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "fk_profil_competences_profils_profil_id",
                        column: x => x.profil_id,
                        principalTable: "profils",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "conges",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    personne_id = table.Column<Guid>(type: "uuid", nullable: false),
                    type = table.Column<string>(type: "character varying(30)", maxLength: 30, nullable: false),
                    date_debut = table.Column<DateOnly>(type: "date", nullable: false),
                    date_fin = table.Column<DateOnly>(type: "date", nullable: false),
                    heures_par_jour = table.Column<decimal>(type: "numeric(10,2)", precision: 10, scale: 2, nullable: true),
                    statut = table.Column<string>(type: "character varying(30)", maxLength: 30, nullable: false),
                    note = table.Column<string>(type: "character varying(2000)", maxLength: 2000, nullable: false),
                    motif_refus = table.Column<string>(type: "character varying(2000)", maxLength: 2000, nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_conges", x => x.id);
                    table.ForeignKey(
                        name: "fk_conges_personnes_personne_id",
                        column: x => x.personne_id,
                        principalTable: "personnes",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "personne_competences",
                columns: table => new
                {
                    personne_id = table.Column<Guid>(type: "uuid", nullable: false),
                    competence_id = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_personne_competences", x => new { x.personne_id, x.competence_id });
                    table.ForeignKey(
                        name: "fk_personne_competences_competences_competence_id",
                        column: x => x.competence_id,
                        principalTable: "competences",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "fk_personne_competences_personnes_personne_id",
                        column: x => x.personne_id,
                        principalTable: "personnes",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "projets",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    nom = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    client = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    couleur = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
                    chef_de_projet_id = table.Column<Guid>(type: "uuid", nullable: true),
                    statut = table.Column<string>(type: "character varying(30)", maxLength: 30, nullable: false),
                    date_debut = table.Column<DateOnly>(type: "date", nullable: false),
                    date_fin = table.Column<DateOnly>(type: "date", nullable: false),
                    type_budget = table.Column<string>(type: "character varying(30)", maxLength: 30, nullable: false),
                    budget = table.Column<decimal>(type: "numeric(10,2)", precision: 10, scale: 2, nullable: false),
                    facturable = table.Column<bool>(type: "boolean", nullable: false),
                    description = table.Column<string>(type: "character varying(2000)", maxLength: 2000, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_projets", x => x.id);
                    table.ForeignKey(
                        name: "fk_projets_personnes_chef_de_projet_id",
                        column: x => x.chef_de_projet_id,
                        principalTable: "personnes",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "baselines",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    projet_id = table.Column<Guid>(type: "uuid", nullable: false),
                    date_creation = table.Column<DateOnly>(type: "date", nullable: false),
                    projet = table.Column<string>(type: "jsonb", nullable: false),
                    phases = table.Column<string>(type: "jsonb", nullable: false),
                    taches = table.Column<string>(type: "jsonb", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_baselines", x => x.id);
                    table.ForeignKey(
                        name: "fk_baselines_projets_projet_id",
                        column: x => x.projet_id,
                        principalTable: "projets",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "jalons",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    projet_id = table.Column<Guid>(type: "uuid", nullable: false),
                    nom = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    date = table.Column<DateOnly>(type: "date", nullable: false),
                    statut = table.Column<string>(type: "character varying(30)", maxLength: 30, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_jalons", x => x.id);
                    table.ForeignKey(
                        name: "fk_jalons_projets_projet_id",
                        column: x => x.projet_id,
                        principalTable: "projets",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "phases",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    projet_id = table.Column<Guid>(type: "uuid", nullable: false),
                    nom = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    date_debut = table.Column<DateOnly>(type: "date", nullable: false),
                    date_fin = table.Column<DateOnly>(type: "date", nullable: false),
                    couleur = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
                    budget_heures = table.Column<decimal>(type: "numeric(10,2)", precision: 10, scale: 2, nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_phases", x => x.id);
                    table.ForeignKey(
                        name: "fk_phases_projets_projet_id",
                        column: x => x.projet_id,
                        principalTable: "projets",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "rapports_hebdo",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    projet_id = table.Column<Guid>(type: "uuid", nullable: false),
                    semaine = table.Column<DateOnly>(type: "date", nullable: false),
                    risques = table.Column<string>(type: "character varying(2000)", maxLength: 2000, nullable: false),
                    actions = table.Column<string>(type: "character varying(2000)", maxLength: 2000, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_rapports_hebdo", x => x.id);
                    table.ForeignKey(
                        name: "fk_rapports_hebdo_projets_projet_id",
                        column: x => x.projet_id,
                        principalTable: "projets",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "taches",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    projet_id = table.Column<Guid>(type: "uuid", nullable: false),
                    phase_id = table.Column<Guid>(type: "uuid", nullable: true),
                    nom = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    personne_id = table.Column<Guid>(type: "uuid", nullable: true),
                    date_debut = table.Column<DateOnly>(type: "date", nullable: false),
                    date_fin = table.Column<DateOnly>(type: "date", nullable: false),
                    heures_estimees = table.Column<decimal>(type: "numeric(10,2)", precision: 10, scale: 2, nullable: false),
                    statut = table.Column<string>(type: "character varying(30)", maxLength: 30, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_taches", x => x.id);
                    table.ForeignKey(
                        name: "fk_taches_personnes_personne_id",
                        column: x => x.personne_id,
                        principalTable: "personnes",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "fk_taches_phases_phase_id",
                        column: x => x.phase_id,
                        principalTable: "phases",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "fk_taches_projets_projet_id",
                        column: x => x.projet_id,
                        principalTable: "projets",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "affectations",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    personne_id = table.Column<Guid>(type: "uuid", nullable: false),
                    projet_id = table.Column<Guid>(type: "uuid", nullable: false),
                    phase_id = table.Column<Guid>(type: "uuid", nullable: true),
                    tache_id = table.Column<Guid>(type: "uuid", nullable: true),
                    libelle = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: true),
                    date_debut = table.Column<DateOnly>(type: "date", nullable: false),
                    date_fin = table.Column<DateOnly>(type: "date", nullable: false),
                    heures_par_jour = table.Column<decimal>(type: "numeric(10,2)", precision: 10, scale: 2, nullable: false),
                    statut = table.Column<string>(type: "character varying(30)", maxLength: 30, nullable: false),
                    note = table.Column<string>(type: "character varying(2000)", maxLength: 2000, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_affectations", x => x.id);
                    table.ForeignKey(
                        name: "fk_affectations_personnes_personne_id",
                        column: x => x.personne_id,
                        principalTable: "personnes",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "fk_affectations_phases_phase_id",
                        column: x => x.phase_id,
                        principalTable: "phases",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "fk_affectations_projets_projet_id",
                        column: x => x.projet_id,
                        principalTable: "projets",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "fk_affectations_taches_tache_id",
                        column: x => x.tache_id,
                        principalTable: "taches",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "tache_dependances",
                columns: table => new
                {
                    tache_id = table.Column<Guid>(type: "uuid", nullable: false),
                    predecesseur_id = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_tache_dependances", x => new { x.tache_id, x.predecesseur_id });
                    table.ForeignKey(
                        name: "fk_tache_dependances_taches_predecesseur_id",
                        column: x => x.predecesseur_id,
                        principalTable: "taches",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "fk_tache_dependances_taches_tache_id",
                        column: x => x.tache_id,
                        principalTable: "taches",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "saisies_temps",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    personne_id = table.Column<Guid>(type: "uuid", nullable: false),
                    projet_id = table.Column<Guid>(type: "uuid", nullable: false),
                    affectation_id = table.Column<Guid>(type: "uuid", nullable: true),
                    date = table.Column<DateOnly>(type: "date", nullable: false),
                    heures = table.Column<decimal>(type: "numeric(10,2)", precision: 10, scale: 2, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_saisies_temps", x => x.id);
                    table.ForeignKey(
                        name: "fk_saisies_temps_affectations_affectation_id",
                        column: x => x.affectation_id,
                        principalTable: "affectations",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "fk_saisies_temps_personnes_personne_id",
                        column: x => x.personne_id,
                        principalTable: "personnes",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "fk_saisies_temps_projets_projet_id",
                        column: x => x.projet_id,
                        principalTable: "projets",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "ix_affectations_personne_id",
                table: "affectations",
                column: "personne_id");

            migrationBuilder.CreateIndex(
                name: "ix_affectations_phase_id",
                table: "affectations",
                column: "phase_id");

            migrationBuilder.CreateIndex(
                name: "ix_affectations_projet_id",
                table: "affectations",
                column: "projet_id");

            migrationBuilder.CreateIndex(
                name: "ix_affectations_tache_id",
                table: "affectations",
                column: "tache_id");

            migrationBuilder.CreateIndex(
                name: "ix_baselines_projet_id",
                table: "baselines",
                column: "projet_id");

            migrationBuilder.CreateIndex(
                name: "ix_conges_personne_id",
                table: "conges",
                column: "personne_id");

            migrationBuilder.CreateIndex(
                name: "ix_jalons_projet_id",
                table: "jalons",
                column: "projet_id");

            migrationBuilder.CreateIndex(
                name: "ix_jours_feries_lieu_id_date",
                table: "jours_feries",
                columns: new[] { "lieu_id", "date" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "ix_modeles_projet_nom",
                table: "modeles_projet",
                column: "nom",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "ix_personne_competences_competence_id",
                table: "personne_competences",
                column: "competence_id");

            migrationBuilder.CreateIndex(
                name: "ix_personnes_equipe_id",
                table: "personnes",
                column: "equipe_id");

            migrationBuilder.CreateIndex(
                name: "ix_personnes_lieu_id",
                table: "personnes",
                column: "lieu_id");

            migrationBuilder.CreateIndex(
                name: "ix_personnes_profil_id",
                table: "personnes",
                column: "profil_id");

            migrationBuilder.CreateIndex(
                name: "ix_phases_projet_id",
                table: "phases",
                column: "projet_id");

            migrationBuilder.CreateIndex(
                name: "ix_profil_competences_competence_id",
                table: "profil_competences",
                column: "competence_id");

            migrationBuilder.CreateIndex(
                name: "ix_projets_chef_de_projet_id",
                table: "projets",
                column: "chef_de_projet_id");

            migrationBuilder.CreateIndex(
                name: "ix_rapports_hebdo_projet_id_semaine",
                table: "rapports_hebdo",
                columns: new[] { "projet_id", "semaine" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "ix_saisies_temps_affectation_id",
                table: "saisies_temps",
                column: "affectation_id");

            migrationBuilder.CreateIndex(
                name: "ix_saisies_temps_personne_id",
                table: "saisies_temps",
                column: "personne_id");

            migrationBuilder.CreateIndex(
                name: "ix_saisies_temps_projet_id",
                table: "saisies_temps",
                column: "projet_id");

            migrationBuilder.CreateIndex(
                name: "ix_tache_dependances_predecesseur_id",
                table: "tache_dependances",
                column: "predecesseur_id");

            migrationBuilder.CreateIndex(
                name: "ix_taches_personne_id",
                table: "taches",
                column: "personne_id");

            migrationBuilder.CreateIndex(
                name: "ix_taches_phase_id",
                table: "taches",
                column: "phase_id");

            migrationBuilder.CreateIndex(
                name: "ix_taches_projet_id",
                table: "taches",
                column: "projet_id");

            // Ajout manuel (EF Core ne modélise pas les index d'expression) : unicité insensible à la casse.
            // Les index disparaissent avec leurs tables dans Down.
            migrationBuilder.Sql("CREATE UNIQUE INDEX ux_personnes_email_lower ON personnes (lower(email));");
            migrationBuilder.Sql("CREATE UNIQUE INDEX ux_competences_nom_lower ON competences (lower(nom));");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "baselines");

            migrationBuilder.DropTable(
                name: "conges");

            migrationBuilder.DropTable(
                name: "jalons");

            migrationBuilder.DropTable(
                name: "jours_feries");

            migrationBuilder.DropTable(
                name: "modeles_projet");

            migrationBuilder.DropTable(
                name: "parametres");

            migrationBuilder.DropTable(
                name: "personne_competences");

            migrationBuilder.DropTable(
                name: "profil_competences");

            migrationBuilder.DropTable(
                name: "rapports_hebdo");

            migrationBuilder.DropTable(
                name: "saisies_temps");

            migrationBuilder.DropTable(
                name: "tache_dependances");

            migrationBuilder.DropTable(
                name: "competences");

            migrationBuilder.DropTable(
                name: "affectations");

            migrationBuilder.DropTable(
                name: "taches");

            migrationBuilder.DropTable(
                name: "phases");

            migrationBuilder.DropTable(
                name: "projets");

            migrationBuilder.DropTable(
                name: "personnes");

            migrationBuilder.DropTable(
                name: "equipes");

            migrationBuilder.DropTable(
                name: "lieux");

            migrationBuilder.DropTable(
                name: "profils");
        }
    }
}
