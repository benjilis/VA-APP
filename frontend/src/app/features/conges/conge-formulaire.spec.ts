import { TestBed } from '@angular/core/testing';
import { MatDialog, MatDialogRef } from '@angular/material/dialog';
import { provideRouter } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AuthService, MockEntraIdAuthService } from '../../core/auth/auth.service';
import { MOCK_USERS } from '../../core/auth/mock-users';
import { ContexteCapacite, capaciteJour } from '../../core/capacity';
import { HEURES_AFFECTATION_MIN } from '../../core/domain/constantes';
import { Personne } from '../../core/domain/personne.model';
import { Conge } from '../../core/domain/planning.model';
import { MOCK_LATENCE_MS } from '../../core/mock/mock-tokens';
import { provideMockServices } from '../../core/mock/provide-mock-services';
import { AffectationService } from '../../core/services/affectation.service';
import { CongeService } from '../../core/services/conge.service';
import { JourFerieService } from '../../core/services/jour-ferie.service';
import { ParametresService } from '../../core/services/parametres.service';
import { PersonneService } from '../../core/services/personne.service';
import { CongeFormulaire } from './conge-formulaire';

/*
 * API imposée : CongeFormulaire (dialogue MatDialog, hôte <app-conge-formulaire>)
 *  data : { conge: Conge | null; personneId?: Id; date?: IsoDate }  (date => début = fin = date)
 *  champs (attribut formcontrolname) :
 *   - personneId (mat-select, options = nom des personnes), type (mat-select : « Congés payés », « Maladie », « Autre »)
 *   - dateDebut, dateFin : input[type=date], valeur ISO
 *   - journeeEntiere : mat-checkbox (input checkbox à l'intérieur), cochée par défaut
 *   - heuresParJour : input number, PRÉSENT dans le DOM uniquement quand journeeEntiere est décochée
 *   - note : input ou textarea
 *  erreurs de champ : <mat-error> dans le <mat-form-field> du champ ; erreurs globales (chevauchement, aucun jour ouvré) :
 *   texte exact présent dans l'hôte du dialogue.
 *  boutons « Annuler » et « Enregistrer » (jamais désactivés). Fermeture sur succès avec le Conge créé/modifié ; sinon le dialogue reste ouvert.
 *  Le dialogue fait lui-même create/update via CongeService.
 */

const attendre = () => new Promise<void>((r) => setTimeout(r, 0));
const hote = (): HTMLElement | null => document.querySelector('app-conge-formulaire');
const champ = (nom: string): HTMLElement => hote()!.querySelector(`[formcontrolname="${nom}"]`) as HTMLElement;
const bouton = (l: string): HTMLButtonElement | undefined =>
  Array.from(hote()!.querySelectorAll('button')).find((b) => (b.textContent ?? '').trim() === l);
const erreurDe = (nom: string): string =>
  (champ(nom).closest('mat-form-field')?.querySelector('mat-error')?.textContent ?? '').trim();

function saisir(el: HTMLElement, valeur: string): void {
  const input = el as HTMLInputElement;
  input.value = valeur;
  input.dispatchEvent(new Event('input', { bubbles: true }));
}
async function choisir(nomChamp: string, texte: string): Promise<void> {
  (champ(nomChamp).querySelector('.mat-mdc-select-trigger') as HTMLElement).click();
  await vi.waitFor(() => expect(document.querySelector('mat-option')).not.toBeNull());
  const option = Array.from(document.querySelectorAll('mat-option')).find((o) => (o.textContent ?? '').trim() === texte) as HTMLElement;
  expect(option, `option « ${texte} »`).toBeDefined();
  option.click();
  await vi.waitFor(() => expect(document.querySelector('mat-option')).toBeNull());
}
const valeurSelect = (nom: string): string => (champ(nom).querySelector('.mat-mdc-select-value')?.textContent ?? '').trim();
const caseJournee = (): HTMLInputElement => champ('journeeEntiere').querySelector('input') as HTMLInputElement;

async function personneNommee(nom: string): Promise<Personne> {
  const l = await firstValueFrom(TestBed.inject(PersonneService).list());
  return l.find((p) => p.nom === nom)!;
}
async function contexte(): Promise<ContexteCapacite> {
  return {
    parametres: await firstValueFrom(TestBed.inject(ParametresService).get()),
    joursFeries: await firstValueFrom(TestBed.inject(JourFerieService).list()),
    conges: await firstValueFrom(TestBed.inject(CongeService).list()),
    affectations: await firstValueFrom(TestBed.inject(AffectationService).list()),
  };
}
async function conges(): Promise<Conge[]> {
  return firstValueFrom(TestBed.inject(CongeService).list());
}

async function ouvrir(data: { conge: Conge | null; personneId?: string; date?: string }): Promise<MatDialogRef<CongeFormulaire, Conge>> {
  const ref = TestBed.inject(MatDialog).open<CongeFormulaire, typeof data, Conge>(CongeFormulaire, { data });
  await vi.waitFor(() => expect(hote()).not.toBeNull());
  await attendre();
  return ref;
}
function fermeture(ref: MatDialogRef<CongeFormulaire, Conge>): Promise<Conge> {
  return firstValueFrom(ref.afterClosed()) as Promise<Conge>;
}
async function enregistrer(): Promise<void> {
  bouton('Enregistrer')!.click();
  await attendre();
  await attendre();
}
async function remplir(debut: string, fin: string): Promise<void> {
  saisir(champ('dateDebut'), debut);
  saisir(champ('dateFin'), fin);
  await attendre();
}

// Semaine du lundi 7 décembre 2026 (période sans férié ni congé dans le jeu de démo pour Bob).
const LUN = '2026-12-07';
const MAR = '2026-12-08';
const SAM = '2026-12-12';
const DIM = '2026-12-13';

describe('CongeFormulaire (F17-C2, F17-C3, F17-C4, F17-C5)', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers({ now: new Date(2026, 10, 26), toFake: ['Date'] });
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideMockServices(),
        { provide: MOCK_LATENCE_MS, useValue: 0 },
        { provide: AuthService, useClass: MockEntraIdAuthService },
      ],
    });
    TestBed.inject(AuthService).login(MOCK_USERS[1].objectId); // Bob Membre
  });
  afterEach(() => {
    TestBed.inject(MatDialog).closeAll();
    TestBed.resetTestingModule();
    document.body.innerHTML = '';
    localStorage.clear();
    vi.useRealTimers();
  });

  describe('champs et valeurs par défaut (F17-C2)', () => {
    it('F17-C2 contient personne, type, dates, journée entière, note et les boutons Annuler / Enregistrer', async () => {
      await ouvrir({ conge: null });
      for (const nom of ['personneId', 'type', 'dateDebut', 'dateFin', 'journeeEntiere', 'note']) {
        expect(champ(nom), nom).not.toBeNull();
      }
      expect(bouton('Annuler')).toBeDefined();
      expect(bouton('Enregistrer')).toBeDefined();
    });

    it("F17-C2 la personne par défaut est celle dont l'e-mail est celui de l'utilisateur connecté", async () => {
      await ouvrir({ conge: null });
      expect(valeurSelect('personneId')).toContain('Bob Membre');
    });

    it("F17-C2 un autre utilisateur connecté change la personne par défaut", async () => {
      TestBed.inject(AuthService).login(MOCK_USERS[0].objectId);
      await ouvrir({ conge: null });
      expect(valeurSelect('personneId')).toContain('Alice Admin');
    });

    it('F17-C2 le type propose « Congés payés », « Maladie » et « Autre »', async () => {
      await ouvrir({ conge: null });
      (champ('type').querySelector('.mat-mdc-select-trigger') as HTMLElement).click();
      await vi.waitFor(() => expect(document.querySelector('mat-option')).not.toBeNull());
      const textes = Array.from(document.querySelectorAll('mat-option')).map((o) => (o.textContent ?? '').trim());
      expect(textes).toEqual(expect.arrayContaining(['Congés payés', 'Maladie', 'Autre']));
    });

    it('F17-C2 « Journée entière » est cochée par défaut et le champ « Heures par jour » est absent', async () => {
      await ouvrir({ conge: null });
      expect(caseJournee().checked).toBe(true);
      expect(champ('heuresParJour')).toBeNull();
    });

    it('F17-C2 décocher « Journée entière » fait apparaître le champ « Heures par jour »', async () => {
      await ouvrir({ conge: null });
      caseJournee().click();
      await attendre();
      expect(champ('heuresParJour')).not.toBeNull();
    });

    it('F17-C2 le dialogue ne propose pas de statut : le bouton Enregistrer n’est jamais désactivé', async () => {
      await ouvrir({ conge: null });
      expect(bouton('Enregistrer')!.disabled).toBe(false);
    });
  });

  describe('validation (F17-C2)', () => {
    it('F17-C2 date de fin antérieure au début : « La date de fin doit être postérieure ou égale à la date de début. », congé non créé', async () => {
      const avant = (await conges()).length;
      await ouvrir({ conge: null });
      await remplir(MAR, LUN);
      await enregistrer();
      expect(hote()!.textContent).toContain('La date de fin doit être postérieure ou égale à la date de début.');
      expect(hote()).not.toBeNull();
      expect((await conges()).length).toBe(avant);
    });

    it('F17-C2 fin = début est accepté', async () => {
      const ref = await ouvrir({ conge: null });
      const fin = fermeture(ref);
      await remplir(LUN, LUN);
      await enregistrer();
      const c = await fin;
      expect(c.dateDebut).toBe(LUN);
      expect(c.dateFin).toBe(LUN);
    });

    it('F17-C2 heures par jour sous le minimum (0,25) : erreur, congé non créé', async () => {
      const avant = (await conges()).length;
      await ouvrir({ conge: null });
      caseJournee().click();
      await attendre();
      await remplir(LUN, LUN);
      saisir(champ('heuresParJour'), String(HEURES_AFFECTATION_MIN / 2));
      await enregistrer();
      expect(erreurDe('heuresParJour')).not.toBe('');
      expect((await conges()).length).toBe(avant);
    });

    it('F17-C2 heures par jour au-dessus des heures/jour de la personne (Bob : 7 h) : erreur, congé non créé', async () => {
      const avant = (await conges()).length;
      await ouvrir({ conge: null });
      caseJournee().click();
      await attendre();
      await remplir(LUN, LUN);
      saisir(champ('heuresParJour'), '7.5');
      await enregistrer();
      expect(erreurDe('heuresParJour')).not.toBe('');
      expect((await conges()).length).toBe(avant);
    });

    it('F17-C2 heures par jour = bornes (0,25 et 7 h) acceptées', async () => {
      for (const [valeur, jour] of [['0.25', LUN], ['7', MAR]] as const) {
        const ref = await ouvrir({ conge: null });
        const fin = fermeture(ref);
        caseJournee().click();
        await attendre();
        await remplir(jour, jour);
        saisir(champ('heuresParJour'), valeur);
        await enregistrer();
        expect((await fin).heuresParJour).toBe(Number(valeur));
      }
    });

    it("F17-C2 la borne haute suit la personne choisie (Nadia : 4 h/jour, 5 h refusé)", async () => {
      TestBed.inject(AuthService).login(MOCK_USERS[0].objectId);
      const avant = (await conges()).length;
      await ouvrir({ conge: null });
      await choisir('personneId', 'Nadia Benali');
      caseJournee().click();
      await attendre();
      await remplir(LUN, LUN);
      saisir(champ('heuresParJour'), '5');
      await enregistrer();
      expect(erreurDe('heuresParJour')).not.toBe('');
      expect((await conges()).length).toBe(avant);
    });
  });

  describe('création (F17-C2, F17-C3)', () => {
    it('F17-C2 enregistre personne, type, dates, journée entière (heuresParJour null) et note', async () => {
      const bob = await personneNommee('Bob Membre');
      const ref = await ouvrir({ conge: null });
      const fin = fermeture(ref);
      await choisir('type', 'Maladie');
      await remplir(LUN, MAR);
      saisir(champ('note'), 'Grippe');
      await enregistrer();
      const c = await fin;
      expect(c).toMatchObject({ personneId: bob.id, type: 'maladie', dateDebut: LUN, dateFin: MAR, heuresParJour: null, note: 'Grippe' });
      expect((await conges()).find((x) => x.id === c.id)).toBeDefined();
      expect(hote()).toBeNull();
    });

    it('F17-C2 congé partiel : heuresParJour enregistré (3,5 h)', async () => {
      const ref = await ouvrir({ conge: null });
      const fin = fermeture(ref);
      caseJournee().click();
      await attendre();
      await remplir(LUN, LUN);
      saisir(champ('heuresParJour'), '3.5');
      await enregistrer();
      expect((await fin).heuresParJour).toBe(3.5);
    });

    it('F17-C3 un nouveau congé a le statut « en_attente » et un motifRefus null', async () => {
      const ref = await ouvrir({ conge: null });
      const fin = fermeture(ref);
      await remplir(LUN, MAR);
      await enregistrer();
      const c = await fin;
      expect(c.statut).toBe('en_attente');
      expect(c.motifRefus).toBeNull();
    });

    it('F17-C3 tant que le congé est en attente, la capacité de la personne est inchangée', async () => {
      const bob = await personneNommee('Bob Membre');
      const avant = capaciteJour(bob, LUN, await contexte()).capaciteBrute;
      expect(avant).toBe(bob.heuresParJour);
      const ref = await ouvrir({ conge: null });
      const fin = fermeture(ref);
      await remplir(LUN, MAR);
      await enregistrer();
      await fin;
      const apres = capaciteJour(bob, LUN, await contexte());
      expect(apres.capaciteBrute).toBe(avant);
    });

    it('F17-C3 une fois approuvé, le même congé réduit la capacité (contrôle de la logique)', async () => {
      const bob = await personneNommee('Bob Membre');
      const ref = await ouvrir({ conge: null });
      const fin = fermeture(ref);
      await remplir(LUN, MAR);
      await enregistrer();
      const c = await fin;
      await firstValueFrom(TestBed.inject(CongeService).update({ ...c, statut: 'approuve' }));
      expect(capaciteJour(bob, LUN, await contexte()).capaciteBrute).toBe(0);
    });
  });

  describe('chevauchement (F17-C4)', () => {
    it('F17-C4 chevauchement avec un congé non refusé de la même personne : « Un congé existe déjà sur cette période. », non créé', async () => {
      const bob = await personneNommee('Bob Membre');
      await firstValueFrom(
        TestBed.inject(CongeService).create({
          personneId: bob.id, type: 'conges_payes', dateDebut: LUN, dateFin: MAR, heuresParJour: null, statut: 'approuve', note: '', motifRefus: null,
        }),
      );
      const avant = (await conges()).length;
      await ouvrir({ conge: null });
      await remplir(MAR, '2026-12-09');
      await enregistrer();
      expect(hote()).not.toBeNull();
      expect(hote()!.textContent).toContain('Un congé existe déjà sur cette période.');
      expect((await conges()).length).toBe(avant);
    });

    it('F17-C4 un congé refusé sur la même période ne bloque pas la création', async () => {
      const bob = await personneNommee('Bob Membre');
      await firstValueFrom(
        TestBed.inject(CongeService).create({
          personneId: bob.id, type: 'conges_payes', dateDebut: LUN, dateFin: MAR, heuresParJour: null, statut: 'refuse', note: '', motifRefus: null,
        }),
      );
      const ref = await ouvrir({ conge: null });
      const fin = fermeture(ref);
      await remplir(LUN, MAR);
      await enregistrer();
      expect((await fin).statut).toBe('en_attente');
    });

    it("F17-C4 un congé d'une autre personne sur la même période ne bloque pas", async () => {
      const alice = await personneNommee('Alice Admin');
      await firstValueFrom(
        TestBed.inject(CongeService).create({
          personneId: alice.id, type: 'conges_payes', dateDebut: LUN, dateFin: MAR, heuresParJour: null, statut: 'approuve', note: '', motifRefus: null,
        }),
      );
      const ref = await ouvrir({ conge: null });
      const fin = fermeture(ref);
      await remplir(LUN, MAR);
      await enregistrer();
      expect((await fin).personneId).not.toBe(alice.id);
    });
  });

  describe('cas limite : aucun jour ouvré (F17)', () => {
    it('F17 période samedi-dimanche : « Cette période ne contient aucun jour ouvré. », non créé', async () => {
      const avant = (await conges()).length;
      await ouvrir({ conge: null });
      await remplir(SAM, DIM);
      await enregistrer();
      expect(hote()).not.toBeNull();
      expect(hote()!.textContent).toContain('Cette période ne contient aucun jour ouvré.');
      expect((await conges()).length).toBe(avant);
    });

    it('F17 vendredi-samedi contient un jour ouvré : accepté', async () => {
      const ref = await ouvrir({ conge: null });
      const fin = fermeture(ref);
      await remplir('2026-12-11', SAM);
      await enregistrer();
      expect((await fin).dateDebut).toBe('2026-12-11');
    });
  });

  describe('préremplissage depuis le planning (F17-C5)', () => {
    it('F17-C5 data { personneId, date } préremplit la personne et début = fin = date', async () => {
      TestBed.inject(AuthService).login(MOCK_USERS[0].objectId);
      const alice = await personneNommee('Alice Admin');
      await ouvrir({ conge: null, personneId: alice.id, date: MAR });
      expect(valeurSelect('personneId')).toContain('Alice Admin');
      expect((champ('dateDebut') as HTMLInputElement).value).toBe(MAR);
      expect((champ('dateFin') as HTMLInputElement).value).toBe(MAR);
    });

    it('F17-C5 enregistrer le formulaire prérempli crée un congé en attente sur ce seul jour pour cette personne', async () => {
      TestBed.inject(AuthService).login(MOCK_USERS[0].objectId);
      const alice = await personneNommee('Alice Admin');
      const ref = await ouvrir({ conge: null, personneId: alice.id, date: MAR });
      const fin = fermeture(ref);
      await enregistrer();
      expect(await fin).toMatchObject({ personneId: alice.id, dateDebut: MAR, dateFin: MAR, statut: 'en_attente' });
    });
  });

  describe('annulation', () => {
    it('F17-C2 « Annuler » ferme sans créer de congé', async () => {
      const avant = (await conges()).length;
      const ref = await ouvrir({ conge: null });
      const fin = fermeture(ref);
      await remplir(LUN, MAR);
      bouton('Annuler')!.click();
      expect(await fin).toBeUndefined();
      expect((await conges()).length).toBe(avant);
    });
  });
});
