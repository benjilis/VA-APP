import { TestBed } from '@angular/core/testing';
import { NotificationService } from './notification.service';

/** Texte visible des notifications : la surcouche (overlay) de Material est rattachée à document.body. */
const texteAffiche = (): string => document.body.textContent ?? '';

describe('NotificationService', () => {
  let service: NotificationService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(NotificationService);
  });
  afterEach(() => {
    TestBed.resetTestingModule();
    document.querySelectorAll('.cdk-overlay-container').forEach((e) => (e.textContent = ''));
  });

  it('F02-C7 erreur() sans argument affiche « Une erreur est survenue. Réessayez. »', async () => {
    service.erreur();
    await vi.waitFor(() => expect(texteAffiche()).toContain('Une erreur est survenue. Réessayez.'));
  });

  it('F02-C7 erreur(message) affiche le message fourni et non le message par défaut', async () => {
    service.erreur('Échec spécifique du test');
    await vi.waitFor(() => expect(texteAffiche()).toContain('Échec spécifique du test'));
    expect(texteAffiche()).not.toContain('Une erreur est survenue. Réessayez.');
  });

  it('F02-C7 succes(message) affiche le message', async () => {
    service.succes('Enregistré avec succès');
    await vi.waitFor(() => expect(texteAffiche()).toContain('Enregistré avec succès'));
  });
});
