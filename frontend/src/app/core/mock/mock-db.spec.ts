import { Provider } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { MOCK_CLE_STOCKAGE, SEED_NB_PERSONNES } from '../domain/constantes';
import { Personne } from '../domain/personne.model';
import { DonneesDemoService } from '../services/donnees-demo.service';
import { ParametresService } from '../services/parametres.service';
import { PersonneService } from '../services/personne.service';
import { ProfilService } from '../services/profil.service';
import { ProjetService } from '../services/projet.service';
import { MOCK_ERREUR, MOCK_LATENCE_MS } from './mock-tokens';
import { provideMockServices } from './provide-mock-services';

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const fournisseurs = (extra: Provider[] = []): Provider[] => [
  provideMockServices(),
  { provide: MOCK_LATENCE_MS, useValue: 0 },
  ...extra,
];

/** Simule un rechargement de page : nouveaux services, même localStorage. */
function recharger(extra: Provider[] = []): void {
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({ providers: fournisseurs(extra) });
}

async function nouvellePersonne(): Promise<Omit<Personne, 'id'>> {
  const profils = await firstValueFrom(TestBed.inject(ProfilService).list());
  return {
    nom: 'Zoé Testeuse',
    email: 'zoe.testeuse@contoso.test',
    profilId: profils[0].id,
    competenceIds: [],
    equipeId: null,
    lieuId: null,
    heuresParJour: 7,
    tauxHoraire: null,
    type: 'salarie',
    archive: false,
  };
}

describe('MockDb et services mock', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: fournisseurs() });
  });
  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  describe('premier lancement', () => {
    it('F02-C3 sans rien sous MOCK_CLE_STOCKAGE, les services exposent le jeu de démonstration', async () => {
      expect(localStorage.getItem(MOCK_CLE_STOCKAGE)).toBeNull();
      const personnes = await firstValueFrom(TestBed.inject(PersonneService).list());
      expect(personnes).toHaveLength(SEED_NB_PERSONNES);
    });

    it('F02-C4 le jeu initial est persisté dès le premier chargement : identifiants stables après rechargement sans écriture', async () => {
      const avant = (await firstValueFrom(TestBed.inject(ProjetService).list())).map((p) => p.id);
      expect(localStorage.getItem(MOCK_CLE_STOCKAGE)).not.toBeNull();
      recharger();
      const apres = (await firstValueFrom(TestBed.inject(ProjetService).list())).map((p) => p.id);
      expect(apres).toEqual(avant);
    });
  });

  describe('F02-C4 persistance localStorage', () => {
    it('F02-C4 une création est enregistrée sous MOCK_CLE_STOCKAGE et retrouvée après rechargement', async () => {
      const service = TestBed.inject(PersonneService);
      const creee = await firstValueFrom(service.create(await nouvellePersonne()));
      expect(localStorage.getItem(MOCK_CLE_STOCKAGE)).toContain('Zoé Testeuse');

      recharger();
      const apres = await firstValueFrom(TestBed.inject(PersonneService).list());
      expect(apres).toHaveLength(SEED_NB_PERSONNES + 1);
      expect(apres.find((p) => p.id === creee.id)?.nom).toBe('Zoé Testeuse');
    });

    it('F02-C4 une modification est retrouvée après rechargement', async () => {
      const service = TestBed.inject(PersonneService);
      const [premiere] = await firstValueFrom(service.list());
      await firstValueFrom(service.update({ ...premiere, nom: 'Nom Modifié' }));

      recharger();
      const relue = await firstValueFrom(TestBed.inject(PersonneService).get(premiere.id));
      expect(relue?.nom).toBe('Nom Modifié');
    });

    it('F02-C4 une suppression est retrouvée après rechargement', async () => {
      const service = TestBed.inject(PersonneService);
      const [premiere] = await firstValueFrom(service.list());
      await firstValueFrom(service.delete(premiere.id));

      recharger();
      const apres = await firstValueFrom(TestBed.inject(PersonneService).list());
      expect(apres).toHaveLength(SEED_NB_PERSONNES - 1);
      expect(await firstValueFrom(TestBed.inject(PersonneService).get(premiere.id))).toBeUndefined();
    });

    it('F02-C4 la modification des paramètres est conservée après rechargement', async () => {
      const service = TestBed.inject(ParametresService);
      const courant = await firstValueFrom(service.get());
      await firstValueFrom(service.update({ ...courant, tauxUtilisationCible: 65 }));

      recharger();
      expect((await firstValueFrom(TestBed.inject(ParametresService).get())).tauxUtilisationCible).toBe(65);
    });

    it('F02-C4 une écriture sur un id inconnu échoue (update et delete) et ne modifie rien', async () => {
      const service = TestBed.inject(PersonneService);
      const [premiere] = await firstValueFrom(service.list());
      await expect(firstValueFrom(service.update({ ...premiere, id: 'inconnu' }))).rejects.toBeDefined();
      await expect(firstValueFrom(service.delete('inconnu'))).rejects.toBeDefined();
      expect(await firstValueFrom(service.list())).toHaveLength(SEED_NB_PERSONNES);
    });

    it('F02-C4 get d un id inconnu renvoie undefined', async () => {
      expect(await firstValueFrom(TestBed.inject(PersonneService).get('inconnu'))).toBeUndefined();
    });

    it('F02-C4 watchAll émet l état courant puis après chaque écriture', async () => {
      const service = TestBed.inject(PersonneService);
      const emissions: number[] = [];
      const abonnement = service.watchAll().subscribe((l) => emissions.push(l.length));
      await vi.waitFor(() => expect(emissions).toEqual([SEED_NB_PERSONNES]));

      await firstValueFrom(service.create(await nouvellePersonne()));
      await vi.waitFor(() => expect(emissions.at(-1)).toBe(SEED_NB_PERSONNES + 1));
      abonnement.unsubscribe();
    });
  });

  describe('F02-C6 identifiants et dates', () => {
    it('F02-C6 un élément créé reçoit un identifiant UUID v4, distinct à chaque création', async () => {
      const service = TestBed.inject(PersonneService);
      const a = await firstValueFrom(service.create(await nouvellePersonne()));
      const b = await firstValueFrom(service.create(await nouvellePersonne()));
      expect(a.id).toMatch(UUID_V4);
      expect(b.id).toMatch(UUID_V4);
      expect(a.id).not.toBe(b.id);
    });

    it('F02-C6 les dates des projets lus via les services sont des chaînes ISO AAAA-MM-JJ', async () => {
      const projets = await firstValueFrom(TestBed.inject(ProjetService).list());
      expect(projets.length).toBeGreaterThan(0);
      for (const p of projets) {
        expect(p.dateDebut).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        expect(p.dateFin).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      }
    });
  });

  describe('cas limites du stockage', () => {
    it('F02-C4 localStorage qui lève une exception : les données restent en mémoire et persistanceDisponible est false', async () => {
      vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
        throw new DOMException('indisponible', 'SecurityError');
      });
      vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
        throw new DOMException('plein', 'QuotaExceededError');
      });
      recharger();

      const service = TestBed.inject(PersonneService);
      const creee = await firstValueFrom(service.create(await nouvellePersonne()));
      const liste = await firstValueFrom(service.list());
      expect(liste.some((p) => p.id === creee.id)).toBe(true);
      expect(TestBed.inject(DonneesDemoService).persistanceDisponible()).toBe(false);
    });

    it('F02-C4 localStorage disponible : persistanceDisponible est true', async () => {
      await firstValueFrom(TestBed.inject(PersonneService).list());
      expect(TestBed.inject(DonneesDemoService).persistanceDisponible()).toBe(true);
    });

    it('F02-C4 contenu stocké illisible (JSON invalide) : retour au jeu initial', async () => {
      localStorage.setItem(MOCK_CLE_STOCKAGE, '{ceci n est pas du json');
      recharger();
      const personnes = await firstValueFrom(TestBed.inject(PersonneService).list());
      expect(personnes).toHaveLength(SEED_NB_PERSONNES);
    });

    it('F02-C4 contenu stocké de forme inattendue (JSON valide mais pas un état) : retour au jeu initial', async () => {
      localStorage.setItem(MOCK_CLE_STOCKAGE, '42');
      recharger();
      const personnes = await firstValueFrom(TestBed.inject(PersonneService).list());
      expect(personnes).toHaveLength(SEED_NB_PERSONNES);
    });
  });

  describe('F02-C7 simulation d erreur', () => {
    it('F02-C7 MOCK_ERREUR renvoyant true : chaque méthode échoue avec Error("MOCK_ERREUR")', async () => {
      recharger([{ provide: MOCK_ERREUR, useValue: () => true }]);
      const service = TestBed.inject(PersonneService);
      const personne: Omit<Personne, 'id'> = {
        nom: 'X', email: 'x@contoso.test', profilId: 'p', competenceIds: [], equipeId: null, lieuId: null,
        heuresParJour: 7, tauxHoraire: null, type: 'salarie', archive: false,
      };

      await expect(firstValueFrom(service.list())).rejects.toThrow('MOCK_ERREUR');
      await expect(firstValueFrom(service.get('x'))).rejects.toThrow('MOCK_ERREUR');
      await expect(firstValueFrom(service.create(personne))).rejects.toThrow('MOCK_ERREUR');
      await expect(firstValueFrom(service.update({ ...personne, id: 'x' }))).rejects.toThrow('MOCK_ERREUR');
      await expect(firstValueFrom(service.delete('x'))).rejects.toThrow('MOCK_ERREUR');
      await expect(firstValueFrom(TestBed.inject(ParametresService).get())).rejects.toThrow('MOCK_ERREUR');
    });

    it('F02-C7 un appel en échec ne modifie pas les données', async () => {
      const personne = await nouvellePersonne();
      recharger([{ provide: MOCK_ERREUR, useValue: () => true }]);
      await expect(firstValueFrom(TestBed.inject(PersonneService).create(personne))).rejects.toThrow('MOCK_ERREUR');

      recharger();
      expect(await firstValueFrom(TestBed.inject(PersonneService).list())).toHaveLength(SEED_NB_PERSONNES);
    });

    it('F02-C7 le mode erreur est évalué à chaque appel (bascule sans recréer les services)', async () => {
      let erreur = true;
      recharger([{ provide: MOCK_ERREUR, useValue: () => erreur }]);
      const service = TestBed.inject(PersonneService);
      await expect(firstValueFrom(service.list())).rejects.toThrow('MOCK_ERREUR');
      erreur = false;
      expect(await firstValueFrom(service.list())).toHaveLength(SEED_NB_PERSONNES);
    });

    it('F02-C7 par défaut (sans MOCK_ERREUR fourni) aucun appel n échoue', async () => {
      expect(await firstValueFrom(TestBed.inject(PersonneService).list())).toHaveLength(SEED_NB_PERSONNES);
    });
  });
});
