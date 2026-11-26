import { TestBed } from '@angular/core/testing';
import { MatDialog, MatDialogRef } from '@angular/material/dialog';
import { firstValueFrom } from 'rxjs';
import { afterEach, describe, expect, it } from 'vitest';
import { DecalageDialog } from './decalage-dialog';

/*
 * Contrat DOM : dialogue MatDialog (hôte <app-decalage-dialog>), titre « Décaler la sélection »,
 * un <input> dans un mat-form-field dont le mat-label est « Nombre de jours », boutons « Annuler » et « Décaler ».
 * Se ferme avec le nombre saisi (number) ou undefined. Saisie invalide : le dialogue reste ouvert et affiche
 * « Saisissez un nombre entier entre -365 et 365. »
 */
const MESSAGE = 'Saisissez un nombre entier entre -365 et 365.';
const texte = (el: Element | null | undefined): string => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
const bouton = (libelle: string): HTMLButtonElement | undefined =>
  Array.from(document.querySelectorAll('button')).find((b) => texte(b) === libelle);
const champ = (): HTMLInputElement => {
  const ff = Array.from(document.querySelectorAll('mat-form-field')).find((f) =>
    texte(f.querySelector('mat-label')).includes('Nombre de jours'),
  );
  expect(ff, 'champ « Nombre de jours »').toBeDefined();
  return ff!.querySelector('input') as HTMLInputElement;
};
function saisir(valeur: string): void {
  champ().value = valeur;
  champ().dispatchEvent(new Event('input', { bubbles: true }));
}

async function ouvrir(): Promise<MatDialogRef<DecalageDialog, number | undefined>> {
  TestBed.configureTestingModule({});
  const ref = TestBed.inject(MatDialog).open<DecalageDialog, unknown, number | undefined>(DecalageDialog);
  await vi.waitFor(() => expect(document.querySelector('app-decalage-dialog')).not.toBeNull());
  return ref;
}

describe('DecalageDialog (F11-C3)', () => {
  afterEach(() => {
    TestBed.inject(MatDialog).closeAll();
    TestBed.resetTestingModule();
    document.body.innerHTML = '';
  });

  it('F11-C3 affiche le titre « Décaler la sélection », le champ « Nombre de jours » et les boutons « Annuler » et « Décaler »', async () => {
    await ouvrir();
    expect(texte(document.querySelector('app-decalage-dialog'))).toContain('Décaler la sélection');
    expect(champ()).not.toBeNull();
    expect(bouton('Annuler')).toBeDefined();
    expect(bouton('Décaler')).toBeDefined();
  });

  it('F11-C3 « Décaler » ferme avec le nombre saisi', async () => {
    const ref = await ouvrir();
    const fermeture = firstValueFrom(ref.afterClosed());
    saisir('7');
    bouton('Décaler')!.click();
    expect(await fermeture).toBe(7);
  });

  it('F11-C3 accepte un nombre négatif à la borne (limite)', async () => {
    const ref = await ouvrir();
    const fermeture = firstValueFrom(ref.afterClosed());
    saisir('-365');
    bouton('Décaler')!.click();
    expect(await fermeture).toBe(-365);
  });

  it('F11-C3 « Annuler » ferme avec undefined', async () => {
    const ref = await ouvrir();
    const fermeture = firstValueFrom(ref.afterClosed());
    saisir('7');
    bouton('Annuler')!.click();
    expect(await fermeture).toBeUndefined();
  });

  it.each(['366', '-366', '1.5', ''])('F11-C3 saisie « %s » invalide : message affiché, dialogue ouvert', async (valeur) => {
    const ref = await ouvrir();
    let ferme = false;
    ref.afterClosed().subscribe(() => (ferme = true));
    saisir(valeur);
    bouton('Décaler')!.click();
    await vi.waitFor(() => expect(texte(document.querySelector('app-decalage-dialog'))).toContain(MESSAGE));
    expect(ferme).toBe(false);
    expect(document.querySelector('app-decalage-dialog')).not.toBeNull();
  });
});
