import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideRouter } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AuthService, MockEntraIdAuthService } from '../../core/auth/auth.service';
import { MOCK_USERS } from '../../core/auth/mock-users';
import { Conge } from '../../core/domain/planning.model';
import { MOCK_LATENCE_MS } from '../../core/mock/mock-tokens';
import { provideMockServices } from '../../core/mock/provide-mock-services';
import { CongeService } from '../../core/services/conge.service';
import { PersonneService } from '../../core/services/personne.service';
import { CongeFormulaire } from './conge-formulaire';
import { CongesPage } from './conges';

/*
 * API imposée (F24-C6) : pour un utilisateur sans le droit « approuver_conges » (Membre) :
 *  - aucun onglet (role="tab") « À approuver », aucun bouton [aria-label^="Approuver le congé"] / [aria-label^="Refuser le congé"]
 *  - la liste [data-testid="liste-tous"] ne contient que SES congés (.conge-personne = son nom)
 * Formulaire CongeFormulaire : pour qui n'a pas le droit « saisir_pour_autrui » (Membre, Chef de projet),
 *  mat-select[formcontrolname="personneId"] est désactivé (aria-disabled="true") et affiche son propre nom.
 *  L'Admin garde un select actif.
 */
const ALICE = 0;
const BOB = 1;
const CAMILLE = 2;

const attendre = () => new Promise<void>((r) => setTimeout(r, 0));
const texte = (el: Element | null | undefined): string => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
const lignes = (liste: string): HTMLElement[] =>
  Array.from(document.querySelectorAll(`[data-testid="${liste}"] [data-testid="conge-ligne"]`));
const onglets = (): string[] => Array.from(document.querySelectorAll('[role="tab"]')).map((t) => texte(t));
const boutonTexte = (libelle: string): HTMLButtonElement | undefined =>
  Array.from(document.querySelectorAll('button')).find((b) => texte(b) === libelle);

async function preparer(compte: number): Promise<void> {
  localStorage.clear();
  sessionStorage.clear();
  TestBed.configureTestingModule({
    imports: [CongesPage],
    providers: [
      provideRouter([]),
      provideMockServices(),
      { provide: MOCK_LATENCE_MS, useValue: 0 },
      { provide: AuthService, useClass: MockEntraIdAuthService },
    ],
  });
  TestBed.inject(AuthService).login(MOCK_USERS[compte].objectId);
  // Un congé en attente pour Bob, un pour Alice : de quoi distinguer « mes congés » des autres.
  const personnes = await firstValueFrom(TestBed.inject(PersonneService).list());
  const base = { type: 'conges_payes', heuresParJour: null, statut: 'en_attente', note: '', motifRefus: null } as const;
  const svc = TestBed.inject(CongeService);
  const bob = personnes.find((p) => p.email === MOCK_USERS[BOB].email)!;
  const alice = personnes.find((p) => p.email === MOCK_USERS[ALICE].email)!;
  await firstValueFrom(svc.create({ ...base, personneId: bob.id, dateDebut: '2027-03-01', dateFin: '2027-03-02' } as Omit<Conge, 'id'>));
  await firstValueFrom(svc.create({ ...base, personneId: alice.id, dateDebut: '2027-03-08', dateFin: '2027-03-09' } as Omit<Conge, 'id'>));
}
async function ouvrirPage(): Promise<void> {
  const fixture = TestBed.createComponent(CongesPage);
  document.body.appendChild(fixture.nativeElement);
  await fixture.whenStable();
  await vi.waitFor(() => expect(lignes('liste-tous').length).toBeGreaterThan(0));
}
async function ouvrirFormulaire(): Promise<HTMLElement> {
  TestBed.inject(MatDialog).open(CongeFormulaire, { data: { conge: null } });
  await vi.waitFor(() => expect(document.querySelector('app-conge-formulaire')).not.toBeNull());
  await attendre();
  await attendre();
  return document.querySelector('app-conge-formulaire') as HTMLElement;
}
const selectPersonne = (hote: HTMLElement): HTMLElement => hote.querySelector('mat-select[formcontrolname="personneId"]') as HTMLElement;

describe('Page Congés et formulaire : droits (F24)', () => {
  afterEach(() => {
    TestBed.inject(MatDialog).closeAll();
    TestBed.resetTestingModule();
    document.body.innerHTML = '';
    localStorage.clear();
    sessionStorage.clear();
  });

  it("F24-C6 Bob (Membre) n'a pas d'onglet « À approuver »", async () => {
    await preparer(BOB);
    await ouvrirPage();
    expect(onglets().some((t) => t.includes('À approuver'))).toBe(false);
    expect(document.querySelector('[data-testid="liste-a-approuver"]')).toBeNull();
  });

  it('F24-C6 Bob ne voit aucun bouton Approuver / Refuser', async () => {
    await preparer(BOB);
    await ouvrirPage();
    expect(document.querySelectorAll('[aria-label^="Approuver le congé"], [aria-label^="Refuser le congé"]')).toHaveLength(0);
  });

  it('F24-C6 la liste « Tous les congés » de Bob ne montre que ses congés', async () => {
    await preparer(BOB);
    await ouvrirPage();
    const noms = lignes('liste-tous').map((l) => texte(l.querySelector('.conge-personne')));
    expect(noms.length).toBeGreaterThan(0);
    expect(new Set(noms)).toEqual(new Set(['Bob Membre']));
  });

  it("F24-C6 Camille (Chef de projet) a l'onglet « À approuver » et les boutons Approuver / Refuser", async () => {
    await preparer(CAMILLE);
    await ouvrirPage();
    const onglet = Array.from(document.querySelectorAll<HTMLElement>('[role="tab"]')).find((t) => texte(t).includes('À approuver'));
    expect(onglet).toBeDefined();
    onglet!.click();
    await attendre();
    await attendre();
    expect(document.querySelectorAll('[aria-label^="Approuver le congé"]').length).toBeGreaterThan(0);
    expect(document.querySelectorAll('[aria-label^="Refuser le congé"]').length).toBeGreaterThan(0);
  });

  it('F24-C6 Alice (Admin) : onglet « À approuver » présent et liste de tous les congés inchangée', async () => {
    await preparer(ALICE);
    await ouvrirPage();
    expect(onglets().some((t) => t.includes('À approuver'))).toBe(true);
    const noms = new Set(lignes('liste-tous').map((l) => texte(l.querySelector('.conge-personne'))));
    expect(noms.size).toBeGreaterThan(1);
  });

  it('F24-C6 le bouton « Nouveau congé » reste disponible pour Bob', async () => {
    await preparer(BOB);
    await ouvrirPage();
    expect(boutonTexte('Nouveau congé')).toBeDefined();
  });

  it('F24-C6 formulaire : pour Bob, le champ personne est désactivé et fixé sur Bob Membre', async () => {
    await preparer(BOB);
    const hote = await ouvrirFormulaire();
    const select = selectPersonne(hote);
    expect(select.getAttribute('aria-disabled')).toBe('true');
    expect(texte(select.querySelector('.mat-mdc-select-value'))).toBe('Bob Membre');
  });

  it('F24-C6 formulaire : pour Camille (saisir pour autrui = Admin seul), le champ personne est désactivé sur Camille Lefèvre', async () => {
    await preparer(CAMILLE);
    const hote = await ouvrirFormulaire();
    const select = selectPersonne(hote);
    expect(select.getAttribute('aria-disabled')).toBe('true');
    expect(texte(select.querySelector('.mat-mdc-select-value'))).toBe('Camille Lefèvre');
  });

  it('F24-C6 formulaire : pour Alice (Admin), le champ personne reste actif', async () => {
    await preparer(ALICE);
    const hote = await ouvrirFormulaire();
    expect(selectPersonne(hote).getAttribute('aria-disabled')).not.toBe('true');
  });
});
