import { ficheDe } from '../../core/auth/droits';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { catchError, combineLatest, forkJoin, map, Observable, of } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { ContexteCapacite } from '../../core/capacity';
import { Id, IsoDate } from '../../core/domain/commun.model';
import { Personne } from '../../core/domain/personne.model';
import { Affectation, SaisieTemps } from '../../core/domain/planning.model';
import { Projet } from '../../core/domain/projet.model';
import { Parametres } from '../../core/domain/parametres.model';
import { NotificationService } from '../../core/notifications/notification.service';
import { AffectationService } from '../../core/services/affectation.service';
import { CongeService } from '../../core/services/conge.service';
import { JourFerieService } from '../../core/services/jour-ferie.service';
import { ParametresService } from '../../core/services/parametres.service';
import { PersonneService } from '../../core/services/personne.service';
import { ProjetService } from '../../core/services/projet.service';
import { SaisieTempsService } from '../../core/services/saisie-temps.service';
import { ajouterJours, formatFr, lundiDe, parseIso, versIso } from '../../core/utils/dates';
import {
  HEURES_JOURNEE_MAX, LigneSaisie, PAS_SAISIE_HEURES, avecLignesLibres, depasseJournee, heuresSaisieValides,
  lignesDeLaSemaine, semaineAnticipee, totalJour, totalSemaine,
} from './temps.regles';

interface DonneesTemps {
  personnes: Personne[];
  affectations: Affectation[];
  projets: Projet[];
  saisies: SaisieTemps[];
  parametres: Parametres;
  ctxExtra: Pick<ContexteCapacite, 'joursFeries' | 'conges'>;
}

const JOURS_ABREGES = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];
const MESSAGE_24H = "Le total d'une journée ne peut pas dépasser 24 heures.";

/** Heures au format français, sans zéros inutiles : « 7,5 », « 24 ». */
const heuresFr = (h: number): string => String(Math.round(h * 100) / 100).replace('.', ',');

/** Feuille de temps de la semaine de l'utilisateur connecté (F19). */
@Component({
  selector: 'app-temps',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule, MatIconModule, MatProgressBarModule],
  template: `
    <header class="entete">
      <h1>Temps</h1>
      <div class="navigation" role="group" aria-label="Choix de la semaine">
        <button matIconButton type="button" aria-label="Semaine précédente" (click)="deplacer(-7)">
          <mat-icon fontSet="material-symbols-outlined" aria-hidden="true">chevron_left</mat-icon>
        </button>
        <span class="semaine" data-testid="temps-semaine">Semaine du {{ lundiFr() }}</span>
        <button matIconButton type="button" aria-label="Semaine suivante" (click)="deplacer(7)">
          <mat-icon fontSet="material-symbols-outlined" aria-hidden="true">chevron_right</mat-icon>
        </button>
        @if (anticipee()) {
          <span class="etiquette" data-testid="badge-anticipe">Anticipé</span>
        }
        @if (!semaineCourante()) {
          <button matButton type="button" (click)="aujourdhuiSemaine()">Revenir à cette semaine</button>
        }
      </div>
    </header>

    @if (donnees() === null && !erreurChargement()) {
      <mat-progress-bar mode="indeterminate" aria-label="Chargement de la feuille de temps" />
    }
    @if (erreurChargement()) {
      <p class="message erreur" role="alert">Impossible de charger la feuille de temps. Rechargez la page.</p>
    } @else if (donnees() !== null) {
      @if (personne() === null) {
        <p class="message">Aucune fiche personne n'est associée à votre compte : la saisie des temps est indisponible.</p>
      } @else {
        <div class="barre-actions">
          <p class="aide">Les heures planifiées sont affichées en gris. Saisissez le temps réalisé, de 0 à 24 h par pas de 0,25.</p>
          <button matButton="outlined" type="button" (click)="validerCommePlanifie()">Valider comme planifié</button>
          @if (!ajoutOuvert()) {
            <button matButton="outlined" type="button" (click)="ajoutOuvert.set(true)">Ajouter une ligne</button>
          } @else {
            <select class="choix-projet" data-testid="nouvelle-ligne-projet" aria-label="Projet de la nouvelle ligne"
              (change)="ajouterLigne($any($event.target).value)">
              <option value="">Choisir un projet</option>
              @for (p of projetsAjoutables(); track p.id) { <option [value]="p.id">{{ p.nom }}</option> }
            </select>
          }
        </div>

        @if (erreurSaisie(); as message) {
          <p class="message erreur" role="alert" data-testid="temps-erreur">{{ message }}</p>
        }

        <div class="feuille">
          <table class="temps">
            <caption class="sr-only">Heures réalisées par projet et par jour</caption>
            <thead>
              <tr>
                <th scope="col" class="projet-col">Projet</th>
                @for (date of dates(); track date) {
                  <th scope="col" class="num" data-testid="temps-entete-jour" [attr.data-date]="date">
                    <span class="jour-nom">{{ nomJour(date) }}</span>
                    <span class="jour-date">{{ dateCourte(date) }}</span>
                  </th>
                }
                <th scope="col" class="num total-col">Total</th>
              </tr>
            </thead>
            <tbody>
              @for (l of lignes(); track cle(l); let i = $index) {
                <tr class="temps-ligne" [attr.data-affectation-id]="l.affectationId ?? 'libre'">
                  <th scope="row" class="projet-col">
                    <span class="pastille" [style.background]="couleurProjet(l.projetId)" aria-hidden="true"></span>
                    <span class="temps-projet">{{ nomProjet(l.projetId) }}</span>
                    @if (l.affectationId === null) { <span class="mention">ligne libre</span> }
                  </th>
                  @for (j of l.jours; track j.date) {
                    <td class="num cellule">
                      <input type="number" inputmode="decimal" min="0" [max]="max" [step]="pas"
                        [attr.data-testid]="'saisie-' + j.date"
                        [attr.aria-label]="nomProjet(l.projetId) + ', ' + nomJour(j.date) + ' ' + dateCourte(j.date)"
                        [attr.aria-invalid]="invalide(l, j.date) ? 'true' : null"
                        [class.invalide]="invalide(l, j.date)"
                        [placeholder]="j.planifie > 0 ? '' + j.planifie : ''"
                        [value]="j.saisi === null ? '' : j.saisi"
                        (change)="enregistrer(l, i, j.date, $event)" />
                    </td>
                  }
                  <td class="num total-col">{{ heures(totalLigne(l)) }}</td>
                </tr>
              } @empty {
                <tr>
                  <td class="vide" [attr.colspan]="dates().length + 2">
                    Aucune affectation cette semaine. Utilisez « Ajouter une ligne » pour saisir du temps sur un projet.
                  </td>
                </tr>
              }
            </tbody>
            <tfoot>
              <tr>
                <th scope="row" class="projet-col">Total</th>
                @for (date of dates(); track date) {
                  <td class="num" [class.plein]="totalDuJour(date) === maxJournee" [attr.data-testid]="'total-jour-' + date">{{ heures(totalDuJour(date)) }}</td>
                }
                <td class="num total-col" data-testid="total-semaine">{{ heures(totalDeLaSemaine()) }}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      }
    }
  `,
  styles: `
    :host { display: block; }
    .entete { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px; margin-bottom: 16px; }
    h1 { margin: 0; font: var(--mat-sys-headline-small); }
    .navigation { display: flex; align-items: center; gap: 4px; }
    .semaine { min-width: 190px; text-align: center; font: var(--mat-sys-title-medium); }
    .etiquette { padding: 0 8px; border-radius: var(--pl-rayon-s); background: var(--pl-sous-utilisation-fond); color: var(--pl-sous-utilisation); font-size: 12px; font-weight: 600; line-height: 20px; }
    .barre-actions { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; margin-bottom: 12px; }
    .aide { flex: 1 1 320px; max-width: 60ch; margin: 0; color: var(--pl-encre-2); }
    .choix-projet { height: 36px; padding: 0 8px; border: 1px solid var(--pl-bordure); border-radius: var(--pl-rayon-m); background: var(--pl-surface); color: var(--pl-encre); font: inherit; }
    .feuille { overflow-x: auto; }
    .temps { width: 100%; border-collapse: separate; border-spacing: 0; background: var(--pl-surface); border: 1px solid var(--pl-bordure); border-radius: var(--pl-rayon-m); }
    th, td { padding: 6px 8px; border-bottom: 1px solid var(--pl-bordure); vertical-align: middle; }
    thead th { color: var(--pl-encre-2); font: var(--mat-sys-label-large); }
    .jour-nom { display: block; }
    .jour-date { display: block; font-weight: 400; font-size: 12px; }
    tbody tr:hover { background: var(--pl-papier); }
    tfoot th, tfoot td { border-top: 2px solid var(--pl-bordure); border-bottom: 0; background: var(--pl-papier); font-weight: 600; }
    .projet-col { min-width: 220px; text-align: left; font-weight: 600; }
    .projet-col .pastille { display: inline-block; width: 10px; height: 10px; margin-right: 8px; border-radius: 2px; }
    .mention { margin-left: 8px; color: var(--pl-encre-2); font-size: 12px; font-weight: 400; }
    .num { text-align: right; white-space: nowrap; }
    .total-col { width: 80px; }
    .plein { color: var(--pl-accent-fonce); }
    .cellule { width: 84px; }
    input { box-sizing: border-box; width: 72px; height: 32px; padding: 0 8px; border: 1px solid var(--pl-bordure); border-radius: var(--pl-rayon-s); background: var(--pl-surface); color: var(--pl-encre); font: inherit; text-align: right; }
    input::placeholder { color: #6b7c80; opacity: 1; }
    input.invalide { border: 2px solid var(--pl-surcharge); background: var(--pl-alerte-fond); }
    .vide { padding: 24px 12px; color: var(--pl-encre-2); }
    .message { max-width: 60ch; margin: 0 0 12px; }
    .erreur { color: var(--pl-surcharge); }
    .sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  `,
})
export class TempsPage {
  private readonly auth = inject(AuthService);
  private readonly saisieService = inject(SaisieTempsService);
  private readonly notifications = inject(NotificationService);

  protected readonly max = HEURES_JOURNEE_MAX;
  protected readonly maxJournee = HEURES_JOURNEE_MAX;
  protected readonly pas = PAS_SAISIE_HEURES;

  private readonly aujourdhui: IsoDate = versIso(new Date());
  protected readonly lundi = signal<IsoDate>(lundiDe(this.aujourdhui));
  protected readonly ajoutOuvert = signal(false);
  protected readonly erreurSaisie = signal<string | null>(null);
  protected readonly erreurChargement = signal(false);
  private readonly projetsAjoutes = signal<Id[]>([]);
  private readonly cellulesInvalides = signal<ReadonlySet<string>>(new Set());

  protected readonly donnees = toSignal(
    combineLatest([
      inject(PersonneService).watchAll(),
      inject(AffectationService).watchAll(),
      inject(ProjetService).watchAll(),
      this.saisieService.watchAll(),
      inject(ParametresService).watch(),
      inject(JourFerieService).watchAll(),
      inject(CongeService).watchAll(),
    ]).pipe(
      map(([personnes, affectations, projets, saisies, parametres, joursFeries, conges]): DonneesTemps | null => ({
        personnes, affectations, projets, saisies, parametres, ctxExtra: { joursFeries, conges },
      })),
      catchError(() => {
        this.erreurChargement.set(true);
        return of(null);
      }),
    ),
    { initialValue: null },
  );

  protected readonly personne = computed<Personne | null>(() => {
    const personnes = this.donnees()?.personnes;
    return personnes ? ficheDe(this.auth.user(), personnes) : null;
  });
  private readonly ctx = computed<ContexteCapacite | null>(() => {
    const d = this.donnees();
    return d ? { parametres: d.parametres, affectations: d.affectations, ...d.ctxExtra } : null;
  });
  protected readonly lignes = computed<LigneSaisie[]>(() => {
    const d = this.donnees();
    const p = this.personne();
    const ctx = this.ctx();
    if (!d || !p || !ctx) return [];
    const base = lignesDeLaSemaine(p, this.lundi(), ctx, d.saisies);
    return avecLignesLibres(base, this.projetsAjoutes(), p, this.lundi(), ctx, d.saisies);
  });
  protected readonly dates = computed(() => this.lignes()[0]?.jours.map((j) => j.date) ?? this.joursVides());
  protected readonly lundiFr = computed(() => formatFr(this.lundi()));
  protected readonly anticipee = computed(() => semaineAnticipee(this.lundi(), this.aujourdhui));
  protected readonly semaineCourante = computed(() => this.lundi() === lundiDe(this.aujourdhui));
  protected readonly totalDeLaSemaine = computed(() => totalSemaine(this.lignes()));
  protected readonly projetsAjoutables = computed(() => {
    const utilises = new Set(this.lignes().map((l) => l.projetId));
    return (this.donnees()?.projets ?? [])
      .filter((p) => p.statut !== 'archive' && !utilises.has(p.id))
      .sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
  });

  /** Colonnes quand aucune ligne n'existe : jours ouvrés de la semaine d'après les paramètres. */
  private joursVides(): IsoDate[] {
    const ouvres = this.donnees()?.parametres.joursOuvres ?? [];
    return [0, 1, 2, 3, 4, 5, 6]
      .map((n) => ajouterJours(this.lundi(), n))
      .filter((d) => ouvres.includes(((parseIso(d).getDay() + 6) % 7) + 1));
  }

  protected cle(l: LigneSaisie): string {
    return l.affectationId ?? `libre:${l.projetId}`;
  }
  protected nomProjet(id: Id): string {
    return this.donnees()?.projets.find((p) => p.id === id)?.nom ?? 'Projet inconnu';
  }
  protected couleurProjet(id: Id): string {
    const c = this.donnees()?.projets.find((p) => p.id === id)?.couleur;
    return c ?? 'var(--pl-bordure)';
  }
  protected nomJour(date: IsoDate): string {
    return JOURS_ABREGES[parseIso(date).getDay()];
  }
  protected dateCourte(date: IsoDate): string {
    const [, mois, jour] = date.split('-');
    return `${jour}/${mois}`;
  }
  protected heures(h: number): string {
    return `${heuresFr(h)} h`;
  }
  protected totalLigne(l: LigneSaisie): number {
    return totalSemaine([l]);
  }
  protected totalDuJour(date: IsoDate): number {
    return totalJour(this.lignes(), date);
  }
  protected invalide(l: LigneSaisie, date: IsoDate): boolean {
    return this.cellulesInvalides().has(`${this.cle(l)}|${date}`);
  }

  protected deplacer(jours: number): void {
    this.lundi.update((l) => ajouterJours(l, jours));
    this.reinitialiserSemaine();
  }
  protected aujourdhuiSemaine(): void {
    this.lundi.set(lundiDe(this.aujourdhui));
    this.reinitialiserSemaine();
  }
  private reinitialiserSemaine(): void {
    this.projetsAjoutes.set([]);
    this.ajoutOuvert.set(false);
    this.erreurSaisie.set(null);
    this.cellulesInvalides.set(new Set());
  }

  protected ajouterLigne(projetId: Id): void {
    if (!projetId) return;
    this.projetsAjoutes.update((ids) => [...ids, projetId]);
    this.ajoutOuvert.set(false);
  }

  private marquer(l: LigneSaisie, date: IsoDate, invalide: boolean): void {
    const cle = `${this.cle(l)}|${date}`;
    this.cellulesInvalides.update((ens) => {
      const copie = new Set(ens);
      if (invalide) copie.add(cle);
      else copie.delete(cle);
      return copie;
    });
  }

  private saisieExistante(l: LigneSaisie, date: IsoDate): SaisieTemps | undefined {
    const p = this.personne();
    return this.donnees()?.saisies.find(
      (s) => s.personneId === p?.id && s.date === date && s.affectationId === l.affectationId && (l.affectationId !== null || s.projetId === l.projetId),
    );
  }

  /** Enregistre la cellule modifiée : vide = suppression, valeur invalide ou journée > 24 h = refus. */
  protected enregistrer(l: LigneSaisie, index: number, date: IsoDate, evenement: Event): void {
    const champ = evenement.target as HTMLInputElement;
    const existante = this.saisieExistante(l, date);
    this.erreurSaisie.set(null);
    if (champ.value.trim() === '') {
      this.marquer(l, date, false);
      if (existante) this.saisieService.delete(existante.id).subscribe({ error: () => this.notifications.erreur() });
      return;
    }
    const heures = Number(champ.value.replace(',', '.'));
    if (!heuresSaisieValides(heures)) {
      this.marquer(l, date, true);
      return;
    }
    this.marquer(l, date, false);
    if (depasseJournee(this.lignes(), date, index, heures)) {
      this.erreurSaisie.set(MESSAGE_24H);
      champ.value = existante ? String(existante.heures) : '';
      return;
    }
    this.ecrire(l, date, heures, existante).subscribe({ error: () => this.notifications.erreur() });
  }

  private ecrire(l: LigneSaisie, date: IsoDate, heures: number, existante: SaisieTemps | undefined): Observable<unknown> {
    if (existante) return this.saisieService.update({ ...existante, heures });
    return this.saisieService.create({ personneId: this.personne()!.id, projetId: l.projetId, affectationId: l.affectationId, date, heures });
  }

  /** Recopie le planifié en réalisé sur les cellules vides de la semaine, sans dépasser 24 h par jour. */
  protected validerCommePlanifie(): void {
    const cumul = new Map<IsoDate, number>(this.dates().map((d) => [d, this.totalDuJour(d)]));
    const operations: Observable<unknown>[] = [];
    for (const l of this.lignes()) {
      if (l.affectationId === null) continue;
      for (const j of l.jours) {
        const total = cumul.get(j.date) ?? 0;
        if (j.planifie <= 0 || j.saisi !== null || total + j.planifie > HEURES_JOURNEE_MAX) continue;
        cumul.set(j.date, total + j.planifie);
        operations.push(this.ecrire(l, j.date, j.planifie, undefined));
      }
    }
    if (operations.length === 0) {
      this.notifications.succes('Aucune heure à recopier : le planifié est déjà saisi.');
      return;
    }
    forkJoin(operations).subscribe({
      next: () => this.notifications.succes('Heures planifiées recopiées en réalisé.'),
      error: () => this.notifications.erreur(),
    });
  }
}
