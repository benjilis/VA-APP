import { registerLocaleData } from '@angular/common';
import localeFr from '@angular/common/locales/fr';
import { ApplicationRef, LOCALE_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { firstValueFrom } from 'rxjs';
import { LONGUEUR_NOM_MAX, PALETTE_PROJETS } from '../../../../../core/domain/constantes';
import { Jalon, Projet } from '../../../../../core/domain/projet.model';
import { MOCK_LATENCE_MS } from '../../../../../core/mock/mock-tokens';
import { provideMockServices } from '../../../../../core/mock/provide-mock-services';
import { JalonService } from '../../../../../core/services/jalon.service';
import { ProjetService } from '../../../../../core/services/projet.service';
import { JalonFormulaire } from './jalon-formulaire';

registerLocaleData(localeFr);

// API imposée : MatDialog.open(JalonFormulaire, { data: { jalon: Jalon | null; projet: Projet } }) (null = création).
// Le dialogue fait lui-même JalonService.create / update. Champs (aria-label ou <label for>) :
//  « Nom » (texte), « Date » (input[type=date]), « Statut » (<select> natif, options « À venir », « Atteint », « Manqué » ;
//  valeur par défaut « À venir »). Boutons « Annuler » et « Enregistrer » (jamais désactivé).
// Messages : « Ce champ est obligatoire. » (nom ou date vide), « Saisissez au plus 200 caractères. ».
// Un jalon « À venir » daté du passé reste enregistrable (il sera simplement affiché « En retard »).

const MSG_REQUIS = 'Ce champ est obligatoire.';

let projet: Projet;
let jalonExistant: Jalon;

const texte = (el: Element | null | undefined): string => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
const dialogue = (): HTMLElement => document.querySelector('mat-dialog-container') as HTMLElement;
const ouvert = (): boolean => document.querySelector('mat-dialog-container') !== null;

async function stabiliser(): Promise<void> {
  for (let i = 0; i < 2; i++) {
    TestBed.tick();
    await TestBed.inject(ApplicationRef).whenStable();
    await new Promise((r) => setTimeout(r, 0));
  }
}

type Champ = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
function champ(libelle: string): Champ {
  const racine = dialogue();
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
async function saisir(libelle: string, v: string | number): Promise<void> {
  const el = champ(libelle);
  el.value = String(v);
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
  el.dispatchEvent(new Event('blur', { bubbles: true }));
  await stabiliser();
}
/** Sélectionne une option d'un <select> natif d'après son texte affiché. */
async function choisir(libelle: string, option: string): Promise<void> {
  const sel = champ(libelle) as HTMLSelectElement;
  const o = Array.from(sel.options).find((x) => texte(x) === option);
  if (!o) throw new Error(`Option « ${option} » introuvable`);
  await saisir(libelle, o.value);
}
const texteChoisi = (libelle: string): string => {
  const sel = champ(libelle) as HTMLSelectElement;
  return texte(sel.options[sel.selectedIndex]);
};
async function cliquer(libelle: string): Promise<void> {
  const b = Array.from(dialogue().querySelectorAll('button')).find((x) => texte(x) === libelle);
  if (!b) throw new Error(`Bouton « ${libelle} » introuvable`);
  b.click();
  await stabiliser();
}
const jalons = async (): Promise<Jalon[]> =>
  (await firstValueFrom(TestBed.inject(JalonService).list())).filter((j) => j.projetId === projet.id);

async function ouvrir(jalon: Jalon | null): Promise<void> {
  TestBed.inject(MatDialog).open(JalonFormulaire, { data: { jalon, projet } });
  await vi.waitFor(() => expect(document.querySelector('mat-dialog-container input')).not.toBeNull());
  await stabiliser();
}

describe('JalonFormulaire', () => {
  beforeEach(async () => {
    localStorage.clear();
    vi.useFakeTimers({ now: new Date(2026, 10, 26), toFake: ['Date'] });
    TestBed.configureTestingModule({
      providers: [provideMockServices(), { provide: MOCK_LATENCE_MS, useValue: 0 }, { provide: LOCALE_ID, useValue: 'fr-FR' }],
    });
    projet = await firstValueFrom(
      TestBed.inject(ProjetService).create({
        nom: 'Projet jalons', client: 'C', couleur: PALETTE_PROJETS[0], chefDeProjetId: null, statut: 'confirme',
        dateDebut: '2026-11-02', dateFin: '2026-12-18', typeBudget: 'aucun', budget: 0, facturable: false, description: '',
      }),
    );
    jalonExistant = await firstValueFrom(
      TestBed.inject(JalonService).create({ projetId: projet.id, nom: 'Recette', date: '2026-12-10', statut: 'a_venir' }),
    );
  });
  afterEach(() => {
    TestBed.inject(MatDialog).closeAll();
    TestBed.resetTestingModule();
    document.body.innerHTML = '';
    vi.useRealTimers();
    localStorage.clear();
  });

  it('F13-C3 création : champs Nom, Date (input date), Statut (À venir / Atteint / Manqué, « À venir » par défaut), boutons', async () => {
    await ouvrir(null);
    expect(champ('Nom').value).toBe('');
    expect(champ('Date').getAttribute('type')).toBe('date');
    const options = Array.from((champ('Statut') as HTMLSelectElement).options).map((o) => texte(o));
    expect(options).toEqual(['À venir', 'Atteint', 'Manqué']);
    expect(texteChoisi('Statut')).toBe('À venir');
    const boutons = Array.from(dialogue().querySelectorAll('button'));
    expect(boutons.map((b) => texte(b))).toEqual(expect.arrayContaining(['Annuler', 'Enregistrer']));
    expect(boutons.find((b) => texte(b) === 'Enregistrer')!.disabled).toBe(false);
  });

  it('F13-C3 création nominale : crée le jalon du projet avec le statut choisi et ferme le dialogue', async () => {
    await ouvrir(null);
    await saisir('Nom', 'Livraison V1');
    await saisir('Date', '2026-12-01');
    await choisir('Statut', 'Atteint');
    await cliquer('Enregistrer');
    await vi.waitFor(() => expect(ouvert()).toBe(false));
    const cree = (await jalons()).find((j) => j.nom === 'Livraison V1')!;
    expect(cree).toMatchObject({ projetId: projet.id, date: '2026-12-01', statut: 'atteint' });
  });

  it('F13-C3 erreur : nom vide → « Ce champ est obligatoire. », dialogue ouvert, rien créé', async () => {
    await ouvrir(null);
    await saisir('Date', '2026-12-01');
    await cliquer('Enregistrer');
    expect(ouvert()).toBe(true);
    expect(texte(dialogue())).toContain(MSG_REQUIS);
    expect(await jalons()).toHaveLength(1);
  });

  it('F13-C3 erreur : date vide → « Ce champ est obligatoire. », dialogue ouvert, rien créé', async () => {
    await ouvrir(null);
    await saisir('Nom', 'Sans date');
    await cliquer('Enregistrer');
    expect(ouvert()).toBe(true);
    expect(texte(dialogue())).toContain(MSG_REQUIS);
    expect(await jalons()).toHaveLength(1);
  });

  it('F13-C3 limite : nom trop long (LONGUEUR_NOM_MAX + 1) refusé', async () => {
    await ouvrir(null);
    await saisir('Nom', 'x'.repeat(LONGUEUR_NOM_MAX + 1));
    await saisir('Date', '2026-12-01');
    await cliquer('Enregistrer');
    expect(ouvert()).toBe(true);
    expect(texte(dialogue())).toContain(`Saisissez au plus ${LONGUEUR_NOM_MAX} caractères.`);
    expect(await jalons()).toHaveLength(1);
  });

  it('F13-C3 limite : un jalon « À venir » daté du passé reste enregistrable', async () => {
    await ouvrir(null);
    await saisir('Nom', 'Déjà passé');
    await saisir('Date', '2026-11-10');
    await cliquer('Enregistrer');
    await vi.waitFor(() => expect(ouvert()).toBe(false));
    expect((await jalons()).find((j) => j.nom === 'Déjà passé')).toMatchObject({ statut: 'a_venir', date: '2026-11-10' });
  });

  it('F13-C3 modification : champs préremplis ; enregistrer met à jour le même jalon', async () => {
    await ouvrir(jalonExistant);
    expect(champ('Nom').value).toBe('Recette');
    expect(champ('Date').value).toBe('2026-12-10');
    expect(texteChoisi('Statut')).toBe('À venir');
    await choisir('Statut', 'Manqué');
    await saisir('Nom', 'Recette finale');
    await cliquer('Enregistrer');
    await vi.waitFor(() => expect(ouvert()).toBe(false));
    const liste = await jalons();
    expect(liste).toHaveLength(1);
    expect(liste[0]).toMatchObject({ id: jalonExistant.id, nom: 'Recette finale', statut: 'manque' });
  });

  it('F13-C3 « Annuler » ferme sans rien enregistrer', async () => {
    await ouvrir(null);
    await saisir('Nom', 'Abandonné');
    await cliquer('Annuler');
    await vi.waitFor(() => expect(ouvert()).toBe(false));
    expect(await jalons()).toHaveLength(1);
  });
});
