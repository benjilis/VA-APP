import { registerLocaleData } from '@angular/common';
import localeFr from '@angular/common/locales/fr';
import { ApplicationRef, LOCALE_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { firstValueFrom } from 'rxjs';
import { LONGUEUR_NOM_MAX, LONGUEUR_NOTE_MAX } from '../../../core/domain/constantes';
import { Id } from '../../../core/domain/commun.model';
import { Affectation } from '../../../core/domain/planning.model';
import { MOCK_ERREUR, MOCK_LATENCE_MS } from '../../../core/mock/mock-tokens';
import { provideMockServices } from '../../../core/mock/provide-mock-services';
import { NotificationService } from '../../../core/notifications/notification.service';
import { AffectationService } from '../../../core/services/affectation.service';
import { CongeService } from '../../../core/services/conge.service';
import { PersonneService } from '../../../core/services/personne.service';
import { PhaseService } from '../../../core/services/phase.service';
import { ProjetService } from '../../../core/services/projet.service';
import { TacheService } from '../../../core/services/tache.service';
import {
  AffectationFormulaire,
  DonneesFormulaireAffectation,
  ResultatFormulaireAffectation,
} from './affectation-formulaire';

registerLocaleData(localeFr);

// Semaine de référence fixe (hors jeu de démo) : lundi 2031-03-03 ... vendredi 07, week-end 08-09, lundi 10 ... vendredi 14, dimanche 16.
const LUN = '2031-03-03';
const MAR = '2031-03-04';
const VEN = '2031-03-07';
const LUN2 = '2031-03-10';
const MER2 = '2031-03-12';
const VEN2 = '2031-03-14';
const DIM2 = '2031-03-16';

const MSG_HEURES = 'Saisissez une valeur entre 0,25 et 24 heures.';
const MSG_DATES = 'La date de fin doit être postérieure ou égale à la date de début.';
const MSG_HORS_PROJET = 'Cette affectation sort des dates du projet.';
const MSG_SURALLOCATION_LUN = 'Cette affectation met Zoé Testeuse en surallocation le 03/03/2031.';

interface Jeu {
  zoe: Id; quentin: Id;
  alpha: Id; beta: Id; gamma: Id; delta: Id; epsilon: Id;
  phaseAlpha: Id; phaseAlpha2: Id; phaseBeta: Id;
  tacheAlpha: Id; tacheBeta: Id;
  x: Affectation; // Zoé sur Beta, LUN..VEN, 5 h, confirmée
  y: Affectation; // Zoé sur Alpha, LUN2..VEN2, 6 h, provisoire
}

let erreurMock = false;
let jeu: Jeu;
let resultat: ResultatFormulaireAffectation | 'ouvert';

async function stabiliser(): Promise<void> {
  for (let i = 0; i < 2; i++) {
    TestBed.tick();
    await TestBed.inject(ApplicationRef).whenStable();
    await new Promise((r) => setTimeout(r, 0));
  }
}

/** Crée un jeu de données déterministe via les contrats de service (lieu null : aucun jour férié). */
async function preparer(): Promise<Jeu> {
  const personnes = TestBed.inject(PersonneService);
  const projets = TestBed.inject(ProjetService);
  const phases = TestBed.inject(PhaseService);
  const taches = TestBed.inject(TacheService);
  const affectations = TestBed.inject(AffectationService);
  const profilId = (await firstValueFrom(personnes.list()))[0].profilId;

  const personne = (nom: string) =>
    firstValueFrom(personnes.create({
      nom, email: `${nom.length}@contoso.test`, profilId, competenceIds: [], equipeId: null, lieuId: null,
      heuresParJour: 7, tauxHoraire: null, type: 'salarie', archive: false,
    }));
  const projet = (nom: string, statut: 'provisoire' | 'confirme' | 'termine' | 'archive') =>
    firstValueFrom(projets.create({
      nom, client: 'Client test', couleur: '#2F5FD0', chefDeProjetId: null, statut,
      dateDebut: LUN, dateFin: '2031-03-28', typeBudget: 'aucun', budget: 0, facturable: false, description: '',
    }));
  const phase = (projetId: Id, nom: string, debut: string, fin: string) =>
    firstValueFrom(phases.create({ projetId, nom, dateDebut: debut, dateFin: fin, couleur: '#2F5FD0', budgetHeures: null }));
  const tache = (projetId: Id, nom: string) =>
    firstValueFrom(taches.create({
      projetId, phaseId: null, nom, personneId: null, dateDebut: LUN, dateFin: VEN, heuresEstimees: 10,
      statut: 'a_faire', predecesseurIds: [],
    }));

  const zoe = await personne('Zoé Testeuse');
  const quentin = await personne('Quentin Testeur');
  const alpha = await projet('Projet Alpha', 'confirme');
  const beta = await projet('Projet Beta', 'confirme');
  const gamma = await projet('Projet Gamma provisoire', 'provisoire');
  const delta = await projet('Projet Delta archivé', 'archive');
  const epsilon = await projet('Projet Epsilon terminé', 'termine');
  const phaseAlpha = await phase(alpha.id, 'Alpha cadrage', LUN, VEN2);
  const phaseAlpha2 = await phase(alpha.id, 'Alpha développement', '2031-03-17', '2031-03-28');
  const phaseBeta = await phase(beta.id, 'Beta phase unique', LUN, '2031-03-28');
  const tacheAlpha = await tache(alpha.id, 'Alpha tâche 1');
  const tacheBeta = await tache(beta.id, 'Beta tâche 1');

  const x = await firstValueFrom(affectations.create({
    personneId: zoe.id, projetId: beta.id, phaseId: phaseBeta.id, tacheId: null, libelle: 'Support X',
    dateDebut: LUN, dateFin: VEN, heuresParJour: 5, statut: 'confirmee', note: 'Note X',
  }));
  const y = await firstValueFrom(affectations.create({
    personneId: zoe.id, projetId: alpha.id, phaseId: null, tacheId: null, libelle: null,
    dateDebut: LUN2, dateFin: VEN2, heuresParJour: 6, statut: 'provisoire', note: '',
  }));
  return {
    zoe: zoe.id, quentin: quentin.id, alpha: alpha.id, beta: beta.id, gamma: gamma.id, delta: delta.id, epsilon: epsilon.id,
    phaseAlpha: phaseAlpha.id, phaseAlpha2: phaseAlpha2.id, phaseBeta: phaseBeta.id,
    tacheAlpha: tacheAlpha.id, tacheBeta: tacheBeta.id, x, y,
  };
}

async function ouvrir(data: DonneesFormulaireAffectation): Promise<void> {
  resultat = 'ouvert';
  const ref = TestBed.inject(MatDialog).open<AffectationFormulaire, DonneesFormulaireAffectation, ResultatFormulaireAffectation>(
    AffectationFormulaire,
    { data },
  );
  ref.afterClosed().subscribe((r) => (resultat = r));
  await vi.waitFor(() => expect(document.querySelector('mat-dialog-container form, mat-dialog-container select')).not.toBeNull());
  await stabiliser();
}

// --- Accès au DOM du dialogue (le premier mat-dialog-container est le formulaire) ------------------------------------

type Champ = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

const formulaire = (): HTMLElement => document.querySelector('mat-dialog-container') as HTMLElement;
const texte = (el: Element | null | undefined): string => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
const texteDialogue = (): string => texte(formulaire());

/** Contrôle natif retrouvé par son libellé accessible (aria-label ou <label for>). */
function champ(libelle: string): Champ {
  const racine = formulaire();
  const parAria = racine.querySelector(`[aria-label="${libelle}"]`);
  if (parAria) return parAria as Champ;
  for (const l of Array.from(racine.querySelectorAll('label'))) {
    if (texte(l).replace(/\s*\*$/, '') === libelle) {
      const id = l.getAttribute('for');
      const cible = id ? racine.querySelector(`#${CSS.escape(id)}`) : l.querySelector('input,select,textarea');
      if (cible) return cible as Champ;
    }
  }
  throw new Error(`Champ « ${libelle} » introuvable`);
}

const valeur = (libelle: string): string => champ(libelle).value;

async function saisir(libelle: string, v: string | number): Promise<void> {
  const el = champ(libelle);
  el.value = String(v);
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
  el.dispatchEvent(new Event('blur', { bubbles: true }));
  await stabiliser();
}

/** Textes des options (hors option vide) d'une liste déroulante native. */
function options(libelle: string): string[] {
  return Array.from((champ(libelle) as HTMLSelectElement).options).filter((o) => o.value !== '').map((o) => texte(o));
}

function bouton(libelle: string, racine: ParentNode = formulaire()): HTMLButtonElement | undefined {
  return Array.from(racine.querySelectorAll('button')).find((b) => texte(b) === libelle);
}

async function cliquer(libelle: string): Promise<void> {
  const b = bouton(libelle);
  if (!b) throw new Error(`Bouton « ${libelle} » introuvable`);
  b.click();
  await stabiliser();
}

const titre = (): string => texte(formulaire().querySelector('.mat-mdc-dialog-title, [mat-dialog-title], h2'));
const total = (): string => texte(formulaire().querySelector('[data-testid="total-heures"]'));
const avertSurallocation = (): string => texte(formulaire().querySelector('[data-testid="avertissement-surallocation"]'));
const avertHorsProjet = (): string => texte(formulaire().querySelector('[data-testid="avertissement-hors-projet"]'));
const nbErreurs = (): number => formulaire().querySelectorAll('mat-error').length;
const lister = (): Promise<Affectation[]> => firstValueFrom(TestBed.inject(AffectationService).list());
const contientNombre = (t: string, n: string): boolean => new RegExp(`(^|[^\\d,.])${n.replace('.', '[.,]')}([^\\d,]|$)`).test(t);

/** Renseigne un formulaire de création valide sur le projet Alpha : Zoé, LUN, 2 h. */
async function creationValide(): Promise<void> {
  await ouvrir({ affectation: null, personneId: jeu.zoe, date: LUN });
  await saisir('Projet', jeu.alpha);
  await saisir('Heures par jour', 2);
}

describe('AffectationFormulaire (dialogue d’affectation)', () => {
  let succes: ReturnType<typeof vi.spyOn>;
  let erreur: ReturnType<typeof vi.spyOn>;

  beforeEach(async () => {
    localStorage.clear();
    erreurMock = false;
    TestBed.configureTestingModule({
      providers: [
        provideMockServices(),
        { provide: MOCK_LATENCE_MS, useValue: 0 },
        { provide: MOCK_ERREUR, useValue: () => erreurMock },
        { provide: LOCALE_ID, useValue: 'fr-FR' },
      ],
    });
    jeu = await preparer();
    const notifications = TestBed.inject(NotificationService);
    succes = vi.spyOn(notifications, 'succes').mockImplementation(() => undefined);
    erreur = vi.spyOn(notifications, 'erreur').mockImplementation(() => undefined);
  });

  afterEach(() => {
    TestBed.inject(MatDialog).closeAll();
    TestBed.resetTestingModule();
    document.body.innerHTML = '';
    localStorage.clear();
  });

  describe('F09-C1 ouverture en création', () => {
    it('F09-C1 affiche le titre « Nouvelle affectation »', async () => {
      await ouvrir({ affectation: null, personneId: jeu.zoe, date: LUN });
      expect(titre()).toBe('Nouvelle affectation');
    });

    it('F09-C1 préremplit la personne et les dates (début = fin = jour cliqué)', async () => {
      await ouvrir({ affectation: null, personneId: jeu.zoe, date: LUN });
      expect(valeur('Personne')).toBe(jeu.zoe);
      expect(valeur('Date de début')).toBe(LUN);
      expect(valeur('Date de fin')).toBe(LUN);
    });

    it('F09-C1 laisse le projet vide et le statut « Confirmée » par défaut', async () => {
      await ouvrir({ affectation: null, personneId: jeu.zoe, date: LUN });
      expect(valeur('Projet')).toBe('');
      expect(valeur('Statut')).toBe('confirmee');
    });

    it('F09-C1 préremplit aussi le projet quand `projetId` est fourni (contrat §6 ter)', async () => {
      await ouvrir({ affectation: null, personneId: jeu.zoe, date: LUN, projetId: jeu.alpha });
      expect(valeur('Projet')).toBe(jeu.alpha);
    });

    it('F09-C1 n’affiche pas le bouton « Supprimer » en création', async () => {
      await ouvrir({ affectation: null, personneId: jeu.zoe, date: LUN });
      expect(bouton('Supprimer')).toBeUndefined();
      expect(bouton('Annuler')).toBeDefined();
      expect(bouton('Enregistrer')).toBeDefined();
    });
  });

  describe('F09-C2 champs et validations', () => {
    it('F09-C2 le champ Personne propose les personnes ; il est obligatoire', async () => {
      await ouvrir({ affectation: null, date: LUN });
      expect(options('Personne')).toEqual(expect.arrayContaining(['Zoé Testeuse', 'Quentin Testeur']));
      await saisir('Projet', jeu.alpha);
      const avant = (await lister()).length;
      await cliquer('Enregistrer');
      expect(nbErreurs()).toBeGreaterThan(0);
      expect(resultat).toBe('ouvert');
      expect(await lister()).toHaveLength(avant);
    });

    it('F09-C2 le projet est obligatoire : Enregistrer sans projet affiche une erreur et ne ferme pas', async () => {
      await ouvrir({ affectation: null, personneId: jeu.zoe, date: LUN });
      const avant = (await lister()).length;
      await cliquer('Enregistrer');
      expect(nbErreurs()).toBeGreaterThan(0);
      expect(resultat).toBe('ouvert');
      expect(await lister()).toHaveLength(avant);
      expect(succes).not.toHaveBeenCalled();
    });

    it('F09-C2 le bouton Enregistrer n’est jamais désactivé', async () => {
      await ouvrir({ affectation: null, personneId: jeu.zoe, date: LUN });
      expect(bouton('Enregistrer')!.disabled).toBe(false);
      await cliquer('Enregistrer');
      expect(bouton('Enregistrer')!.disabled).toBe(false);
    });

    it('F09-C2 la liste des projets exclut les projets archivés (et garde terminés, provisoires, confirmés)', async () => {
      await ouvrir({ affectation: null, personneId: jeu.zoe, date: LUN });
      const projets = options('Projet');
      expect(projets).toEqual(expect.arrayContaining(['Projet Alpha', 'Projet Beta', 'Projet Gamma provisoire', 'Projet Epsilon terminé']));
      expect(projets).not.toContain('Projet Delta archivé');
      const valeurs = Array.from((champ('Projet') as HTMLSelectElement).options).map((o) => o.value);
      expect(valeurs).not.toContain(jeu.delta);
    });

    it('F09-C2 la liste des phases est limitée aux phases du projet choisi', async () => {
      await ouvrir({ affectation: null, personneId: jeu.zoe, date: LUN });
      await saisir('Projet', jeu.alpha);
      expect(options('Phase')).toEqual(['Alpha cadrage', 'Alpha développement']);
      await saisir('Projet', jeu.beta);
      expect(options('Phase')).toEqual(['Beta phase unique']);
    });

    it('F09-C2 la phase est facultative : enregistrement possible sans phase (phaseId null)', async () => {
      await creationValide();
      expect(valeur('Phase')).toBe('');
      await cliquer('Enregistrer');
      await vi.waitFor(() => expect(resultat).not.toBe('ouvert'));
      expect((resultat as { affectation: Affectation }).affectation.phaseId).toBeNull();
    });

    it('F09-C2 changer de projet réinitialise la phase choisie (qui n’appartient plus au projet)', async () => {
      await ouvrir({ affectation: null, personneId: jeu.zoe, date: LUN });
      await saisir('Projet', jeu.alpha);
      await saisir('Phase', jeu.phaseAlpha);
      expect(valeur('Phase')).toBe(jeu.phaseAlpha);
      await saisir('Projet', jeu.beta);
      expect(valeur('Phase')).toBe('');
    });

    it('F09-C2 une tâche du projet saisie par son nom est enregistrée comme tacheId (libelle null)', async () => {
      await creationValide();
      await saisir('Tâche', 'Alpha tâche 1');
      await cliquer('Enregistrer');
      await vi.waitFor(() => expect(resultat).not.toBe('ouvert'));
      const a = (resultat as { affectation: Affectation }).affectation;
      expect(a.tacheId).toBe(jeu.tacheAlpha);
      expect(a.libelle).toBeNull();
    });

    it('F09-C2 un libellé libre est enregistré comme libelle (tacheId null)', async () => {
      await creationValide();
      await saisir('Tâche', 'Support client');
      await cliquer('Enregistrer');
      await vi.waitFor(() => expect(resultat).not.toBe('ouvert'));
      const a = (resultat as { affectation: Affectation }).affectation;
      expect(a.libelle).toBe('Support client');
      expect(a.tacheId).toBeNull();
    });

    it('F09-C2 une tâche d’un autre projet n’est pas reconnue : elle devient un libellé libre', async () => {
      await creationValide();
      await saisir('Tâche', 'Beta tâche 1');
      await cliquer('Enregistrer');
      await vi.waitFor(() => expect(resultat).not.toBe('ouvert'));
      const a = (resultat as { affectation: Affectation }).affectation;
      expect(a.tacheId).toBeNull();
      expect(a.libelle).toBe('Beta tâche 1');
    });

    it('F09-C2 tâche vide : tacheId et libelle valent null', async () => {
      await creationValide();
      await cliquer('Enregistrer');
      await vi.waitFor(() => expect(resultat).not.toBe('ouvert'));
      const a = (resultat as { affectation: Affectation }).affectation;
      expect(a.tacheId).toBeNull();
      expect(a.libelle).toBeNull();
    });

    it('F09-C2 libellé libre limité à LONGUEUR_NOM_MAX : 200 accepté, 201 refusé', async () => {
      await creationValide();
      await saisir('Tâche', 'x'.repeat(LONGUEUR_NOM_MAX + 1));
      await cliquer('Enregistrer');
      expect(nbErreurs()).toBeGreaterThan(0);
      expect(resultat).toBe('ouvert');
      await saisir('Tâche', 'x'.repeat(LONGUEUR_NOM_MAX));
      await cliquer('Enregistrer');
      await vi.waitFor(() => expect(resultat).not.toBe('ouvert'));
      expect((resultat as { affectation: Affectation }).affectation.libelle).toHaveLength(LONGUEUR_NOM_MAX);
    });

    it('F09-C2 les dates de début et de fin sont obligatoires', async () => {
      await creationValide();
      await saisir('Date de début', '');
      await cliquer('Enregistrer');
      expect(nbErreurs()).toBeGreaterThan(0);
      expect(resultat).toBe('ouvert');
      await saisir('Date de début', LUN);
      await saisir('Date de fin', '');
      await cliquer('Enregistrer');
      expect(nbErreurs()).toBeGreaterThan(0);
      expect(resultat).toBe('ouvert');
    });

    it('F09-C2 les heures par jour sont obligatoires', async () => {
      await creationValide();
      await saisir('Heures par jour', '');
      await cliquer('Enregistrer');
      expect(nbErreurs()).toBeGreaterThan(0);
      expect(resultat).toBe('ouvert');
    });

    it('F09-C2 heures par pas de 0,25 : 0,3 refusé, 0,25 et 24 acceptés', async () => {
      await creationValide();
      await saisir('Heures par jour', 0.3);
      await cliquer('Enregistrer');
      expect(texteDialogue()).toContain(MSG_HEURES);
      expect(resultat).toBe('ouvert');
      await saisir('Heures par jour', 0.25);
      await cliquer('Enregistrer');
      await vi.waitFor(() => expect(resultat).not.toBe('ouvert'));
      expect((resultat as { affectation: Affectation }).affectation.heuresParJour).toBe(0.25);
    });

    it('F09-C2 24 h par jour est accepté (borne haute)', async () => {
      await creationValide();
      await saisir('Heures par jour', 24);
      await cliquer('Enregistrer');
      await vi.waitFor(() => expect(resultat).not.toBe('ouvert'));
      expect((resultat as { affectation: Affectation }).affectation.heuresParJour).toBe(24);
    });

    it('F09-C2 le statut propose « Confirmée » (défaut) et « Provisoire »', async () => {
      await ouvrir({ affectation: null, personneId: jeu.zoe, date: LUN });
      expect(options('Statut')).toEqual(['Confirmée', 'Provisoire']);
      expect(valeur('Statut')).toBe('confirmee');
    });

    it('F09-C2 le statut « Provisoire » choisi est enregistré', async () => {
      await creationValide();
      await saisir('Statut', 'provisoire');
      await cliquer('Enregistrer');
      await vi.waitFor(() => expect(resultat).not.toBe('ouvert'));
      expect((resultat as { affectation: Affectation }).affectation.statut).toBe('provisoire');
    });

    it('F09-C2 la note est limitée à LONGUEUR_NOTE_MAX : 2000 accepté, 2001 refusé', async () => {
      await creationValide();
      await saisir('Note', 'n'.repeat(LONGUEUR_NOTE_MAX + 1));
      await cliquer('Enregistrer');
      expect(nbErreurs()).toBeGreaterThan(0);
      expect(resultat).toBe('ouvert');
      await saisir('Note', 'n'.repeat(LONGUEUR_NOTE_MAX));
      await cliquer('Enregistrer');
      await vi.waitFor(() => expect(resultat).not.toBe('ouvert'));
      expect((resultat as { affectation: Affectation }).affectation.note).toHaveLength(LONGUEUR_NOTE_MAX);
    });

    it('F09-C2 une saisie complète crée l’affectation avec tous les champs saisis', async () => {
      await ouvrir({ affectation: null, personneId: jeu.quentin, date: LUN });
      await saisir('Projet', jeu.alpha);
      await saisir('Phase', jeu.phaseAlpha);
      await saisir('Tâche', 'Alpha tâche 1');
      await saisir('Date de fin', MAR);
      await saisir('Heures par jour', 3.5);
      await saisir('Statut', 'provisoire');
      await saisir('Note', 'Ma note');
      await cliquer('Enregistrer');
      await vi.waitFor(() => expect(resultat).not.toBe('ouvert'));
      const cree = (resultat as { affectation: Affectation }).affectation;
      expect(cree).toMatchObject({
        personneId: jeu.quentin, projetId: jeu.alpha, phaseId: jeu.phaseAlpha, tacheId: jeu.tacheAlpha, libelle: null,
        dateDebut: LUN, dateFin: MAR, heuresParJour: 3.5, statut: 'provisoire', note: 'Ma note',
      });
      expect(cree.id).toBeTruthy();
      expect(await lister()).toContainEqual(cree);
    });
  });

  describe('F09-C3 total en direct et avertissement de surallocation', () => {
    it('F09-C3 affiche le total h/j × jours travaillés (1 jour × 3 h = 3)', async () => {
      await ouvrir({ affectation: null, personneId: jeu.zoe, date: LUN2 });
      await saisir('Projet', jeu.alpha);
      await saisir('Heures par jour', 3);
      expect(contientNombre(total(), '3')).toBe(true);
    });

    it('F09-C3 le total se met à jour en direct quand les heures ou les dates changent', async () => {
      await ouvrir({ affectation: null, personneId: jeu.zoe, date: LUN2 });
      await saisir('Projet', jeu.alpha);
      await saisir('Heures par jour', 2);
      await saisir('Date de fin', VEN2);
      expect(contientNombre(total(), '10')).toBe(true);
      await saisir('Heures par jour', 3.5);
      expect(contientNombre(total(), '17.5')).toBe(true);
    });

    it('F09-C3 le total ignore le week-end (lundi à dimanche = 5 jours travaillés)', async () => {
      await ouvrir({ affectation: null, personneId: jeu.quentin, date: LUN2 });
      await saisir('Projet', jeu.alpha);
      await saisir('Heures par jour', 2);
      await saisir('Date de fin', DIM2);
      expect(contientNombre(total(), '10')).toBe(true);
    });

    it('F09-C3 le total ignore les jours de congé approuvé de la personne', async () => {
      await firstValueFrom(TestBed.inject(CongeService).create({
        personneId: jeu.quentin, type: 'conges_payes', dateDebut: MER2, dateFin: MER2, heuresParJour: null,
        statut: 'approuve', note: '', motifRefus: null,
      }));
      await ouvrir({ affectation: null, personneId: jeu.quentin, date: LUN2 });
      await saisir('Projet', jeu.alpha);
      await saisir('Heures par jour', 2);
      await saisir('Date de fin', VEN2);
      expect(contientNombre(total(), '8')).toBe(true);
    });

    it('F09-C3 le total change quand on change de personne (congé de Quentin, pas de Zoé)', async () => {
      await firstValueFrom(TestBed.inject(CongeService).create({
        personneId: jeu.quentin, type: 'conges_payes', dateDebut: MER2, dateFin: MER2, heuresParJour: null,
        statut: 'approuve', note: '', motifRefus: null,
      }));
      await ouvrir({ affectation: null, personneId: jeu.zoe, date: LUN2 });
      await saisir('Projet', jeu.alpha);
      await saisir('Heures par jour', 2);
      await saisir('Date de fin', VEN2);
      expect(contientNombre(total(), '10')).toBe(true);
      await saisir('Personne', jeu.quentin);
      expect(contientNombre(total(), '8')).toBe(true);
    });

    it('F09-C3 avertit exactement « Cette affectation met <nom> en surallocation le <date>. »', async () => {
      await ouvrir({ affectation: null, personneId: jeu.zoe, date: LUN });
      await saisir('Projet', jeu.alpha);
      await saisir('Heures par jour', 3); // 5 h confirmées (X) + 3 h > 7 h
      expect(avertSurallocation()).toBe(MSG_SURALLOCATION_LUN);
    });

    it('F09-C3 avec plusieurs jours en surallocation, l’avertissement cite le premier jour', async () => {
      await ouvrir({ affectation: null, personneId: jeu.zoe, date: LUN });
      await saisir('Projet', jeu.alpha);
      await saisir('Date de fin', VEN);
      await saisir('Heures par jour', 3);
      expect(avertSurallocation()).toBe(MSG_SURALLOCATION_LUN);
    });

    it('F09-C3 pas d’avertissement quand le total égale exactement la capacité (5 h + 2 h = 7 h)', async () => {
      await ouvrir({ affectation: null, personneId: jeu.zoe, date: LUN });
      await saisir('Projet', jeu.alpha);
      await saisir('Heures par jour', 2);
      expect(avertSurallocation()).toBe('');
      expect(texteDialogue()).not.toContain('en surallocation');
    });

    it('F09-C3 l’avertissement apparaît et disparaît en direct quand on change les heures', async () => {
      await ouvrir({ affectation: null, personneId: jeu.zoe, date: LUN });
      await saisir('Projet', jeu.alpha);
      await saisir('Heures par jour', 3);
      expect(avertSurallocation()).toBe(MSG_SURALLOCATION_LUN);
      await saisir('Heures par jour', 2);
      expect(avertSurallocation()).toBe('');
    });

    it('F09-C3 les affectations provisoires existantes ne comptent pas (Y = 6 h provisoire + 2 h confirmées)', async () => {
      await ouvrir({ affectation: null, personneId: jeu.zoe, date: LUN2 });
      await saisir('Projet', jeu.alpha);
      await saisir('Heures par jour', 2);
      expect(avertSurallocation()).toBe('');
    });

    it('F09-C3 une affectation provisoire en cours de saisie ne déclenche pas d’avertissement', async () => {
      await ouvrir({ affectation: null, personneId: jeu.zoe, date: LUN });
      await saisir('Projet', jeu.alpha);
      await saisir('Heures par jour', 5);
      expect(avertSurallocation()).not.toBe('');
      await saisir('Statut', 'provisoire');
      expect(avertSurallocation()).toBe('');
    });

    it('F09-C3 en modification, l’affectation elle-même n’est pas comptée (5 h → 7 h : pas d’avertissement)', async () => {
      await ouvrir({ affectation: jeu.x });
      await saisir('Heures par jour', 7);
      expect(avertSurallocation()).toBe('');
    });

    it('F09-C3 en modification, 8 h seul dépasse la capacité de 7 h : avertissement sur le premier jour', async () => {
      await ouvrir({ affectation: jeu.x });
      await saisir('Heures par jour', 8);
      expect(avertSurallocation()).toBe(MSG_SURALLOCATION_LUN);
    });

    it('F09-C3 l’avertissement ne bloque pas l’enregistrement', async () => {
      await ouvrir({ affectation: null, personneId: jeu.zoe, date: LUN });
      await saisir('Projet', jeu.alpha);
      await saisir('Heures par jour', 3);
      expect(avertSurallocation()).toBe(MSG_SURALLOCATION_LUN);
      const avant = (await lister()).length;
      await cliquer('Enregistrer');
      await vi.waitFor(() => expect(resultat).not.toBe('ouvert'));
      expect(resultat).toMatchObject({ action: 'enregistree' });
      expect(await lister()).toHaveLength(avant + 1);
    });
  });

  describe('F09-C4 modification et suppression', () => {
    it('F09-C4 ouvert avec une affectation : titre « Modifier l’affectation »', async () => {
      await ouvrir({ affectation: jeu.x });
      expect(titre()).toBe('Modifier l’affectation');
    });

    it('F09-C4 les champs sont préremplis avec l’affectation', async () => {
      await ouvrir({ affectation: jeu.x });
      expect(valeur('Personne')).toBe(jeu.zoe);
      expect(valeur('Projet')).toBe(jeu.beta);
      expect(valeur('Phase')).toBe(jeu.phaseBeta);
      expect(valeur('Tâche')).toBe('Support X');
      expect(valeur('Date de début')).toBe(LUN);
      expect(valeur('Date de fin')).toBe(VEN);
      expect(Number(valeur('Heures par jour'))).toBe(5);
      expect(valeur('Statut')).toBe('confirmee');
      expect(valeur('Note')).toBe('Note X');
    });

    it('F09-C4 une affectation sur une tâche du projet préremplit le champ Tâche avec le nom de la tâche', async () => {
      const liee = await firstValueFrom(TestBed.inject(AffectationService).create({
        ...jeu.x, tacheId: jeu.tacheBeta, libelle: null,
      } as Omit<Affectation, 'id'>));
      await ouvrir({ affectation: liee });
      expect(valeur('Tâche')).toBe('Beta tâche 1');
    });

    it('F09-C4 le bouton « Supprimer » est présent en modification', async () => {
      await ouvrir({ affectation: jeu.x });
      expect(bouton('Supprimer')).toBeDefined();
    });

    it('F09-C4 « Supprimer » demande la confirmation « Supprimer cette affectation ? » sans supprimer', async () => {
      await ouvrir({ affectation: jeu.x });
      await cliquer('Supprimer');
      await vi.waitFor(() => expect(document.querySelector('app-confirmation-dialog')).not.toBeNull());
      expect(texte(document.querySelector('app-confirmation-dialog'))).toContain('Supprimer cette affectation ?');
      expect(await lister()).toContainEqual(jeu.x);
      expect(resultat).toBe('ouvert');
    });

    it('F09-C4 « Annuler » dans la confirmation conserve l’affectation et laisse le dialogue ouvert', async () => {
      await ouvrir({ affectation: jeu.x });
      await cliquer('Supprimer');
      await vi.waitFor(() => expect(document.querySelector('app-confirmation-dialog')).not.toBeNull());
      bouton('Annuler', document.querySelector('app-confirmation-dialog')!)!.click();
      await vi.waitFor(() => expect(document.querySelector('app-confirmation-dialog')).toBeNull());
      await stabiliser();
      expect(await lister()).toContainEqual(jeu.x);
      expect(resultat).toBe('ouvert');
      expect(succes).not.toHaveBeenCalled();
    });

    it('F09-C4 confirmer la suppression supprime l’affectation et ferme avec { action: « supprimee », id }', async () => {
      await ouvrir({ affectation: jeu.x });
      await cliquer('Supprimer');
      await vi.waitFor(() => expect(document.querySelector('app-confirmation-dialog')).not.toBeNull());
      const confirmation = document.querySelector('app-confirmation-dialog')!;
      const confirmer = Array.from(confirmation.querySelectorAll('button')).find((b) => texte(b) !== 'Annuler')!;
      confirmer.click();
      await vi.waitFor(() => expect(resultat).not.toBe('ouvert'));
      expect(resultat).toEqual({ action: 'supprimee', id: jeu.x.id });
      expect((await lister()).some((a) => a.id === jeu.x.id)).toBe(false);
    });

    it('F09-C4 enregistrer en modification met à jour la même affectation (même id, pas de doublon)', async () => {
      await ouvrir({ affectation: jeu.x });
      await saisir('Heures par jour', 6);
      await saisir('Note', 'Note modifiée');
      const avant = (await lister()).length;
      await cliquer('Enregistrer');
      await vi.waitFor(() => expect(resultat).not.toBe('ouvert'));
      const mise = (resultat as { affectation: Affectation }).affectation;
      expect(mise.id).toBe(jeu.x.id);
      expect(mise).toMatchObject({ heuresParJour: 6, note: 'Note modifiée', projetId: jeu.beta, personneId: jeu.zoe });
      const toutes = await lister();
      expect(toutes).toHaveLength(avant);
      expect(toutes.find((a) => a.id === jeu.x.id)).toEqual(mise);
    });
  });

  describe('F09-C5 notifications et résultat de fermeture', () => {
    it('F09-C5 enregistrement : notification « Affectation enregistrée. » et résultat { action: « enregistree », affectation }', async () => {
      await creationValide();
      await cliquer('Enregistrer');
      await vi.waitFor(() => expect(resultat).not.toBe('ouvert'));
      expect(succes).toHaveBeenCalledTimes(1);
      expect(succes.mock.calls[0][0]).toBe('Affectation enregistrée.');
      expect(resultat).toMatchObject({ action: 'enregistree', affectation: { projetId: jeu.alpha, personneId: jeu.zoe } });
      expect(erreur).not.toHaveBeenCalled();
    });

    it('F09-C5 modification : notification « Affectation enregistrée. »', async () => {
      await ouvrir({ affectation: jeu.x });
      await saisir('Heures par jour', 4);
      await cliquer('Enregistrer');
      await vi.waitFor(() => expect(resultat).not.toBe('ouvert'));
      expect(succes).toHaveBeenCalledWith('Affectation enregistrée.');
    });

    it('F09-C5 suppression : notification « Affectation supprimée. »', async () => {
      await ouvrir({ affectation: jeu.x });
      await cliquer('Supprimer');
      await vi.waitFor(() => expect(document.querySelector('app-confirmation-dialog')).not.toBeNull());
      Array.from(document.querySelector('app-confirmation-dialog')!.querySelectorAll('button'))
        .find((b) => texte(b) !== 'Annuler')!.click();
      await vi.waitFor(() => expect(resultat).not.toBe('ouvert'));
      expect(succes).toHaveBeenCalledTimes(1);
      expect(succes.mock.calls[0][0]).toBe('Affectation supprimée.');
    });

    it('F09-C5 « Annuler » ferme avec undefined, sans écriture ni notification', async () => {
      await creationValide();
      const avant = await lister();
      await cliquer('Annuler');
      await vi.waitFor(() => expect(resultat).toBeUndefined());
      expect(await lister()).toEqual(avant);
      expect(succes).not.toHaveBeenCalled();
      expect(erreur).not.toHaveBeenCalled();
    });

    it('F09-C5 l’affectation créée est disponible immédiatement dans le service (watchAll émet la nouvelle)', async () => {
      await creationValide();
      await cliquer('Enregistrer');
      await vi.waitFor(() => expect(resultat).not.toBe('ouvert'));
      const flux = await firstValueFrom(TestBed.inject(AffectationService).watchAll());
      expect(flux.some((a) => a.projetId === jeu.alpha && a.dateDebut === LUN && a.heuresParJour === 2)).toBe(true);
    });
  });

  describe('F09-C6 messages d’erreur exacts', () => {
    it('F09-C6 heures hors bornes (25) → « Saisissez une valeur entre 0,25 et 24 heures. »', async () => {
      await creationValide();
      await saisir('Heures par jour', 25);
      await cliquer('Enregistrer');
      expect(texteDialogue()).toContain(MSG_HEURES);
      expect(resultat).toBe('ouvert');
    });

    it('F09-C6 heures hors bornes (0 et 0,1) → même message', async () => {
      await creationValide();
      await saisir('Heures par jour', 0);
      await cliquer('Enregistrer');
      expect(texteDialogue()).toContain(MSG_HEURES);
      await saisir('Heures par jour', 0.1);
      expect(texteDialogue()).toContain(MSG_HEURES);
      expect(resultat).toBe('ouvert');
    });

    it('F09-C6 heures valides : le message n’est pas affiché', async () => {
      await creationValide();
      await cliquer('Enregistrer');
      await vi.waitFor(() => expect(resultat).not.toBe('ouvert'));
      expect(texteDialogue()).not.toContain(MSG_HEURES);
    });

    it('F09-C6 fin antérieure au début → « La date de fin doit être postérieure ou égale à la date de début. »', async () => {
      await creationValide();
      await saisir('Date de début', VEN);
      await saisir('Date de fin', LUN);
      await cliquer('Enregistrer');
      expect(texteDialogue()).toContain(MSG_DATES);
      expect(resultat).toBe('ouvert');
      expect(succes).not.toHaveBeenCalled();
    });

    it('F09-C6 fin égale au début : pas d’erreur de dates', async () => {
      await creationValide();
      await saisir('Date de début', MAR);
      await saisir('Date de fin', MAR);
      await cliquer('Enregistrer');
      await vi.waitFor(() => expect(resultat).not.toBe('ouvert'));
      expect(texteDialogue()).not.toContain(MSG_DATES);
    });

    it('F09-C6 le message de dates disparaît une fois les dates corrigées', async () => {
      await creationValide();
      await saisir('Date de début', VEN);
      await saisir('Date de fin', LUN);
      await cliquer('Enregistrer');
      expect(texteDialogue()).toContain(MSG_DATES);
      await saisir('Date de fin', VEN);
      expect(texteDialogue()).not.toContain(MSG_DATES);
    });
  });

  describe('F09 cas limites : hors des dates du projet', () => {
    it('F09 avertit « Cette affectation sort des dates du projet. » quand la fin dépasse le projet', async () => {
      await creationValide();
      await saisir('Date de début', '2031-03-27');
      await saisir('Date de fin', '2031-03-31');
      expect(avertHorsProjet()).toBe(MSG_HORS_PROJET);
    });

    it('F09 avertit quand le début précède le projet', async () => {
      await creationValide();
      await saisir('Date de début', '2031-03-02');
      await saisir('Date de fin', '2031-03-04');
      expect(avertHorsProjet()).toBe(MSG_HORS_PROJET);
    });

    it('F09 pas d’avertissement quand la période est incluse, bornes du projet comprises', async () => {
      await creationValide();
      await saisir('Date de début', LUN);
      await saisir('Date de fin', '2031-03-28');
      expect(avertHorsProjet()).toBe('');
      expect(texteDialogue()).not.toContain(MSG_HORS_PROJET);
    });

    it('F09 pas d’avertissement tant qu’aucun projet n’est choisi', async () => {
      await ouvrir({ affectation: null, personneId: jeu.zoe, date: '2031-06-02' });
      expect(texteDialogue()).not.toContain(MSG_HORS_PROJET);
    });

    it('F09 l’avertissement suit le projet choisi et ne bloque pas l’enregistrement', async () => {
      await ouvrir({ affectation: null, personneId: jeu.quentin, date: '2031-04-01' });
      await saisir('Projet', jeu.alpha);
      await saisir('Heures par jour', 2);
      expect(avertHorsProjet()).toBe(MSG_HORS_PROJET);
      await cliquer('Enregistrer');
      await vi.waitFor(() => expect(resultat).not.toBe('ouvert'));
      expect(resultat).toMatchObject({ action: 'enregistree' });
    });
  });

  describe('F09 / F02-C7 échec du service', () => {
    it('F02-C7 échec d’enregistrement : le dialogue reste ouvert, la saisie est conservée, notification d’erreur', async () => {
      await ouvrir({ affectation: null, personneId: jeu.zoe, date: LUN });
      await saisir('Projet', jeu.alpha);
      await saisir('Heures par jour', 2.5);
      await saisir('Note', 'à conserver');
      const avant = await lister();
      erreurMock = true;
      await cliquer('Enregistrer');
      await vi.waitFor(() => expect(erreur).toHaveBeenCalled());
      expect(resultat).toBe('ouvert');
      expect(formulaire().isConnected).toBe(true);
      expect(valeur('Projet')).toBe(jeu.alpha);
      expect(Number(valeur('Heures par jour'))).toBe(2.5);
      expect(valeur('Note')).toBe('à conserver');
      expect(succes).not.toHaveBeenCalled();
      erreurMock = false;
      expect(await lister()).toEqual(avant);
    });

    it('F02-C7 après un échec, un nouvel essai réussi enregistre et ferme', async () => {
      await creationValide();
      erreurMock = true;
      await cliquer('Enregistrer');
      await vi.waitFor(() => expect(erreur).toHaveBeenCalled());
      erreurMock = false;
      await cliquer('Enregistrer');
      await vi.waitFor(() => expect(resultat).not.toBe('ouvert'));
      expect(resultat).toMatchObject({ action: 'enregistree' });
      expect(succes).toHaveBeenCalledWith('Affectation enregistrée.');
    });

    it('F02-C7 échec de modification : dialogue ouvert, saisie conservée, affectation inchangée', async () => {
      await ouvrir({ affectation: jeu.x });
      await saisir('Heures par jour', 6);
      erreurMock = true;
      await cliquer('Enregistrer');
      await vi.waitFor(() => expect(erreur).toHaveBeenCalled());
      erreurMock = false;
      expect(resultat).toBe('ouvert');
      expect(Number(valeur('Heures par jour'))).toBe(6);
      expect((await lister()).find((a) => a.id === jeu.x.id)).toEqual(jeu.x);
    });

    it('F02-C7 échec de suppression : dialogue ouvert, affectation conservée, notification d’erreur', async () => {
      await ouvrir({ affectation: jeu.x });
      await cliquer('Supprimer');
      await vi.waitFor(() => expect(document.querySelector('app-confirmation-dialog')).not.toBeNull());
      erreurMock = true;
      Array.from(document.querySelector('app-confirmation-dialog')!.querySelectorAll('button'))
        .find((b) => texte(b) !== 'Annuler')!.click();
      await vi.waitFor(() => expect(erreur).toHaveBeenCalled());
      erreurMock = false;
      await stabiliser();
      expect(resultat).toBe('ouvert');
      expect(await lister()).toContainEqual(jeu.x);
      expect(succes).not.toHaveBeenCalled();
    });
  });

  describe('F10 cas limite : projet provisoire', () => {
    it('F10 en création, choisir un projet provisoire passe le statut par défaut à « Provisoire »', async () => {
      await ouvrir({ affectation: null, personneId: jeu.zoe, date: LUN2 });
      expect(valeur('Statut')).toBe('confirmee');
      await saisir('Projet', jeu.gamma);
      expect(valeur('Statut')).toBe('provisoire');
    });

    it('F10 en création avec `projetId` d’un projet provisoire, le statut initial est « Provisoire »', async () => {
      await ouvrir({ affectation: null, personneId: jeu.zoe, date: LUN2, projetId: jeu.gamma });
      expect(valeur('Statut')).toBe('provisoire');
    });

    it('F10 un projet confirmé laisse le statut « Confirmée »', async () => {
      await ouvrir({ affectation: null, personneId: jeu.zoe, date: LUN2 });
      await saisir('Projet', jeu.alpha);
      expect(valeur('Statut')).toBe('confirmee');
    });

    it('F10 l’utilisateur peut repasser en « Confirmée » et l’enregistrer', async () => {
      await ouvrir({ affectation: null, personneId: jeu.quentin, date: LUN2 });
      await saisir('Projet', jeu.gamma);
      await saisir('Statut', 'confirmee');
      await saisir('Heures par jour', 2);
      await cliquer('Enregistrer');
      await vi.waitFor(() => expect(resultat).not.toBe('ouvert'));
      expect((resultat as { affectation: Affectation }).affectation.statut).toBe('confirmee');
    });

    it('F10 l’enregistrement avec le statut par défaut crée une affectation provisoire', async () => {
      await ouvrir({ affectation: null, personneId: jeu.quentin, date: LUN2 });
      await saisir('Projet', jeu.gamma);
      await saisir('Heures par jour', 2);
      await cliquer('Enregistrer');
      await vi.waitFor(() => expect(resultat).not.toBe('ouvert'));
      expect((resultat as { affectation: Affectation }).affectation.statut).toBe('provisoire');
    });

    it('F10 en modification, le statut existant est conservé quand on change de projet', async () => {
      await ouvrir({ affectation: jeu.x });
      await saisir('Projet', jeu.gamma);
      expect(valeur('Statut')).toBe('confirmee');
    });
  });
});
