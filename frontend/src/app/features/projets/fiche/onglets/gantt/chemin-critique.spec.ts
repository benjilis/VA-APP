import { describe, expect, it } from 'vitest';
import { Id, IsoDate } from '../../../../../core/domain/commun.model';
import { Tache } from '../../../../../core/domain/projet.model';
import { analyserChemin, dureeOuvree } from './chemin-critique';

// Semaine de référence : lun 2026-11-23, mar 24, mer 25, jeu 26, ven 27, sam 28, dim 29, lun 30.
const SEMAINE = [1, 2, 3, 4, 5];

function tache(id: Id, dateDebut: IsoDate, dateFin: IsoDate, predecesseurIds: Id[] = []): Tache {
  return {
    id,
    projetId: 'p1',
    phaseId: null,
    nom: `Tâche ${id}`,
    personneId: null,
    dateDebut,
    dateFin,
    heuresEstimees: 8,
    statut: 'a_faire',
    predecesseurIds,
  };
}

describe('dureeOuvree', () => {
  it('F26-C1 compte les jours ouvrés d’une tâche lundi–mercredi (3)', () => {
    expect(dureeOuvree({ dateDebut: '2026-11-23', dateFin: '2026-11-25' }, SEMAINE)).toBe(3);
  });

  it('F26-C1 une tâche d’un seul jour ouvré dure 1', () => {
    expect(dureeOuvree({ dateDebut: '2026-11-26', dateFin: '2026-11-26' }, SEMAINE)).toBe(1);
  });

  it('F26-C1 lundi–vendredi = 5 jours ouvrés', () => {
    expect(dureeOuvree({ dateDebut: '2026-11-23', dateFin: '2026-11-27' }, SEMAINE)).toBe(5);
  });

  it('F26-C1 le week-end n’est pas compté (lundi à lundi suivant = 6)', () => {
    expect(dureeOuvree({ dateDebut: '2026-11-23', dateFin: '2026-11-30' }, SEMAINE)).toBe(6);
  });

  it('F26-C1 une tâche entièrement sur un week-end dure 0', () => {
    expect(dureeOuvree({ dateDebut: '2026-11-28', dateFin: '2026-11-29' }, SEMAINE)).toBe(0);
    expect(dureeOuvree({ dateDebut: '2026-11-28', dateFin: '2026-11-28' }, SEMAINE)).toBe(0);
  });

  it('F26-C1 la semaine de travail personnalisée (lundi à jeudi) est respectée', () => {
    expect(dureeOuvree({ dateDebut: '2026-11-23', dateFin: '2026-11-29' }, [1, 2, 3, 4])).toBe(4);
    expect(dureeOuvree({ dateDebut: '2026-11-27', dateFin: '2026-11-27' }, [1, 2, 3, 4])).toBe(0);
  });

  it('F26-C1 les jours fériés sont ignorés : seule la liste des jours ouvrés intervient', () => {
    // La signature n’accepte aucun jour férié ; 2026-12-25 (vendredi férié) compte comme jour ouvré.
    expect(dureeOuvree({ dateDebut: '2026-12-25', dateFin: '2026-12-25' }, SEMAINE)).toBe(1);
  });
});

describe('analyserChemin', () => {
  it('F26-C3 exemple de référence : A (lun.–mer.) → B (jeu.–ven.), C (jeu.) sans successeur', () => {
    const a = tache('A', '2026-11-23', '2026-11-25');
    const b = tache('B', '2026-11-26', '2026-11-27', ['A']);
    const c = tache('C', '2026-11-26', '2026-11-26');
    const r = analyserChemin([a, b, c], SEMAINE);

    expect(r.finProjet).toBe('2026-11-27');
    expect(r.tachesIgnorees).toEqual([]);

    expect(r.parTache['A']).toEqual({
      finAuPlusTard: '2026-11-25',
      debutAuPlusTard: '2026-11-23',
      marge: 0,
      critique: true,
    });
    expect(r.parTache['B']).toEqual({
      finAuPlusTard: '2026-11-27',
      debutAuPlusTard: '2026-11-26',
      marge: 0,
      critique: true,
    });
    expect(r.parTache['C']).toEqual({
      finAuPlusTard: '2026-11-27',
      debutAuPlusTard: '2026-11-27',
      marge: 1,
      critique: false,
    });
  });

  it('F26-C2 la fin du projet est la plus grande dateFin des tâches', () => {
    const r = analyserChemin(
      [tache('A', '2026-11-23', '2026-11-24'), tache('B', '2026-11-25', '2026-12-02')],
      SEMAINE,
    );
    expect(r.finProjet).toBe('2026-12-02');
  });

  it('F26-C2 marge négative : une tâche qui finit après le début au plus tard de son successeur', () => {
    // B commence mardi alors que A finit mercredi : A devrait finir lundi au plus tard.
    const a = tache('A', '2026-11-23', '2026-11-25');
    const b = tache('B', '2026-11-24', '2026-11-25', ['A']);
    const r = analyserChemin([a, b], SEMAINE);

    expect(r.finProjet).toBe('2026-11-25');
    expect(r.parTache['B'].debutAuPlusTard).toBe('2026-11-24');
    expect(r.parTache['A'].finAuPlusTard).toBe('2026-11-23');
    expect(r.parTache['A'].debutAuPlusTard).toBe('2026-11-19');
    expect(r.parTache['A'].marge).toBe(-2);
    expect(r.parTache['A'].critique).toBe(true);
  });

  it('F26-C3 une tâche est critique si sa marge est ≤ 0, non critique sinon', () => {
    const r = analyserChemin(
      [tache('A', '2026-11-23', '2026-11-23'), tache('B', '2026-11-23', '2026-11-27')],
      SEMAINE,
    );
    expect(r.parTache['B'].marge).toBe(0);
    expect(r.parTache['B'].critique).toBe(true);
    expect(r.parTache['A'].marge).toBe(4);
    expect(r.parTache['A'].critique).toBe(false);
  });

  it('F26-C2 chaîne de 3 tâches : toutes critiques quand la chaîne finit avec le projet', () => {
    const r = analyserChemin(
      [
        tache('A', '2026-11-23', '2026-11-23'),
        tache('B', '2026-11-24', '2026-11-24', ['A']),
        tache('C', '2026-11-25', '2026-11-25', ['B']),
      ],
      SEMAINE,
    );
    expect(r.finProjet).toBe('2026-11-25');
    for (const id of ['A', 'B', 'C']) {
      expect(r.parTache[id].marge).toBe(0);
      expect(r.parTache[id].critique).toBe(true);
    }
    expect(r.parTache['A'].finAuPlusTard).toBe('2026-11-23');
    expect(r.parTache['B'].finAuPlusTard).toBe('2026-11-24');
    expect(r.parTache['C'].finAuPlusTard).toBe('2026-11-25');
  });

  it('F26-C2 chaîne de 3 tâches avec une tâche finale plus tardive : marge propagée à toute la chaîne', () => {
    const r = analyserChemin(
      [
        tache('A', '2026-11-23', '2026-11-23'),
        tache('B', '2026-11-24', '2026-11-24', ['A']),
        tache('C', '2026-11-25', '2026-11-25', ['B']),
        tache('D', '2026-11-27', '2026-11-27'),
      ],
      SEMAINE,
    );
    expect(r.finProjet).toBe('2026-11-27');
    expect(r.parTache['C'].finAuPlusTard).toBe('2026-11-27');
    expect(r.parTache['B'].finAuPlusTard).toBe('2026-11-26');
    expect(r.parTache['A'].finAuPlusTard).toBe('2026-11-25');
    for (const id of ['A', 'B', 'C']) {
      expect(r.parTache[id].marge).toBe(2);
      expect(r.parTache[id].critique).toBe(false);
    }
    expect(r.parTache['D'].critique).toBe(true);
  });

  it('F26-C2 plusieurs successeurs : le plus contraignant (début au plus tard le plus tôt) l’emporte', () => {
    const a = tache('A', '2026-11-23', '2026-11-23');
    const b = tache('B', '2026-11-24', '2026-11-25', ['A']);
    const c = tache('C', '2026-11-27', '2026-11-27', ['A']);
    const d = tache('D', '2026-11-26', '2026-11-27', ['B']);
    const r = analyserChemin([a, b, c, d], SEMAINE);

    // D : fin 27, durée 2 → début au plus tard jeu. 26 ; B fin au plus tard mer. 25, début mar. 24 ; C début ven. 27.
    expect(r.parTache['B'].debutAuPlusTard).toBe('2026-11-24');
    expect(r.parTache['C'].debutAuPlusTard).toBe('2026-11-27');
    // A : min(24, 27) − 1 jour ouvré = lundi 23, marge 0.
    expect(r.parTache['A'].finAuPlusTard).toBe('2026-11-23');
    expect(r.parTache['A'].marge).toBe(0);
    expect(r.parTache['A'].critique).toBe(true);
  });

  it('F26-C2 un prédécesseur inconnu est ignoré sans erreur', () => {
    const r = analyserChemin(
      [tache('A', '2026-11-23', '2026-11-25', ['inconnu']), tache('B', '2026-11-26', '2026-11-27')],
      SEMAINE,
    );
    expect(r.tachesIgnorees).toEqual([]);
    expect(r.finProjet).toBe('2026-11-27');
    expect(r.parTache['A']).toBeDefined();
    expect(r.parTache['B'].marge).toBe(0);
  });

  it('F26-C2 un week-end au milieu d’une tâche : seuls les jours ouvrés comptent pour le début au plus tard', () => {
    // A : ven. 27/11 → mar. 01/12 (3 j ouvrés) ; B : mer. 02/12 → jeu. 03/12.
    const a = tache('A', '2026-11-27', '2026-12-01');
    const b = tache('B', '2026-12-02', '2026-12-03', ['A']);
    const r = analyserChemin([a, b], SEMAINE);

    expect(r.finProjet).toBe('2026-12-03');
    expect(r.parTache['B'].debutAuPlusTard).toBe('2026-12-02');
    expect(r.parTache['A'].finAuPlusTard).toBe('2026-12-01');
    expect(r.parTache['A'].debutAuPlusTard).toBe('2026-11-27');
    expect(r.parTache['A'].marge).toBe(0);
  });

  it('F26-C2 la marge se mesure en jours ouvrés, pas en jours calendaires', () => {
    const a = tache('A', '2026-11-27', '2026-12-01');
    const b = tache('B', '2026-12-02', '2026-12-03', ['A']);
    const c = tache('C', '2026-12-07', '2026-12-07');
    const r = analyserChemin([a, b, c], SEMAINE);

    expect(r.finProjet).toBe('2026-12-07');
    expect(r.parTache['B'].finAuPlusTard).toBe('2026-12-07');
    expect(r.parTache['B'].debutAuPlusTard).toBe('2026-12-04');
    expect(r.parTache['B'].marge).toBe(2); // ven. 04 et lun. 07, week-end exclu
    expect(r.parTache['A'].finAuPlusTard).toBe('2026-12-03');
    expect(r.parTache['A'].marge).toBe(2);
    expect(r.parTache['B'].critique).toBe(false);
  });

  it('F26-C2 semaine de travail personnalisée (lundi à jeudi)', () => {
    const sem = [1, 2, 3, 4];
    const a = tache('A', '2026-11-23', '2026-11-24');
    const b = tache('B', '2026-11-25', '2026-11-26', ['A']);
    const d = tache('D', '2026-11-30', '2026-11-30');
    const r = analyserChemin([a, b, d], sem);

    expect(r.finProjet).toBe('2026-11-30');
    // B : fin au plus tard lun. 30 ; durée 2 → début au plus tard jeu. 26 (vendredi et week-end non ouvrés).
    expect(r.parTache['B'].finAuPlusTard).toBe('2026-11-30');
    expect(r.parTache['B'].debutAuPlusTard).toBe('2026-11-26');
    expect(r.parTache['B'].marge).toBe(1);
    expect(r.parTache['A'].finAuPlusTard).toBe('2026-11-25');
    expect(r.parTache['A'].debutAuPlusTard).toBe('2026-11-24');
    expect(r.parTache['A'].marge).toBe(1);
    expect(r.parTache['D'].critique).toBe(true);
  });

  it('F26-C3 projet sans tâche : finProjet null et aucun résultat', () => {
    const r = analyserChemin([], SEMAINE);
    expect(r.finProjet).toBeNull();
    expect(r.parTache).toEqual({});
    expect(r.tachesIgnorees).toEqual([]);
  });

  it('F26-C3 projet sans dépendance : toutes les tâches qui finissent à la fin du projet sont critiques', () => {
    const r = analyserChemin(
      [
        tache('A', '2026-11-23', '2026-11-24'),
        tache('B', '2026-11-23', '2026-11-27'),
        tache('C', '2026-11-25', '2026-11-27'),
      ],
      SEMAINE,
    );
    expect(r.finProjet).toBe('2026-11-27');
    expect(r.parTache['B'].critique).toBe(true);
    expect(r.parTache['C'].critique).toBe(true);
    expect(r.parTache['B'].marge).toBe(0);
    expect(r.parTache['C'].marge).toBe(0);
    expect(r.parTache['A'].critique).toBe(false);
    expect(r.parTache['A'].marge).toBe(3);
  });

  it('F26-C6 un cycle : les tâches du cycle sont ignorées, le calcul des autres reste correct', () => {
    const x = tache('X', '2026-11-23', '2026-11-24', ['Y']);
    const y = tache('Y', '2026-11-25', '2026-11-25', ['X']);
    const z = tache('Z', '2026-11-26', '2026-11-27');
    const w = tache('W', '2026-11-26', '2026-11-26');
    const r = analyserChemin([x, y, z, w], SEMAINE);

    expect([...r.tachesIgnorees].sort()).toEqual(['X', 'Y']);
    expect(r.finProjet).toBe('2026-11-27');
    expect(r.parTache['Z']).toEqual({
      finAuPlusTard: '2026-11-27',
      debutAuPlusTard: '2026-11-26',
      marge: 0,
      critique: true,
    });
    expect(r.parTache['W'].marge).toBe(1);
    expect(r.parTache['W'].critique).toBe(false);
  });

  it('F26-C6 sans cycle, tachesIgnorees est vide', () => {
    const r = analyserChemin(
      [tache('A', '2026-11-23', '2026-11-23'), tache('B', '2026-11-24', '2026-11-24', ['A'])],
      SEMAINE,
    );
    expect(r.tachesIgnorees).toEqual([]);
  });

  it('F26-C6 une auto-dépendance est ignorée sans boucle infinie', () => {
    const r = analyserChemin(
      [tache('S', '2026-11-23', '2026-11-24', ['S']), tache('T', '2026-11-25', '2026-11-26')],
      SEMAINE,
    );
    expect(r.tachesIgnorees).toEqual(['S']);
    expect(r.parTache['T'].critique).toBe(true);
  });

  it('F26-C2 les tâches ne sont pas modifiées par le calcul', () => {
    const taches = [tache('A', '2026-11-23', '2026-11-25'), tache('B', '2026-11-26', '2026-11-27', ['A'])];
    const copie = structuredClone(taches);
    analyserChemin(taches, SEMAINE);
    expect(taches).toEqual(copie);
  });
});
