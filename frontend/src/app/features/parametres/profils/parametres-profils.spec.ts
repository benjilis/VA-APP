import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideRouter } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { LONGUEUR_NOM_MAX } from '../../../core/domain/constantes';
import { AuthService, MockEntraIdAuthService } from '../../../core/auth/auth.service';
import { MOCK_USERS } from '../../../core/auth/mock-users';
import { MOCK_LATENCE_MS } from '../../../core/mock/mock-tokens';
import { provideMockServices } from '../../../core/mock/provide-mock-services';
import { NotificationService } from '../../../core/notifications/notification.service';
import { CompetenceService } from '../../../core/services/competence.service';
import { PersonneService } from '../../../core/services/personne.service';
import { ProfilService } from '../../../core/services/profil.service';
import { ParametresProfils } from './parametres-profils';

/*
 * Contrat DOM de l'onglet « Profils et compétences » :
 *  - deux zones : [aria-label="Profils"] et [aria-label="Compétences"]
 *  - ajout : input[aria-label="Nom du nouveau profil"] + bouton « Ajouter un profil » ;
 *            input[aria-label="Nom de la nouvelle compétence"] + bouton « Ajouter une compétence »
 *  - une ligne par profil : .profil-ligne (.profil-nom, boutons « Renommer » et « Supprimer ») ;
 *    une ligne par compétence : .competence-ligne (.competence-nom, mêmes boutons)
 *  - « Renommer » transforme la ligne en édition : input[aria-label="Nom du profil"] (ou "Nom de la compétence")
 *    pré-rempli, boutons « Enregistrer » et « Annuler » dans la ligne
 *  - dans une .profil-ligne : compétences associées en .competence-associee > .competence-associee-nom, et
 *    input[aria-label="Ajouter une compétence au profil"] (autocomplétion, <mat-option> dans l'overlay ; option de
 *    création au libellé exact : Créer la compétence "<saisie>")
 *  - doublon : message affiché dans la zone concernée ; refus de suppression d'un profil utilisé :
 *    NotificationService.erreur(message) ; suppression d'une compétence attribuée : confirmer() (bouton « Confirmer »)
 */

const attendre = () => new Promise<void>((r) => setTimeout(r, 0));
const texte = (el: Element | null | undefined): string => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
const zone = (libelle: 'Profils' | 'Compétences'): HTMLElement => document.querySelector(`[aria-label="${libelle}"]`) as HTMLElement;
const lignesProfils = (): HTMLElement[] => Array.from(document.querySelectorAll('.profil-ligne'));
const lignesCompetences = (): HTMLElement[] => Array.from(document.querySelectorAll('.competence-ligne'));
const nomsProfils = () => lignesProfils().map((l) => texte(l.querySelector('.profil-nom')));
const nomsCompetences = () => lignesCompetences().map((l) => texte(l.querySelector('.competence-nom')));
const ligneProfil = (nom: string) => lignesProfils().find((l) => texte(l.querySelector('.profil-nom')) === nom)!;
const ligneCompetence = (nom: string) => lignesCompetences().find((l) => texte(l.querySelector('.competence-nom')) === nom)!;
const bouton = (libelle: string, racine: ParentNode = document): HTMLButtonElement | undefined =>
  Array.from(racine.querySelectorAll('button')).find((b) => texte(b) === libelle);

function saisir(el: Element, valeur: string): void {
  const input = el as HTMLInputElement;
  input.value = valeur;
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

async function creer(): Promise<ComponentFixture<ParametresProfils>> {
  TestBed.configureTestingModule({
    imports: [ParametresProfils],
    providers: [
          provideRouter([]), provideMockServices(), { provide: MOCK_LATENCE_MS, useValue: 0 },
          { provide: AuthService, useClass: MockEntraIdAuthService },
        ],
  });
  TestBed.inject(AuthService).login(MOCK_USERS[0].objectId);
  const fixture = TestBed.createComponent(ParametresProfils);
  document.body.appendChild(fixture.nativeElement);
  await fixture.whenStable();
  await vi.waitFor(() => expect(lignesProfils().length).toBeGreaterThan(0));
  return fixture;
}

async function ajouterProfil(nom: string): Promise<void> {
  saisir(zone('Profils').querySelector('input[aria-label="Nom du nouveau profil"]')!, nom);
  bouton('Ajouter un profil', zone('Profils'))!.click();
  await attendre();
}
async function ajouterCompetence(nom: string): Promise<void> {
  saisir(zone('Compétences').querySelector('input[aria-label="Nom de la nouvelle compétence"]')!, nom);
  bouton('Ajouter une compétence', zone('Compétences'))!.click();
  await attendre();
}
async function renommer(ligne: HTMLElement, champ: 'Nom du profil' | 'Nom de la compétence', nom: string): Promise<void> {
  bouton('Renommer', ligne)!.click();
  await vi.waitFor(() => expect(ligne.querySelector(`input[aria-label="${champ}"]`)).not.toBeNull());
  saisir(ligne.querySelector(`input[aria-label="${champ}"]`)!, nom);
  bouton('Enregistrer', ligne)!.click();
  await attendre();
}

describe('ParametresProfils (onglet « Profils et compétences »)', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => {
    TestBed.inject(MatDialog).closeAll();
    TestBed.resetTestingModule();
    document.body.innerHTML = '';
    localStorage.clear();
  });

  describe('profils (F23-C1)', () => {
    it('F23-C1 liste les profils et les compétences du jeu de démonstration', async () => {
      await creer();
      expect(nomsProfils()).toEqual(expect.arrayContaining(['Chef de projet', 'Développeur front', 'Développeur back', 'Développeur full stack']));
      await vi.waitFor(() => expect(nomsCompetences()).toEqual(expect.arrayContaining(['Angular', 'SQL', 'Planification'])));
    });

    it('F23-C1 crée un profil (« Ajouter un profil »), visible dans la liste et persisté', async () => {
      await creer();
      await ajouterProfil('Testeur QA');
      await vi.waitFor(() => expect(nomsProfils()).toContain('Testeur QA'));
      const profils = await firstValueFrom(TestBed.inject(ProfilService).list());
      const cree = profils.find((p) => p.nom === 'Testeur QA')!;
      expect(cree.competenceIds).toEqual([]);
    });

    it('F23-C1 profil sans compétence associée accepté (0 à n)', async () => {
      await creer();
      await ajouterProfil('Profil nu');
      await vi.waitFor(() => expect(nomsProfils()).toContain('Profil nu'));
      expect(ligneProfil('Profil nu').querySelectorAll('.competence-associee')).toHaveLength(0);
    });

    it('F23-C1 nom de profil vide : rien n\'est créé', async () => {
      await creer();
      const avant = nomsProfils().length;
      await ajouterProfil('   ');
      expect(nomsProfils()).toHaveLength(avant);
      expect(await firstValueFrom(TestBed.inject(ProfilService).list())).toHaveLength(avant);
    });

    it('F23-C1 nom de profil de plus de LONGUEUR_NOM_MAX caractères : rien n\'est créé', async () => {
      await creer();
      const avant = nomsProfils().length;
      await ajouterProfil('x'.repeat(LONGUEUR_NOM_MAX + 1));
      expect(await firstValueFrom(TestBed.inject(ProfilService).list())).toHaveLength(avant);
    });

    it('F23-C1 nom de profil de exactement LONGUEUR_NOM_MAX caractères : accepté', async () => {
      await creer();
      const avant = nomsProfils().length;
      await ajouterProfil('x'.repeat(LONGUEUR_NOM_MAX));
      await vi.waitFor(async () => expect(await firstValueFrom(TestBed.inject(ProfilService).list())).toHaveLength(avant + 1));
    });

    it('F23-C1 renomme un profil sans changer son identifiant', async () => {
      await creer();
      const avant = (await firstValueFrom(TestBed.inject(ProfilService).list())).find((p) => p.nom === 'Développeur back')!;
      await renommer(ligneProfil('Développeur back'), 'Nom du profil', 'Ingénieur back-end');
      await vi.waitFor(() => expect(nomsProfils()).toContain('Ingénieur back-end'));
      expect(nomsProfils()).not.toContain('Développeur back');
      const apres = (await firstValueFrom(TestBed.inject(ProfilService).list())).find((p) => p.id === avant.id)!;
      expect(apres.nom).toBe('Ingénieur back-end');
      expect(apres.competenceIds).toEqual(avant.competenceIds);
    });

    it('F23-C1 renommer un profil en changeant seulement la casse ou les accents est accepté (pas de faux doublon)', async () => {
      await creer();
      await renommer(ligneProfil('Développeur back'), 'Nom du profil', 'DEVELOPPEUR BACK');
      await vi.waitFor(() => expect(nomsProfils()).toContain('DEVELOPPEUR BACK'));
    });

    it('F23-C1 supprime un profil non utilisé', async () => {
      await creer();
      await ajouterProfil('Éphémère');
      await vi.waitFor(() => expect(nomsProfils()).toContain('Éphémère'));
      bouton('Supprimer', ligneProfil('Éphémère'))!.click();
      await vi.waitFor(() => expect(nomsProfils()).not.toContain('Éphémère'));
      const profils = await firstValueFrom(TestBed.inject(ProfilService).list());
      expect(profils.some((p) => p.nom === 'Éphémère')).toBe(false);
    });
  });

  describe('doublons (F23-C1, F23-C7)', () => {
    it('F23-C7 profil en double : « Ce profil existe déjà. » et rien n\'est créé', async () => {
      await creer();
      const avant = nomsProfils().length;
      await ajouterProfil('Chef de projet');
      await vi.waitFor(() => expect(texte(zone('Profils'))).toContain('Ce profil existe déjà.'));
      expect(await firstValueFrom(TestBed.inject(ProfilService).list())).toHaveLength(avant);
    });

    it('F23-C1 / F23-C7 doublon de profil sans tenir compte de la casse ni des accents', async () => {
      await creer();
      const avant = nomsProfils().length;
      await ajouterProfil('DEVELOPPEUR FRONT');
      await vi.waitFor(() => expect(texte(zone('Profils'))).toContain('Ce profil existe déjà.'));
      expect(await firstValueFrom(TestBed.inject(ProfilService).list())).toHaveLength(avant);
    });

    it('F23-C7 renommer un profil avec le nom d\'un autre : « Ce profil existe déjà. » et le profil garde son nom', async () => {
      await creer();
      bouton('Renommer', ligneProfil('Développeur back'))!.click();
      await vi.waitFor(() => expect(ligneProfil('Développeur back').querySelector('input[aria-label="Nom du profil"]')).not.toBeNull());
      saisir(ligneProfil('Développeur back').querySelector('input[aria-label="Nom du profil"]')!, 'chef de projet');
      bouton('Enregistrer', ligneProfil('Développeur back'))!.click();
      await vi.waitFor(() => expect(texte(zone('Profils'))).toContain('Ce profil existe déjà.'));
      const profils = await firstValueFrom(TestBed.inject(ProfilService).list());
      expect(profils.filter((p) => p.nom === 'Développeur back')).toHaveLength(1);
    });

    it('F23-C7 compétence en double : « Cette compétence existe déjà. » (casse et accents ignorés) et rien n\'est créé', async () => {
      await creer();
      await vi.waitFor(() => expect(nomsCompetences().length).toBeGreaterThan(0));
      const avant = nomsCompetences().length;
      await ajouterCompetence('accessibilite');
      await vi.waitFor(() => expect(texte(zone('Compétences'))).toContain('Cette compétence existe déjà.'));
      expect(await firstValueFrom(TestBed.inject(CompetenceService).list())).toHaveLength(avant);
    });

    it('F23-C7 renommer une compétence avec le nom d\'une autre : « Cette compétence existe déjà. »', async () => {
      await creer();
      await vi.waitFor(() => expect(nomsCompetences()).toContain('Angular'));
      bouton('Renommer', ligneCompetence('Angular'))!.click();
      await vi.waitFor(() => expect(ligneCompetence('Angular').querySelector('input[aria-label="Nom de la compétence"]')).not.toBeNull());
      saisir(ligneCompetence('Angular').querySelector('input[aria-label="Nom de la compétence"]')!, 'SQL');
      bouton('Enregistrer', ligneCompetence('Angular'))!.click();
      await vi.waitFor(() => expect(texte(zone('Compétences'))).toContain('Cette compétence existe déjà.'));
    });
  });

  describe('compétences du catalogue (F23-C1)', () => {
    it('F23-C1 crée une compétence (« Ajouter une compétence ») visible dans le catalogue', async () => {
      await creer();
      await ajouterCompetence('Kubernetes');
      await vi.waitFor(() => expect(nomsCompetences()).toContain('Kubernetes'));
      expect((await firstValueFrom(TestBed.inject(CompetenceService).list())).some((c) => c.nom === 'Kubernetes')).toBe(true);
    });

    it('F23-C1 nom de compétence vide ou trop long : rien n\'est créé', async () => {
      await creer();
      await vi.waitFor(() => expect(nomsCompetences().length).toBeGreaterThan(0));
      const avant = (await firstValueFrom(TestBed.inject(CompetenceService).list())).length;
      await ajouterCompetence('');
      await ajouterCompetence('y'.repeat(LONGUEUR_NOM_MAX + 1));
      expect(await firstValueFrom(TestBed.inject(CompetenceService).list())).toHaveLength(avant);
    });

    it('F23-C1 renomme une compétence sans changer son identifiant', async () => {
      await creer();
      await vi.waitFor(() => expect(nomsCompetences()).toContain('Tests front'));
      const avant = (await firstValueFrom(TestBed.inject(CompetenceService).list())).find((c) => c.nom === 'Tests front')!;
      await renommer(ligneCompetence('Tests front'), 'Nom de la compétence', 'Tests unitaires front');
      await vi.waitFor(() => expect(nomsCompetences()).toContain('Tests unitaires front'));
      const apres = (await firstValueFrom(TestBed.inject(CompetenceService).list())).find((c) => c.id === avant.id)!;
      expect(apres.nom).toBe('Tests unitaires front');
    });

    it('F23-C1 supprime une compétence du catalogue qui n\'est attribuée à personne ni liée à un profil, sans confirmation', async () => {
      await creer();
      await ajouterCompetence('Orpheline');
      await vi.waitFor(() => expect(nomsCompetences()).toContain('Orpheline'));
      bouton('Supprimer', ligneCompetence('Orpheline'))!.click();
      await vi.waitFor(() => expect(nomsCompetences()).not.toContain('Orpheline'));
    });
  });

  describe('compétences d\'un profil (F23-C2)', () => {
    it('F23-C2 affiche les compétences associées à chaque profil', async () => {
      await creer();
      const associees = Array.from(ligneProfil('Développeur back').querySelectorAll('.competence-associee .competence-associee-nom')).map((e) => texte(e));
      expect(associees.sort()).toEqual(['.NET / C#', 'API REST', 'Entity Framework', 'SQL', 'Tests back']);
    });

    it('F23-C2 ajoute une compétence existante du catalogue à un profil (autocomplétion)', async () => {
      await creer();
      const ligne = ligneProfil('Chef de projet');
      const input = ligne.querySelector('input[aria-label="Ajouter une compétence au profil"]') as HTMLInputElement;
      input.focus();
      saisir(input, 'Angular');
      await vi.waitFor(() => expect(Array.from(document.querySelectorAll('mat-option')).some((o) => texte(o) === 'Angular')).toBe(true));
      (Array.from(document.querySelectorAll('mat-option')).find((o) => texte(o) === 'Angular') as HTMLElement).click();
      await vi.waitFor(async () => {
        const profils = await firstValueFrom(TestBed.inject(ProfilService).list());
        const competences = await firstValueFrom(TestBed.inject(CompetenceService).list());
        const angular = competences.find((c) => c.nom === 'Angular')!;
        expect(profils.find((p) => p.nom === 'Chef de projet')!.competenceIds).toContain(angular.id);
      });
      await vi.waitFor(() =>
        expect(Array.from(ligneProfil('Chef de projet').querySelectorAll('.competence-associee-nom')).map((e) => texte(e))).toContain('Angular'),
      );
    });

    it('F23-C2 « Créer la compétence "<saisie>" » ajoute la compétence au catalogue et au profil en une action', async () => {
      await creer();
      const avantCatalogue = (await firstValueFrom(TestBed.inject(CompetenceService).list())).length;
      const ligne = ligneProfil('Développeur front');
      const input = ligne.querySelector('input[aria-label="Ajouter une compétence au profil"]') as HTMLInputElement;
      input.focus();
      saisir(input, 'Storybook');
      const libelle = 'Créer la compétence "Storybook"';
      await vi.waitFor(() => expect(Array.from(document.querySelectorAll('mat-option')).some((o) => texte(o) === libelle)).toBe(true));
      (Array.from(document.querySelectorAll('mat-option')).find((o) => texte(o) === libelle) as HTMLElement).click();

      await vi.waitFor(async () => {
        const competences = await firstValueFrom(TestBed.inject(CompetenceService).list());
        expect(competences).toHaveLength(avantCatalogue + 1);
        const cree = competences.find((c) => c.nom === 'Storybook')!;
        expect(cree).toBeDefined();
        const profil = (await firstValueFrom(TestBed.inject(ProfilService).list())).find((p) => p.nom === 'Développeur front')!;
        expect(profil.competenceIds).toContain(cree.id);
      });
    });

    it('F23-C2 l\'option « Créer la compétence » n\'est pas proposée quand la saisie correspond déjà à une compétence du catalogue', async () => {
      await creer();
      const ligne = ligneProfil('Chef de projet');
      const input = ligne.querySelector('input[aria-label="Ajouter une compétence au profil"]') as HTMLInputElement;
      input.focus();
      saisir(input, 'Angular');
      await vi.waitFor(() => expect(document.querySelector('mat-option')).not.toBeNull());
      const textes = Array.from(document.querySelectorAll('mat-option')).map((o) => texte(o));
      expect(textes).not.toContain('Créer la compétence "Angular"');
    });
  });

  describe('suppressions avec dépendances (F23-C6)', () => {
    it('F23-C6 supprimer un profil porté par des personnes est refusé : « Ce profil est utilisé par N personne(s). »', async () => {
      await creer();
      const erreur = vi.spyOn(TestBed.inject(NotificationService), 'erreur');
      const personnes = await firstValueFrom(TestBed.inject(PersonneService).list());
      const profils = await firstValueFrom(TestBed.inject(ProfilService).list());
      const front = profils.find((p) => p.nom === 'Développeur front')!;
      const n = personnes.filter((p) => p.profilId === front.id).length;
      expect(n).toBeGreaterThan(0);

      bouton('Supprimer', ligneProfil('Développeur front'))!.click();
      await vi.waitFor(() => expect(erreur).toHaveBeenCalledWith(`Ce profil est utilisé par ${n} personne(s).`));
      expect(nomsProfils()).toContain('Développeur front');
      expect((await firstValueFrom(TestBed.inject(ProfilService).list())).some((p) => p.id === front.id)).toBe(true);
    });

    it('F23-C6 supprimer une compétence attribuée demande confirmation avec le message « Cette compétence est attribuée à N personne(s) et liée à M profil(s). Elle leur sera retirée. »', async () => {
      await creer();
      await vi.waitFor(() => expect(nomsCompetences()).toContain('Angular'));
      const personnes = await firstValueFrom(TestBed.inject(PersonneService).list());
      const profils = await firstValueFrom(TestBed.inject(ProfilService).list());
      const angular = (await firstValueFrom(TestBed.inject(CompetenceService).list())).find((c) => c.nom === 'Angular')!;
      const n = personnes.filter((p) => p.competenceIds.includes(angular.id)).length;
      const m = profils.filter((p) => p.competenceIds.includes(angular.id)).length;

      bouton('Supprimer', ligneCompetence('Angular'))!.click();
      await vi.waitFor(() => expect(bouton('Confirmer')).toBeDefined());
      expect(texte(document.querySelector('app-confirmation-dialog'))).toContain(
        `Cette compétence est attribuée à ${n} personne(s) et liée à ${m} profil(s). Elle leur sera retirée.`,
      );
      expect(nomsCompetences()).toContain('Angular');
    });

    it('F23-C6 « Annuler » dans la confirmation conserve la compétence', async () => {
      await creer();
      await vi.waitFor(() => expect(nomsCompetences()).toContain('Angular'));
      bouton('Supprimer', ligneCompetence('Angular'))!.click();
      await vi.waitFor(() => expect(bouton('Annuler', document.querySelector('app-confirmation-dialog')!)).toBeDefined());
      bouton('Annuler', document.querySelector('app-confirmation-dialog')!)!.click();
      await vi.waitFor(() => expect(document.querySelector('app-confirmation-dialog')).toBeNull());
      expect((await firstValueFrom(TestBed.inject(CompetenceService).list())).some((c) => c.nom === 'Angular')).toBe(true);
    });

    it('F23-C6 « Confirmer » supprime la compétence du catalogue et la retire des personnes et des profils', async () => {
      await creer();
      await vi.waitFor(() => expect(nomsCompetences()).toContain('Angular'));
      const angular = (await firstValueFrom(TestBed.inject(CompetenceService).list())).find((c) => c.nom === 'Angular')!;
      bouton('Supprimer', ligneCompetence('Angular'))!.click();
      await vi.waitFor(() => expect(bouton('Confirmer')).toBeDefined());
      bouton('Confirmer')!.click();

      await vi.waitFor(async () => {
        expect((await firstValueFrom(TestBed.inject(CompetenceService).list())).some((c) => c.id === angular.id)).toBe(false);
        const personnes = await firstValueFrom(TestBed.inject(PersonneService).list());
        expect(personnes.some((p) => p.competenceIds.includes(angular.id))).toBe(false);
        const profils = await firstValueFrom(TestBed.inject(ProfilService).list());
        expect(profils.some((p) => p.competenceIds.includes(angular.id))).toBe(false);
      });
      await vi.waitFor(() => expect(nomsCompetences()).not.toContain('Angular'));
    });
  });

  describe('référencement par identifiant (F23-C8)', () => {
    it('F23-C8 renommer un profil conserve les personnes rattachées (même profilId)', async () => {
      await creer();
      const avant = await firstValueFrom(TestBed.inject(PersonneService).list());
      const back = (await firstValueFrom(TestBed.inject(ProfilService).list())).find((p) => p.nom === 'Développeur back')!;
      await renommer(ligneProfil('Développeur back'), 'Nom du profil', 'Back-end');
      await vi.waitFor(() => expect(nomsProfils()).toContain('Back-end'));
      const apres = await firstValueFrom(TestBed.inject(PersonneService).list());
      expect(apres.filter((p) => p.profilId === back.id).map((p) => p.id).sort()).toEqual(
        avant.filter((p) => p.profilId === back.id).map((p) => p.id).sort(),
      );
    });

    it('F23-C8 renommer une compétence conserve ses attributions (même id)', async () => {
      await creer();
      await vi.waitFor(() => expect(nomsCompetences()).toContain('SQL'));
      const sql = (await firstValueFrom(TestBed.inject(CompetenceService).list())).find((c) => c.nom === 'SQL')!;
      const avant = (await firstValueFrom(TestBed.inject(PersonneService).list())).filter((p) => p.competenceIds.includes(sql.id)).length;
      await renommer(ligneCompetence('SQL'), 'Nom de la compétence', 'Bases SQL');
      await vi.waitFor(() => expect(nomsCompetences()).toContain('Bases SQL'));
      const apres = (await firstValueFrom(TestBed.inject(PersonneService).list())).filter((p) => p.competenceIds.includes(sql.id)).length;
      expect(apres).toBe(avant);
      expect(avant).toBeGreaterThan(0);
    });
  });
});
