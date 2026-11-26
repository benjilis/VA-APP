import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { filter, map, startWith } from 'rxjs';

export interface Onglet {
  libelle: string;
  /** Segment d'URL relatif à `base`. */
  chemin: string;
}

/**
 * Barre d'onglets pilotée par l'URL. Le premier onglet est celui par défaut : il est aussi actif
 * quand l'URL est exactement `base` (sans redirection).
 */
@Component({
  selector: 'app-onglets-nav',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  template: `
    <nav class="onglets" [attr.aria-label]="etiquette()">
      @for (onglet of onglets(); track onglet.chemin) {
        <a
          class="onglet"
          [routerLink]="[base(), onglet.chemin]"
          [class.actif]="actif()(onglet)"
          [attr.aria-current]="actif()(onglet) ? 'page' : null"
          >{{ onglet.libelle }}</a
        >
      }
    </nav>
  `,
  styles: `
    .onglets { display: flex; gap: 4px; border-bottom: 1px solid var(--pl-bordure); }
    .onglet {
      padding: 10px 14px; margin-bottom: -1px; color: var(--pl-encre-2); text-decoration: none;
      font: var(--mat-sys-label-large); border-bottom: 2px solid transparent;
    }
    .onglet:hover { color: var(--pl-encre); }
    .onglet.actif { color: var(--pl-accent); border-bottom-color: var(--pl-accent); }
    .onglet:focus-visible { outline: 2px solid var(--pl-accent); outline-offset: -2px; border-radius: 4px; }
  `,
})
export class OngletsNav {
  readonly base = input.required<string>();
  readonly onglets = input.required<Onglet[]>();
  readonly etiquette = input('Sections');

  private readonly router = inject(Router);
  private readonly url = toSignal(
    this.router.events.pipe(
      filter((e) => e instanceof NavigationEnd),
      map(() => this.router.url),
      startWith(this.router.url),
    ),
    { requireSync: true },
  );

  protected readonly actif = computed(() => {
    const chemin = this.url().split(/[?#]/)[0].replace(/\/$/, '');
    const base = this.base().replace(/\/$/, '');
    const liste = this.onglets();
    return (onglet: Onglet): boolean =>
      chemin === `${base}/${onglet.chemin}` || (onglet === liste[0] && chemin === base);
  });
}
