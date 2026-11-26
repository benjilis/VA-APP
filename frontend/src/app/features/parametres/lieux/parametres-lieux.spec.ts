import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { MOCK_LATENCE_MS } from '../../../core/mock/mock-tokens';
import { provideMockServices } from '../../../core/mock/provide-mock-services';
import { JourFerieService } from '../../../core/services/jour-ferie.service';
import { LieuService } from '../../../core/services/lieu.service';
import { PersonneService } from '../../../core/services/personne.service';
import { formatFr } from '../../../core/utils/dates';
import { ParametresLieux } from './parametres-lieux';

const MSG_DOUBLON = 'Un jour férié existe déjà à cette date pour ce lieu.';

const norm = (s: string | null | undefined): string => (s ?? '').replace(/[\s\u00a0\u202f]+/g, ' ').trim();
const pause = (ms = 0): Promise<void> => new Promise((r) => setTimeout(r, ms));
const texteDoc = (): string => norm(document.body.textContent);

function champ(libelle: string): HTMLInputElement {
  const parAria = document.querySelector<HTMLInputElement>(`[aria-label="${libelle}"]`);
  if (parAria) return parAria;
  for (const l of Array.from(document.querySelectorAll('label'))) {
    if (norm(l.textContent).replace(/\s*\*$/, '') !== libelle) continue;
    const cible = l.htmlFor ? document.getElementById(l.htmlFor) : l.querySelector('input');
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
/** Bouton dont le libellé (aria-label ou texte) vaut `libelle`, ou commence par `libelle` + espace, dans `racine`. */
function bouton(libelle: string, racine: ParentNode = document, exact = true): HTMLButtonElement | undefined {
  return Array.from(racine.querySelectorAll('button')).find((b) => {
    const t = norm(b.getAttribute('aria-label') ?? b.textContent);
    return exact ? t === libelle : t === libelle || t.startsWith(`${libelle} `);
  });
}
async function cliquer(b: HTMLElement | undefined, nom: string): Promise<void> {
  expect(b, nom).toBeDefined();
  b!.click();
  await pause(10);
}
/** Si une boîte de confirmation s'ouvre, la valide (le brief laisse libre le choix d'en afficher une). */
async function confirmerSiDemande(): Promise<void> {
  await pause(50);
  const c = Array.from(document.querySelectorAll('mat-dialog-container button, .mat-mdc-dialog-container button'))
    .find((b) => norm(b.textContent) === 'Confirmer') as HTMLElement | undefined;
  if (c) {
    c.click();
    await pause(20);
  }
}

const lignesLieux = (): HTMLElement[] => Array.from(document.querySelectorAll<HTMLElement>('[data-testid="lieu"]'));
const ligneLieu = (nom: string): HTMLElement => {
  const l = lignesLieux().find((x) => norm(x.textContent).includes(nom));
  if (!l) throw new Error(`Lieu introuvable dans la liste : ${nom}`);
  return l;
};
const lignesFeries = (): HTMLElement[] => Array.from(document.querySelectorAll<HTMLElement>('[data-testid="jour-ferie"]'));
const lieux = (): Promise<{ id: string; nom: string }[]> => firstValueFrom(TestBed.inject(LieuService).list());
const feries = () => firstValueFrom(TestBed.inject(JourFerieService).list());
const lieuNomme = async (nom: string) => (await lieux()).find((l) => l.nom === nom)!;

async function creer(): Promise<ComponentFixture<ParametresLieux>> {
  TestBed.configureTestingModule({
    imports: [ParametresLieux],
    providers: [provideRouter([]), provideMockServices(), { provide: MOCK_LATENCE_MS, useValue: 0 }],
  });
  const fixture = TestBed.createComponent(ParametresLieux);
  document.body.appendChild(fixture.nativeElement);
  await fixture.whenStable();
  await vi.waitFor(() => expect(lignesLieux().length).toBeGreaterThan(0));
  return fixture;
}
async function selectionner(nom: string): Promise<void> {
  ligneLieu(nom).click();
  const lieu = await lieuNomme(nom);
  const attendus = (await feries()).filter((f) => f.lieuId === lieu.id).length;
  await vi.waitFor(() => expect(lignesFeries()).toHaveLength(attendus));
}
async function ajouterFerie(date: string, libelle: string): Promise<void> {
  await saisir('Date du jour férié', date);
  await saisir('Libellé du jour férié', libelle);
  await cliquer(bouton('Ajouter un jour férié'), 'bouton « Ajouter un jour férié »');
}

describe('ParametresLieux (onglet « lieux »)', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => {
    TestBed.resetTestingModule();
    document.body.innerHTML = '';
    localStorage.clear();
  });

  // --- Lieux (F06-C2) ---------------------------------------------------------------------------
  it('F06-C2 liste les lieux du jeu de démo (France, Belgique)', async () => {
    await creer();
    expect(lignesLieux().map((l) => norm(l.textContent)).join('|')).toContain('France');
    expect(lignesLieux().map((l) => norm(l.textContent)).join('|')).toContain('Belgique');
    expect(lignesLieux()).toHaveLength((await lieux()).length);
  });

  it('F06-C2 crée un lieu (saisie du nom puis « Ajouter un lieu »)', async () => {
    await creer();
    await saisir('Nom du nouveau lieu', 'Suisse');
    await cliquer(bouton('Ajouter un lieu'), 'bouton « Ajouter un lieu »');
    await vi.waitFor(async () => expect((await lieux()).map((l) => l.nom)).toContain('Suisse'));
    await vi.waitFor(() => expect(lignesLieux().some((l) => norm(l.textContent).includes('Suisse'))).toBe(true));
  });

  it('F06-C2 erreur : un nom de lieu vide n\'est pas créé', async () => {
    await creer();
    const avant = (await lieux()).length;
    await saisir('Nom du nouveau lieu', '   ');
    await cliquer(bouton('Ajouter un lieu'), 'bouton « Ajouter un lieu »');
    await pause(50);
    expect((await lieux()).length).toBe(avant);
  });

  it('F06-C2 renomme un lieu (« Renommer <nom> », champ « Nom du lieu », « Enregistrer »)', async () => {
    await creer();
    const belgique = await lieuNomme('Belgique');
    await cliquer(bouton('Renommer', ligneLieu('Belgique'), false), 'bouton « Renommer » de Belgique');
    await vi.waitFor(() => expect(champ('Nom du lieu').value).toBe('Belgique'));
    await saisir('Nom du lieu', 'Belgique (Bruxelles)');
    await cliquer(bouton('Enregistrer'), 'bouton « Enregistrer »');
    await vi.waitFor(async () => expect((await lieux()).find((l) => l.id === belgique.id)?.nom).toBe('Belgique (Bruxelles)'));
  });

  it('F06-C2 supprime un lieu auquel aucune personne n\'est rattachée', async () => {
    await creer();
    await firstValueFrom(TestBed.inject(LieuService).create({ nom: 'Temporaire' }));
    await vi.waitFor(() => expect(lignesLieux().some((l) => norm(l.textContent).includes('Temporaire'))).toBe(true));
    await cliquer(bouton('Supprimer', ligneLieu('Temporaire'), false), 'bouton « Supprimer » de Temporaire');
    await confirmerSiDemande();
    await vi.waitFor(async () => expect((await lieux()).map((l) => l.nom)).not.toContain('Temporaire'));
  });

  it('F06-C2 erreur : suppression refusée si des personnes y sont rattachées → « Ce lieu est utilisé par N personne(s). »', async () => {
    await creer();
    const france = await lieuNomme('France');
    const n = (await firstValueFrom(TestBed.inject(PersonneService).list())).filter((p) => p.lieuId === france.id).length;
    expect(n).toBeGreaterThan(0);
    await cliquer(bouton('Supprimer', ligneLieu('France'), false), 'bouton « Supprimer » de France');
    await confirmerSiDemande();
    await vi.waitFor(() => expect(texteDoc()).toContain(`Ce lieu est utilisé par ${n} personne(s).`));
    expect((await lieux()).map((l) => l.nom)).toContain('France');
  });

  // --- Jours fériés (F06-C3, F06-C4) -------------------------------------------------------------
  it('F06-C3 le lieu « France » affiche ses jours fériés du jeu de démo (année en cours et suivante)', async () => {
    await creer();
    await selectionner('France');
    const france = await lieuNomme('France');
    const attendus = (await feries()).filter((f) => f.lieuId === france.id);
    const annees = new Set(attendus.map((f) => f.date.slice(0, 4)));
    expect(annees.size).toBe(2);
    expect(attendus.length).toBe(22);
    const texte = lignesFeries().map((l) => norm(l.textContent)).join('|');
    for (const f of attendus) expect(texte).toContain(formatFr(f.date));
  });

  it('F06-C3 sélectionner un autre lieu affiche les jours fériés de ce lieu', async () => {
    await creer();
    await selectionner('Belgique');
    const belgique = await lieuNomme('Belgique');
    const attendus = (await feries()).filter((f) => f.lieuId === belgique.id);
    const texte = lignesFeries().map((l) => norm(l.textContent)).join('|');
    for (const f of attendus) expect(texte).toContain(formatFr(f.date));
  });

  it('F06-C3 ajoute un jour férié (date, libellé) au lieu sélectionné', async () => {
    await creer();
    await selectionner('France');
    const france = await lieuNomme('France');
    await ajouterFerie('2040-06-15', 'Journée de test');
    await vi.waitFor(async () =>
      expect((await feries()).some((f) => f.lieuId === france.id && f.date === '2040-06-15' && f.libelle === 'Journée de test')).toBe(true),
    );
    await vi.waitFor(() => expect(lignesFeries().some((l) => norm(l.textContent).includes('15/06/2040') && norm(l.textContent).includes('Journée de test'))).toBe(true));
  });

  it('F06-C3 erreur : libellé vide ou date vide → jour férié non créé', async () => {
    await creer();
    await selectionner('France');
    const avant = (await feries()).length;
    await ajouterFerie('2040-06-16', '');
    await pause(50);
    await ajouterFerie('', 'Sans date');
    await pause(50);
    expect((await feries()).length).toBe(avant);
  });

  it('F06-C3 supprime un jour férié (bouton « Supprimer… » de sa ligne)', async () => {
    await creer();
    await selectionner('France');
    const france = await lieuNomme('France');
    const cible = (await feries()).find((f) => f.lieuId === france.id)!;
    const avant = (await feries()).length;
    const ligne = lignesFeries().find((l) => norm(l.textContent).includes(formatFr(cible.date)))!;
    await cliquer(bouton('Supprimer', ligne, false), 'bouton « Supprimer » du jour férié');
    await confirmerSiDemande();
    await vi.waitFor(async () => expect((await feries()).length).toBe(avant - 1));
    expect((await feries()).some((f) => f.id === cible.id)).toBe(false);
  });

  it('F06-C4 erreur : un jour férié à une date déjà fériée pour le même lieu est refusé avec le message exact', async () => {
    await creer();
    await selectionner('France');
    const france = await lieuNomme('France');
    const existant = (await feries()).find((f) => f.lieuId === france.id)!;
    const avant = (await feries()).length;
    await ajouterFerie(existant.date, 'Doublon');
    await vi.waitFor(() => expect(texteDoc()).toContain(MSG_DOUBLON));
    expect((await feries()).length).toBe(avant);
  });

  it('F06-C4 limite : la même date est acceptée pour un autre lieu', async () => {
    await creer();
    const [france, belgique] = [await lieuNomme('France'), await lieuNomme('Belgique')];
    const tous = await feries();
    const datesBe = new Set(tous.filter((f) => f.lieuId === belgique.id).map((f) => f.date));
    const dateFr = tous.find((f) => f.lieuId === france.id && !datesBe.has(f.date))!.date;
    await selectionner('Belgique');
    await ajouterFerie(dateFr, 'Férié belge ajouté');
    await vi.waitFor(async () =>
      expect((await feries()).some((f) => f.lieuId === belgique.id && f.date === dateFr && f.libelle === 'Férié belge ajouté')).toBe(true),
    );
    expect(texteDoc()).not.toContain(MSG_DOUBLON);
  });
});
