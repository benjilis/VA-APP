namespace ProjectManagement.Api.Auth;

/// <summary>
/// Limitation des tentatives de connexion (en mémoire) : 5 tentatives dans les 15 dernières minutes pour un même
/// identifiant (normalisé en minuscules, connu ou non) bloquent les suivantes. La tentative est réservée
/// <b>avant</b> la vérification du mot de passe (<see cref="TenterReserver"/>) : des requêtes simultanées ne peuvent
/// pas dépasser le plafond ; un succès efface les tentatives (<see cref="Reinitialiser"/>).
/// Le nombre de clés suivies est borné (<c>plafondDeCles</c>) et les entrées expirées sont purgées globalement.
/// </summary>
public sealed class LimiteurConnexion(TimeProvider horloge, int plafondDeCles = LimiteurConnexion.PlafondParDefaut)
{
    public const int EchecsMax = 5;
    public const int PlafondParDefaut = 10_000;
    public static readonly TimeSpan Fenetre = TimeSpan.FromMinutes(15);
    private static readonly TimeSpan IntervallePurge = TimeSpan.FromMinutes(1);

    private readonly Dictionary<string, List<DateTimeOffset>> _tentatives = [];
    private readonly object _verrou = new();
    private DateTimeOffset _dernierePurge = DateTimeOffset.MinValue;

    public int NombreDeCles
    {
        get
        {
            lock (_verrou) return _tentatives.Count;
        }
    }

    public static string Normaliser(string identifiant) => identifiant.Trim().ToLowerInvariant();

    public bool EstBloque(string identifiant)
    {
        lock (_verrou)
        {
            return Purger(Normaliser(identifiant))?.Count >= EchecsMax;
        }
    }

    /// <summary>Réserve une tentative : faux (sans rien enregistrer) si l'identifiant est déjà verrouillé.</summary>
    public bool TenterReserver(string identifiant)
    {
        var cle = Normaliser(identifiant);
        lock (_verrou)
        {
            var maintenant = horloge.GetUtcNow();
            if (maintenant - _dernierePurge >= IntervallePurge) PurgerTout(maintenant);

            var liste = Purger(cle);
            if (liste?.Count >= EchecsMax) return false;

            if (liste is null)
            {
                if (_tentatives.Count >= plafondDeCles) EvincerLaPlusAncienne();
                liste = [];
                _tentatives[cle] = liste;
            }

            liste.Add(maintenant);
            return true;
        }
    }

    public void Reinitialiser(string identifiant)
    {
        lock (_verrou)
        {
            _tentatives.Remove(Normaliser(identifiant));
        }
    }

    /// <summary>Retire les tentatives hors fenêtre de la clé ; renvoie null s'il n'en reste aucune. À appeler sous verrou.</summary>
    private List<DateTimeOffset>? Purger(string cle)
    {
        if (!_tentatives.TryGetValue(cle, out var liste)) return null;
        var limite = horloge.GetUtcNow() - Fenetre;
        liste.RemoveAll(d => d <= limite);
        if (liste.Count != 0) return liste;
        _tentatives.Remove(cle);
        return null;
    }

    /// <summary>Purge toutes les entrées expirées (au plus une fois par minute). À appeler sous verrou.</summary>
    private void PurgerTout(DateTimeOffset maintenant)
    {
        _dernierePurge = maintenant;
        var limite = maintenant - Fenetre;
        foreach (var (cle, liste) in _tentatives.ToList())
        {
            liste.RemoveAll(d => d <= limite);
            if (liste.Count == 0) _tentatives.Remove(cle);
        }
    }

    /// <summary>Plafond atteint : évince la clé dont la dernière tentative est la plus ancienne. À appeler sous verrou.</summary>
    private void EvincerLaPlusAncienne()
    {
        PurgerTout(horloge.GetUtcNow());
        if (_tentatives.Count < plafondDeCles) return;
        _tentatives.Remove(_tentatives.MinBy(kv => kv.Value[^1]).Key);
    }
}
