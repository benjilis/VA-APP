import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideRouter } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AuthService, MockEntraIdAuthService } from '../../../../../core/auth/auth.service';
import { MOCK_USERS } from '../../../../../core/auth/mock-users';
import { Id } from '../../../../../core/domain/commun.model';
import { Projet, Tache } from '../../../../../core/domain/projet.model';
import { MOCK_LATENCE_MS } from '../../../../../core/mock/mock-tokens';
import { provideMockServices } from '../../../../../core/mock/provide-mock-services';
import { NotificationService } from '../../../../../core/notifications/notification.service';
import { ProjetService } from '../../../../../core/services/projet.service';
import { TacheService } from '../../../../../core/services/tache.service';
import { CascadeService } from './cascade.service';

const norm = (s: string | null | undefined): string => (s ?? '').replace(/\s+/g, ' ').trim();
const pause = (ms = 0): Promise<void> => new Promise((r) => setTimeout(r, ms));
const bouton = (libelle: string): HTMLButtonElement | undefined =>
  Array.from(document.querySelectorAll('button')).find((b) => norm(b.textContent) === libelle);
const dialogueOuvert = (): boolean => document.querySelector('mat-dialog-container, .mat-mdc-dialog-container') !== null;

const MSG_2 = 'Décaler 2 tâche(s) dépendante(s) pour respecter les dépendances ?';

interface Action { libelle: string; executer: () => void; dureeMs?: number }

/** Semaine du 23/11/2026 : A (23-25) -> B (26-27) -> C (28-30) ; D indépendante. */
interface Monde { projet: Projet; a: Tache; b: Tache; c: Tache; d: Tache }

const tacheDe = (projetId: Id, nom: string, dateDebut: string, dateFin: string, predecesseurIds: Id[] = []): Omit<Tache, 'id'> => ({
  projetId, phaseId: null, nom, personneId: null, dateDebut, dateFin, heuresEstimees: 8, statut: 'a_faire', predecesseurIds,
});

async function creerMonde(): Promise<Monde> {
  const projet = await firstValueFrom(TestBed.inject(ProjetService).create({
    nom: 'Projet cascade', client: 'Client', couleur: '#2563eb', chefDeProjetId: null, statut: 'confirme',
    dateDebut: '2026-11-02', dateFin: '2027-01-29', typeBudget: 'aucun', budget: 0, facturable: true, description: '',
  }));
  const t = TestBed.inject(TacheService);
  const a = await firstValueFrom(t.create(tacheDe(projet.id, 'A', '2026-11-23', '2026-11-25')));
  const b = await firstValueFrom(t.create(tacheDe(projet.id, 'B', '2026-11-26', '2026-11-27', [a.id])));
  const c = await firstValueFrom(t.create(tacheDe(projet.id, 'C', '2026-11-28', '2026-11-30', [b.id])));
  const d = await firstValueFrom(t.create(tacheDe(projet.id, 'D', '2026-11-23', '2026-11-24')));
  return { projet, a, b, c, d };
}

const lire = async (id: Id): Promise<Tache> => (await firstValueFrom(TestBed.inject(TacheService).list())).find((x) => x.id === id)!;
const dates = (t: Tache): string[] => [t.dateDebut, t.dateFin];

describe('CascadeService', () => {
  let monde: Monde;
  let service: CascadeService;
  let succes: ReturnType<typeof vi.spyOn>;

  beforeEach(async () => {
    localStorage.clear();
    sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]), provideMockServices(), { provide: MOCK_LATENCE_MS, useValue: 0 },
        { provide: AuthService, useClass: MockEntraIdAuthService },
      ],
    });
    TestBed.inject(AuthService).login(MOCK_USERS[0].objectId);
    monde = await creerMonde();
    service = TestBed.inject(CascadeService);
    succes = vi.spyOn(TestBed.inject(NotificationService), 'succes').mockImplementation(() => undefined);
  });
  afterEach(() => {
    TestBed.inject(MatDialog).closeAll();
    TestBed.resetTestingModule();
    document.body.innerHTML = '';
    localStorage.clear();
    sessionStorage.clear();
  });

  /** Lance appliquer et clique le bouton demandé du dialogue de confirmation. */
  async function appliquerEtCliquer(avant: Tache, apres: Tache, libelle: string): Promise<number> {
    const promesse = service.appliquer(avant, apres);
    await vi.waitFor(() => expect(bouton(libelle), `bouton « ${libelle} »`).toBeDefined());
    bouton(libelle)!.click();
    return promesse;
  }

  it('F27-C1 fin repoussée avec conflit : la confirmation « Décaler N tâche(s)… » propose « Décaler » et « Ne pas décaler »', async () => {
    const apres = { ...monde.a, dateFin: '2026-11-27' };
    const promesse = service.appliquer(monde.a, apres);
    await vi.waitFor(() => expect(dialogueOuvert()).toBe(true));
    expect(norm(document.body.textContent)).toContain(MSG_2);
    expect(bouton('Décaler')).toBeDefined();
    expect(bouton('Ne pas décaler')).toBeDefined();
    bouton('Ne pas décaler')!.click();
    await promesse;
  });

  it('F27-C1 fin repoussée sans successeur : aucune confirmation, la tâche est enregistrée, renvoie 0', async () => {
    const apres = { ...monde.d, dateFin: '2026-11-25' };
    expect(await service.appliquer(monde.d, apres)).toBe(0);
    expect(dialogueOuvert()).toBe(false);
    expect((await lire(monde.d.id)).dateFin).toBe('2026-11-25');
    expect(succes).not.toHaveBeenCalled();
  });

  it('F27-C1 fin repoussée sans conflit (dernière tâche de la chaîne) : aucune confirmation, renvoie 0', async () => {
    const apres = { ...monde.c, dateFin: '2026-12-10' };
    expect(await service.appliquer(monde.c, apres)).toBe(0);
    expect(dialogueOuvert()).toBe(false);
  });

  it('F27-C2 « Décaler » : successeurs déplacés récursivement, durée conservée, renvoie N, tâche modifiée enregistrée', async () => {
    const apres = { ...monde.a, dateFin: '2026-11-27' };
    const n = await appliquerEtCliquer(monde.a, apres, 'Décaler');
    expect(n).toBe(2);
    expect(dates(await lire(monde.a.id))).toEqual(['2026-11-23', '2026-11-27']);
    expect(dates(await lire(monde.b.id))).toEqual(['2026-11-28', '2026-11-29']);
    expect(dates(await lire(monde.c.id))).toEqual(['2026-11-30', '2026-12-02']);
    expect(dates(await lire(monde.d.id))).toEqual(['2026-11-23', '2026-11-24']);
  });

  it('F27-C2 cas limite : fin repoussée au 26/11, B (26-27) passe au 27-28 et C est entraînée', async () => {
    const apres = { ...monde.a, dateFin: '2026-11-26' };
    const n = await appliquerEtCliquer(monde.a, apres, 'Décaler');
    expect(n).toBe(2);
    expect(dates(await lire(monde.b.id))).toEqual(['2026-11-27', '2026-11-28']);
    expect(dates(await lire(monde.c.id))).toEqual(['2026-11-29', '2026-12-01']);
  });

  it('F27-C3 « Ne pas décaler » : seule la tâche modifiée change, renvoie 0, pas de notification de cascade', async () => {
    const apres = { ...monde.a, dateFin: '2026-11-27' };
    const n = await appliquerEtCliquer(monde.a, apres, 'Ne pas décaler');
    expect(n).toBe(0);
    expect(dates(await lire(monde.a.id))).toEqual(['2026-11-23', '2026-11-27']);
    expect(dates(await lire(monde.b.id))).toEqual(['2026-11-26', '2026-11-27']);
    expect(dates(await lire(monde.c.id))).toEqual(['2026-11-28', '2026-11-30']);
    expect(succes).not.toHaveBeenCalled();
  });

  it('F27-C4 avancer une tâche (fin plus tôt) : rien d autre ne bouge, aucune confirmation, renvoie 0', async () => {
    const apres = { ...monde.a, dateFin: '2026-11-24' };
    expect(await service.appliquer(monde.a, apres)).toBe(0);
    expect(dialogueOuvert()).toBe(false);
    expect((await lire(monde.a.id)).dateFin).toBe('2026-11-24');
    expect(dates(await lire(monde.b.id))).toEqual(['2026-11-26', '2026-11-27']);
    expect(succes).not.toHaveBeenCalled();
  });

  it('F27-C4 modification sans changement de fin (début seul) : pas de cascade, renvoie 0', async () => {
    const apres = { ...monde.a, dateDebut: '2026-11-24' };
    expect(await service.appliquer(monde.a, apres)).toBe(0);
    expect(dialogueOuvert()).toBe(false);
    expect((await lire(monde.a.id)).dateDebut).toBe('2026-11-24');
  });

  it('F27-C5 après « Décaler » : notification « 2 tâche(s) décalée(s). » avec action « Annuler » de 5 s', async () => {
    await appliquerEtCliquer(monde.a, { ...monde.a, dateFin: '2026-11-27' }, 'Décaler');
    expect(succes).toHaveBeenCalledTimes(1);
    const [message, action] = succes.mock.calls[0] as [string, Action];
    expect(message).toBe('2 tâche(s) décalée(s).');
    expect(action.libelle).toBe('Annuler');
    expect(action.dureeMs).toBe(5000);
  });

  it('F27-C5 « Annuler » restaure la tâche modifiée ET les successeurs à leurs valeurs d avant', async () => {
    await appliquerEtCliquer(monde.a, { ...monde.a, dateFin: '2026-11-27' }, 'Décaler');
    const action = (succes.mock.calls[0] as [string, Action])[1];
    action.executer();
    await vi.waitFor(async () => {
      expect(dates(await lire(monde.a.id))).toEqual(['2026-11-23', '2026-11-25']);
      expect(dates(await lire(monde.b.id))).toEqual(['2026-11-26', '2026-11-27']);
      expect(dates(await lire(monde.c.id))).toEqual(['2026-11-28', '2026-11-30']);
    });
    await pause(10);
  });

  it('F27-C5 « Ne pas décaler » ne produit aucune notification de cascade', async () => {
    await appliquerEtCliquer(monde.a, { ...monde.a, dateFin: '2026-11-27' }, 'Ne pas décaler');
    expect(succes).not.toHaveBeenCalled();
  });
});
