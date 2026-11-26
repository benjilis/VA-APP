import { MOCK_USERS } from '../../auth/mock-users';
import { PALETTE_PROJETS, SEED_NB_PERSONNES, SEED_NB_PROJETS, SEUIL_SOUS_UTILISATION } from '../../domain/constantes';
import { Competence, Equipe, JourFerie, Lieu, Profil } from '../../domain/referentiel.model';
import { Personne } from '../../domain/personne.model';
import { Baseline, Jalon, Phase, Projet, RapportHebdo, Tache } from '../../domain/projet.model';
import { Affectation, Conge, SaisieTemps } from '../../domain/planning.model';
import { Parametres } from '../../domain/parametres.model';
import { creerJeuDemo } from './jeu-demo';

/**
 * Forme attendue de EtatDb (NON précisée par CONTRATS.md, hypothèse signalée dans DOUTES) :
 * un champ par entité, nommé au pluriel en camelCase, plus `parametres`.
 */
interface EtatAttendu {
  competences: Competence[];
  profils: Profil[];
  equipes: Equipe[];
  lieux: Lieu[];
  joursFeries: JourFerie[];
  personnes: Personne[];
  projets: Projet[];
  phases: Phase[];
  jalons: Jalon[];
  taches: Tache[];
  baselines: Baseline[];
  rapportsHebdo: RapportHebdo[];
  affectations: Affectation[];
  conges: Conge[];
  saisiesTemps: SaisieTemps[];
  parametres: Parametres;
}

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ISO = /^\d{4}-\d{2}-\d{2}$/;

// --- Helpers de date indépendants de core/utils/dates.ts (UTC, sans heure d'été) ---
const isoLocal = (d: Date): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const utc = (iso: string): Date => new Date(`${iso}T00:00:00Z`);
const plus = (iso: string, n: number): string => new Date(utc(iso).getTime() + n * 86_400_000).toISOString().slice(0, 10);
const lundi = (iso: string): string => plus(iso, -((utc(iso).getUTCDay() + 6) % 7));
const jours = (debut: string, fin: string): string[] => {
  const res: string[] = [];
  for (let d = debut; d <= fin; d = plus(d, 1)) res.push(d);
  return res;
};
/**
 * Helper documenté (le moteur F08 n'existe pas encore).
 * Surallocation : un jour ouvré où la somme des h/j des affectations CONFIRMÉES de la personne
 * dépasse son heuresParJour.
 */
function estSurallouee(p: Personne, etat: EtatAttendu, lundiSemaine: string): boolean {
  return jours(lundiSemaine, plus(lundiSemaine, 4)).some((jour) => {
    const total = etat.affectations
      .filter((a) => a.personneId === p.id && a.statut === 'confirmee' && a.dateDebut <= jour && jour <= a.dateFin)
      .reduce((s, a) => s + a.heuresParJour, 0);
    return total > p.heuresParJour;
  });
}

/**
 * Helper documenté : taux de la semaine = heures confirmées sur les 5 jours ouvrés (lundi à vendredi)
 * / (5 x heuresParJour). Congés et fériés ignorés (simplification). Sous-utilisée si taux < SEUIL_SOUS_UTILISATION %.
 */
function tauxSemaine(p: Personne, etat: EtatAttendu, lundiSemaine: string): number {
  const heures = jours(lundiSemaine, plus(lundiSemaine, 4)).reduce(
    (somme, jour) =>
      somme +
      etat.affectations
        .filter((a) => a.personneId === p.id && a.statut === 'confirmee' && a.dateDebut <= jour && jour <= a.dateFin)
        .reduce((s, a) => s + a.heuresParJour, 0),
    0,
  );
  return (heures / (5 * p.heuresParJour)) * 100;
}

const DATES: [string, Date][] = [
  ['jeudi 2026-11-26', new Date(2026, 10, 26)],
  ['année bissextile 2028-02-29', new Date(2028, 1, 29)],
  ['fin d année 2026-12-31', new Date(2026, 11, 31)],
];

describe('creerJeuDemo (jeu de démonstration)', () => {
  describe.each(DATES)('à la date %s', (_libelle, aujourdhui) => {
    let etat: EtatAttendu;
    let lundiCourant: string;
    let annee: number;

    beforeEach(() => {
      etat = creerJeuDemo(aujourdhui) as unknown as EtatAttendu;
      lundiCourant = lundi(isoLocal(aujourdhui));
      annee = aujourdhui.getFullYear();
    });

    it('F02-C3 contient SEED_NB_PERSONNES personnes et SEED_NB_PROJETS projets', () => {
      expect(etat.personnes).toHaveLength(SEED_NB_PERSONNES);
      expect(etat.projets).toHaveLength(SEED_NB_PROJETS);
    });

    it('F02-C3 chaque projet a au moins 2 phases et 1 jalon', () => {
      for (const projet of etat.projets) {
        expect(etat.phases.filter((p) => p.projetId === projet.id).length).toBeGreaterThanOrEqual(2);
        expect(etat.jalons.filter((j) => j.projetId === projet.id).length).toBeGreaterThanOrEqual(1);
      }
    });

    it('F02-C3 les projets utilisent une couleur de PALETTE_PROJETS', () => {
      for (const projet of etat.projets) expect(PALETTE_PROJETS).toContain(projet.couleur);
    });

    it('F02-C3 des affectations couvrent les semaines précédente, courante et suivante, et au moins 4 semaines au total', () => {
      for (const decalage of [-7, 0, 7]) {
        const debut = plus(lundiCourant, decalage);
        const fin = plus(debut, 6);
        const couvertes = etat.affectations.filter((a) => a.dateDebut <= fin && a.dateFin >= debut);
        expect(couvertes.length, `semaine du ${debut}`).toBeGreaterThan(0);
      }
      const min = etat.affectations.map((a) => a.dateDebut).sort()[0];
      const max = etat.affectations.map((a) => a.dateFin).sort().reverse()[0];
      expect(utc(max).getTime() - utc(min).getTime()).toBeGreaterThanOrEqual(27 * 86_400_000);
    });

    it('F02-C3 contient au moins 1 congé approuvé et 1 congé en attente', () => {
      expect(etat.conges.some((c) => c.statut === 'approuve')).toBe(true);
      expect(etat.conges.some((c) => c.statut === 'en_attente')).toBe(true);
    });

    it('F02-C3 au moins 1 personne en surallocation cette semaine', () => {
      const surallouees = etat.personnes.filter((p) => !p.archive && estSurallouee(p, etat, lundiCourant));
      expect(surallouees.length).toBeGreaterThanOrEqual(1);
    });

    it('F02-C3 au moins 1 personne sous-utilisée cette semaine (taux < SEUIL_SOUS_UTILISATION)', () => {
      const sous = etat.personnes.filter((p) => !p.archive && tauxSemaine(p, etat, lundiCourant) < SEUIL_SOUS_UTILISATION);
      expect(sous.length).toBeGreaterThanOrEqual(1);
    });

    it('F02-C3 les affectations référencent des personnes et projets existants, avec des h/j valides', () => {
      const personnes = new Set(etat.personnes.map((p) => p.id));
      const projets = new Set(etat.projets.map((p) => p.id));
      for (const a of etat.affectations) {
        expect(personnes.has(a.personneId)).toBe(true);
        expect(projets.has(a.projetId)).toBe(true);
        expect(a.dateDebut <= a.dateFin).toBe(true);
        expect(a.heuresParJour).toBeGreaterThanOrEqual(0.25);
        expect(a.heuresParJour).toBeLessThanOrEqual(24);
      }
    });

    it('F02-C3 les paramètres initiaux sont les valeurs par défaut', () => {
      expect(etat.parametres).toEqual({ joursOuvres: [1, 2, 3, 4, 5], heuresParJourDefaut: 7, tauxUtilisationCible: 80 });
    });

    it('F02-C6 tous les identifiants du jeu sont des UUID v4 uniques', () => {
      const tous = [
        etat.competences, etat.profils, etat.equipes, etat.lieux, etat.joursFeries, etat.personnes, etat.projets,
        etat.phases, etat.jalons, etat.taches, etat.baselines, etat.rapportsHebdo, etat.affectations, etat.conges,
        etat.saisiesTemps,
      ].flat();
      for (const e of tous) expect(e.id).toMatch(UUID_V4);
      expect(new Set(tous.map((e) => e.id)).size).toBe(tous.length);
    });

    it('F02-C6 toutes les dates du jeu sont des chaînes ISO AAAA-MM-JJ', () => {
      const dates: string[] = [
        ...etat.joursFeries.map((j) => j.date),
        ...etat.projets.flatMap((p) => [p.dateDebut, p.dateFin]),
        ...etat.phases.flatMap((p) => [p.dateDebut, p.dateFin]),
        ...etat.jalons.map((j) => j.date),
        ...etat.taches.flatMap((t) => [t.dateDebut, t.dateFin]),
        ...etat.affectations.flatMap((a) => [a.dateDebut, a.dateFin]),
        ...etat.conges.flatMap((c) => [c.dateDebut, c.dateFin]),
        ...etat.saisiesTemps.map((s) => s.date),
      ];
      expect(dates.length).toBeGreaterThan(0);
      for (const d of dates) expect(d).toMatch(ISO);
    });

    it('F06-C3 le lieu « France » contient les 11 jours fériés français de l année en cours et de la suivante', () => {
      const france = etat.lieux.find((l) => l.nom === 'France');
      expect(france).toBeDefined();
      for (const an of [annee, annee + 1]) {
        const feries = etat.joursFeries.filter((j) => j.lieuId === france!.id && j.date.startsWith(`${an}-`));
        expect(feries, `année ${an}`).toHaveLength(11);
        const mmjj = feries.map((j) => j.date.slice(5));
        for (const fixe of ['01-01', '05-01', '05-08', '07-14', '08-15', '11-01', '11-11', '12-25']) {
          expect(mmjj).toContain(fixe);
        }
        for (const f of feries) expect(f.libelle.trim().length).toBeGreaterThan(0);
      }
    });

    it('F23-C3 le catalogue contient les profils et compétences de SEED_PROFILS', () => {
      const attendu: Record<string, string[]> = {
        'Chef de projet': ['Gestion de projet', 'Agile / Scrum', 'Planification', 'Suivi budgétaire', 'Communication'],
        'Développeur front': ['Angular', 'TypeScript', 'HTML / CSS', 'Accessibilité', 'Tests front'],
        'Développeur back': ['.NET / C#', 'SQL', 'API REST', 'Entity Framework', 'Tests back'],
        'Développeur full stack': ['Angular', 'TypeScript', '.NET / C#', 'SQL', 'API REST'],
      };
      const nomCompetence = new Map(etat.competences.map((c) => [c.id, c.nom]));
      for (const [nomProfil, competences] of Object.entries(attendu)) {
        const profil = etat.profils.find((p) => p.nom === nomProfil);
        expect(profil, nomProfil).toBeDefined();
        const noms = profil!.competenceIds.map((id) => nomCompetence.get(id));
        for (const c of competences) expect(noms, `${nomProfil} / ${c}`).toContain(c);
      }
    });

    it('F23-C3 les compétences communes (Angular, SQL) sont une seule entrée du catalogue', () => {
      for (const nom of ['Angular', 'SQL', 'TypeScript', '.NET / C#', 'API REST']) {
        expect(etat.competences.filter((c) => c.nom === nom), nom).toHaveLength(1);
      }
    });

    it('F23-C3 chaque personne a un profil existant et au moins 2 compétences existantes', () => {
      const profils = new Set(etat.profils.map((p) => p.id));
      const competences = new Set(etat.competences.map((c) => c.id));
      for (const p of etat.personnes) {
        expect(profils.has(p.profilId), p.nom).toBe(true);
        expect(p.competenceIds.length, p.nom).toBeGreaterThanOrEqual(2);
        for (const id of p.competenceIds) expect(competences.has(id)).toBe(true);
      }
    });

    it('F23-C3 chaque profil est porté par au moins 1 personne', () => {
      for (const profil of etat.profils) {
        expect(etat.personnes.some((p) => p.profilId === profil.id), profil.nom).toBe(true);
      }
    });

    it('F03-C5 chaque compte de MOCK_USERS correspond à une personne du jeu (même nom, même e-mail)', () => {
      for (const u of MOCK_USERS) {
        expect(
          etat.personnes.some((p) => p.nom === u.name && p.email === u.email),
          `${u.name} <${u.email}>`,
        ).toBe(true);
      }
    });
  });

  it('F02-C3 le jeu est relatif à la date : deux dates distantes donnent des affectations différentes', () => {
    const a = creerJeuDemo(new Date(2026, 10, 26)) as unknown as EtatAttendu;
    const b = creerJeuDemo(new Date(2027, 4, 12)) as unknown as EtatAttendu;
    const debutA = a.affectations.map((x) => x.dateDebut).sort()[0];
    const debutB = b.affectations.map((x) => x.dateDebut).sort()[0];
    expect(debutA).not.toBe(debutB);
  });

  it('F02-C3 la fonction est déterministe pour une date donnée (structure identique hors identifiants)', () => {
    const a = creerJeuDemo(new Date(2026, 10, 26)) as unknown as EtatAttendu;
    const b = creerJeuDemo(new Date(2026, 10, 26)) as unknown as EtatAttendu;
    expect(a.personnes.map((p) => p.nom)).toEqual(b.personnes.map((p) => p.nom));
    expect(a.affectations).toHaveLength(b.affectations.length);
  });
});
