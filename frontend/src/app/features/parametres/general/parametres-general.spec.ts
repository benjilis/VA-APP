import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { HEURES_JOUR_DEFAUT, JOURS_OUVRES, TAUX_UTILISATION_CIBLE } from '../../../core/domain/constantes';
import { Parametres } from '../../../core/domain/parametres.model';
import { MOCK_ERREUR, MOCK_LATENCE_MS } from '../../../core/mock/mock-tokens';
import { provideMockServices } from '../../../core/mock/provide-mock-services';
import { NotificationService } from '../../../core/notifications/notification.service';
import { ParametresService } from '../../../core/services/parametres.service';
import { ParametresGeneral } from './parametres-general';

const JOURS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];
const MSG_AUCUN_JOUR = 'Cochez au moins un jour ouvré.';
const L_HEURES = 'Heures par jour par défaut';
const L_TAUX = "Taux d'utilisation cible";

const norm = (s: string | null | undefined): string => (s ?? '').replace(/[\s\u00a0\u202f]+/g, ' ').trim();
const pause = (ms = 0): Promise<void> => new Promise((r) => setTimeout(r, ms));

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
async function cocher(jour: string, etat: boolean): Promise<void> {
  const el = champ(jour);
  if (el.checked !== etat) el.click();
  await pause();
}
async function enregistrer(): Promise<void> {
  const b = Array.from(document.querySelectorAll('button')).find((x) => norm(x.textContent) === 'Enregistrer');
  expect(b, 'bouton « Enregistrer »').toBeDefined();
  expect(b!.disabled, 'le bouton « Enregistrer » ne doit pas être désactivé').toBe(false);
  b!.click();
  await pause(10);
}
const lire = (): Promise<Parametres> => firstValueFrom(TestBed.inject(ParametresService).get());

let echec = false;
async function creer(): Promise<ComponentFixture<ParametresGeneral>> {
  echec = false;
  TestBed.configureTestingModule({
    imports: [ParametresGeneral],
    providers: [
      provideRouter([]), provideMockServices(),
      { provide: MOCK_LATENCE_MS, useValue: 0 },
      { provide: MOCK_ERREUR, useValue: () => echec },
    ],
  });
  const fixture = TestBed.createComponent(ParametresGeneral);
  document.body.appendChild(fixture.nativeElement);
  await fixture.whenStable();
  await vi.waitFor(() => expect(champ('Lundi').checked).toBe(true));
  return fixture;
}

describe('ParametresGeneral (onglet « general »)', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => {
    TestBed.resetTestingModule();
    document.body.innerHTML = '';
    localStorage.clear();
  });

  it('F06-C1 affiche les valeurs par défaut : lundi à vendredi cochés, samedi/dimanche non, 7 h/jour, taux 80', async () => {
    await creer();
    for (const [i, jour] of JOURS.entries()) {
      expect(champ(jour).checked, jour).toBe(JOURS_OUVRES.includes(i + 1));
    }
    expect(Number(champ(L_HEURES).value)).toBe(HEURES_JOUR_DEFAUT);
    expect(Number(champ(L_TAUX).value)).toBe(TAUX_UTILISATION_CIBLE);
  });

  it('F06-C1 enregistre les jours ouvrés, les heures/jour et le taux modifiés', async () => {
    await creer();
    await cocher('Vendredi', false);
    await cocher('Samedi', true);
    await saisir(L_HEURES, '6.5');
    await saisir(L_TAUX, '90');
    await enregistrer();
    await vi.waitFor(async () =>
      expect(await lire()).toEqual({ joursOuvres: [1, 2, 3, 4, 6], heuresParJourDefaut: 6.5, tauxUtilisationCible: 90 }),
    );
  });

  it('F06-C1 limite : taux de 1 et de 100 acceptés', async () => {
    await creer();
    await saisir(L_TAUX, '1');
    await enregistrer();
    await vi.waitFor(async () => expect((await lire()).tauxUtilisationCible).toBe(1));
    await saisir(L_TAUX, '100');
    await enregistrer();
    await vi.waitFor(async () => expect((await lire()).tauxUtilisationCible).toBe(100));
  });

  it('F06-C1 erreur : taux 0 ou 101 refusé, paramètres inchangés', async () => {
    await creer();
    for (const valeur of ['0', '101']) {
      await saisir(L_TAUX, valeur);
      await enregistrer();
      await pause(50);
      expect((await lire()).tauxUtilisationCible, valeur).toBe(TAUX_UTILISATION_CIBLE);
    }
  });

  it('F06-C1 erreur : heures/jour hors 0,5 à 24 refusées, paramètres inchangés', async () => {
    await creer();
    for (const valeur of ['0', '24.5']) {
      await saisir(L_HEURES, valeur);
      await enregistrer();
      await pause(50);
      expect((await lire()).heuresParJourDefaut, valeur).toBe(HEURES_JOUR_DEFAUT);
    }
  });

  it('F06 erreur : aucun jour ouvré coché → « Cochez au moins un jour ouvré. », rien d\'enregistré', async () => {
    await creer();
    for (const jour of JOURS) await cocher(jour, false);
    await enregistrer();
    await vi.waitFor(() => expect(norm(document.body.textContent)).toContain(MSG_AUCUN_JOUR));
    expect((await lire()).joursOuvres).toEqual([...JOURS_OUVRES]);
  });

  it('F06-C5 après enregistrement, ParametresService.watch() émet les nouvelles valeurs sans recharger', async () => {
    await creer();
    const emis: Parametres[] = [];
    const abonnement = TestBed.inject(ParametresService).watch().subscribe((p) => emis.push(p));
    await vi.waitFor(() => expect(emis.length).toBeGreaterThan(0));
    expect(emis.at(-1)!.tauxUtilisationCible).toBe(TAUX_UTILISATION_CIBLE);

    await cocher('Samedi', true);
    await saisir(L_TAUX, '65');
    await enregistrer();
    await vi.waitFor(() => expect(emis.at(-1)).toEqual({ joursOuvres: [1, 2, 3, 4, 5, 6], heuresParJourDefaut: HEURES_JOUR_DEFAUT, tauxUtilisationCible: 65 }));
    abonnement.unsubscribe();
  });

  it('F06-C5 erreur : si l\'enregistrement échoue, une erreur est notifiée et les paramètres restent inchangés', async () => {
    await creer();
    const erreur = vi.spyOn(TestBed.inject(NotificationService), 'erreur');
    await saisir(L_TAUX, '55');
    echec = true;
    await enregistrer();
    await vi.waitFor(() => expect(erreur).toHaveBeenCalled());
    echec = false;
    expect((await lire()).tauxUtilisationCible).toBe(TAUX_UTILISATION_CIBLE);
  });
});
