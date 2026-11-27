import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideRouter } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { RECHERCHE_DEBOUNCE_MS, SEED_NB_PERSONNES } from '../../core/domain/constantes';
import { AuthService, MockEntraIdAuthService } from '../../core/auth/auth.service';
import { MOCK_USERS } from '../../core/auth/mock-users';
import { MOCK_LATENCE_MS } from '../../core/mock/mock-tokens';
import { provideMockServices } from '../../core/mock/provide-mock-services';
import { AffectationService } from '../../core/services/affectation.service';
import { CompetenceService } from '../../core/services/competence.service';
import { EquipeService } from '../../core/services/equipe.service';
import { LieuService } from '../../core/services/lieu.service';
import { PersonneService } from '../../core/services/personne.service';
import { ProfilService } from '../../core/services/profil.service';
import { PersonnesPage } from './personnes';

/*
 * Contrat DOM de la page Personnes :
 *  - une ligne par personne : .personne-ligne contenant .avatar (initiales), .personne-nom, .personne-profil, .personne-equipe,
 *    .personne-lieu, .personne-competences, .personne-heures, et les boutons « Modifier » et « Archiver »
 *  - recherche : input[aria-label="Rechercher une personne"]
 *  - filtres (mat-select multiple) : [aria-label="Filtrer par équipe"], « … par lieu », « … par profil », « … par compétence »
 *  - case <mat-checkbox> « Afficher les archivés »
 *  - bouton « Ajouter une personne » (ouvre PersonneFormulaire dans un MatDialog, hôte <app-personne-formulaire>)
 *  - liste vide : texte « Aucune personne ne correspond à ces filtres. » et bouton « Effacer les filtres »
 */

const attendre = () => new Promise<void>((r) => setTimeout(r, 0));
const lignes = (): HTMLElement[] => Array.from(document.querySelectorAll('.personne-ligne'));
const texte = (el: Element | null | undefined): string => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
const nomsAffiches = (): string[] => lignes().map((l) => texte(l.querySelector('.personne-nom')));
const ligneDe = (nom: string): HTMLElement => lignes().find((l) => texte(l.querySelector('.personne-nom')) === nom)!;
const bouton = (libelle: string, racine: ParentNode = document): HTMLButtonElement | undefined =>
  Array.from(racine.querySelectorAll('button')).find((b) => texte(b) === libelle);
const champRecherche = (): HTMLInputElement => document.querySelector('input[aria-label="Rechercher une personne"]') as HTMLInputElement;

async function creer(): Promise<ComponentFixture<PersonnesPage>> {
  TestBed.configureTestingModule({
    imports: [PersonnesPage],
    providers: [
          provideRouter([]), provideMockServices(), { provide: MOCK_LATENCE_MS, useValue: 0 },
          { provide: AuthService, useClass: MockEntraIdAuthService },
        ],
  });
  TestBed.inject(AuthService).login(MOCK_USERS[0].objectId);
  const fixture = TestBed.createComponent(PersonnesPage);
  document.body.appendChild(fixture.nativeElement);
  await fixture.whenStable();
  await vi.waitFor(() => expect(lignes().length).toBeGreaterThan(0));
  return fixture;
}

async function choisirFiltre(libelle: string, valeurs: string[]): Promise<void> {
  const select = document.querySelector(`mat-select[aria-label="${libelle}"]`) as HTMLElement;
  expect(select, libelle).not.toBeNull();
  (select.querySelector('.mat-mdc-select-trigger') as HTMLElement).click();
  await vi.waitFor(() => expect(document.querySelector('mat-option')).not.toBeNull());
  for (const v of valeurs) {
    const option = Array.from(document.querySelectorAll('mat-option')).find((o) => texte(o) === v) as HTMLElement;
    expect(option, `option « ${v} »`).toBeDefined();
    option.click();
  }
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  (document.querySelector('.cdk-overlay-backdrop') as HTMLElement | null)?.click();
  await vi.waitFor(() => expect(document.querySelector('mat-option')).toBeNull());
}

function saisirRecherche(valeur: string): void {
  champRecherche().value = valeur;
  champRecherche().dispatchEvent(new Event('input', { bubbles: true }));
}

describe('PersonnesPage (F04, F23-C8, F23-C9)', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => {
    vi.useRealTimers();
    TestBed.inject(MatDialog).closeAll();
    TestBed.resetTestingModule();
    document.body.innerHTML = '';
    localStorage.clear();
  });

  describe('liste (F04-C1)', () => {
    it('F04-C1 liste toutes les personnes actives du jeu de démonstration', async () => {
      await creer();
      expect(lignes()).toHaveLength(SEED_NB_PERSONNES);
    });

    it('F04-C1 tri par défaut : nom croissant', async () => {
      await creer();
      const noms = nomsAffiches();
      expect(noms).toEqual([...noms].sort((a, b) => a.localeCompare(b, 'fr')));
    });

    it('F04-C1 chaque ligne affiche avatar (initiales), nom, profil, équipe, lieu, compétences et heures/jour', async () => {
      await creer();
      const personnes = await firstValueFrom(TestBed.inject(PersonneService).list());
      const profils = await firstValueFrom(TestBed.inject(ProfilService).list());
      const equipes = await firstValueFrom(TestBed.inject(EquipeService).list());
      const lieux = await firstValueFrom(TestBed.inject(LieuService).list());
      const nadia = personnes.find((p) => p.nom === 'Nadia Benali')!;
      const ligne = ligneDe('Nadia Benali');
      expect(texte(ligne.querySelector('.avatar'))).toBe('NB');
      expect(texte(ligne.querySelector('.personne-profil'))).toContain(profils.find((p) => p.id === nadia.profilId)!.nom);
      expect(texte(ligne.querySelector('.personne-equipe'))).toContain(equipes.find((e) => e.id === nadia.equipeId)!.nom);
      expect(texte(ligne.querySelector('.personne-lieu'))).toContain(lieux.find((l) => l.id === nadia.lieuId)!.nom);
      expect(texte(ligne.querySelector('.personne-heures'))).toContain(String(nadia.heuresParJour));
      expect(texte(ligne.querySelector('.personne-competences'))).not.toBe('');
    });

    it('F04-C1 une personne archivée n\'est pas listée par défaut', async () => {
      TestBed.configureTestingModule({
        imports: [PersonnesPage],
        providers: [
          provideRouter([]), provideMockServices(), { provide: MOCK_LATENCE_MS, useValue: 0 },
          { provide: AuthService, useClass: MockEntraIdAuthService },
        ],
      });
      TestBed.inject(AuthService).login(MOCK_USERS[0].objectId);
      const personnes = await firstValueFrom(TestBed.inject(PersonneService).list());
      await firstValueFrom(TestBed.inject(PersonneService).update({ ...personnes[0], archive: true }));
      const fixture = TestBed.createComponent(PersonnesPage);
      document.body.appendChild(fixture.nativeElement);
      await fixture.whenStable();
      await vi.waitFor(() => expect(lignes().length).toBeGreaterThan(0));
      expect(lignes()).toHaveLength(SEED_NB_PERSONNES - 1);
      expect(nomsAffiches()).not.toContain(personnes[0].nom);
    });
  });

  describe('recherche (F04-C2, F23-C9)', () => {
    it(`F04-C2 la recherche filtre uniquement après RECHERCHE_DEBOUNCE_MS (${RECHERCHE_DEBOUNCE_MS} ms)`, async () => {
      const fixture = await creer();
      vi.useFakeTimers();
      saisirRecherche('Nadia');
      vi.advanceTimersByTime(RECHERCHE_DEBOUNCE_MS - 1);
      fixture.detectChanges();
      expect(lignes()).toHaveLength(SEED_NB_PERSONNES);
      vi.advanceTimersByTime(1);
      fixture.detectChanges();
      expect(nomsAffiches()).toEqual(['Nadia Benali']);
    });

    it('F04-C2 recherche insensible à la casse et aux accents sur le nom', async () => {
      const fixture = await creer();
      vi.useFakeTimers();
      saisirRecherche('INES moreau');
      vi.advanceTimersByTime(RECHERCHE_DEBOUNCE_MS);
      fixture.detectChanges();
      expect(nomsAffiches()).toEqual(['Inès Moreau']);
    });

    it('F04-C2 / F23-C9 la recherche porte sur le nom du profil', async () => {
      const fixture = await creer();
      const personnes = await firstValueFrom(TestBed.inject(PersonneService).list());
      const profils = await firstValueFrom(TestBed.inject(ProfilService).list());
      const chef = profils.find((p) => p.nom === 'Chef de projet')!;
      const attendus = personnes.filter((p) => p.profilId === chef.id).map((p) => p.nom).sort();
      vi.useFakeTimers();
      saisirRecherche('CHEF DE PROJET');
      vi.advanceTimersByTime(RECHERCHE_DEBOUNCE_MS);
      fixture.detectChanges();
      expect(nomsAffiches().sort()).toEqual(attendus);
      expect(attendus.length).toBeGreaterThan(0);
    });

    it('F04-C2 / F23-C9 la recherche porte sur le nom des compétences (insensible aux accents)', async () => {
      const fixture = await creer();
      const personnes = await firstValueFrom(TestBed.inject(PersonneService).list());
      const competences = await firstValueFrom(TestBed.inject(CompetenceService).list());
      const acc = competences.find((c) => c.nom === 'Accessibilité')!;
      const attendus = personnes.filter((p) => p.competenceIds.includes(acc.id)).map((p) => p.nom).sort();
      vi.useFakeTimers();
      saisirRecherche('accessibilite');
      vi.advanceTimersByTime(RECHERCHE_DEBOUNCE_MS);
      fixture.detectChanges();
      expect(nomsAffiches().sort()).toEqual(attendus);
      expect(attendus.length).toBeGreaterThan(0);
    });

    it('F04-C7 recherche sans résultat : message et bouton « Effacer les filtres »', async () => {
      const fixture = await creer();
      vi.useFakeTimers();
      saisirRecherche('zzzzzz');
      vi.advanceTimersByTime(RECHERCHE_DEBOUNCE_MS);
      fixture.detectChanges();
      expect(lignes()).toHaveLength(0);
      expect(texte(document.body)).toContain('Aucune personne ne correspond à ces filtres.');
      expect(bouton('Effacer les filtres')).toBeDefined();
    });
  });

  describe('filtres (F04-C3, F04-C7, F23-C9)', () => {
    it('F04-C3 filtre par équipe', async () => {
      await creer();
      const personnes = await firstValueFrom(TestBed.inject(PersonneService).list());
      const equipes = await firstValueFrom(TestBed.inject(EquipeService).list());
      const plateforme = equipes.find((e) => e.nom === 'Plateforme')!;
      await choisirFiltre('Filtrer par équipe', ['Plateforme']);
      await vi.waitFor(() =>
        expect(nomsAffiches().sort()).toEqual(personnes.filter((p) => p.equipeId === plateforme.id).map((p) => p.nom).sort()),
      );
    });

    it('F04-C3 OU entre valeurs d\'un même filtre (deux équipes)', async () => {
      await creer();
      const personnes = await firstValueFrom(TestBed.inject(PersonneService).list());
      const equipes = await firstValueFrom(TestBed.inject(EquipeService).list());
      const ids = ['Plateforme', 'Produit'].map((n) => equipes.find((e) => e.nom === n)!.id);
      await choisirFiltre('Filtrer par équipe', ['Plateforme', 'Produit']);
      await vi.waitFor(() =>
        expect(nomsAffiches().sort()).toEqual(personnes.filter((p) => p.equipeId && ids.includes(p.equipeId)).map((p) => p.nom).sort()),
      );
    });

    it('F04-C3 ET entre filtres de types différents (équipe et lieu)', async () => {
      await creer();
      const personnes = await firstValueFrom(TestBed.inject(PersonneService).list());
      const equipes = await firstValueFrom(TestBed.inject(EquipeService).list());
      const lieux = await firstValueFrom(TestBed.inject(LieuService).list());
      const delivery = equipes.find((e) => e.nom === 'Delivery')!.id;
      const belgique = lieux.find((l) => l.nom === 'Belgique')!.id;
      await choisirFiltre('Filtrer par équipe', ['Delivery']);
      await choisirFiltre('Filtrer par lieu', ['Belgique']);
      const attendus = personnes.filter((p) => p.equipeId === delivery && p.lieuId === belgique).map((p) => p.nom).sort();
      expect(attendus.length).toBeGreaterThan(0);
      await vi.waitFor(() => expect(nomsAffiches().sort()).toEqual(attendus));
    });

    it('F23-C9 filtre par profil', async () => {
      await creer();
      const personnes = await firstValueFrom(TestBed.inject(PersonneService).list());
      const profils = await firstValueFrom(TestBed.inject(ProfilService).list());
      const back = profils.find((p) => p.nom === 'Développeur back')!.id;
      await choisirFiltre('Filtrer par profil', ['Développeur back']);
      await vi.waitFor(() => expect(nomsAffiches().sort()).toEqual(personnes.filter((p) => p.profilId === back).map((p) => p.nom).sort()));
    });

    it('F23-C9 filtre par compétence', async () => {
      await creer();
      const personnes = await firstValueFrom(TestBed.inject(PersonneService).list());
      const competences = await firstValueFrom(TestBed.inject(CompetenceService).list());
      const sql = competences.find((c) => c.nom === 'SQL')!.id;
      await choisirFiltre('Filtrer par compétence', ['SQL']);
      await vi.waitFor(() =>
        expect(nomsAffiches().sort()).toEqual(personnes.filter((p) => p.competenceIds.includes(sql)).map((p) => p.nom).sort()),
      );
    });

    it('F04-C7 filtres sans résultat : message vide et bouton « Effacer les filtres » qui restaure la liste complète', async () => {
      await creer();
      // Produit = chefs de projet, tous en France : aucune personne Produit en Belgique.
      await choisirFiltre('Filtrer par équipe', ['Produit']);
      await choisirFiltre('Filtrer par lieu', ['Belgique']);
      await vi.waitFor(() => expect(lignes()).toHaveLength(0));
      expect(texte(document.body)).toContain('Aucune personne ne correspond à ces filtres.');
      bouton('Effacer les filtres')!.click();
      await vi.waitFor(() => expect(lignes()).toHaveLength(SEED_NB_PERSONNES));
      expect(texte(document.body)).not.toContain('Aucune personne ne correspond à ces filtres.');
    });

    it('F04-C7 « Effacer les filtres » vide aussi la recherche texte', async () => {
      const fixture = await creer();
      vi.useFakeTimers();
      saisirRecherche('zzzzzz');
      vi.advanceTimersByTime(RECHERCHE_DEBOUNCE_MS);
      fixture.detectChanges();
      bouton('Effacer les filtres')!.click();
      fixture.detectChanges();
      vi.advanceTimersByTime(RECHERCHE_DEBOUNCE_MS);
      fixture.detectChanges();
      expect(champRecherche().value).toBe('');
      expect(lignes()).toHaveLength(SEED_NB_PERSONNES);
    });

    it('F04-C7 le message vide n\'apparaît pas quand la liste n\'est pas vide', async () => {
      await creer();
      expect(texte(document.body)).not.toContain('Aucune personne ne correspond à ces filtres.');
    });
  });

  describe('archivage (F04-C6)', () => {
    it('F04-C6 « Archiver » retire la personne de la liste, la marque archivée et conserve ses affectations', async () => {
      await creer();
      const personnes = await firstValueFrom(TestBed.inject(PersonneService).list());
      const affectationsAvant = await firstValueFrom(TestBed.inject(AffectationService).list());
      const bob = personnes.find((p) => p.nom === 'Bob Membre')!;

      bouton('Archiver', ligneDe('Bob Membre'))!.click();
      await vi.waitFor(() => expect(nomsAffiches()).not.toContain('Bob Membre'));
      expect(lignes()).toHaveLength(SEED_NB_PERSONNES - 1);

      const apres = await firstValueFrom(TestBed.inject(PersonneService).get(bob.id));
      expect(apres?.archive).toBe(true);
      expect(await firstValueFrom(TestBed.inject(AffectationService).list())).toEqual(affectationsAvant);
    });

    it('F04-C6 le filtre « Afficher les archivés » fait réapparaître les personnes archivées', async () => {
      await creer();
      bouton('Archiver', ligneDe('Bob Membre'))!.click();
      await vi.waitFor(() => expect(nomsAffiches()).not.toContain('Bob Membre'));

      const case_ = Array.from(document.querySelectorAll('mat-checkbox')).find((c) => texte(c).includes('Afficher les archivés'))!;
      expect(case_).toBeDefined();
      (case_.querySelector('input') as HTMLInputElement).click();
      await vi.waitFor(() => expect(nomsAffiches()).toContain('Bob Membre'));
      expect(lignes()).toHaveLength(SEED_NB_PERSONNES);
    });
  });

  describe('ajout et modification (F04-C4)', () => {
    it('F04-C4 « Ajouter une personne » ouvre le formulaire de création', async () => {
      await creer();
      bouton('Ajouter une personne')!.click();
      await vi.waitFor(() => expect(document.querySelector('app-personne-formulaire')).not.toBeNull());
      expect(texte(document.querySelector('app-personne-formulaire'))).toContain('Enregistrer');
    });

    it('F04-C4 « Modifier » ouvre le formulaire pré-rempli avec la personne', async () => {
      await creer();
      bouton('Modifier', ligneDe('Hugo Marchand'))!.click();
      await vi.waitFor(() => expect(document.querySelector('app-personne-formulaire')).not.toBeNull());
      await attendre();
      const nom = document.querySelector('app-personne-formulaire [formcontrolname="nom"]') as HTMLInputElement;
      expect(nom.value).toBe('Hugo Marchand');
    });

    it('F04-C1 la liste se met à jour quand une personne est ajoutée (flux watchAll)', async () => {
      await creer();
      const profils = await firstValueFrom(TestBed.inject(ProfilService).list());
      await firstValueFrom(
        TestBed.inject(PersonneService).create({
          nom: 'Zoé Ajoutée', email: 'zoe.ajoutee@contoso.test', profilId: profils[0].id, competenceIds: [],
          equipeId: null, lieuId: null, heuresParJour: 7, tauxHoraire: null, type: 'salarie', archive: false,
        }),
      );
      await vi.waitFor(() => expect(nomsAffiches()).toContain('Zoé Ajoutée'));
    });
  });

  describe('référencement par identifiant (F23-C8)', () => {
    it('F23-C8 renommer un profil se voit immédiatement dans la liste des personnes', async () => {
      await creer();
      const profils = await firstValueFrom(TestBed.inject(ProfilService).list());
      const front = profils.find((p) => p.nom === 'Développeur front')!;
      expect(texte(ligneDe('Nadia Benali').querySelector('.personne-profil'))).toContain('Développeur front');

      await firstValueFrom(TestBed.inject(ProfilService).update({ ...front, nom: 'Intégrateur web' }));
      await vi.waitFor(() => expect(texte(ligneDe('Nadia Benali').querySelector('.personne-profil'))).toContain('Intégrateur web'));
      expect(texte(ligneDe('Nadia Benali').querySelector('.personne-profil'))).not.toContain('Développeur front');
    });

    it('F23-C8 renommer une compétence se voit immédiatement dans la recherche (filtre par le nouveau nom)', async () => {
      const fixture = await creer();
      const competences = await firstValueFrom(TestBed.inject(CompetenceService).list());
      const acc = competences.find((c) => c.nom === 'Accessibilité')!;
      await firstValueFrom(TestBed.inject(CompetenceService).update({ ...acc, nom: 'Accessibilité numérique' }));
      await attendre();
      vi.useFakeTimers();
      saisirRecherche('accessibilite numerique');
      vi.advanceTimersByTime(RECHERCHE_DEBOUNCE_MS);
      fixture.detectChanges();
      expect(nomsAffiches().length).toBeGreaterThan(0);
    });
  });
});
