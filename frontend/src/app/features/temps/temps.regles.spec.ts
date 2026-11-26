import { ContexteCapacite } from '../../core/capacity';
import { Affectation, SaisieTemps } from '../../core/domain/planning.model';
import { Personne } from '../../core/domain/personne.model';
import {
  depasseJournee, heuresSaisieValides, lignesDeLaSemaine, semaineAnticipee, totalJour, totalSemaine,
} from './temps.regles';

/*
 * API imposée (features/temps/temps.regles.ts) :
 *  LigneSaisie = { affectationId: Id | null; projetId: Id; jours: { date: IsoDate; planifie: number; saisi: number | null }[] }
 *  lignesDeLaSemaine(personne, lundi, ctx, saisies): LigneSaisie[]
 *    - une ligne par affectation de la personne qui chevauche lundi..dimanche (tous statuts), plus une ligne libre
 *      (affectationId null) par projet ayant des saisies sans affectation de cette personne dans la semaine ;
 *    - jours = un élément par jour ouvré de ctx.parametres.joursOuvres, dans l'ordre ;
 *    - planifie = heuresParJour de l'affectation si le jour est dans [dateDebut, dateFin], sinon 0 (0 pour une ligne libre) ;
 *    - saisi = heures de la saisie existante (même personne, même affectationId, même date), sinon null.
 *  totalJour(lignes, date) / totalSemaine(lignes) : somme des `saisi` (null = 0), le planifié n'est jamais compté.
 *  heuresSaisieValides(h): nombre fini de 0 à 24, multiple de 0,25.
 *  depasseJournee(lignes, date, indexLigne, heures): true si (total du jour hors la ligne indexLigne) + heures > 24.
 *  semaineAnticipee(lundi, aujourdhui): true si lundi est strictement après le lundi de la semaine de aujourdhui.
 */

const personne = (id: string): Personne => ({
  id, nom: id, email: `${id}@x.test`, profilId: 'pf', competenceIds: [], equipeId: null, lieuId: null,
  heuresParJour: 7, tauxHoraire: null, type: 'salarie', archive: false,
});
const aff = (id: string, personneId: string, projetId: string, dateDebut: string, dateFin: string, heuresParJour: number): Affectation => ({
  id, personneId, projetId, phaseId: null, tacheId: null, libelle: null, dateDebut, dateFin, heuresParJour, statut: 'confirmee', note: '',
});
const saisie = (id: string, personneId: string, projetId: string, affectationId: string | null, date: string, heures: number): SaisieTemps => ({
  id, personneId, projetId, affectationId, date, heures,
});

const LUNDI = '2026-11-23';
const ctx = (affectations: Affectation[]): ContexteCapacite => ({
  parametres: { joursOuvres: [1, 2, 3, 4, 5], heuresParJourDefaut: 7, tauxUtilisationCible: 80 },
  joursFeries: [], conges: [], affectations,
});
const affectations = [
  aff('a1', 'moi', 'prA', '2026-11-23', '2026-11-27', 4),
  aff('a2', 'moi', 'prB', '2026-11-25', '2026-12-04', 2),
  aff('a3', 'autre', 'prA', '2026-11-23', '2026-11-27', 6),
  aff('a4', 'moi', 'prD', '2026-11-30', '2026-12-04', 3),
];
const saisies = [
  saisie('s1', 'moi', 'prA', 'a1', '2026-11-24', 3),
  saisie('s2', 'moi', 'prC', null, '2026-11-26', 1),
  saisie('s3', 'autre', 'prA', 'a3', '2026-11-24', 8),
];

describe('temps.regles', () => {
  const lignes = lignesDeLaSemaine(personne('moi'), LUNDI, ctx(affectations), saisies);

  it('F19-C1 une ligne par affectation de la semaine plus une ligne libre ; les autres personnes et semaines sont exclues', () => {
    expect(lignes.map((l) => l.affectationId).sort()).toEqual(['a1', 'a2', null]);
  });

  it('F19-C1 une colonne par jour ouvré, avec le planifié de chaque jour', () => {
    const l1 = lignes.find((l) => l.affectationId === 'a1')!;
    const l2 = lignes.find((l) => l.affectationId === 'a2')!;
    expect(l1.jours.map((j) => j.date)).toEqual(['2026-11-23', '2026-11-24', '2026-11-25', '2026-11-26', '2026-11-27']);
    expect(l1.jours.map((j) => j.planifie)).toEqual([4, 4, 4, 4, 4]);
    expect(l2.jours.map((j) => j.planifie)).toEqual([0, 0, 2, 2, 2]);
  });

  it('F19-C1 les jours ouvrés viennent des paramètres (lundi à jeudi seulement)', () => {
    const c = ctx(affectations);
    c.parametres.joursOuvres = [1, 2, 3, 4];
    const l = lignesDeLaSemaine(personne('moi'), LUNDI, c, saisies);
    expect(l[0].jours).toHaveLength(4);
  });

  it('F19-C1 la valeur saisie existante est reprise (null sinon) et la ligne libre n a aucun planifié', () => {
    const l1 = lignes.find((l) => l.affectationId === 'a1')!;
    expect(l1.jours.map((j) => j.saisi)).toEqual([null, 3, null, null, null]);
    const libre = lignes.find((l) => l.affectationId === null)!;
    expect(libre.projetId).toBe('prC');
    expect(libre.jours.every((j) => j.planifie === 0)).toBe(true);
    expect(libre.jours.map((j) => j.saisi)).toEqual([null, null, null, 1, null]);
  });

  it('F19-C4 totaux par jour et par semaine (le planifié n est pas compté)', () => {
    expect(totalJour(lignes, '2026-11-24')).toBe(3);
    expect(totalJour(lignes, '2026-11-26')).toBe(1);
    expect(totalJour(lignes, '2026-11-23')).toBe(0);
    expect(totalSemaine(lignes)).toBe(4);
  });

  it('F19-C4 un total de jour supérieur à 24 h est détecté, 24 h pile est accepté', () => {
    const l = lignesDeLaSemaine(personne('moi'), LUNDI, ctx(affectations), [saisie('s9', 'moi', 'prA', 'a1', '2026-11-24', 20)]);
    const i2 = l.findIndex((x) => x.affectationId === 'a2');
    expect(depasseJournee(l, '2026-11-24', i2, 4)).toBe(false);
    expect(depasseJournee(l, '2026-11-24', i2, 4.25)).toBe(true);
    const i1 = l.findIndex((x) => x.affectationId === 'a1');
    expect(depasseJournee(l, '2026-11-24', i1, 24)).toBe(false);
  });

  it('F19-C2 heuresSaisieValides : 0 à 24 par pas de 0,25', () => {
    for (const v of [0, 0.25, 0.5, 7.75, 24]) expect(heuresSaisieValides(v), String(v)).toBe(true);
    for (const v of [-0.25, 24.25, 25, 0.1, 1.3, NaN, Infinity]) expect(heuresSaisieValides(v), String(v)).toBe(false);
  });

  it('F19-cas-limite semaineAnticipee : future oui, courante et passée non', () => {
    expect(semaineAnticipee('2026-11-30', '2026-11-26')).toBe(true);
    expect(semaineAnticipee('2026-11-23', '2026-11-26')).toBe(false);
    expect(semaineAnticipee('2026-11-16', '2026-11-26')).toBe(false);
  });
});
