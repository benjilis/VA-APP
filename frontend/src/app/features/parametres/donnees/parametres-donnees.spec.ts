import { Provider } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { SEED_NB_PERSONNES } from '../../../core/domain/constantes';
import { MOCK_ERREUR, MOCK_LATENCE_MS } from '../../../core/mock/mock-tokens';
import { provideMockServices } from '../../../core/mock/provide-mock-services';
import { PersonneService } from '../../../core/services/personne.service';
import { ProfilService } from '../../../core/services/profil.service';
import { ParametresDonnees } from './parametres-donnees';

const LIBELLE_REINIT = 'Réinitialiser les données de démonstration';

/** Bouton visible (composant ou boîte de dialogue dans l'overlay) dont le texte contient `libelle`. */
const bouton = (libelle: string): HTMLButtonElement | undefined =>
  Array.from(document.querySelectorAll('button')).find((b) => (b.textContent ?? '').trim().includes(libelle));

async function creer(extra: Provider[] = []): Promise<ComponentFixture<ParametresDonnees>> {
  TestBed.configureTestingModule({
    imports: [ParametresDonnees],
    providers: [provideRouter([]), provideMockServices(), { provide: MOCK_LATENCE_MS, useValue: 0 }, ...extra],
  });
  const fixture = TestBed.createComponent(ParametresDonnees);
  document.body.appendChild(fixture.nativeElement);
  await fixture.whenStable();
  return fixture;
}

async function ajouterPersonne(): Promise<void> {
  const profils = await firstValueFrom(TestBed.inject(ProfilService).list());
  await firstValueFrom(
    TestBed.inject(PersonneService).create({
      nom: 'Personne Ajoutée', email: 'ajoutee@contoso.test', profilId: profils[0].id, competenceIds: [],
      equipeId: null, lieuId: null, heuresParJour: 7, tauxHoraire: null, type: 'salarie', archive: false,
    }),
  );
}

describe('ParametresDonnees (onglet « donnees »)', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => {
    TestBed.resetTestingModule();
    document.body.innerHTML = '';
    localStorage.clear();
  });

  it('F02-C5 affiche un bouton « Réinitialiser les données de démonstration »', async () => {
    await creer();
    expect(bouton(LIBELLE_REINIT)).toBeDefined();
  });

  it('F02-C5 le clic demande une confirmation et ne réinitialise pas encore les données', async () => {
    await creer();
    await ajouterPersonne();
    bouton(LIBELLE_REINIT)!.click();

    await vi.waitFor(() => expect(bouton('Confirmer')).toBeDefined());
    expect(await firstValueFrom(TestBed.inject(PersonneService).list())).toHaveLength(SEED_NB_PERSONNES + 1);
  });

  it('F02-C5 « Annuler » dans la confirmation conserve les données modifiées', async () => {
    await creer();
    await ajouterPersonne();
    bouton(LIBELLE_REINIT)!.click();
    await vi.waitFor(() => expect(bouton('Annuler')).toBeDefined());
    bouton('Annuler')!.click();

    await vi.waitFor(() => expect(bouton('Confirmer')).toBeUndefined());
    expect(await firstValueFrom(TestBed.inject(PersonneService).list())).toHaveLength(SEED_NB_PERSONNES + 1);
  });

  it('F02-C5 après confirmation, les données sont remplacées par le jeu initial', async () => {
    await creer();
    await ajouterPersonne();
    expect(await firstValueFrom(TestBed.inject(PersonneService).list())).toHaveLength(SEED_NB_PERSONNES + 1);

    bouton(LIBELLE_REINIT)!.click();
    await vi.waitFor(() => expect(bouton('Confirmer')).toBeDefined());
    bouton('Confirmer')!.click();

    await vi.waitFor(async () => {
      const personnes = await firstValueFrom(TestBed.inject(PersonneService).list());
      expect(personnes).toHaveLength(SEED_NB_PERSONNES);
      expect(personnes.some((p) => p.nom === 'Personne Ajoutée')).toBe(false);
    });
  });

  it('F02-C7 si la réinitialisation échoue, la notification « Une erreur est survenue. Réessayez. » est affichée', async () => {
    let erreur = false;
    await creer([{ provide: MOCK_ERREUR, useValue: () => erreur }]);
    erreur = true;
    bouton(LIBELLE_REINIT)!.click();
    await vi.waitFor(() => expect(bouton('Confirmer')).toBeDefined());
    bouton('Confirmer')!.click();

    await vi.waitFor(() => expect(document.body.textContent).toContain('Une erreur est survenue. Réessayez.'));
  });
});
