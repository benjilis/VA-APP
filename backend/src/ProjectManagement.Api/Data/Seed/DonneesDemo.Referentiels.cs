using System.Globalization;
using System.Text;
using ProjectManagement.Api.Domain;

namespace ProjectManagement.Api.Data.Seed;

public static partial class DonneesDemo
{
    private static readonly (string Profil, string[] Competences)[] ProfilsSeed =
    [
        ("Chef de projet", ["Gestion de projet", "Agile / Scrum", "Planification", "Suivi budgétaire", "Communication"]),
        ("Développeur front", ["Angular", "TypeScript", "HTML / CSS", "Accessibilité", "Tests front"]),
        ("Développeur back", [".NET / C#", "SQL", "API REST", "Entity Framework", "Tests back"]),
        ("Développeur full stack", ["Angular", "TypeScript", ".NET / C#", "SQL", "API REST"]),
    ];

    private static readonly string[] CompetencesSupplementaires = ["CI/CD", "Sécurité applicative", "UX / Design d'interface"];

    private sealed record DefPersonne(string Cle, string Nom, string Profil, string Equipe, string Lieu, decimal Heures, decimal Taux, TypePersonne Type, string[] Competences);

    // Alice Admin, Camille Lefèvre et Bob Membre correspondent aux comptes de connexion.
    private static readonly DefPersonne[] PersonnesSeed =
    [
        new("alice", "Alice Admin", "Chef de projet", "Produit", "France", 7, 72, TypePersonne.Salarie, ["Gestion de projet", "Planification", "Suivi budgétaire", "Communication"]),
        new("camille", "Camille Lefèvre", "Chef de projet", "Produit", "France", 7, 66, TypePersonne.Salarie, ["Gestion de projet", "Agile / Scrum", "Planification", "Communication"]),
        new("bob", "Bob Membre", "Développeur full stack", "Delivery", "France", 7, 58, TypePersonne.Salarie, ["Angular", "TypeScript", ".NET / C#", "SQL", "API REST"]),
        new("ines", "Inès Moreau", "Développeur front", "Delivery", "France", 7, 54, TypePersonne.Salarie, ["Angular", "TypeScript", "HTML / CSS", "Accessibilité"]),
        new("hugo", "Hugo Marchand", "Développeur front", "Delivery", "France", 7, 50, TypePersonne.Salarie, ["Angular", "HTML / CSS", "Tests front", "UX / Design d'interface"]),
        new("nadia", "Nadia Benali", "Développeur front", "Delivery", "Belgique", 4, 52, TypePersonne.Salarie, ["TypeScript", "HTML / CSS", "Accessibilité"]),
        new("mathieu", "Mathieu Garnier", "Développeur back", "Plateforme", "France", 7, 60, TypePersonne.Salarie, [".NET / C#", "SQL", "API REST", "Entity Framework", "Tests back"]),
        new("sofia", "Sofia Rossi", "Développeur back", "Plateforme", "France", 7, 62, TypePersonne.Salarie, [".NET / C#", "API REST", "Entity Framework", "Sécurité applicative"]),
        new("thomas", "Thomas Vandenberghe", "Développeur back", "Plateforme", "Belgique", 7, 57, TypePersonne.Salarie, [".NET / C#", "SQL", "Tests back", "CI/CD"]),
        new("yanis", "Yanis Haddad", "Développeur full stack", "Delivery", "France", 7, 61, TypePersonne.Salarie, ["Angular", "TypeScript", ".NET / C#", "SQL"]),
        new("julien", "Julien Perret", "Développeur full stack", "Delivery", "France", 7, 88, TypePersonne.Freelance, ["Angular", ".NET / C#", "API REST", "SQL"]),
        new("maelle", "Maëlle Roux", "Développeur full stack", "Plateforme", "France", 7, 96, TypePersonne.Freelance, [".NET / C#", "SQL", "API REST", "CI/CD"]),
    ];

    private static DateOnly Paques(int an)
    {
        // Algorithme de Meeus / Jones / Butcher.
        var a = an % 19;
        var b = an / 100;
        var c = an % 100;
        var d = b / 4;
        var e = b % 4;
        var f = (b + 8) / 25;
        var g = (b - f + 1) / 3;
        var h = ((19 * a) + b - d - g + 15) % 30;
        var i = c / 4;
        var k = c % 4;
        var l = (32 + (2 * e) + (2 * i) - h - k) % 7;
        var m = (a + (11 * h) + (22 * l)) / 451;
        var mois = (h + l - (7 * m) + 114) / 31;
        var jour = ((h + l - (7 * m) + 114) % 31) + 1;
        return new DateOnly(an, mois, jour);
    }

    private static DateOnly ApresPaques(int an, int jours) => Paques(an).AddDays(jours);

    private static (DateOnly Date, string Libelle)[] FeriesFrance(int an) =>
    [
        (new DateOnly(an, 1, 1), "Jour de l'An"),
        (ApresPaques(an, 1), "Lundi de Pâques"),
        (new DateOnly(an, 5, 1), "Fête du Travail"),
        (new DateOnly(an, 5, 8), "Victoire 1945"),
        (ApresPaques(an, 39), "Ascension"),
        (ApresPaques(an, 50), "Lundi de Pentecôte"),
        (new DateOnly(an, 7, 14), "Fête nationale"),
        (new DateOnly(an, 8, 15), "Assomption"),
        (new DateOnly(an, 11, 1), "Toussaint"),
        (new DateOnly(an, 11, 11), "Armistice 1918"),
        (new DateOnly(an, 12, 25), "Noël"),
    ];

    private static (DateOnly Date, string Libelle)[] FeriesBelgique(int an) =>
    [
        (new DateOnly(an, 1, 1), "Nouvel An"),
        (ApresPaques(an, 1), "Lundi de Pâques"),
        (new DateOnly(an, 5, 1), "Fête du Travail"),
        (ApresPaques(an, 39), "Ascension"),
        (ApresPaques(an, 50), "Lundi de Pentecôte"),
        (new DateOnly(an, 7, 21), "Fête nationale belge"),
        (new DateOnly(an, 8, 15), "Assomption"),
        (new DateOnly(an, 11, 1), "Toussaint"),
        (new DateOnly(an, 11, 11), "Armistice"),
        (new DateOnly(an, 12, 25), "Noël"),
    ];

    /// <summary>Retire les accents, met en minuscules et remplace les espaces par des points.</summary>
    private static string Normaliser(string nom)
    {
        var sansAccents = nom.Normalize(NormalizationForm.FormD)
            .Where(c => CharUnicodeInfo.GetUnicodeCategory(c) != UnicodeCategory.NonSpacingMark);
        return string.Join('.', new string([.. sansAccents]).ToLowerInvariant().Split(' ', StringSplitOptions.RemoveEmptyEntries));
    }

    private sealed partial class JeuDemo
    {
        public void CreerReferentiels()
        {
            foreach (var nom in ProfilsSeed.SelectMany(p => p.Competences).Concat(CompetencesSupplementaires).Distinct())
            {
                var c = new Competence { Nom = nom };
                Competences.Add(c);
                _competenceId[nom] = c.Id;
            }

            foreach (var (nom, liste) in ProfilsSeed)
            {
                var p = new Profil { Nom = nom, CompetenceIds = [.. liste.Select(n => _competenceId[n])] };
                Profils.Add(p);
                _profilId[nom] = p.Id;
            }

            foreach (var nom in new[] { "Produit", "Delivery", "Plateforme" })
            {
                var e = new Equipe { Nom = nom };
                Equipes.Add(e);
                _equipeId[nom] = e.Id;
            }

            foreach (var nom in new[] { "France", "Belgique" })
            {
                var l = new Lieu { Nom = nom };
                Lieux.Add(l);
                _lieuId[nom] = l.Id;
            }

            foreach (var an in new[] { _aujourdhui.Year, _aujourdhui.Year + 1 })
            {
                foreach (var (date, libelle) in FeriesFrance(an))
                {
                    JoursFeries.Add(new JourFerie { LieuId = _lieuId["France"], Date = date, Libelle = libelle });
                }

                foreach (var (date, libelle) in FeriesBelgique(an))
                {
                    JoursFeries.Add(new JourFerie { LieuId = _lieuId["Belgique"], Date = date, Libelle = libelle });
                }
            }
        }

        public void CreerPersonnes()
        {
            foreach (var d in PersonnesSeed)
            {
                var personne = new Personne
                {
                    Nom = d.Nom,
                    Email = $"{Normaliser(d.Nom)}@contoso.test",
                    ProfilId = _profilId[d.Profil],
                    CompetenceIds = [.. d.Competences.Select(n => _competenceId[n])],
                    EquipeId = _equipeId[d.Equipe],
                    LieuId = _lieuId[d.Lieu],
                    HeuresParJour = d.Heures,
                    TauxHoraire = d.Taux,
                    Type = d.Type,
                    Archive = false,
                };
                Personnes.Add(personne);
                _personneId[d.Cle] = personne.Id;
            }
        }
    }
}
