import { ContexteCapacite } from '../../../../../core/capacity';
import { LONGUEUR_NOM_MAX } from '../../../../../core/domain/constantes';
import { Personne } from '../../../../../core/domain/personne.model';
import { Affectation } from '../../../../../core/domain/planning.model';
import { Tache } from '../../../../../core/domain/projet.model';
import {
  conflitsDeDependance,
  creeUnCycle,
  heuresEstimeesValides,
  heuresPlanifieesTache,
  nomTacheValide,
  predecesseursPossibles,
  retirerDependances,
  trierParDateDebut,
} from './taches.regles';

const t = (id: string, predecesseurIds: string[] = [], extra: Partial<Tache> = {}): Tache => ({
  id, projetId: 'p1', phaseId: null, nom: `Tâche ${id}`, personneId: null,
  dateDebut: '2026-12-01', dateFin: '2026-12-04', heuresEstimees: 8, statut: 'a_faire', predecesseurIds, ...extra,
});

const personne: Personne = {
  id: 'pers1', nom: 'Test', email: 't@x.fr', profilId: 'pr', competenceIds: [], equipeId: null, lieuId: null,
  heuresParJour: 7, tauxHoraire: null, type: 'salarie', archive: false,
};
const aff = (id: string, extra: Partial<Affectation>): Affectation => ({
  id, personneId: 'pers1', projetId: 'p1', phaseId: null, tacheId: null, libelle: null,
  dateDebut: '2026-11-30', dateFin: '2026-12-04', heuresParJour: 4, statut: 'confirmee', note: '', ...extra,
});
const ctx = (affectations: Affectation[]): ContexteCapacite => ({
  parametres: { joursOuvres: [1, 2, 3, 4, 5], heuresParJourDefaut: 7, tauxUtilisationCible: 80 },
  joursFeries: [], conges: [], affectations,
});

describe('taches.regles', () => {
  it('F14-C4 creeUnCycle : une tâche qui se précède elle-même crée une boucle', () => {
    expect(creeUnCycle('A', ['A'], [t('A')])).toBe(true);
  });

  it('F14-C4 creeUnCycle : A→B puis B→A crée une boucle (cycle à 2)', () => {
    // B dépend déjà de A ; faire dépendre A de B ferme la boucle.
    expect(creeUnCycle('A', ['B'], [t('A'), t('B', ['A'])])).toBe(true);
  });

  it('F14-C4 creeUnCycle : cycle à 3 (C dépend de B, B de A ; A dépendrait de C)', () => {
    expect(creeUnCycle('A', ['C'], [t('A'), t('B', ['A']), t('C', ['B'])])).toBe(true);
  });

  it('F14-C4 creeUnCycle : pas de boucle pour une dépendance valide, vide, ou pour une nouvelle tâche', () => {
    const taches = [t('A'), t('B', ['A']), t('C', ['B'])];
    expect(creeUnCycle('C', ['A'], taches)).toBe(false);
    expect(creeUnCycle('B', ['A'], taches)).toBe(false); // lien déjà existant, pas un cycle
    expect(creeUnCycle('A', [], taches)).toBe(false);
    expect(creeUnCycle('nouvelle', ['A', 'B', 'C'], taches)).toBe(false);
  });

  it('F14-C4 creeUnCycle : les prédécesseurs actuels de la tâche sont remplacés par ceux proposés', () => {
    // A dépend de B aujourd'hui : faire dépendre B de A crée une boucle ; si A n'a plus de prédécesseur, non.
    expect(creeUnCycle('B', ['A'], [t('A', ['B']), t('B')])).toBe(true);
    expect(creeUnCycle('A', [], [t('A', ['B']), t('B')])).toBe(false);
  });

  it('F14-C3 conflitsDeDependance : renvoie les prédécesseurs qui finissent après le début de la tâche', () => {
    const a = t('A', [], { dateDebut: '2026-12-01', dateFin: '2026-12-10' });
    const b = t('B', ['A'], { dateDebut: '2026-12-07', dateFin: '2026-12-15' });
    expect(conflitsDeDependance(b, [a, b]).map((x) => x.id)).toEqual(['A']);
  });

  it('F14-C3 conflitsDeDependance : aucun conflit si la tâche commence après la fin du prédécesseur', () => {
    const a = t('A', [], { dateDebut: '2026-12-01', dateFin: '2026-12-04' });
    const b = t('B', ['A'], { dateDebut: '2026-12-07', dateFin: '2026-12-15' });
    expect(conflitsDeDependance(b, [a, b])).toEqual([]);
  });

  it("F14-C3 limite : début le jour même de la fin du prédécesseur n'est pas un conflit ; début la veille en est un", () => {
    const a = t('A', [], { dateDebut: '2026-12-01', dateFin: '2026-12-10' });
    expect(conflitsDeDependance(t('B', ['A'], { dateDebut: '2026-12-10', dateFin: '2026-12-12' }), [a])).toEqual([]);
    expect(conflitsDeDependance(t('B', ['A'], { dateDebut: '2026-12-09', dateFin: '2026-12-12' }), [a]).map((x) => x.id)).toEqual(['A']);
  });

  it('F14-C3 conflitsDeDependance : plusieurs prédécesseurs, seuls ceux en conflit sont renvoyés ; un prédécesseur inconnu est ignoré', () => {
    const a = t('A', [], { dateFin: '2026-12-10' });
    const b = t('B', [], { dateFin: '2026-12-01' });
    const c = t('C', ['A', 'B', 'fantome'], { dateDebut: '2026-12-05', dateFin: '2026-12-20' });
    expect(conflitsDeDependance(c, [a, b, c]).map((x) => x.id)).toEqual(['A']);
  });

  it('F14-C5 heuresPlanifieesTache : somme des affectations confirmées liées à la tâche (heuresAffectation)', () => {
    const affectations = [
      aff('a1', { tacheId: 'T1' }), // 5 jours ouvrés × 4 h = 20 h
      aff('a2', { tacheId: 'T1', dateDebut: '2026-12-07', dateFin: '2026-12-08', heuresParJour: 3 }), // 6 h
    ];
    expect(heuresPlanifieesTache(t('T1'), affectations, [personne], ctx(affectations))).toBe(26);
  });

  it('F14-C5 limite : provisoires, autres tâches et affectations sans tâche sont ignorées ; aucune affectation → 0', () => {
    const affectations = [
      aff('a1', { tacheId: 'T1', statut: 'provisoire' }),
      aff('a2', { tacheId: 'T2' }),
      aff('a3', { tacheId: null, phaseId: 'ph' }),
    ];
    expect(heuresPlanifieesTache(t('T1'), affectations, [personne], ctx(affectations))).toBe(0);
    expect(heuresPlanifieesTache(t('T9'), [], [personne], ctx([]))).toBe(0);
  });

  it('F14-C5 heuresPlanifieesTache ignore les week-ends (du vendredi au lundi = 2 jours ouvrés)', () => {
    const affectations = [aff('a1', { tacheId: 'T1', dateDebut: '2026-12-04', dateFin: '2026-12-07', heuresParJour: 5 })];
    expect(heuresPlanifieesTache(t('T1'), affectations, [personne], ctx(affectations))).toBe(10);
  });

  it("F14-C1 trierParDateDebut : tri croissant sans modifier le tableau d'origine", () => {
    const l = [t('C', [], { dateDebut: '2026-12-10' }), t('A', [], { dateDebut: '2026-12-01' }), t('B', [], { dateDebut: '2026-12-05' })];
    expect(trierParDateDebut(l).map((x) => x.id)).toEqual(['A', 'B', 'C']);
    expect(l.map((x) => x.id)).toEqual(['C', 'A', 'B']);
  });

  it('F14-C2 nomTacheValide : obligatoire (espaces seuls refusés), ≤ LONGUEUR_NOM_MAX', () => {
    expect(nomTacheValide('Recette')).toBe(true);
    expect(nomTacheValide('')).toBe(false);
    expect(nomTacheValide('   ')).toBe(false);
    expect(nomTacheValide('x'.repeat(LONGUEUR_NOM_MAX))).toBe(true);
    expect(nomTacheValide('x'.repeat(LONGUEUR_NOM_MAX + 1))).toBe(false);
  });

  it('F14-C2 heuresEstimeesValides : ≥ 0 et fini', () => {
    expect(heuresEstimeesValides(0)).toBe(true);
    expect(heuresEstimeesValides(12.5)).toBe(true);
    expect(heuresEstimeesValides(-1)).toBe(false);
    expect(heuresEstimeesValides(Number.NaN)).toBe(false);
  });

  it('F14-C2 predecesseursPossibles : tâches du même projet, hors la tâche elle-même', () => {
    const taches = [t('A'), t('B'), t('C', [], { projetId: 'autre' })];
    expect(predecesseursPossibles('A', 'p1', taches).map((x) => x.id)).toEqual(['B']);
    expect(predecesseursPossibles(null, 'p1', taches).map((x) => x.id)).toEqual(['A', 'B']);
  });

  it('F14 cas limite retirerDependances : renvoie uniquement les successeurs, sans la tâche supprimée dans leurs prédécesseurs', () => {
    const taches = [t('A'), t('B', ['A']), t('C', ['A', 'B']), t('D', ['B'])];
    const modifiees = retirerDependances('A', taches);
    expect(modifiees.map((x) => x.id).sort()).toEqual(['B', 'C']);
    expect(modifiees.find((x) => x.id === 'B')!.predecesseurIds).toEqual([]);
    expect(modifiees.find((x) => x.id === 'C')!.predecesseurIds).toEqual(['B']);
    expect(taches[1].predecesseurIds).toEqual(['A']); // entrée non mutée
  });
});
