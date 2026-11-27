import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { map } from 'rxjs';
import { RapportRealise } from './rapport-realise';
import { RapportUtilisation } from './rapport-utilisation';

type Vue = 'utilisation' | 'realise';
const ONGLETS: { vue: Vue; libelle: string }[] = [
  { vue: 'utilisation', libelle: 'Utilisation' },
  { vue: 'realise', libelle: 'Planifié vs réalisé' },
];

/** Page Rapports : onglets « Utilisation » (F20) et « Planifié vs réalisé » (F28) ; l'onglet actif est dans l'URL (?vue=realise). */
@Component({
  selector: 'app-rapports',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RapportUtilisation, RapportRealise],
  template: `
    <h1>Rapports</h1>
    <div class="onglets" role="tablist" aria-label="Rapports">
      @for (o of onglets; track o.vue) {
        <button type="button" role="tab" [id]="'onglet-' + o.vue" [attr.aria-selected]="vue() === o.vue"
          aria-controls="panneau-rapport" [tabindex]="vue() === o.vue ? 0 : -1"
          (click)="choisir(o.vue)" (keydown)="clavier($event)">{{ o.libelle }}</button>
      }
    </div>
    <div id="panneau-rapport" role="tabpanel" [attr.aria-labelledby]="'onglet-' + vue()">
      @if (vue() === 'realise') {
        <app-rapport-realise />
      } @else {
        <app-rapport-utilisation />
      }
    </div>
  `,
  styles: `
    :host { display: block; }
    h1 { margin: 0 0 12px; font: var(--mat-sys-headline-small); }
    .onglets { display: flex; gap: 4px; margin-bottom: 16px; border-bottom: 1px solid var(--pl-bordure); }
    [role='tab'] { margin-bottom: -1px; padding: 8px 16px; border: 0; border-bottom: 3px solid transparent; background: none; color: var(--pl-encre-2); font: var(--mat-sys-label-large); cursor: pointer; }
    [role='tab']:hover { color: var(--pl-encre); }
    [role='tab'][aria-selected='true'] { border-bottom-color: var(--pl-accent); color: var(--pl-accent-fonce); font-weight: 600; }
    [role='tab']:focus-visible { outline: 2px solid var(--pl-accent); outline-offset: -2px; border-radius: var(--pl-rayon-s); }
  `,
})
export class RapportsPage {
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  protected readonly onglets = ONGLETS;

  private readonly parametre = toSignal(this.route.queryParamMap.pipe(map((p) => p.get('vue'))), { initialValue: null });
  /** Valeur de vue inconnue : retombe sur Utilisation. */
  protected readonly vue = computed<Vue>(() => (this.parametre() === 'realise' ? 'realise' : 'utilisation'));

  protected choisir(vue: Vue): void {
    void this.router.navigate([], { relativeTo: this.route, queryParams: { vue: vue === 'realise' ? 'realise' : null }, queryParamsHandling: 'merge' });
  }

  protected clavier(evenement: KeyboardEvent): void {
    if (evenement.key !== 'ArrowRight' && evenement.key !== 'ArrowLeft') return;
    evenement.preventDefault();
    const suivant: Vue = this.vue() === 'utilisation' ? 'realise' : 'utilisation';
    this.choisir(suivant);
    (evenement.currentTarget as HTMLElement).parentElement?.querySelector<HTMLElement>(`#onglet-${suivant}`)?.focus();
  }
}
