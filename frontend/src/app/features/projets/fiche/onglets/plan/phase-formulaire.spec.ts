import { registerLocaleData } from '@angular/common';
import localeFr from '@angular/common/locales/fr';
import { ApplicationRef, LOCALE_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { firstValueFrom } from 'rxjs';
import { LONGUEUR_NOM_MAX, PALETTE_PROJETS } from '../../../../../core/domain/constantes';
import { Phase, Projet } from '../../../../../core/domain/projet.model';
import { MOCK_LATENCE_MS } from '../../../../../core/mock/mock-tokens';
import { provideMockServices } from '../../../../../core/mock/provide-mock-services';
import { PhaseService } from '../../../../../core/services/phase.service';
import { ProjetService } from '../../../../../core/services/projet.service';
import { PhaseFormulaire } from './phase-formulaire';

registerLocaleData(localeFr);

// API imposée : MatDialog.open(PhaseFormulaire, { data: { phase: Phase | null; projet: Projet } }) (null = création).
// Le dialogue fait lui-même PhaseService.create / update. Contenu du dialogue (premier mat-dialog-container) :
//  champs retrouvés par aria-label ou <label for> : « Nom » (texte), « Date de début » et « Date de fin » (input[type=date]),
//  « Budget en heures » (input number, facultatif, ≥ 0) ; « Couleur » = éléments cliquables [data-couleur="<valeur>"]
//  (un par PALETTE_PROJETS) dont celui sélectionné porte aria-pressed="true" ; boutons « Annuler » et « Enregistrer »
//  (jamais désactivé : un enregistrement invalide affiche les erreurs et laisse le dialogue ouvert).
// Messages : « Ce champ est obligatoire. », « Saisissez au plus 200 caractères. »,
//  « La date de fin doit être postérieure ou égale à la date de début. », avertissement « Cette phase sort des dates du projet. »
//  (non bloquant, affiché en direct dès que les dates sortent de celles du projet).

const MSG_REQUIS = 'Ce champ est obligatoire.';
const MSG_DATES = 'La date de fin doit être postérieure ou égale à la date de début.';
const MSG_HORS = 'Cette phase sort des dates du projet.';

let projet: Projet;
let phaseExistante: Phase;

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
async function cliquer(libelle: string): Promise<void> {
  const b = Array.from(dialogue().querySelectorAll('button')).find((x) => texte(x) === libelle);
  if (!b) throw new Error(`Bouton « ${libelle} » introuvable`);
  b.click();
  await stabiliser();
}
const phases = async (): Promise<Phase[]> =>
  (await firstValueFrom(TestBed.inject(PhaseService).list())).filter((p) => p.projetId === projet.id);

async function ouvrir(phase: Phase | null): Promise<void> {
  TestBed.inject(MatDialog).open(PhaseFormulaire, { data: { phase, projet } });
  await vi.waitFor(() => expect(document.querySelector('mat-dialog-container input')).not.toBeNull());
  await stabiliser();
}

describe('PhaseFormulaire', () => {
  beforeEach(async () => {
    localStorage.clear();
    vi.useFakeTimers({ now: new Date(2026, 10, 26), toFake: ['Date'] });
    TestBed.configureTestingModule({
      providers: [provideMockServices(), { provide: MOCK_LATENCE_MS, useValue: 0 }, { provide: LOCALE_ID, useValue: 'fr-FR' }],
    });
    projet = await firstValueFrom(
      TestBed.inject(ProjetService).create({
        nom: 'Projet phases', client: 'C', couleur: PALETTE_PROJETS[2], chefDeProjetId: null, statut: 'confirme',
        dateDebut: '2026-11-02', dateFin: '2026-12-18', typeBudget: 'aucun', budget: 0, facturable: false, description: '',
      }),
    );
    phaseExistante = await firstValueFrom(
      TestBed.inject(PhaseService).create({
        projetId: projet.id, nom: 'Cadrage', dateDebut: '2026-11-02', dateFin: '2026-11-27', couleur: PALETTE_PROJETS[5], budgetHeures: 40,
      }),
    );
  });
  afterEach(() => {
    TestBed.inject(MatDialog).closeAll();
    TestBed.resetTestingModule();
    document.body.innerHTML = '';
    vi.useRealTimers();
    localStorage.clear();
  });

  it('F13-C1 création : propose Nom, Date de début, Date de fin (input date), Budget en heures, Couleur, Annuler et Enregistrer (actif)', async () => {
    await ouvrir(null);
    expect(champ('Nom').value).toBe('');
    expect(champ('Date de début').getAttribute('type')).toBe('date');
    expect(champ('Date de fin').getAttribute('type')).toBe('date');
    expect(champ('Budget en heures')).toBeTruthy();
    const boutons = Array.from(dialogue().querySelectorAll('button')).map((b) => texte(b));
    expect(boutons).toContain('Annuler');
    expect(boutons).toContain('Enregistrer');
    const enr = Array.from(dialogue().querySelectorAll('button')).find((b) => texte(b) === 'Enregistrer')!;
    expect(enr.disabled).toBe(false);
  });

  it('F13-C1 la couleur par défaut est celle du projet et les choix sont les couleurs de PALETTE_PROJETS', async () => {
    await ouvrir(null);
    const couleurs = Array.from(dialogue().querySelectorAll<HTMLElement>('[data-couleur]')).map((e) => e.dataset['couleur']);
    expect(couleurs).toEqual([...PALETTE_PROJETS]);
    expect(dialogue().querySelector(`[data-couleur="${PALETTE_PROJETS[2]}"]`)!.getAttribute('aria-pressed')).toBe('true');
  });

  it('F13-C1 création nominale : crée la phase (couleur choisie, budget facultatif vide → null) et ferme le dialogue', async () => {
    await ouvrir(null);
    await saisir('Nom', 'Réalisation');
    await saisir('Date de début', '2026-11-30');
    await saisir('Date de fin', '2026-12-18');
    dialogue().querySelector<HTMLElement>(`[data-couleur="${PALETTE_PROJETS[7]}"]`)!.click();
    await stabiliser();
    await cliquer('Enregistrer');
    await vi.waitFor(() => expect(ouvert()).toBe(false));
    const cree = (await phases()).find((p) => p.nom === 'Réalisation')!;
    expect(cree).toMatchObject({
      projetId: projet.id, dateDebut: '2026-11-30', dateFin: '2026-12-18', couleur: PALETTE_PROJETS[7], budgetHeures: null,
    });
  });

  it('F13-C1 budget en heures renseigné → enregistré ; 0 accepté (limite)', async () => {
    await ouvrir(null);
    await saisir('Nom', 'Budgétée');
    await saisir('Date de début', '2026-11-10');
    await saisir('Date de fin', '2026-11-12');
    await saisir('Budget en heures', 0);
    await cliquer('Enregistrer');
    await vi.waitFor(() => expect(ouvert()).toBe(false));
    expect((await phases()).find((p) => p.nom === 'Budgétée')!.budgetHeures).toBe(0);
  });

  it('F13-C1 erreur : nom vide → « Ce champ est obligatoire. », dialogue ouvert, rien créé', async () => {
    await ouvrir(null);
    await saisir('Date de début', '2026-11-10');
    await saisir('Date de fin', '2026-11-12');
    await cliquer('Enregistrer');
    expect(ouvert()).toBe(true);
    expect(texte(dialogue())).toContain(MSG_REQUIS);
    expect(await phases()).toHaveLength(1);
  });

  it('F13-C1 limite : nom de LONGUEUR_NOM_MAX caractères accepté, un de plus refusé', async () => {
    await ouvrir(null);
    await saisir('Nom', 'x'.repeat(LONGUEUR_NOM_MAX + 1));
    await saisir('Date de début', '2026-11-10');
    await saisir('Date de fin', '2026-11-12');
    await cliquer('Enregistrer');
    expect(ouvert()).toBe(true);
    expect(texte(dialogue())).toContain(`Saisissez au plus ${LONGUEUR_NOM_MAX} caractères.`);
    expect(await phases()).toHaveLength(1);
    await saisir('Nom', 'x'.repeat(LONGUEUR_NOM_MAX));
    await cliquer('Enregistrer');
    await vi.waitFor(() => expect(ouvert()).toBe(false));
    expect(await phases()).toHaveLength(2);
  });

  it('F13-C1 erreur : fin avant début → message de F05-C5, dialogue ouvert, rien créé', async () => {
    await ouvrir(null);
    await saisir('Nom', 'Inversée');
    await saisir('Date de début', '2026-11-20');
    await saisir('Date de fin', '2026-11-19');
    await cliquer('Enregistrer');
    expect(ouvert()).toBe(true);
    expect(texte(dialogue())).toContain(MSG_DATES);
    expect(await phases()).toHaveLength(1);
  });

  it('F13-C1 limite : fin = début accepté (une phase d\'un jour)', async () => {
    await ouvrir(null);
    await saisir('Nom', 'Un jour');
    await saisir('Date de début', '2026-11-20');
    await saisir('Date de fin', '2026-11-20');
    await cliquer('Enregistrer');
    await vi.waitFor(() => expect(ouvert()).toBe(false));
    expect((await phases()).some((p) => p.nom === 'Un jour')).toBe(true);
  });

  it('F13-C1 erreur : budget en heures négatif refusé (dialogue ouvert, rien créé)', async () => {
    await ouvrir(null);
    await saisir('Nom', 'Budget négatif');
    await saisir('Date de début', '2026-11-10');
    await saisir('Date de fin', '2026-11-12');
    await saisir('Budget en heures', -5);
    await cliquer('Enregistrer');
    expect(ouvert()).toBe(true);
    expect(await phases()).toHaveLength(1);
  });

  it('F13-C1 modification : champs préremplis ; enregistrer met à jour la même phase (même id)', async () => {
    await ouvrir(phaseExistante);
    expect(champ('Nom').value).toBe('Cadrage');
    expect(champ('Date de début').value).toBe('2026-11-02');
    expect(champ('Date de fin').value).toBe('2026-11-27');
    expect(Number(champ('Budget en heures').value)).toBe(40);
    expect(dialogue().querySelector(`[data-couleur="${PALETTE_PROJETS[5]}"]`)!.getAttribute('aria-pressed')).toBe('true');
    await saisir('Nom', 'Cadrage v2');
    await cliquer('Enregistrer');
    await vi.waitFor(() => expect(ouvert()).toBe(false));
    const liste = await phases();
    expect(liste).toHaveLength(1);
    expect(liste[0]).toMatchObject({ id: phaseExistante.id, nom: 'Cadrage v2', budgetHeures: 40 });
  });

  it('F13-C1 « Annuler » ferme sans rien enregistrer', async () => {
    await ouvrir(null);
    await saisir('Nom', 'Abandonnée');
    await cliquer('Annuler');
    await vi.waitFor(() => expect(ouvert()).toBe(false));
    expect(await phases()).toHaveLength(1);
  });

  it('F13-C2 une phase qui sort des dates du projet affiche l\'avertissement, sans bloquer l\'enregistrement', async () => {
    await ouvrir(null);
    await saisir('Nom', 'Hors projet');
    await saisir('Date de début', '2026-10-26');
    await saisir('Date de fin', '2026-11-10');
    expect(texte(dialogue())).toContain(MSG_HORS);
    await cliquer('Enregistrer');
    await vi.waitFor(() => expect(ouvert()).toBe(false));
    expect((await phases()).some((p) => p.nom === 'Hors projet')).toBe(true);
  });

  it('F13-C2 limite : phase exactement sur les dates du projet → pas d\'avertissement ; l\'avertissement disparaît en corrigeant', async () => {
    await ouvrir(null);
    await saisir('Date de début', '2026-11-02');
    await saisir('Date de fin', '2026-12-18');
    expect(texte(dialogue())).not.toContain(MSG_HORS);
    await saisir('Date de fin', '2026-12-19');
    expect(texte(dialogue())).toContain(MSG_HORS);
    await saisir('Date de fin', '2026-12-18');
    expect(texte(dialogue())).not.toContain(MSG_HORS);
  });

  it('F13-C1 limite : deux phases qui se chevauchent sont autorisées', async () => {
    await ouvrir(null);
    await saisir('Nom', 'Chevauche Cadrage');
    await saisir('Date de début', '2026-11-20');
    await saisir('Date de fin', '2026-12-04');
    await cliquer('Enregistrer');
    await vi.waitFor(() => expect(ouvert()).toBe(false));
    expect(await phases()).toHaveLength(2);
  });
});
