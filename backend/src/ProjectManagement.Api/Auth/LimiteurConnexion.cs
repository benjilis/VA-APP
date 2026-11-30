namespace ProjectManagement.Api.Auth;

/// <summary>
/// Limitation des tentatives de connexion (en mémoire) : 5 échecs dans les 15 dernières minutes pour un même
/// identifiant (normalisé en minuscules, connu ou non) bloquent les tentatives suivantes.
/// </summary>
public sealed class LimiteurConnexion(TimeProvider horloge)
{
    public const int EchecsMax = 5;
    public static readonly TimeSpan Fenetre = TimeSpan.FromMinutes(15);

    private readonly Dictionary<string, List<DateTimeOffset>> _echecs = [];
    private readonly object _verrou = new();

    public static string Normaliser(string identifiant) => identifiant.Trim().ToLowerInvariant();

    public bool EstBloque(string identifiant)
    {
        lock (_verrou)
        {
            return Purger(Normaliser(identifiant))?.Count >= EchecsMax;
        }
    }

    public void EnregistrerEchec(string identifiant)
    {
        var cle = Normaliser(identifiant);
        lock (_verrou)
        {
            var liste = Purger(cle);
            if (liste is null)
            {
                liste = [];
                _echecs[cle] = liste;
            }

            liste.Add(horloge.GetUtcNow());
        }
    }

    public void Reinitialiser(string identifiant)
    {
        lock (_verrou)
        {
            _echecs.Remove(Normaliser(identifiant));
        }
    }

    /// <summary>Retire les échecs hors fenêtre ; renvoie null s'il n'en reste aucun. À appeler sous verrou.</summary>
    private List<DateTimeOffset>? Purger(string cle)
    {
        if (!_echecs.TryGetValue(cle, out var liste)) return null;
        var limite = horloge.GetUtcNow() - Fenetre;
        liste.RemoveAll(d => d <= limite);
        if (liste.Count != 0) return liste;
        _echecs.Remove(cle);
        return null;
    }
}
