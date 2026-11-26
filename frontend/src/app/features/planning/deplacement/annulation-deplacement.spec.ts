import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Affectation } from '../../../core/domain/planning.model';
import { NotificationService } from '../../../core/notifications/notification.service';
import { AffectationService } from '../../../core/services/affectation.service';
import { ANNULATION_DUREE_MS, AnnulationDeplacement, notifierDeplacement } from './annulation-deplacement';

function affectation(over: Partial<Affectation> = {}): Affectation {
  return {
    id: 'a1', personneId: 'p1', projetId: 'proj1', phaseId: null, tacheId: null, libelle: null,
    dateDebut: '2026-11-23', dateFin: '2026-11-27', heuresParJour: 4, statut: 'confirmee', note: '', ...over,
  };
}

describe('AnnulationDeplacement (F11-C5)', () => {
  const update = vi.fn((a: Affectation) => of(a));
  let annulation: AnnulationDeplacement;

  beforeEach(() => {
    vi.useFakeTimers();
    update.mockClear();
    TestBed.configureTestingModule({ providers: [{ provide: AffectationService, useValue: { update } }] });
    annulation = TestBed.inject(AnnulationDeplacement);
  });
  afterEach(() => vi.useRealTimers());

  it('F11-C5 la durée d\'annulation est de 5000 ms', () => {
    expect(ANNULATION_DUREE_MS).toBe(5000);
  });

  it('F11-C5 annuler() restaure l\'état précédent via AffectationService.update', () => {
    const avant = [affectation({ id: 'a1' }), affectation({ id: 'a2', dateDebut: '2026-12-01', dateFin: '2026-12-02' })];
    annulation.memoriser(avant);
    annulation.annuler();
    expect(update).toHaveBeenCalledTimes(2);
    expect(update).toHaveBeenCalledWith(avant[0]);
    expect(update).toHaveBeenCalledWith(avant[1]);
  });

  it('F11-C5 annuler() fonctionne encore juste avant la fin du délai (limite 4999 ms)', () => {
    annulation.memoriser([affectation()]);
    vi.advanceTimersByTime(ANNULATION_DUREE_MS - 1);
    annulation.annuler();
    expect(update).toHaveBeenCalledTimes(1);
  });

  it('F11-C5 après 5000 ms, annuler() ne fait plus rien', () => {
    annulation.memoriser([affectation()]);
    vi.advanceTimersByTime(ANNULATION_DUREE_MS);
    annulation.annuler();
    expect(update).not.toHaveBeenCalled();
  });

  it('F11-C5 annuler() sans rien de mémorisé ne fait rien (erreur)', () => {
    annulation.annuler();
    expect(update).not.toHaveBeenCalled();
  });

  it('F11-C5 un second annuler() ne restaure pas deux fois', () => {
    annulation.memoriser([affectation()]);
    annulation.annuler();
    annulation.annuler();
    expect(update).toHaveBeenCalledTimes(1);
  });

  it('F11-C5 un nouveau memoriser() remplace le précédent et relance le délai', () => {
    annulation.memoriser([affectation({ id: 'ancienne' })]);
    vi.advanceTimersByTime(4000);
    annulation.memoriser([affectation({ id: 'nouvelle' })]);
    vi.advanceTimersByTime(4000);
    annulation.annuler();
    expect(update).toHaveBeenCalledTimes(1);
    expect(update.mock.calls[0][0].id).toBe('nouvelle');
  });
});

describe('notifierDeplacement (F11-C5)', () => {
  it('F11-C5 affiche « Affectation déplacée. » avec l\'action « Annuler » pendant 5000 ms', () => {
    const succes = vi.fn();
    const annuler = vi.fn();
    notifierDeplacement({ succes } as unknown as NotificationService, { annuler } as unknown as AnnulationDeplacement);
    expect(succes).toHaveBeenCalledTimes(1);
    const [message, action] = succes.mock.calls[0];
    expect(message).toBe('Affectation déplacée.');
    expect(action.libelle).toBe('Annuler');
    expect(action.dureeMs).toBe(5000);
  });

  it('F11-C5 l\'action « Annuler » appelle annulation.annuler()', () => {
    const succes = vi.fn();
    const annuler = vi.fn();
    notifierDeplacement({ succes } as unknown as NotificationService, { annuler } as unknown as AnnulationDeplacement);
    expect(annuler).not.toHaveBeenCalled();
    succes.mock.calls[0][1].executer();
    expect(annuler).toHaveBeenCalledTimes(1);
  });
});
