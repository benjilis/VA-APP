import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideRouter } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AuthService, MockEntraIdAuthService } from '../../core/auth/auth.service';
import { MOCK_USERS } from '../../core/auth/mock-users';
import { ContexteCapacite, capaciteJour } from '../../core/capacity';
import { Personne } from '../../core/domain/personne.model';
import { Conge } from '../../core/domain/planning.model';
import { MOCK_LATENCE_MS } from '../../core/mock/mock-tokens';
import { provideMockServices } from '../../core/mock/provide-mock-services';
import { AffectationService } from '../../core/services/affectation.service';
import { CongeService } from '../../core/services/conge.service';
import { JourFerieService } from '../../core/services/jour-ferie.service';
import { ParametresService } from '../../core/services/parametres.service';
import { PersonneService } from '../../core/services/personne.service';
import { ProjetService } from '../../core/services/projet.service';
import { CongesPage } from './conges';

/*
 * API imposée (CongesPage, sélecteur app-conges) :
 *  - onglets Material (role="tab") « Tous les congés » (onglet par défaut) et « À approuver » ; le libellé peut contenir un compteur en plus
 *  - listes : [data-testid="liste-tous"] et [data-testid="liste-a-approuver"], chacune contenant des lignes [data-testid="conge-ligne"]
 *    avec les cellules .conge-personne (nom), .conge-type (« Congés payés » | « Maladie » | « Autre »), .conge-dates, .conge-duree (heures, ex. « 3,5 h »), .conge-statut (« En attente » | « Approuvé » | « Refusé »)
 *  - filtres (mat-select) : [aria-label="Filtrer par personne"] (options « Toutes les personnes » + noms) et
 *    [aria-label="Filtrer par statut"] (options « Tous les statuts », « En attente », « Approuvé », « Refusé »)
 *  - bouton « Nouveau congé » ouvrant CongeFormulaire
 *  - dans la ligne d'un congé en attente : boutons [aria-label="Approuver le congé de <nom>"] et [aria-label="Refuser le congé de <nom>"]
 *  - approbation : si heuresPlanifieesPendant > 0 → confirmer() (ConfirmationDialog) avec le message « <nom> a N h planifiées pendant ce congé. » (bouton « Confirmer ») ; sinon approbation directe
 *  - refus : RefusDialog ; motif vide → motifRefus null
 */

const attendre = () => new Promise<void>((r) => setTimeout(r, 0));
const racine = (): HTMLElement => document.body;

function onglet(libelle: string): HTMLElement {
  const t = Array.from(racine().querySelectorAll('[role="tab"]')).find((e) => (e.textContent ?? '').includes(libelle));
  expect(t, `onglet « ${libelle} »`).toBeDefined();
  return t as HTMLElement;
}
async function allerA(libelle: string): Promise<void> {
  onglet(libelle).click();
  await attendre();
  await attendre();
}
const lignes = (liste: string): HTMLElement[] =>
  Array.from(racine().querySelectorAll(`[data-testid="${liste}"] [data-testid="conge-ligne"]`)) as HTMLElement[];
const cellule = (l: HTMLElement, c: string): string => (l.querySelector(`.${c}`)?.textContent ?? '').trim();
const ligneDe = (liste: string, nom: string): HTMLElement => {
  const l = lignes(liste).find((x) => cellule(x, 'conge-personne') === nom);
  expect(l, `ligne de ${nom}`).toBeDefined();
  return l as HTMLElement;
};
const bouton = (label: string): HTMLButtonElement => racine().querySelector(`[aria-label="${label}"]`) as HTMLButtonElement;
const boutonTexte = (zone: ParentNode, texte: string): HTMLButtonElement | undefined =>
  Array.from(zone.querySelectorAll('button')).find((b) => (b.textContent ?? '').trim() === texte);

async function choisirFiltre(label: string, texte: string): Promise<void> {
  const select = racine().querySelector(`[aria-label="${label}"]`) as HTMLElement;
  (select.querySelector('.mat-mdc-select-trigger') as HTMLElement).click();
  await vi.waitFor(() => expect(document.querySelector('mat-option')).not.toBeNull());
  const option = Array.from(document.querySelectorAll('mat-option')).find((o) => (o.textContent ?? '').trim() === texte) as HTMLElement;
  expect(option, `option « ${texte} »`).toBeDefined();
  option.click();
  await vi.waitFor(() => expect(document.querySelector('mat-option')).toBeNull());
  await attendre();
}

async function conges(): Promise<Conge[]> {
  return firstValueFrom(TestBed.inject(CongeService).list());
}
async function contexte(): Promise<ContexteCapacite> {
  return {
    parametres: await firstValueFrom(TestBed.inject(ParametresService).get()),
    joursFeries: await firstValueFrom(TestBed.inject(JourFerieService).list()),
    conges: await conges(),
    affectations: await firstValueFrom(TestBed.inject(AffectationService).list()),
  };
}
async function personneNommee(nom: string): Promise<Personne> {
  return (await firstValueFrom(TestBed.inject(PersonneService).list())).find((p) => p.nom === nom)!;
}

/** Crée « Zoé Test » (7 h/j, France) avec un congé en attente du lundi 1er au mercredi 3 mars 2027. */
async function creerZoe(avecAffectations: boolean): Promise<{ zoe: Personne; conge: Conge }> {
  const modele = await personneNommee('Bob Membre');
  const donnees: Partial<Personne> = { ...modele };
  delete donnees.id;
  const zoe = await firstValueFrom(TestBed.inject(PersonneService).create({ ...(donnees as Omit<Personne, "id">), nom: "Zoé Test", email: "zoe.test@contoso.test" }));
  const conge = await firstValueFrom(
    TestBed.inject(CongeService).create({
      personneId: zoe.id, type: 'conges_payes', dateDebut: '2027-03-01', dateFin: '2027-03-03', heuresParJour: null,
      statut: 'en_attente', note: '', motifRefus: null,
    }),
  );
  if (avecAffectations) {
    const projet = (await firstValueFrom(TestBed.inject(ProjetService).list()))[0];
    const base = {
      personneId: zoe.id, projetId: projet.id, phaseId: null, tacheId: null, libelle: null,
      dateDebut: '2027-03-01', dateFin: '2027-03-05', note: '',
    };
    const aff = TestBed.inject(AffectationService);
    await firstValueFrom(aff.create({ ...base, heuresParJour: 4, statut: 'confirmee' }));
    await firstValueFrom(aff.create({ ...base, heuresParJour: 6, statut: 'provisoire' }));
  }
  return { zoe, conge };
}

async function ouvrirPage() {
  const fixture = TestBed.createComponent(CongesPage);
  document.body.appendChild(fixture.nativeElement);
  await fixture.whenStable();
  await vi.waitFor(() => expect(lignes('liste-tous').length).toBeGreaterThan(0));
  return fixture;
}

describe('CongesPage (F17-C1, F17-C3, F18-C1..C4)', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers({ now: new Date(2026, 10, 26), toFake: ['Date'] });
    TestBed.configureTestingModule({
      imports: [CongesPage],
      providers: [
        provideRouter([]),
        provideMockServices(),
        { provide: MOCK_LATENCE_MS, useValue: 0 },
        { provide: AuthService, useClass: MockEntraIdAuthService },
      ],
    });
    TestBed.inject(AuthService).login(MOCK_USERS[0].objectId);
  });
  afterEach(() => {
    TestBed.inject(MatDialog).closeAll();
    TestBed.resetTestingModule();
    document.body.innerHTML = '';
    localStorage.clear();
    vi.useRealTimers();
  });

  describe('liste et filtres (F17-C1)', () => {
    it('F17-C1 l\'onglet « Tous les congés » liste tous les congés du service avec personne, type, dates, durée et statut', async () => {
      await ouvrirPage();
      const tous = await conges();
      expect(lignes('liste-tous').length).toBe(tous.length);
      const l = ligneDe('liste-tous', 'Bob Membre');
      expect(cellule(l, 'conge-type')).toBe('Congés payés');
      expect(cellule(l, 'conge-statut')).toBe('Approuvé');
      expect(cellule(l, 'conge-dates')).not.toBe('');
      expect(cellule(l, 'conge-duree')).toContain('3,5');
    });

    it('F17-C1 les libellés de statut sont « En attente », « Approuvé » et « Refusé »', async () => {
      await ouvrirPage();
      const statuts = new Set(lignes('liste-tous').map((l) => cellule(l, 'conge-statut')));
      expect([...statuts].sort()).toEqual(['Approuvé', 'En attente', 'Refusé']);
    });

    it('F17-C1 le filtre par statut « Refusé » ne garde que les congés refusés', async () => {
      await ouvrirPage();
      await choisirFiltre('Filtrer par statut', 'Refusé');
      const attendu = (await conges()).filter((c) => c.statut === 'refuse').length;
      expect(lignes('liste-tous').length).toBe(attendu);
      expect(lignes('liste-tous').every((l) => cellule(l, 'conge-statut') === 'Refusé')).toBe(true);
    });

    it('F17-C1 le filtre par personne ne garde que les congés de cette personne', async () => {
      await ouvrirPage();
      const bob = await personneNommee('Bob Membre');
      await choisirFiltre('Filtrer par personne', 'Bob Membre');
      const attendu = (await conges()).filter((c) => c.personneId === bob.id).length;
      expect(attendu).toBeGreaterThan(0);
      expect(lignes('liste-tous').length).toBe(attendu);
      expect(lignes('liste-tous').every((l) => cellule(l, 'conge-personne') === 'Bob Membre')).toBe(true);
    });

    it('F17-C1 les filtres se combinent (personne et statut sans correspondance : aucune ligne)', async () => {
      await ouvrirPage();
      await choisirFiltre('Filtrer par personne', 'Bob Membre');
      await choisirFiltre('Filtrer par statut', 'Refusé');
      expect(lignes('liste-tous').length).toBe(0);
    });

    it('F17-C1 revenir à « Tous les statuts » réaffiche tous les congés', async () => {
      await ouvrirPage();
      await choisirFiltre('Filtrer par statut', 'Refusé');
      await choisirFiltre('Filtrer par statut', 'Tous les statuts');
      expect(lignes('liste-tous').length).toBe((await conges()).length);
    });

    it('F17-C1 le bouton « Nouveau congé » ouvre le formulaire', async () => {
      await ouvrirPage();
      boutonTexte(racine(), 'Nouveau congé')!.click();
      await vi.waitFor(() => expect(document.querySelector('app-conge-formulaire')).not.toBeNull());
    });
  });

  describe('création depuis la page (F17-C3)', () => {
    it('F17-C3 un congé créé via le formulaire apparaît dans la liste avec le statut « En attente »', async () => {
      TestBed.inject(AuthService).login(MOCK_USERS[1].objectId);
      await ouvrirPage();
      const avant = lignes('liste-tous').length;
      boutonTexte(racine(), 'Nouveau congé')!.click();
      await vi.waitFor(() => expect(document.querySelector('app-conge-formulaire')).not.toBeNull());
      await attendre();
      const saisir = (nom: string, v: string) => {
        const el = document.querySelector(`app-conge-formulaire [formcontrolname="${nom}"]`) as HTMLInputElement;
        el.value = v;
        el.dispatchEvent(new Event('input', { bubbles: true }));
      };
      saisir('dateDebut', '2026-12-14');
      saisir('dateFin', '2026-12-14');
      boutonTexte(document.querySelector('app-conge-formulaire')!, 'Enregistrer')!.click();
      await vi.waitFor(() => expect(lignes('liste-tous').length).toBe(avant + 1));
      const bobLignes = lignes('liste-tous').filter((l) => cellule(l, 'conge-personne') === 'Bob Membre' && cellule(l, 'conge-statut') === 'En attente');
      expect(bobLignes.length).toBeGreaterThan(0);
    });
  });

  describe('onglet « À approuver » (F18-C1)', () => {
    it('F18-C1 liste uniquement les congés en attente', async () => {
      await ouvrirPage();
      await allerA('À approuver');
      const attendu = (await conges()).filter((c) => c.statut === 'en_attente').length;
      expect(attendu).toBeGreaterThan(0);
      await vi.waitFor(() => expect(lignes('liste-a-approuver').length).toBe(attendu));
      expect(lignes('liste-a-approuver').every((l) => cellule(l, 'conge-statut') === 'En attente')).toBe(true);
    });

    it("F18-C1 un congé approuvé quitte l'onglet « À approuver »", async () => {
      const { conge } = await creerZoe(false);
      await ouvrirPage();
      await allerA('À approuver');
      const avant = lignes('liste-a-approuver').length;
      bouton('Approuver le congé de Zoé Test').click();
      await vi.waitFor(() => expect(lignes('liste-a-approuver').length).toBe(avant - 1));
      expect((await conges()).find((c) => c.id === conge.id)!.statut).toBe('approuve');
    });
  });

  describe('approbation (F18-C2, F18-C4)', () => {
    it('F18-C2 « Approuver » (sans affectation) passe le congé en « approuve » sans demander de confirmation', async () => {
      const { conge } = await creerZoe(false);
      await ouvrirPage();
      await allerA('À approuver');
      bouton('Approuver le congé de Zoé Test').click();
      await vi.waitFor(async () => expect((await conges()).find((c) => c.id === conge.id)!.statut).toBe('approuve'));
      expect(document.querySelector('app-confirmation-dialog')).toBeNull();
    });

    it('F18-C2 la capacité est recalculée : après approbation, la capacité du jour de congé est 0', async () => {
      const { zoe } = await creerZoe(false);
      expect(capaciteJour(zoe, '2027-03-02', await contexte()).capaciteBrute).toBe(7);
      await ouvrirPage();
      await allerA('À approuver');
      bouton('Approuver le congé de Zoé Test').click();
      await vi.waitFor(async () => expect(capaciteJour(zoe, '2027-03-02', await contexte()).capaciteBrute).toBe(0));
    });

    it('F18-C4 avec des affectations confirmées, avertit « Zoé Test a 12 h planifiées pendant ce congé. » avant validation', async () => {
      const { conge } = await creerZoe(true);
      await ouvrirPage();
      await allerA('À approuver');
      bouton('Approuver le congé de Zoé Test').click();
      await vi.waitFor(() => expect(document.querySelector('app-confirmation-dialog')?.textContent).toContain('Zoé Test a 12 h planifiées pendant ce congé.'));
      // pas encore approuvé tant qu'on n'a pas confirmé
      expect((await conges()).find((c) => c.id === conge.id)!.statut).toBe('en_attente');
    });

    it('F18-C4 « Confirmer » approuve le congé malgré les affectations', async () => {
      const { conge } = await creerZoe(true);
      await ouvrirPage();
      await allerA('À approuver');
      bouton('Approuver le congé de Zoé Test').click();
      await vi.waitFor(() => expect(document.querySelector('app-confirmation-dialog') && boutonTexte(document.querySelector('app-confirmation-dialog')!, 'Confirmer')).toBeTruthy());
      boutonTexte(document.querySelector('app-confirmation-dialog')!, 'Confirmer')!.click();
      await vi.waitFor(async () => expect((await conges()).find((c) => c.id === conge.id)!.statut).toBe('approuve'));
    });

    it('F18-C4 « Annuler » laisse le congé en attente', async () => {
      const { conge } = await creerZoe(true);
      await ouvrirPage();
      await allerA('À approuver');
      bouton('Approuver le congé de Zoé Test').click();
      await vi.waitFor(() => expect(document.querySelector('app-confirmation-dialog')).not.toBeNull());
      boutonTexte(document.querySelector('app-confirmation-dialog')!, 'Annuler')!.click();
      await vi.waitFor(() => expect(document.querySelector('app-confirmation-dialog')).toBeNull());
      await attendre();
      expect((await conges()).find((c) => c.id === conge.id)!.statut).toBe('en_attente');
    });
  });

  describe('refus (F18-C2, F18-C3)', () => {
    async function refuser(motif: string | null): Promise<void> {
      await ouvrirPage();
      await allerA('À approuver');
      bouton('Refuser le congé de Zoé Test').click();
      await vi.waitFor(() => expect(document.querySelector('app-refus-dialog')).not.toBeNull());
      await attendre();
      const dialogue = document.querySelector('app-refus-dialog') as HTMLElement;
      if (motif !== null) {
        const champ = dialogue.querySelector('[aria-label="Motif du refus"]') as HTMLInputElement;
        champ.value = motif;
        champ.dispatchEvent(new Event('input', { bubbles: true }));
      }
      boutonTexte(dialogue, 'Refuser')!.click();
    }

    it('F18-C2 « Refuser » avec un motif passe le congé en « refuse » et enregistre motifRefus', async () => {
      const { conge } = await creerZoe(false);
      await refuser('Période de livraison');
      await vi.waitFor(async () => {
        const c = (await conges()).find((x) => x.id === conge.id)!;
        expect(c.statut).toBe('refuse');
        expect(c.motifRefus).toBe('Période de livraison');
      });
    });

    it('F18-C2 le motif est facultatif : refus sans motif → statut « refuse », motifRefus null', async () => {
      const { conge } = await creerZoe(false);
      await refuser(null);
      await vi.waitFor(async () => {
        const c = (await conges()).find((x) => x.id === conge.id)!;
        expect(c.statut).toBe('refuse');
        expect(c.motifRefus).toBeNull();
      });
    });

    it('F18-C2 « Annuler » dans le dialogue de refus laisse le congé en attente', async () => {
      const { conge } = await creerZoe(false);
      await ouvrirPage();
      await allerA('À approuver');
      bouton('Refuser le congé de Zoé Test').click();
      await vi.waitFor(() => expect(document.querySelector('app-refus-dialog')).not.toBeNull());
      boutonTexte(document.querySelector('app-refus-dialog')!, 'Annuler')!.click();
      await vi.waitFor(() => expect(document.querySelector('app-refus-dialog')).toBeNull());
      await attendre();
      expect((await conges()).find((c) => c.id === conge.id)!.statut).toBe('en_attente');
    });

    it('F18-C3 un congé refusé ne réduit pas la capacité', async () => {
      const { zoe } = await creerZoe(false);
      await refuser('Non');
      await vi.waitFor(async () => expect((await conges()).find((c) => c.personneId === zoe.id)!.statut).toBe('refuse'));
      expect(capaciteJour(zoe, '2027-03-02', await contexte()).capaciteBrute).toBe(7);
    });

    it("F18-C3 un congé refusé quitte l'onglet « À approuver » mais reste dans « Tous les congés » avec le statut « Refusé »", async () => {
      await creerZoe(false);
      await refuser('Non');
      await vi.waitFor(() => expect(lignes('liste-a-approuver').some((l) => cellule(l, 'conge-personne') === 'Zoé Test')).toBe(false));
      await allerA('Tous les congés');
      expect(cellule(ligneDe('liste-tous', 'Zoé Test'), 'conge-statut')).toBe('Refusé');
    });
  });
});
