import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { map } from 'rxjs';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../core/auth/auth.service';
import { MODE_DONNEES_JETON } from '../core/config/mode-donnees.jeton';
import { DroitsService } from '../core/auth/droits.service';
import { CongeService } from '../core/services/conge.service';
import { DonneesDemoService } from '../core/services/donnees-demo.service';

interface EntreeMenu {
  libelle: string;
  url: string;
  icone: string;
}

const MENU: EntreeMenu[] = [
  { libelle: 'Planning', url: '/planning', icone: 'calendar_view_week' },
  { libelle: 'Projets', url: '/projets', icone: 'folder_open' },
  { libelle: 'Personnes', url: '/personnes', icone: 'group' },
  { libelle: 'Congés', url: '/conges', icone: 'beach_access' },
  { libelle: 'Temps', url: '/temps', icone: 'schedule' },
  { libelle: 'Rapports', url: '/rapports', icone: 'bar_chart' },
  { libelle: 'Paramètres', url: '/parametres', icone: 'settings' },
];

/** Coquille de l'application : barre latérale à icônes, en-tête et zone de contenu. */
@Component({
  selector: 'app-shell',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, MatButtonModule, MatIconModule, DatePipe],
  template: `
    <div class="app">
      <aside class="rail">
        <a class="marque" routerLink="/planning" aria-label="Planif, accueil">P</a>
        <nav aria-label="Navigation principale">
          @for (entree of menuVisible(); track entree.url) {
            <a class="entree" [routerLink]="entree.url" routerLinkActive="active" ariaCurrentWhenActive="page">
              <mat-icon class="icone" fontSet="material-symbols-outlined" aria-hidden="true">{{ entree.icone }}</mat-icon>
              <span class="libelle">{{ entree.libelle }}</span>
              @if (entree.url === '/conges' && droits.approuverConges() && congesEnAttente() > 0) {
                <span class="badge" data-testid="badge-conges">{{ congesEnAttente() }}</span>
                <span class="sr-seul">en attente</span>
              }
            </a>
          }
        </nav>
      </aside>
      <div class="colonne">
        <header class="entete">
          <span class="date">{{ aujourdhui | date: 'EEEE d MMMM y' }}</span>
          <span class="utilisateur">
            <span class="avatar" aria-hidden="true">{{ initiales() }}</span>
            <span class="nom">{{ auth.user()?.name }}</span>
            <span class="role" data-testid="role-utilisateur">{{ droits.libelleRole() }}</span>
          </span>
          @if (afficherComptes()) {
            <a matButton routerLink="/parametres/comptes">Comptes</a>
          }
          @if (auth.modeConnexion === 'formulaire') {
            <a matButton routerLink="/mot-de-passe">Changer mon mot de passe</a>
          }
          <button matButton type="button" (click)="deconnexion()">Déconnexion</button>
        </header>
        @if (!donnees.persistanceDisponible()) {
          <p class="bandeau" role="status">Les modifications ne seront pas conservées après rechargement.</p>
        }
        <main class="contenu"><router-outlet /></main>
      </div>
    </div>
  `,
  styles: `
    :host { display: block; height: 100vh; }
    .app { display: grid; grid-template-columns: 84px minmax(0, 1fr); height: 100%; }
    .rail { display: flex; flex-direction: column; align-items: center; gap: 4px; padding: 12px 6px; background: var(--pl-pin); }
    .marque {
      display: grid; place-items: center; width: 40px; height: 40px; margin-bottom: 16px; border-radius: 10px;
      background: var(--pl-menthe); color: var(--pl-pin); font: 700 22px/1 var(--mat-sys-brand-font, inherit); text-decoration: none;
    }
    nav { display: flex; flex-direction: column; gap: 2px; width: 100%; }
    .entree {
      position: relative; display: flex; flex-direction: column; align-items: center; gap: 2px; padding: 8px 2px;
      border-radius: 8px; color: var(--pl-pin-texte); text-decoration: none;
    }
    .entree:hover { background: var(--pl-pin-survol); }
    .entree.active { background: var(--pl-pin-actif); color: #fff; }
    .entree.active::before { content: ''; position: absolute; left: -6px; top: 8px; bottom: 8px; width: 3px; border-radius: 0 3px 3px 0; background: var(--pl-menthe); }
    .entree:focus-visible, .marque:focus-visible { outline: 2px solid var(--pl-menthe); outline-offset: 1px; }
    .badge {
      position: absolute; top: 2px; right: 10px; min-width: 18px; height: 18px; padding: 0 5px; border-radius: 9px;
      background: var(--pl-surcharge); color: #fff; font-size: 11px; font-weight: 600; line-height: 18px; text-align: center;
      font-variant-numeric: tabular-nums;
    }
    .sr-seul { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
    .icone { width: 24px; height: 24px; font-size: 24px; }
    .libelle { font-size: 11px; line-height: 14px; font-weight: 500; }
    .colonne { display: flex; flex-direction: column; min-width: 0; min-height: 0; }
    .entete {
      display: flex; align-items: center; justify-content: flex-end; gap: 12px; height: 52px; padding: 0 20px;
      background: var(--pl-surface); border-bottom: 1px solid var(--pl-bordure); flex-shrink: 0;
    }
    .date { margin-right: auto; color: var(--pl-encre-2); text-transform: capitalize; }
    .utilisateur { display: flex; align-items: center; gap: 8px; }
    .avatar { display: grid; place-items: center; width: 28px; height: 28px; border-radius: 50%; background: var(--pl-accent-clair); color: var(--pl-accent-fonce); font-size: 12px; font-weight: 600; }
    .nom { font-weight: 500; }
    .role { padding: 1px 8px; border-radius: 10px; background: var(--pl-papier); border: 1px solid var(--pl-bordure); color: var(--pl-encre-2); font-size: 12px; }
    .bandeau { margin: 0; padding: 8px 20px; background: var(--pl-alerte-fond); color: var(--pl-alerte-texte); font-weight: 500; }
    .contenu { flex: 1; min-height: 0; overflow: auto; padding: 20px 24px; }
  `,
})
export class Shell {
  protected readonly auth = inject(AuthService);
  protected readonly droits = inject(DroitsService);
  protected readonly donnees = inject(DonneesDemoService);
  private readonly router = inject(Router);
  private readonly mode = inject(MODE_DONNEES_JETON);

  /** Congés à traiter : pastille sur l'entrée « Congés » (F18-C1). */
  protected readonly congesEnAttente = toSignal(
    inject(CongeService).watchAll().pipe(map((l) => l.filter((c) => c.statut === 'en_attente').length)),
    { initialValue: 0 },
  );

  /** « Paramètres » n'apparaît que pour qui y a accès (F24-C5). */
  protected readonly menuVisible = computed(() =>
    MENU.filter((e) => e.url !== '/parametres' || this.droits.accederParametres()),
  );
  /** Gestion des comptes : mode api et administrateur uniquement. */
  protected readonly afficherComptes = computed(() => this.mode === 'api' && this.droits.accederParametres());
  protected readonly aujourdhui = new Date();

  protected readonly initiales = computed(() =>
    (this.auth.user()?.name ?? '')
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((mot) => mot[0].toUpperCase())
      .join(''),
  );

  protected deconnexion(): void {
    this.auth.logout();
    // Sans route de connexion (tests isolés), la navigation échoue : sans conséquence.
    this.router.navigateByUrl('/login').catch(() => undefined);
  }
}
