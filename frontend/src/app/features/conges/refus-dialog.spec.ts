import { TestBed } from '@angular/core/testing';
import { MatDialog, MatDialogRef } from '@angular/material/dialog';
import { RefusDialog } from './refus-dialog';

/*
 * API imposée : RefusDialog (MatDialog, hôte <app-refus-dialog>), data facultative.
 *  - champ texte [aria-label="Motif du refus"] (input ou textarea, facultatif)
 *  - boutons « Annuler » (ferme avec undefined) et « Refuser » (ferme avec le motif saisi, string, '' si vide)
 */
const attendre = () => new Promise<void>((r) => setTimeout(r, 0));
const hote = (): HTMLElement => document.querySelector('app-refus-dialog') as HTMLElement;
const bouton = (l: string) =>
  Array.from(hote().querySelectorAll('button')).find((b) => (b.textContent ?? '').trim() === l) as HTMLButtonElement;

async function ouvrir(): Promise<MatDialogRef<RefusDialog, string | undefined>> {
  const ref = TestBed.inject(MatDialog).open<RefusDialog, unknown, string | undefined>(RefusDialog, { data: {} });
  await vi.waitFor(() => expect(hote()).not.toBeNull());
  await attendre();
  return ref;
}

describe('RefusDialog (F18-C2)', () => {
  beforeEach(() => TestBed.configureTestingModule({}));
  afterEach(() => {
    TestBed.inject(MatDialog).closeAll();
    TestBed.resetTestingModule();
    document.body.innerHTML = '';
  });

  it('F18-C2 propose un champ « Motif du refus » et les boutons Annuler / Refuser', async () => {
    await ouvrir();
    expect(hote().querySelector('[aria-label="Motif du refus"]')).not.toBeNull();
    expect(bouton('Annuler')).toBeDefined();
    expect(bouton('Refuser')).toBeDefined();
  });

  it('F18-C2 « Refuser » renvoie le motif saisi', async () => {
    const ref = await ouvrir();
    const fin = new Promise((r) => ref.afterClosed().subscribe(r));
    const champ = hote().querySelector('[aria-label="Motif du refus"]') as HTMLInputElement;
    champ.value = 'Période de livraison';
    champ.dispatchEvent(new Event('input', { bubbles: true }));
    bouton('Refuser').click();
    expect(await fin).toBe('Période de livraison');
  });

  it('F18-C2 le motif est facultatif : « Refuser » sans motif ferme le dialogue avec une chaîne vide', async () => {
    const ref = await ouvrir();
    const fin = new Promise((r) => ref.afterClosed().subscribe(r));
    bouton('Refuser').click();
    expect(await fin).toBe('');
  });

  it('F18-C2 « Annuler » ferme sans résultat', async () => {
    const ref = await ouvrir();
    const fin = new Promise((r) => ref.afterClosed().subscribe(r));
    bouton('Annuler').click();
    expect(await fin).toBeUndefined();
  });
});
