import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AuthService, MockEntraIdAuthService } from '../../core/auth/auth.service';
import { Affectation, SaisieTemps } from '../../core/domain/planning.model';
import { Personne } from '../../core/domain/personne.model';
import { Projet } from '../../core/domain/projet.model';
import { MOCK_LATENCE_MS } from '../../core/mock/mock-tokens';
import { provideMockServices } from '../../core/mock/provide-mock-services';
import { AffectationService } from '../../core/services/affectation.service';
import { PersonneService } from '../../core/services/personne.service';
import { ProjetService } from '../../core/services/projet.service';
import { SaisieTempsService } from '../../core/services/saisie-temps.service';
import { TempsPage } from './temps';

/*
 * Contrat DOM de la page Temps (imposé) :
 *  - semaine affichée : [data-testid="temps-semaine"] contient la date du lundi au format JJ/MM/AAAA ;
 *    boutons aria-label « Semaine précédente » et « Semaine suivante » ; semaine courante par défaut.
 *  - badge [data-testid="badge-anticipe"] au texte « Anticipé », présent seulement pour une semaine future.
 *  - en-têtes de jours : [data-testid="temps-entete-jour"] (un par jour ouvré, attribut data-date = AAAA-MM-JJ).
 *  - lignes : .temps-ligne[data-affectation-id="<id>"] (« libre » pour une ligne sans affectation), nom du projet dans .temps-projet.
 *  - cellule : input[data-testid="saisie-AAAA-MM-JJ"] dans la ligne ; placeholder = heures planifiées (String(h), ex. « 4 », « » si 0) ;
 *    value = heures saisies. Enregistrement à l'évènement `change`. Valeur invalide : rien n'est enregistré et aria-invalid="true".
 *  - totaux : [data-testid="total-jour-AAAA-MM-JJ"] et [data-testid="total-semaine"], texte « 8 », « 8 h » ou « 7,5 h ».
 *  - erreur 24 h : [data-testid="temps-erreur"] avec « Le total d'une journée ne peut pas dépasser 24 heures. » ; la valeur n'est pas enregistrée.
 *  - boutons « Valider comme planifié » et « Ajouter une ligne » ; ce dernier révèle <select data-testid="nouvelle-ligne-projet">
 *    dont les options (value = id projet) sont les projets sans affectation de la personne dans la semaine ; choisir une option ajoute la ligne libre.
 */

const ID_BOB = 'aaaaaaaa-0000-0000-0000-000000000002';
const ID_ALICE = 'aaaaaaaa-0000-0000-0000-000000000001';
const LUNDI = '2026-11-23';
const JOURS = ['2026-11-23', '2026-11-24', '2026-11-25', '2026-11-26', '2026-11-27'];
const LUNDI_SUIVANT = '2026-11-30';

const texte = (el: Element | null | undefined): string => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
const lignes = (): HTMLElement[] => Array.from(document.querySelectorAll('.temps-ligne'));
const ligneDe = (id: string | null): HTMLElement | null => document.querySelector(`.temps-ligne[data-affectation-id="${id ?? 'libre'}"]`);
const cellule = (id: string | null, date: string): HTMLInputElement =>
  ligneDe(id)!.querySelector(`input[data-testid="saisie-${date}"]`) as HTMLInputElement;
const bouton = (libelle: string): HTMLButtonElement | undefined =>
  Array.from(document.querySelectorAll('button')).find((b) => texte(b) === libelle || b.getAttribute('aria-label') === libelle);
const total = (testid: string): string => texte(document.querySelector(`[data-testid="${testid}"]`));

let fixture: ComponentFixture<TempsPage>;
let bob: Personne;
let alice: Personne;
let affBob: Affectation[];

const dansSemaine = (a: Affectation, lundi = LUNDI, dimanche = '2026-11-29') => a.dateDebut <= dimanche && a.dateFin >= lundi;

async function stable(): Promise<void> {
  await fixture.whenStable();
  await new Promise<void>((r) => setTimeout(r, 0));
  await fixture.whenStable();
}
async function creer(objectId: string): Promise<void> {
  TestBed.configureTestingModule({
    imports: [TempsPage],
    providers: [
      provideRouter([]), provideMockServices(), { provide: MOCK_LATENCE_MS, useValue: 0 },
      { provide: AuthService, useClass: MockEntraIdAuthService },
    ],
  });
  TestBed.inject(AuthService).login(objectId);
  const personnes = await firstValueFrom(TestBed.inject(PersonneService).list());
  bob = personnes.find((p) => p.email === 'bob.membre@contoso.test')!;
  alice = personnes.find((p) => p.email === 'alice.admin@contoso.test')!;
  affBob = (await firstValueFrom(TestBed.inject(AffectationService).list())).filter((a) => a.personneId === bob.id);
}
async function ouvrir(objectId = ID_BOB): Promise<void> {
  await creer(objectId);
  fixture = TestBed.createComponent(TempsPage);
  document.body.appendChild(fixture.nativeElement);
  await fixture.whenStable();
  await vi.waitFor(() => expect(lignes().length).toBeGreaterThan(0));
}
async function saisir(input: HTMLInputElement, valeur: string): Promise<void> {
  input.value = valeur;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new Event('change', { bubbles: true }));
  await stable();
}
const saisiesDe = async (personneId: string): Promise<SaisieTemps[]> =>
  (await firstValueFrom(TestBed.inject(SaisieTempsService).list())).filter((s) => s.personneId === personneId && s.date >= LUNDI);
const affSemaine = (): Affectation[] => affBob.filter((a) => dansSemaine(a));

describe('TempsPage', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date(2026, 10, 26), toFake: ['Date'] });
    localStorage.clear();
    sessionStorage.clear();
  });
  afterEach(() => {
    fixture?.nativeElement.remove();
    TestBed.resetTestingModule();
    vi.useRealTimers();
  });

  it('F19-C1 affiche la semaine courante, une ligne par affectation et une colonne par jour ouvré', async () => {
    await ouvrir();
    expect(total('temps-semaine')).toContain('23/11/2026');
    const attendues = affSemaine();
    expect(attendues.length).toBeGreaterThanOrEqual(2);
    expect(lignes()).toHaveLength(attendues.length);
    for (const a of attendues) expect(ligneDe(a.id), a.id).not.toBeNull();
    expect(Array.from(document.querySelectorAll('[data-testid="temps-entete-jour"]')).map((e) => e.getAttribute('data-date'))).toEqual(JOURS);
    for (const l of lignes()) expect(l.querySelectorAll('input[data-testid^="saisie-"]')).toHaveLength(5);
  });

  it('F19-C1 la semaine est celle de l utilisateur connecté (Alice voit ses propres affectations)', async () => {
    await ouvrir(ID_ALICE);
    const affAlice = (await firstValueFrom(TestBed.inject(AffectationService).list())).filter((a) => a.personneId === alice.id && dansSemaine(a));
    expect(lignes()).toHaveLength(affAlice.length);
    expect(affAlice.length).not.toBe(affSemaine().length);
    for (const a of affAlice) expect(ligneDe(a.id)).not.toBeNull();
  });

  it('F19-C1 les heures planifiées sont une indication (placeholder) et la valeur est vide sans saisie', async () => {
    await ouvrir();
    for (const a of affSemaine()) {
      for (const j of JOURS) {
        const c = cellule(a.id, j);
        const couvert = j >= a.dateDebut && j <= a.dateFin;
        expect(c.placeholder, `${a.id} ${j}`).toBe(couvert ? String(a.heuresParJour) : '');
        expect(c.value).toBe('');
      }
    }
  });

  it('F19-C1 une saisie existante est affichée dans la cellule', async () => {
    await creer(ID_BOB);
    const a = affSemaine()[0];
    await firstValueFrom(TestBed.inject(SaisieTempsService).create({ personneId: bob.id, projetId: a.projetId, affectationId: a.id, date: '2026-11-24', heures: 3.5 }));
    fixture = TestBed.createComponent(TempsPage);
    document.body.appendChild(fixture.nativeElement);
    await fixture.whenStable();
    await vi.waitFor(() => expect(cellule(a.id, '2026-11-24').value).toBe('3.5'));
    expect(total('total-jour-2026-11-24')).toMatch(/^3,5 ?h?$/);
  });

  it('F19-C2 une saisie valide est enregistrée via SaisieTempsService', async () => {
    await ouvrir();
    const a = affSemaine()[0];
    await saisir(cellule(a.id, '2026-11-25'), '5.25');
    const s = (await saisiesDe(bob.id)).filter((x) => x.affectationId === a.id && x.date === '2026-11-25');
    expect(s).toHaveLength(1);
    expect(s[0]).toMatchObject({ personneId: bob.id, projetId: a.projetId, heures: 5.25 });
  });

  it('F19-C2 modifier une cellule met à jour la saisie sans créer de doublon', async () => {
    await ouvrir();
    const a = affSemaine()[0];
    await saisir(cellule(a.id, '2026-11-25'), '5');
    await saisir(cellule(a.id, '2026-11-25'), '6');
    const s = (await saisiesDe(bob.id)).filter((x) => x.affectationId === a.id && x.date === '2026-11-25');
    expect(s).toHaveLength(1);
    expect(s[0].heures).toBe(6);
  });

  it('F19-C2 une valeur invalide (négative, > 24, hors pas de 0,25) est refusée et non enregistrée', async () => {
    await ouvrir();
    const a = affSemaine()[0];
    for (const v of ['-1', '25', '0.3']) {
      const c = cellule(a.id, '2026-11-25');
      await saisir(c, v);
      expect(c.getAttribute('aria-invalid'), v).toBe('true');
    }
    expect((await saisiesDe(bob.id)).filter((x) => x.date === '2026-11-25')).toHaveLength(0);
  });

  it('F19-C2 0 et 24 sont des valeurs valides', async () => {
    await ouvrir();
    const a = affSemaine()[0];
    await saisir(cellule(a.id, '2026-11-25'), '0');
    await saisir(cellule(a.id, '2026-11-26'), '24');
    const s = await saisiesDe(bob.id);
    expect(s.find((x) => x.date === '2026-11-25')?.heures).toBe(0);
    expect(s.find((x) => x.date === '2026-11-26')?.heures).toBe(24);
  });

  it('F19-C2 « Valider comme planifié » recopie le planifié en réalisé pour la semaine, sans doublon au second clic', async () => {
    await ouvrir();
    bouton('Valider comme planifié')!.click();
    await stable();
    const attendu = affSemaine().flatMap((a) => JOURS.filter((j) => j >= a.dateDebut && j <= a.dateFin).map((j) => ({ a, j })));
    await vi.waitFor(async () => expect((await saisiesDe(bob.id)).length).toBe(attendu.length));
    const s = (await saisiesDe(bob.id)).filter((x) => x.date <= '2026-11-29');
    for (const { a, j } of attendu) {
      expect(s.find((x) => x.affectationId === a.id && x.date === j)?.heures, `${a.id} ${j}`).toBe(a.heuresParJour);
      expect(Number(cellule(a.id, j).value)).toBe(a.heuresParJour);
    }
    bouton('Valider comme planifié')!.click();
    await stable();
    expect((await saisiesDe(bob.id)).filter((x) => x.date <= '2026-11-29')).toHaveLength(attendu.length);
  });

  it('F19-C3 « Ajouter une ligne » propose les projets sans affectation et crée une ligne libre', async () => {
    await ouvrir();
    bouton('Ajouter une ligne')!.click();
    await stable();
    const select = document.querySelector('[data-testid="nouvelle-ligne-projet"]') as HTMLSelectElement;
    expect(select).not.toBeNull();
    const valeurs = Array.from(select.options).map((o) => o.value).filter((v) => v);
    const projetsAffectes = new Set(affSemaine().map((a) => a.projetId));
    expect(valeurs.length).toBeGreaterThan(0);
    for (const v of valeurs) expect(projetsAffectes.has(v), v).toBe(false);
    const projets: Projet[] = await firstValueFrom(TestBed.inject(ProjetService).list());
    select.value = valeurs[0];
    select.dispatchEvent(new Event('change', { bubbles: true }));
    await stable();
    expect(ligneDe(null)).not.toBeNull();
    expect(texte(ligneDe(null)!.querySelector('.temps-projet'))).toContain(projets.find((p) => p.id === valeurs[0])!.nom);
  });

  it('F19-C3 la saisie sur une ligne libre est enregistrée avec affectationId null', async () => {
    await ouvrir();
    bouton('Ajouter une ligne')!.click();
    await stable();
    const select = document.querySelector('[data-testid="nouvelle-ligne-projet"]') as HTMLSelectElement;
    const projetId = Array.from(select.options).map((o) => o.value).filter((v) => v)[0];
    select.value = projetId;
    select.dispatchEvent(new Event('change', { bubbles: true }));
    await stable();
    await saisir(cellule(null, '2026-11-24'), '2');
    const s = (await saisiesDe(bob.id)).filter((x) => x.date === '2026-11-24');
    expect(s).toHaveLength(1);
    expect(s[0]).toMatchObject({ affectationId: null, projetId, heures: 2 });
  });

  it('F19-C4 affiche le total par jour et par semaine', async () => {
    await ouvrir();
    const [a1, a2] = affSemaine();
    await saisir(cellule(a1.id, '2026-11-24'), '5');
    await saisir(cellule(a2.id, '2026-11-24'), '2.5');
    await saisir(cellule(a1.id, '2026-11-25'), '4');
    expect(total('total-jour-2026-11-24')).toMatch(/^7,5 ?h?$/);
    expect(total('total-jour-2026-11-25')).toMatch(/^4 ?h?$/);
    expect(total('total-jour-2026-11-23')).toMatch(/^0 ?h?$/);
    expect(total('total-semaine')).toMatch(/^11,5 ?h?$/);
  });

  it('F19-C4 un total de jour supérieur à 24 h est refusé avec le message du CDC', async () => {
    await ouvrir();
    const [a1, a2] = affSemaine();
    await saisir(cellule(a1.id, '2026-11-24'), '20');
    await saisir(cellule(a2.id, '2026-11-24'), '5');
    expect(texte(document.querySelector('[data-testid="temps-erreur"]'))).toBe("Le total d'une journée ne peut pas dépasser 24 heures.");
    const s = (await saisiesDe(bob.id)).filter((x) => x.date === '2026-11-24');
    expect(s).toHaveLength(1);
    expect(s[0].heures).toBe(20);
    expect(total('total-jour-2026-11-24')).toMatch(/^20 ?h?$/);
  });

  it('F19-C4 un total de jour exactement égal à 24 h est accepté, sans message', async () => {
    await ouvrir();
    const [a1, a2] = affSemaine();
    await saisir(cellule(a1.id, '2026-11-24'), '20');
    await saisir(cellule(a2.id, '2026-11-24'), '4');
    expect(document.querySelector('[data-testid="temps-erreur"]')).toBeNull();
    expect(total('total-jour-2026-11-24')).toMatch(/^24 ?h?$/);
  });

  it('F19-cas-limite semaine suivante marquée « Anticipé », saisie autorisée, retour par « Semaine précédente »', async () => {
    await ouvrir();
    expect(document.querySelector('[data-testid="badge-anticipe"]')).toBeNull();
    bouton('Semaine suivante')!.click();
    await stable();
    expect(total('temps-semaine')).toContain('30/11/2026');
    expect(texte(document.querySelector('[data-testid="badge-anticipe"]'))).toBe('Anticipé');
    const suivante = affBob.filter((a) => dansSemaine(a, LUNDI_SUIVANT, '2026-12-06'));
    expect(suivante.length).toBeGreaterThan(0);
    await saisir(cellule(suivante[0].id, '2026-12-01'), '3');
    expect((await saisiesDe(bob.id)).find((x) => x.date === '2026-12-01')?.heures).toBe(3);
    bouton('Semaine précédente')!.click();
    await stable();
    expect(total('temps-semaine')).toContain('23/11/2026');
    expect(document.querySelector('[data-testid="badge-anticipe"]')).toBeNull();
  });

  it('F19-C1 la semaine précédente affiche les saisies passées du jeu de démo', async () => {
    await ouvrir();
    bouton('Semaine précédente')!.click();
    await stable();
    expect(total('temps-semaine')).toContain('16/11/2026');
    const remplies = Array.from(document.querySelectorAll<HTMLInputElement>('.temps-ligne input[data-testid^="saisie-"]')).filter((i) => i.value !== '');
    expect(remplies.length).toBeGreaterThan(0);
  });
});
