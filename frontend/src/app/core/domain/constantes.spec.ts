import * as c from './constantes';

describe('constantes (section 4 du CDC)', () => {
  it('F02-C3 exporte les valeurs de référence de la section 4', () => {
    expect(c.JOURS_OUVRES).toEqual([1, 2, 3, 4, 5]);
    expect(c.HEURES_JOUR_DEFAUT).toBe(7);
    expect(c.TAUX_UTILISATION_CIBLE).toBe(80);
    expect(c.SEUIL_SOUS_UTILISATION).toBe(50);
    expect(c.HEURES_AFFECTATION_MIN).toBe(0.25);
    expect(c.HEURES_AFFECTATION_MAX).toBe(24);
    expect(c.LONGUEUR_NOM_MAX).toBe(200);
    expect(c.LONGUEUR_NOTE_MAX).toBe(2000);
    expect(c.NB_COULEURS_PROJET).toBe(12);
    expect(c.MOCK_LATENCE_MS).toBe(300);
    expect(c.MOCK_CLE_STOCKAGE).toBe('planif.mock-db.v1');
    expect(c.SEED_NB_PERSONNES).toBe(12);
    expect(c.SEED_NB_PROJETS).toBe(6);
    expect(c.VUE_SEMAINE_JOURS).toBe(7);
    expect(c.RECHERCHE_DEBOUNCE_MS).toBe(250);
    expect(c.DEVISE).toBe('EUR');
    expect(c.LARGEUR_MIN_PX).toBe(1280);
    expect(c.PERF_NB_PERSONNES).toBe(50);
    expect(c.PERF_NB_JOURS).toBe(31);
    expect(c.PERF_RENDU_MAX_MS).toBe(1000);
  });

  it('F02-C3 PALETTE_PROJETS a NB_COULEURS_PROJET couleurs', () => {
    expect(c.PALETTE_PROJETS).toHaveLength(c.NB_COULEURS_PROJET);
  });

  it('F02-C3 PALETTE_PROJETS : couleurs toutes distinctes (casse ignorée)', () => {
    const normalisees = c.PALETTE_PROJETS.map((x) => x.toLowerCase());
    expect(new Set(normalisees).size).toBe(c.NB_COULEURS_PROJET);
  });

  it('F02-C3 PALETTE_PROJETS : chaque couleur est au format hexadécimal #RRGGBB', () => {
    for (const couleur of c.PALETTE_PROJETS) {
      expect(couleur).toMatch(/^#[0-9a-fA-F]{6}$/);
    }
  });
});
