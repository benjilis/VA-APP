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
import { TacheFormulaire } from './tache-formulaire';

const norm = (s: string | null | undefined): string => (s ?? '').replace(/\s+/g, ' ').trim();
const pause = (ms = 0): Promise<void> => new Promise((r) => setTimeout(r, ms));
const bouton = (libelle: string): HTMLButtonElement | undefined =>
  Array.from(document.querySelectorAll('button')).find((b) => norm(b.getAttribute('aria-label') ?? b.textContent) === libelle);
const MSG_CASCADE = /Décaler \d+ tâche\(s\) dépendante\(s\) pour respecter les dépendances \?/;

function champ(libelle: string): HTMLInputElement {
  const parAria = document.querySelector<HTMLInputElement>(`[aria-label="${libelle}"]`);
  if (parAria) return parAria;
  for (const l of Array.from(document.querySelectorAll('label'))) {
    if (norm(l.textContent).replace(/\s*\*$/, '') !== libelle) continue;
    const cible = l.htmlFor ? document.getElementById(l.htmlFor) : l.querySelector<HTMLElement>('input');
    if (cible) return cible as HTMLInputElement;
  }
  throw new Error(`Champ introuvable : « ${libelle} »`);
}
async function saisir(libelle: string, valeur: string): Promise<void> {
  const el = champ(libelle);
  el.value = valeur;
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
  el.dispatchEvent(new Event('blur', { bubbles: true }));
  await pause();
}
async function enregistrer(): Promise<void> {
  const b = bouton('Enregistrer');
  expect(b, 'bouton « Enregistrer »').toBeDefined();
  b!.click();
  await pause(10);
}

interface Monde { projet: Projet; a: Tache; b: Tache; c: Tache }
const tacheDe = (projetId: Id, nom: string, dateDebut: string, dateFin: string, predecesseurIds: Id[] = []): Omit<Tache, 'id'> => ({
  projetId, phaseId: null, nom, personneId: null, dateDebut, dateFin, heuresEstimees: 8, statut: 'a_faire', predecesseurIds,
});
async function creerMonde(): Promise<Monde> {
  const projet = await firstValueFrom(TestBed.inject(ProjetService).create({
    nom: 'Projet cascade formulaire', client: 'Client', couleur: '#2563eb', chefDeProjetId: null, statut: 'confirme',
    dateDebut: '2026-11-02', dateFin: '2027-01-29', typeBudget: 'aucun', budget: 0, facturable: true, description: '',
  }));
  const t = TestBed.inject(TacheService);
  const a = await firstValueFrom(t.create(tacheDe(projet.id, 'A', '2026-11-23', '2026-11-25')));
  const b = await firstValueFrom(t.create(tacheDe(projet.id, 'B', '2026-11-26', '2026-11-27', [a.id])));
  const c = await firstValueFrom(t.create(tacheDe(projet.id, 'C', '2026-11-28', '2026-11-30', [b.id])));
  return { projet, a, b, c };
}
async function ouvrir(tache: Tache | null, projetId: Id): Promise<void> {
  TestBed.inject(MatDialog).open(TacheFormulaire, { data: { tache, projetId } });
  await vi.waitFor(() => expect(document.querySelector('mat-dialog-container, .mat-mdc-dialog-container')).not.toBeNull());
  await pause(20);
}
const lire = async (id: Id): Promise<Tache> => (await firstValueFrom(TestBed.inject(TacheService).list())).find((x) => x.id === id)!;
const dates = (t: Tache): string[] => [t.dateDebut, t.dateFin];
const textes = (): string => norm(document.body.textContent);
const notifsCascade = (spy: { mock: { calls: unknown[][] } }): unknown[][] => spy.mock.calls.filter((c) => String(c[0]).includes('décalée'));

describe('TacheFormulaire — cascade (F27)', () => {
  let monde: Monde;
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
    succes = vi.spyOn(TestBed.inject(NotificationService), 'succes').mockImplementation(() => undefined);
  });
  afterEach(() => {
    TestBed.inject(MatDialog).closeAll();
    TestBed.resetTestingModule();
    document.body.innerHTML = '';
    localStorage.clear();
    sessionStorage.clear();
  });

  it('F27-C1 modifier une tâche en repoussant sa fin au-delà du début d un successeur affiche la confirmation avec « Décaler » et « Ne pas décaler »', async () => {
    await ouvrir(monde.a, monde.projet.id);
    await saisir('Date de fin', '2026-11-27');
    await enregistrer();
    await vi.waitFor(() => expect(textes()).toMatch(MSG_CASCADE));
    expect(textes()).toContain('Décaler 2 tâche(s) dépendante(s) pour respecter les dépendances ?');
    expect(bouton('Décaler')).toBeDefined();
    expect(bouton('Ne pas décaler')).toBeDefined();
  });

  it('F27-C2 « Décaler » depuis le formulaire : successeurs décalés, durée conservée, notification « 2 tâche(s) décalée(s). »', async () => {
    await ouvrir(monde.a, monde.projet.id);
    await saisir('Date de fin', '2026-11-27');
    await enregistrer();
    await vi.waitFor(() => expect(bouton('Décaler')).toBeDefined());
    bouton('Décaler')!.click();
    await vi.waitFor(async () => expect(dates(await lire(monde.c.id))).toEqual(['2026-11-30', '2026-12-02']));
    expect(dates(await lire(monde.a.id))).toEqual(['2026-11-23', '2026-11-27']);
    expect(dates(await lire(monde.b.id))).toEqual(['2026-11-28', '2026-11-29']);
    expect(succes.mock.calls.some((c: unknown[]) => c[0] === '2 tâche(s) décalée(s).')).toBe(true);
  });

  it('F27-C3 « Ne pas décaler » depuis le formulaire : seule la tâche modifiée change', async () => {
    await ouvrir(monde.a, monde.projet.id);
    await saisir('Date de fin', '2026-11-27');
    await enregistrer();
    await vi.waitFor(() => expect(bouton('Ne pas décaler')).toBeDefined());
    bouton('Ne pas décaler')!.click();
    await vi.waitFor(async () => expect((await lire(monde.a.id)).dateFin).toBe('2026-11-27'));
    expect(dates(await lire(monde.b.id))).toEqual(['2026-11-26', '2026-11-27']);
    expect(dates(await lire(monde.c.id))).toEqual(['2026-11-28', '2026-11-30']);
    expect(notifsCascade(succes)).toEqual([]);
  });

  it('F27-C4 modification qui avance la fin : aucune confirmation, successeurs inchangés', async () => {
    await ouvrir(monde.a, monde.projet.id);
    await saisir('Date de fin', '2026-11-24');
    await enregistrer();
    await vi.waitFor(async () => expect((await lire(monde.a.id)).dateFin).toBe('2026-11-24'));
    await pause(20);
    expect(textes()).not.toMatch(MSG_CASCADE);
    expect(dates(await lire(monde.b.id))).toEqual(['2026-11-26', '2026-11-27']);
  });

  it('F27-C1 création d une tâche : aucune cascade, aucune confirmation', async () => {
    await ouvrir(null, monde.projet.id);
    await saisir('Nom', 'Nouvelle');
    await saisir('Date de début', '2026-11-23');
    await saisir('Date de fin', '2026-12-10');
    await saisir('Heures estimées', '8');
    await enregistrer();
    await vi.waitFor(async () =>
      expect((await firstValueFrom(TestBed.inject(TacheService).list())).some((t) => t.nom === 'Nouvelle')).toBe(true));
    await pause(20);
    expect(textes()).not.toMatch(MSG_CASCADE);
    expect(notifsCascade(succes)).toEqual([]);
  });
});
