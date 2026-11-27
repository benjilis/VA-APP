import { Jalon, Phase, Projet, Tache } from '../../../../../core/domain/projet.model';
import { echelle, positionBarre } from './gantt.logique';

const projet = (dateDebut: string, dateFin: string): Projet => ({
  id: 'p', nom: 'P', client: 'C', couleur: '#2563eb', chefDeProjetId: null, statut: 'confirme', dateDebut, dateFin,
  typeBudget: 'aucun', budget: 0, facturable: true, description: '',
});
const phase = (dateDebut: string, dateFin: string): Phase => ({ id: 'ph', projetId: 'p', nom: 'Ph', dateDebut, dateFin, couleur: '#16a34a', budgetHeures: null });
const tache = (dateDebut: string, dateFin: string): Tache => ({
  id: 't', projetId: 'p', phaseId: null, nom: 'T', personneId: null, dateDebut, dateFin, heuresEstimees: 0, statut: 'a_faire', predecesseurIds: [],
});
const jalon = (date: string): Jalon => ({ id: 'j', projetId: 'p', nom: 'J', date, statut: 'a_venir' });

describe('echelle (gantt.logique)', () => {
  it('F25-C5 sans élément hors projet : l\'échelle = dates du projet', () => {
    expect(echelle(projet('2026-11-23', '2026-11-27'), [phase('2026-11-24', '2026-11-26')], [tache('2026-11-23', '2026-11-27')], [jalon('2026-11-25')]))
      .toEqual({ debut: '2026-11-23', fin: '2026-11-27' });
  });

  it('F25-C5 sans phase, tâche ni jalon : dates du projet', () => {
    expect(echelle(projet('2026-11-23', '2026-11-27'), [], [], [])).toEqual({ debut: '2026-11-23', fin: '2026-11-27' });
  });

  it('F25-C5 une tâche qui finit après le projet élargit la fin', () => {
    expect(echelle(projet('2026-11-23', '2026-11-27'), [], [tache('2026-11-25', '2026-12-04')], [])).toEqual({ debut: '2026-11-23', fin: '2026-12-04' });
  });

  it('F25-C5 une tâche qui commence avant le projet élargit le début', () => {
    expect(echelle(projet('2026-11-23', '2026-11-27'), [], [tache('2026-11-16', '2026-11-24')], [])).toEqual({ debut: '2026-11-16', fin: '2026-11-27' });
  });

  it('F25-C5 un jalon hors projet et une phase hors projet élargissent chacun un côté', () => {
    expect(echelle(projet('2026-11-23', '2026-11-27'), [phase('2026-11-20', '2026-11-25')], [], [jalon('2026-12-02')]))
      .toEqual({ debut: '2026-11-20', fin: '2026-12-02' });
  });

  it('F25-C5 cas limite : jalon exactement sur la date de fin du projet, l\'échelle ne change pas', () => {
    expect(echelle(projet('2026-11-23', '2026-11-27'), [], [], [jalon('2026-11-27')])).toEqual({ debut: '2026-11-23', fin: '2026-11-27' });
  });
});

describe('positionBarre (gantt.logique)', () => {
  it('F25-C3 gauche = jours depuis le début × largeur ; largeur = jours inclus × largeur', () => {
    expect(positionBarre('2026-11-25', '2026-11-27', '2026-11-23', 12)).toEqual({ gauche: 24, largeur: 36 });
  });

  it('F25-C3 barre qui commence au début de l\'échelle : gauche 0', () => {
    expect(positionBarre('2026-11-23', '2026-11-25', '2026-11-23', 32)).toEqual({ gauche: 0, largeur: 96 });
  });

  it('F25-C3 cas limite : barre d\'un seul jour (début = fin) → largeur d\'un jour', () => {
    expect(positionBarre('2026-11-26', '2026-11-26', '2026-11-23', 4)).toEqual({ gauche: 12, largeur: 4 });
  });

  it('F25-C3 le calcul traverse un changement de mois', () => {
    expect(positionBarre('2026-11-30', '2026-12-02', '2026-11-28', 4)).toEqual({ gauche: 8, largeur: 12 });
  });

  it('F25-C3 cas limite : le passage à l\'heure d\'hiver (25/10/2026) ne fausse pas le nombre de jours', () => {
    expect(positionBarre('2026-10-26', '2026-10-27', '2026-10-24', 10)).toEqual({ gauche: 20, largeur: 20 });
  });

  it('F25-C3 les trois zooms du CDC donnent des positions proportionnelles', () => {
    for (const l of [32, 12, 4]) {
      expect(positionBarre('2026-11-25', '2026-11-26', '2026-11-23', l)).toEqual({ gauche: 2 * l, largeur: 2 * l });
    }
  });
});
