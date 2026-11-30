import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { BehaviorSubject, Observable, of, throwError } from 'rxjs';
import { ErreurApi } from '../../../core/http/http-crud';
import { Compte } from '../../../core/domain/compte.model';
import { Personne } from '../../../core/domain/personne.model';
import { NotificationService } from '../../../core/notifications/notification.service';
import { CompteService } from '../../../core/services/compte.service';
import { PersonneService } from '../../../core/services/personne.service';
import { ParametresComptes } from './parametres-comptes';

/*
 * API imposée (B2-C6) : composant `ParametresComptes` (`features/parametres/comptes/parametres-comptes.ts`).
 *  - une ligne `[data-testid="compte"]` par compte, contenant identifiant, rôle en libellé français
 *    (« Administrateur », « Chef de projet », « Membre »), nom de la fiche liée ou « — », « Actif » / « Inactif » ;
 *  - boutons de texte exact : « Nouveau compte » (hors lignes), « Modifier » et « Réinitialiser le mot de passe » (dans la ligne) ;
 *  - formulaire (dialogue ou zone en ligne, cherché dans document) : `input[data-testid="compte-identifiant"]`,
 *    `input[data-testid="compte-mot-de-passe"]`, `select[data-testid="compte-role"]` (options de valeur admin | chef_de_projet | membre),
 *    `select[data-testid="compte-personne"]` (option vide = aucune fiche, sinon valeur = id de la personne),
 *    `input[type="checkbox"][data-testid="compte-actif"]` (modification seulement), bouton « Enregistrer » ;
 *  - réinitialisation : `input[data-testid="compte-nouveau-mot-de-passe"]` + bouton « Enregistrer » ;
 *  - erreur serveur : élément `[role="alert"]` contenant le message ; le formulaire reste ouvert ;
 *  - notifications NotificationService.succes : « Compte créé. », « Compte modifié. », « Mot de passe réinitialisé. ».
 */
const ADMIN: Compte = { id: 'c1', identifiant: 'admin', role: 'admin', personneId: null, actif: true, doitChangerMotDePasse: false };
const MARIE: Compte = { id: 'c2', identifiant: 'mdupont', role: 'chef_de_projet', personneId: 'p1', actif: true, doitChangerMotDePasse: false };
const PAUL: Compte = { id: 'c3', identifiant: 'pmartin', role: 'membre', personneId: null, actif: false, doitChangerMotDePasse: true };

const personne = (id: string, nom: string): Personne => ({
  id, nom, email: `${id}@x.test`, profilId: 'pr', competenceIds: [], equipeId: null, lieuId: null,
  heuresParJour: 7, tauxHoraire: null, type: 'salarie', archive: false,
});
const PERSONNES = [personne('p1', 'Marie Dupont'), personne('p2', 'Luc Bernard')];

class FauxCompteService extends CompteService {
  readonly liste = new BehaviorSubject<Compte[]>([ADMIN, MARIE, PAUL]);
  readonly createSpy = vi.fn<CompteService['create']>(() => of(ADMIN));
  readonly updateSpy = vi.fn<CompteService['update']>(() => of(ADMIN));
  readonly reinitialiserSpy = vi.fn<CompteService['reinitialiser']>(() => of(undefined));
  watchAll = (): Observable<Compte[]> => this.liste.asObservable();
  create: CompteService['create'] = (d) => this.createSpy(d);
  update: CompteService['update'] = (id, d) => this.updateSpy(id, d);
  reinitialiser: CompteService['reinitialiser'] = (id, n) => this.reinitialiserSpy(id, n);
}

class FauxPersonneService extends PersonneService {
  list = () => of(PERSONNES);
  get = (id: string) => of(PERSONNES.find((p) => p.id === id));
  watchAll = () => of(PERSONNES);
  create = () => throwError(() => new Error('non utilisé'));
  update = () => throwError(() => new Error('non utilisé'));
  delete = () => throwError(() => new Error('non utilisé'));
}

const norm = (s: string | null | undefined): string => (s ?? '').replace(/\s+/g, ' ').trim();
const pause = (ms = 0): Promise<void> => new Promise((r) => setTimeout(r, ms));

describe('Écran Paramètres › Comptes (B2-C6)', () => {
  let comptes: FauxCompteService;
  let succes: ReturnType<typeof vi.spyOn>;
  let racine: HTMLElement;

  async function ouvrir(): Promise<void> {
    comptes = new FauxCompteService();
    TestBed.configureTestingModule({
      imports: [ParametresComptes],
      providers: [
        provideRouter([]),
        { provide: CompteService, useValue: comptes },
        { provide: PersonneService, useValue: new FauxPersonneService() },
      ],
    });
    succes = vi.spyOn(TestBed.inject(NotificationService), 'succes').mockImplementation(() => undefined);
    const fixture = TestBed.createComponent(ParametresComptes);
    racine = fixture.nativeElement as HTMLElement;
    document.body.appendChild(racine);
    await fixture.whenStable();
    await vi.waitFor(() => expect(lignes().length).toBeGreaterThan(0));
  }
  afterEach(() => {
    document.body.querySelectorAll('.cdk-overlay-container').forEach((e) => e.replaceChildren());
    racine?.remove();
  });

  const lignes = (): HTMLElement[] => Array.from(racine.querySelectorAll<HTMLElement>('[data-testid="compte"]'));
  const ligne = (identifiant: string): HTMLElement => {
    const l = lignes().find((x) => norm(x.textContent).includes(identifiant));
    if (!l) throw new Error(`Ligne introuvable : ${identifiant}`);
    return l;
  };
  const bouton = (libelle: string, dans: ParentNode = document): HTMLButtonElement | undefined =>
    Array.from(dans.querySelectorAll('button')).find((b) => norm(b.getAttribute('aria-label') ?? b.textContent) === libelle);
  async function cliquer(b: HTMLElement | undefined, nom: string): Promise<void> {
    expect(b, nom).toBeDefined();
    b!.click();
    await pause(30);
  }
  async function saisir(testid: string, valeur: string): Promise<void> {
    const el = document.querySelector<HTMLInputElement>(`input[data-testid="${testid}"]`);
    expect(el, `champ ${testid}`).not.toBeNull();
    el!.value = valeur;
    el!.dispatchEvent(new Event('input', { bubbles: true }));
    el!.dispatchEvent(new Event('blur', { bubbles: true }));
    await pause();
  }
  async function choisir(testid: string, valeur: string): Promise<void> {
    const el = document.querySelector<HTMLSelectElement>(`select[data-testid="${testid}"]`);
    expect(el, `liste ${testid}`).not.toBeNull();
    el!.value = valeur;
    el!.dispatchEvent(new Event('change', { bubbles: true }));
    await pause();
  }
  const texteDoc = (): string => norm(document.body.textContent);
  const enregistrer = (): Promise<void> => cliquer(bouton('Enregistrer'), 'bouton « Enregistrer »');

  async function remplirCreation(identifiant: string, mdp: string): Promise<void> {
    await cliquer(bouton('Nouveau compte'), 'bouton « Nouveau compte »');
    await saisir('compte-identifiant', identifiant);
    await saisir('compte-mot-de-passe', mdp);
  }

  describe('liste', () => {
    it('B2-C6 une ligne par compte avec identifiant, libellé français du rôle, fiche liée ou « — », état', async () => {
      await ouvrir();
      expect(lignes()).toHaveLength(3);
      const a = norm(ligne('admin').textContent);
      expect(a).toContain('Administrateur');
      expect(a).toContain('—');
      expect(a).toContain('Actif');
      const m = norm(ligne('mdupont').textContent);
      expect(m).toContain('Chef de projet');
      expect(m).toContain('Marie Dupont');
      const p = norm(ligne('pmartin').textContent);
      expect(p).toContain('Membre');
      expect(p).toContain('Inactif');
    });

    it('B2-C6 les boutons « Nouveau compte », « Modifier » et « Réinitialiser le mot de passe » sont présents', async () => {
      await ouvrir();
      expect(bouton('Nouveau compte')).toBeDefined();
      expect(bouton('Modifier', ligne('mdupont'))).toBeDefined();
      expect(bouton('Réinitialiser le mot de passe', ligne('mdupont'))).toBeDefined();
    });

    it('B2-C6 cas limite : aucune ligne ne s’affiche à tort pour une liste vide', async () => {
      await ouvrir();
      comptes.liste.next([]);
      await pause(30);
      expect(lignes()).toHaveLength(0);
    });
  });

  describe('création', () => {
    it('B2-C6 succès : create({identifiant, motDePasse, role, personneId}) puis notification « Compte créé. »', async () => {
      await ouvrir();
      await remplirCreation('lbernard', 'MotDePasse-12345');
      await choisir('compte-role', 'chef_de_projet');
      await choisir('compte-personne', 'p2');
      await enregistrer();
      expect(comptes.createSpy).toHaveBeenCalledWith({
        identifiant: 'lbernard',
        motDePasse: 'MotDePasse-12345',
        role: 'chef_de_projet',
        personneId: 'p2',
      });
      expect(succes).toHaveBeenCalledWith('Compte créé.');
    });

    it('B2-C6 fiche facultative : sans choix, personneId vaut null', async () => {
      await ouvrir();
      await remplirCreation('lbernard', 'MotDePasse-12345');
      await choisir('compte-role', 'membre');
      await enregistrer();
      expect(comptes.createSpy).toHaveBeenCalledTimes(1);
      expect(comptes.createSpy.mock.calls[0][0].personneId).toBeNull();
    });

    it('B2-C6 identifiant obligatoire : aucun appel si vide', async () => {
      await ouvrir();
      await remplirCreation('', 'MotDePasse-12345');
      await choisir('compte-role', 'membre');
      await enregistrer();
      expect(comptes.createSpy).not.toHaveBeenCalled();
      expect(succes).not.toHaveBeenCalled();
    });

    it('B2-C6 cas limite : mot de passe de 11 caractères refusé avec « au moins 12 caractères »', async () => {
      await ouvrir();
      await remplirCreation('lbernard', '12345678901');
      await choisir('compte-role', 'membre');
      await enregistrer();
      expect(comptes.createSpy).not.toHaveBeenCalled();
      expect(texteDoc()).toContain('Le mot de passe doit contenir au moins 12 caractères.');
    });

    it('B2-C6 cas limite : mot de passe de 12 caractères accepté', async () => {
      await ouvrir();
      await remplirCreation('lbernard', '123456789012');
      await choisir('compte-role', 'membre');
      await enregistrer();
      expect(comptes.createSpy).toHaveBeenCalledTimes(1);
    });

    it('B2-C6 cas d’erreur : 409 → « Cet identifiant est déjà utilisé. » dans [role="alert"], pas de notification de succès', async () => {
      await ouvrir();
      comptes.createSpy.mockImplementation(() => throwError(() => new ErreurApi('Cet identifiant est déjà utilisé.', 409)));
      await remplirCreation('admin', 'MotDePasse-12345');
      await choisir('compte-role', 'membre');
      await enregistrer();
      await vi.waitFor(() =>
        expect(norm(document.querySelector('[role="alert"]')?.textContent)).toContain('Cet identifiant est déjà utilisé.'),
      );
      expect(succes).not.toHaveBeenCalled();
      expect(document.querySelector('input[data-testid="compte-identifiant"]')).not.toBeNull();
    });
  });

  describe('modification', () => {
    it('B2-C6 « Modifier » préremplit rôle, fiche, actif ; update(id, {role, personneId, actif}) puis « Compte modifié. »', async () => {
      await ouvrir();
      await cliquer(bouton('Modifier', ligne('mdupont')), 'Modifier mdupont');
      expect(document.querySelector<HTMLSelectElement>('select[data-testid="compte-role"]')?.value).toBe('chef_de_projet');
      expect(document.querySelector<HTMLSelectElement>('select[data-testid="compte-personne"]')?.value).toBe('p1');
      expect(document.querySelector<HTMLInputElement>('input[data-testid="compte-actif"]')?.checked).toBe(true);
      await choisir('compte-role', 'membre');
      await choisir('compte-personne', '');
      const actif = document.querySelector<HTMLInputElement>('input[data-testid="compte-actif"]')!;
      actif.click();
      await pause();
      await enregistrer();
      expect(comptes.updateSpy).toHaveBeenCalledWith('c2', { role: 'membre', personneId: null, actif: false });
      expect(succes).toHaveBeenCalledWith('Compte modifié.');
    });

    it('B2-C6 cas d’erreur : 409 dernier administrateur → message du serveur affiché', async () => {
      await ouvrir();
      comptes.updateSpy.mockImplementation(() =>
        throwError(() => new ErreurApi('Il doit rester au moins un administrateur actif.', 409)),
      );
      await cliquer(bouton('Modifier', ligne('admin')), 'Modifier admin');
      await choisir('compte-role', 'membre');
      await enregistrer();
      await vi.waitFor(() =>
        expect(norm(document.querySelector('[role="alert"]')?.textContent)).toContain('Il doit rester au moins un administrateur actif.'),
      );
      expect(succes).not.toHaveBeenCalled();
    });
  });

  describe('réinitialisation du mot de passe', () => {
    it('B2-C6 succès : reinitialiser(id, nouveau) puis « Mot de passe réinitialisé. »', async () => {
      await ouvrir();
      await cliquer(bouton('Réinitialiser le mot de passe', ligne('pmartin')), 'Réinitialiser pmartin');
      await saisir('compte-nouveau-mot-de-passe', 'Provisoire-12345');
      await enregistrer();
      expect(comptes.reinitialiserSpy).toHaveBeenCalledWith('c3', 'Provisoire-12345');
      expect(succes).toHaveBeenCalledWith('Mot de passe réinitialisé.');
    });

    it('B2-C6 cas limite : moins de 12 caractères refusé, aucun appel', async () => {
      await ouvrir();
      await cliquer(bouton('Réinitialiser le mot de passe', ligne('pmartin')), 'Réinitialiser pmartin');
      await saisir('compte-nouveau-mot-de-passe', 'court');
      await enregistrer();
      expect(comptes.reinitialiserSpy).not.toHaveBeenCalled();
      expect(texteDoc()).toContain('Le mot de passe doit contenir au moins 12 caractères.');
    });

    it('B2-C6 cas d’erreur : l’erreur serveur est affichée', async () => {
      await ouvrir();
      comptes.reinitialiserSpy.mockImplementation(() => throwError(() => new ErreurApi('Compte introuvable.', 404)));
      await cliquer(bouton('Réinitialiser le mot de passe', ligne('pmartin')), 'Réinitialiser pmartin');
      await saisir('compte-nouveau-mot-de-passe', 'Provisoire-12345');
      await enregistrer();
      await vi.waitFor(() => expect(norm(document.querySelector('[role="alert"]')?.textContent)).toContain('Compte introuvable.'));
      expect(succes).not.toHaveBeenCalled();
    });
  });
});
