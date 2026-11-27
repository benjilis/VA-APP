import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { ActivatedRoute } from '@angular/router';
import { combineLatest, map } from 'rxjs';
import { injecterDroits } from '../../../../../core/auth/injecter-droits';
import { Id, IsoDate } from '../../../../../core/domain/commun.model';
import { GANTT_LARGEUR_JOUR_PX, GANTT_ZOOMS } from '../../../../../core/domain/constantes';
import { Phase, StatutTache, Tache } from '../../../../../core/domain/projet.model';
import { NotificationService } from '../../../../../core/notifications/notification.service';
import { JalonService } from '../../../../../core/services/jalon.service';
import { ParametresService } from '../../../../../core/services/parametres.service';
import { PersonneService } from '../../../../../core/services/personne.service';
import { PhaseService } from '../../../../../core/services/phase.service';
import { ProjetService } from '../../../../../core/services/projet.service';
import { TacheService } from '../../../../../core/services/tache.service';
import { ajouterJours, formatFr, versIso } from '../../../../../core/utils/dates';
import { DonneesTacheFormulaire, TacheFormulaire } from '../taches/tache-formulaire';
import { conflitsDeDependance, trierParDateDebut } from '../taches/taches.regles';
import { CascadeService } from './cascade.service';
import { analyserChemin } from './chemin-critique';
import { GanttEntete } from './gantt-entete';
import { GanttJalon } from './gantt-jalon';
import { GanttFleches } from './gantt-fleches';
import { GanttProgression } from './gantt-progression';
import { echelle, enteteEchelle, positionBarre, trajetDependance } from './gantt.logique';

const SANS_PHASE = 'sans-phase';
const LARGEUR_GAUCHE_PX = 400;
const HAUTEUR_TACHE_PX = 40;
const HAUTEUR_PHASE_PX = 30;
const HAUTEUR_JALONS_PX = 36;
const SEUIL_GLISSER_PX = 4;
const MOINS = '−';
const PROGRESSION: Record<StatutTache, number> = { a_faire: 0, en_cours: 50, terminee: 100 };

interface LigneGantt {
  cle: string;
  genre: 'jalons' | 'phase' | 'tache';
  top: number;
  hauteur: number;
  phase?: Phase;
  /** Identifiant de la phase, `sans-phase` pour le regroupement des tâches orphelines. */
  phaseId?: string;
  tache?: Tache;
  couleur?: string;
}

interface Glisse {
  tacheId: Id;
  mode: 'deplacer' | 'redimensionner';
  actif: boolean;
  jours: number;
}

type Dates = Pick<Tache, 'dateDebut' | 'dateFin'>;

/** Dates d'une tâche après un glisser : décalées (durée conservée) ou fin étirée (au moins un jour). */
function datesApresGlisser(t: Tache, g: Glisse): Dates {
  if (g.mode === 'deplacer') return { dateDebut: ajouterJours(t.dateDebut, g.jours), dateFin: ajouterJours(t.dateFin, g.jours) };
  const fin = ajouterJours(t.dateFin, g.jours);
  return { dateDebut: t.dateDebut, dateFin: fin < t.dateDebut ? t.dateDebut : fin };
}

/** Onglet « Gantt » de la fiche projet : frise, dépendances, chemin critique et marges (F25, F26). */
@Component({
  selector: 'app-projet-gantt',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [GanttEntete, GanttFleches, GanttJalon, GanttProgression, MatIconModule, MatProgressBarModule, MatSlideToggleModule],
  template: `
    @if (donnees(); as d) {
      @if (d.taches.length === 0) {
        <p class="vide">Aucune tâche à afficher. Ajoutez des tâches dans l'onglet Tâches.</p>
      } @else {
        <div class="barre-outils">
          <div class="zoom" role="group" aria-label="Échelle">
            @for (z of zooms; track z; let i = $index) {
              <button type="button" class="zoom-bouton" [attr.aria-pressed]="zoom() === i" (click)="zoom.set(i)">{{ z }}</button>
            }
          </div>
          <button type="button" class="aujourdhui-bouton" [disabled]="positionAujourdhui() === null" (click)="allerAAujourdhui()">Aujourd'hui</button>
          <mat-slide-toggle [checked]="cheminCritique()" (change)="cheminCritique.set($event.checked)">Chemin critique</mat-slide-toggle>
        </div>
        @if (analyse().tachesIgnorees.length > 0) {
          <p class="avertissement">
            <mat-icon fontSet="material-symbols-outlined" aria-hidden="true">warning</mat-icon>
            <span>Le calcul du chemin critique ignore des dépendances circulaires.</span>
          </p>
        }

        <div class="defilement" #defilement [class.chemin-actif]="cheminCritique()">
          <div class="corps">
            <div class="gauche" [style.width.px]="largeurGauche">
              <div class="entete-gauche">
                <span>Phase ou tâche</span><span>Dates</span><span>Avancement</span><span class="droite">Marge</span>
              </div>
              @for (l of lignes(); track l.cle) {
                @if (l.genre === 'jalons') {
                  <div class="ligne ligne-jalons" [style.height.px]="l.hauteur"><span class="nom">Jalons</span></div>
                } @else if (l.genre === 'phase') {
                  <div class="ligne ligne-phase" data-testid="gantt-phase" [attr.data-phase-id]="l.phaseId" [style.height.px]="l.hauteur">
                    @if (l.phase; as ph) {
                      <span class="pastille" [style.background-color]="ph.couleur" aria-hidden="true"></span>
                      <span class="nom">{{ ph.nom }}</span>
                      <span class="dates-phase">{{ formatFr(ph.dateDebut) }} - {{ formatFr(ph.dateFin) }}</span>
                    } @else {
                      <span class="nom">Sans phase</span>
                    }
                  </div>
                } @else {
                  @let t = l.tache!;
                  <div class="ligne ligne-tache" data-testid="gantt-tache" [attr.data-tache-id]="t.id" [style.height.px]="l.hauteur">
                    <span class="identite">
                      <span class="nom" [attr.title]="t.nom">{{ t.nom }}</span>
                      @if (nomPersonne(t); as personne) {
                        <span class="personne">{{ personne }}</span>
                      }
                    </span>
                    <span class="dates"><span>{{ formatFr(t.dateDebut) }}</span><span>{{ formatFr(t.dateFin) }}</span></span>
                    <app-gantt-progression [valeur]="progression(t)" [nom]="t.nom" />
                    <span class="marge" data-testid="gantt-marge" [attr.data-alerte]="margeNegative(t) ? 'true' : null">{{ libelleMarge(t) }}</span>
                  </div>
                }
              }
            </div>

            <div class="frise" [style.width.px]="largeurFrise()">
              <app-gantt-entete [style.width.px]="largeurFrise()" [haut]="entete().haut" [bas]="entete().bas" />

              <div class="frise-corps" [style.height.px]="hauteurTotale()">
                @for (s of entete().bas; track s.gauche) {
                  @if (s.weekend) {
                    <span class="fond-weekend" [style.left.px]="s.gauche" [style.width.px]="s.largeur"></span>
                  }
                }
                @for (l of lignes(); track l.cle) {
                  <div class="rangee" [style.height.px]="l.hauteur">
                    @if (l.genre === 'jalons') {
                      @for (j of d.jalons; track j.id) {
                        <app-gantt-jalon [jalon]="j" [gauche]="gaucheJour(j.date)" [largeur]="largeurJour()" />
                      }
                    } @else if (l.genre === 'phase' && l.phase) {
                      @let pb = positionPhase(l.phase);
                      <div
                        class="barre-phase" data-testid="gantt-barre-phase" [attr.data-phase-id]="l.phase.id"
                        [style.left.px]="pb.gauche" [style.width.px]="pb.largeur" [style.background-color]="l.phase.couleur"
                      ></div>
                    } @else if (l.tache) {
                      @let t = l.tache;
                      @let b = barres().get(t.id)!;
                      <div
                        class="barre" data-testid="gantt-barre" [attr.data-tache-id]="t.id"
                        [attr.data-critique]="estCritique(t) ? 'true' : 'false'" [class.modifiable]="peutModifier()"
                        [class.glisse]="glisse()?.actif && glisse()?.tacheId === t.id"
                        [attr.role]="peutModifier() ? 'button' : 'img'" [attr.tabindex]="peutModifier() ? 0 : null"
                        [attr.aria-label]="descriptionBarre(t)" [attr.title]="descriptionBarre(t)"
                        [style.left.px]="b.gauche" [style.width.px]="b.largeur"
                        [style.--couleur]="l.couleur"
                        (click)="cliquer(t)" (keydown.enter)="ouvrirFormulaire(t)" (keydown.space)="ouvrirFormulaire(t); $event.preventDefault()"
                        (pointerdown)="demarrerGlisser($event, t, 'deplacer')"
                      >
                        <span class="avancee" [style.width.%]="progression(t)"></span>
                        @if (peutModifier()) {
                          <span class="poignee" aria-hidden="true" (pointerdown)="demarrerGlisser($event, t, 'redimensionner'); $event.stopPropagation()"></span>
                        }
                      </div>
                    }
                  </div>
                }
                @if (positionAujourdhui(); as x) {
                  <span class="aujourdhui" data-testid="gantt-aujourdhui" title="Aujourd'hui" [style.left.px]="x.gauche"></span>
                }
                <app-gantt-fleches [fleches]="dependances()" [largeur]="largeurFrise()" [hauteur]="hauteurTotale()" />
              </div>
            </div>
          </div>
        </div>
      }
    } @else {
      <mat-progress-bar mode="indeterminate" aria-label="Chargement du Gantt" />
    }
  `,
  styles: `
    :host { display: block; }
    .vide { max-width: 60ch; color: var(--pl-encre-2); }
    .barre-outils { display: flex; align-items: center; flex-wrap: wrap; gap: var(--pl-espace-4); margin-bottom: var(--pl-espace-3); }
    .zoom { display: inline-flex; border: 1px solid var(--pl-bordure); border-radius: var(--pl-rayon-m); overflow: hidden; background: var(--pl-surface); }
    button { font: var(--mat-sys-label-large); padding: 6px 14px; border: 0; background: none; color: var(--pl-encre); cursor: pointer; }
    .zoom button + button { border-left: 1px solid var(--pl-bordure); }
    button[aria-pressed='true'] { background: var(--pl-accent-clair); color: var(--pl-accent-fonce); font-weight: 600; }
    .aujourdhui-bouton { border: 1px solid var(--pl-bordure); border-radius: var(--pl-rayon-m); background: var(--pl-surface); color: var(--pl-accent-fonce); }
    .aujourdhui-bouton:disabled { color: var(--pl-encre-2); cursor: default; opacity: 0.6; }
    .avertissement {
      display: flex; align-items: center; gap: var(--pl-espace-2); margin: 0 0 var(--pl-espace-3); padding: 8px 12px;
      border-radius: var(--pl-rayon-m); background: var(--pl-sous-utilisation-fond); color: var(--pl-sous-utilisation);
    }

    .defilement { overflow: auto; max-height: calc(100vh - 17rem); min-height: 240px; border: 1px solid var(--pl-bordure); border-radius: var(--pl-rayon-m); background: var(--pl-surface); }
    .corps { display: flex; width: max-content; min-width: 100%; }
    .gauche { position: sticky; left: 0; z-index: 3; flex: none; background: var(--pl-surface); border-right: 1px solid var(--pl-bordure); }
    .frise { position: relative; flex: none; }
    .entete-gauche, .ligne-tache {
      display: grid; grid-template-columns: minmax(0, 1fr) 76px 80px 48px; align-items: center;
      column-gap: var(--pl-espace-2); padding: 0 var(--pl-espace-3);
    }
    .entete-gauche {
      position: sticky; top: 0; z-index: 4; height: 44px; box-sizing: border-box; background: var(--pl-papier);
      border-bottom: 1px solid var(--pl-bordure); font: var(--mat-sys-label-large); color: var(--pl-encre-2);
    }
    .droite, .marge { text-align: right; }

    .ligne { box-sizing: border-box; border-bottom: 1px solid var(--pl-bordure); }
    .ligne-jalons, .ligne-phase { display: flex; align-items: center; gap: var(--pl-espace-2); padding: 0 var(--pl-espace-3); background: var(--pl-papier); font-weight: 600; }
    .pastille { width: 10px; height: 10px; }
    .nom { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .ligne-phase .nom, .ligne-jalons .nom { flex: 1; }
    .ligne-tache .nom { font-weight: 500; }
    .dates-phase { font: var(--mat-sys-body-small); font-weight: 400; color: var(--pl-encre-2); }
    .identite { display: flex; flex-direction: column; min-width: 0; }
    .personne, .dates { font: var(--mat-sys-body-small); color: var(--pl-encre-2); }
    .personne { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .dates { display: flex; flex-direction: column; }
    .marge { font-weight: 500; }
    .marge[data-alerte='true'] { color: var(--pl-surcharge); font-weight: 600; }

    .frise-corps { position: relative; isolation: isolate; }
    .fond-weekend { position: absolute; top: 0; bottom: 0; background: var(--pl-weekend); }
    .rangee { position: relative; box-sizing: border-box; border-bottom: 1px solid var(--pl-bordure); }
    .barre-phase { position: absolute; top: 50%; height: 8px; margin-top: -4px; border-radius: 2px; z-index: 2; }
    .barre {
      --couleur: var(--pl-accent);
      position: absolute; top: 50%; height: 20px; margin-top: -10px; z-index: 2; box-sizing: border-box; overflow: hidden; touch-action: none;
      border: 1.5px solid var(--couleur); border-radius: var(--pl-rayon-s); background: color-mix(in srgb, var(--couleur) 28%, var(--pl-surface));
    }
    .avancee { position: absolute; inset: 0 auto 0 0; background: var(--couleur); pointer-events: none; }
    .modifiable { cursor: grab; }
    .glisse { cursor: grabbing; box-shadow: 0 0 0 2px var(--pl-accent-clair); }
    .poignee { position: absolute; inset: 0 0 0 auto; width: 6px; max-width: 50%; cursor: ew-resize; }
    .poignee::after { content: ''; position: absolute; inset: 4px 2px 4px auto; width: 2px; border-radius: 1px; background: var(--pl-encre); opacity: 0.55; }
    .barre[data-critique='true'] { outline: 2px solid var(--pl-encre); outline-offset: 1px; }
    .chemin-actif .barre[data-critique='false'], .chemin-actif .barre-phase { opacity: 0.35; }
    .aujourdhui { position: absolute; top: 0; bottom: 0; z-index: 1; width: 2px; margin-left: -1px; background: var(--pl-accent); pointer-events: none; }
  `,
})
export class ProjetGantt {
  private readonly route = inject(ActivatedRoute);
  private readonly dialog = inject(MatDialog);
  private readonly tacheService = inject(TacheService);
  private readonly notifications = inject(NotificationService);
  private readonly cascade = inject(CascadeService);
  private readonly droits = injecterDroits();
  private readonly defilement = viewChild<ElementRef<HTMLElement>>('defilement');

  protected readonly zooms = GANTT_ZOOMS;
  protected readonly largeurGauche = LARGEUR_GAUCHE_PX;
  protected readonly formatFr = formatFr;
  protected readonly zoom = signal(1);
  protected readonly cheminCritique = signal(false);
  protected readonly glisse = signal<Glisse | null>(null);
  private readonly aujourdhui: IsoDate = versIso(new Date());
  private clicSupprime = false;
  private nettoyerGlisser: (() => void) | null = null;

  private readonly projetId = toSignal(
    (this.route.parent ?? this.route).paramMap.pipe(map((p) => p.get('id') ?? '')),
    { initialValue: '' },
  );
  private readonly projets = toSignal(inject(ProjetService).watchAll(), { initialValue: [] });

  private readonly brut = toSignal(
    combineLatest({
      taches: this.tacheService.watchAll(),
      phases: inject(PhaseService).watchAll(),
      jalons: inject(JalonService).watchAll(),
      personnes: inject(PersonneService).watchAll(),
      parametres: inject(ParametresService).watch(),
    }),
  );

  /** `undefined` pendant le chargement (ou projet absent). */
  protected readonly donnees = computed(() => {
    const brut = this.brut();
    const projet = this.projets().find((p) => p.id === this.projetId());
    if (!brut || !projet) return undefined;
    return {
      projet,
      taches: trierParDateDebut(brut.taches.filter((t) => t.projetId === projet.id)),
      phases: brut.phases.filter((p) => p.projetId === projet.id).sort((a, b) => a.dateDebut.localeCompare(b.dateDebut)),
      jalons: brut.jalons.filter((j) => j.projetId === projet.id).sort((a, b) => a.date.localeCompare(b.date)),
      personnes: new Map(brut.personnes.map((p) => [p.id, p.nom])),
      joursOuvres: brut.parametres.joursOuvres,
    };
  });

  protected readonly analyse = computed(() => {
    const d = this.donnees();
    return analyserChemin(d?.taches ?? [], d?.joursOuvres ?? []);
  });

  private readonly ech = computed(() => {
    const d = this.donnees();
    return d ? echelle(d.projet, d.phases, d.taches, d.jalons) : { debut: this.aujourdhui, fin: this.aujourdhui };
  });

  protected readonly largeurJour = computed(() => GANTT_LARGEUR_JOUR_PX[this.zoom()]);
  protected readonly largeurFrise = computed(() => positionBarre(this.ech().debut, this.ech().fin, this.ech().debut, this.largeurJour()).largeur);
  protected readonly entete = computed(() => enteteEchelle(this.ech().debut, this.ech().fin, this.zoom(), this.largeurJour()));

  /** F25-C2 : jalons, puis chaque phase suivie de ses tâches, puis « Sans phase » s'il y a des tâches orphelines. */
  protected readonly lignes = computed<LigneGantt[]>(() => {
    const d = this.donnees();
    if (!d) return [];
    const lignes: LigneGantt[] = [];
    let top = 0;
    const ajouter = (l: Omit<LigneGantt, 'top'>): void => {
      lignes.push({ ...l, top });
      top += l.hauteur;
    };
    if (d.jalons.length > 0) ajouter({ cle: 'jalons', genre: 'jalons', hauteur: HAUTEUR_JALONS_PX });
    const idsPhases = new Set(d.phases.map((p) => p.id));
    for (const phase of d.phases) {
      ajouter({ cle: `p-${phase.id}`, genre: 'phase', hauteur: HAUTEUR_PHASE_PX, phase, phaseId: phase.id });
      for (const tache of d.taches.filter((t) => t.phaseId === phase.id)) {
        ajouter({ cle: `t-${tache.id}`, genre: 'tache', hauteur: HAUTEUR_TACHE_PX, tache, couleur: phase.couleur });
      }
    }
    const orphelines = d.taches.filter((t) => t.phaseId === null || !idsPhases.has(t.phaseId));
    if (orphelines.length > 0) {
      ajouter({ cle: 'p-sans-phase', genre: 'phase', hauteur: HAUTEUR_PHASE_PX, phaseId: SANS_PHASE });
      for (const tache of orphelines) {
        ajouter({ cle: `t-${tache.id}`, genre: 'tache', hauteur: HAUTEUR_TACHE_PX, tache, couleur: d.projet.couleur });
      }
    }
    return lignes;
  });

  protected readonly hauteurTotale = computed(() => this.lignes().reduce((s, l) => s + l.hauteur, 0));

  /** Dates telles qu'affichées : décalées ou étirées pendant un glisser. */
  private datesAffichees(t: Tache): Dates {
    const g = this.glisse();
    return g?.actif && g.tacheId === t.id ? datesApresGlisser(t, g) : t;
  }

  protected readonly barres = computed(() => {
    const debut = this.ech().debut;
    const carte = new Map<Id, { gauche: number; largeur: number; y: number }>();
    for (const ligne of this.lignes()) {
      if (!ligne.tache) continue;
      const dates = this.datesAffichees(ligne.tache);
      carte.set(ligne.tache.id, {
        ...positionBarre(dates.dateDebut, dates.dateFin, debut, this.largeurJour()),
        y: ligne.top + ligne.hauteur / 2,
      });
    }
    return carte;
  });

  protected readonly dependances = computed(() => {
    const d = this.donnees();
    if (!d) return [];
    const effectives = d.taches.map((t) => ({ ...t, ...this.datesAffichees(t) }));
    const barres = this.barres();
    const actif = this.cheminCritique();
    const parTache = this.analyse().parTache;
    return effectives.flatMap((succ) => {
      const enConflit = new Set(conflitsDeDependance(succ, effectives).map((p) => p.id));
      return succ.predecesseurIds.flatMap((predId) => {
        const de = barres.get(predId);
        const vers = barres.get(succ.id);
        if (!de || !vers) return [];
        const trajet = trajetDependance({ droite: de.gauche + de.largeur, y: de.y }, { gauche: vers.gauche, y: vers.y }, HAUTEUR_TACHE_PX);
        return [{
          cle: `${predId}>${succ.id}`, de: predId, vers: succ.id, ...trajet,
          conflit: enConflit.has(predId),
          critique: actif && !!parTache[predId]?.critique && !!parTache[succ.id]?.critique,
        }];
      });
    });
  });

  protected readonly positionAujourdhui = computed(() => {
    const { debut, fin } = this.ech();
    if (this.aujourdhui < debut || this.aujourdhui > fin) return null;
    return positionBarre(this.aujourdhui, this.aujourdhui, debut, this.largeurJour());
  });

  /** F24-C3, C4 : droit de modifier les tâches de ce projet (sans authentification, rien n'est restreint). */
  protected readonly peutModifier = computed(() => {
    const droits = this.droits;
    if (!droits) return true;
    droits.role();
    droits.moi();
    return droits.modifierProjet(this.projets().find((p) => p.id === this.projetId()));
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => this.nettoyerGlisser?.());
  }

  protected gaucheJour(date: IsoDate): number {
    return positionBarre(date, date, this.ech().debut, this.largeurJour()).gauche;
  }

  protected positionPhase(phase: Phase): { gauche: number; largeur: number } {
    return positionBarre(phase.dateDebut, phase.dateFin, this.ech().debut, this.largeurJour());
  }

  protected nomPersonne(t: Tache): string {
    return (t.personneId && this.donnees()?.personnes.get(t.personneId)) || '';
  }

  protected progression(t: Tache): number {
    return PROGRESSION[t.statut];
  }

  protected estCritique(t: Tache): boolean {
    return this.cheminCritique() && !!this.analyse().parTache[t.id]?.critique;
  }

  protected margeNegative(t: Tache): boolean {
    return (this.analyse().parTache[t.id]?.marge ?? 0) < 0;
  }

  /** Marge en jours ouvrés, « — » pour une tâche ignorée par le calcul (cycle). */
  protected libelleMarge(t: Tache): string {
    const m = this.analyse().parTache[t.id]?.marge;
    if (m === undefined) return '—';
    return `${m < 0 ? MOINS : ''}${Math.abs(m)} j`;
  }

  protected descriptionBarre(t: Tache): string {
    const base = `${t.nom}, du ${formatFr(t.dateDebut)} au ${formatFr(t.dateFin)}`;
    return this.peutModifier() ? `${base}. Ouvrir pour modifier.` : base;
  }

  protected allerAAujourdhui(): void {
    const el = this.defilement()?.nativeElement;
    const position = this.positionAujourdhui();
    if (!el || !position) return;
    el.scrollLeft = Math.max(0, position.gauche - (el.clientWidth - LARGEUR_GAUCHE_PX) / 2);
  }

  protected cliquer(tache: Tache): void {
    if (this.clicSupprime) return;
    this.ouvrirFormulaire(tache);
  }

  protected ouvrirFormulaire(tache: Tache): void {
    if (!this.peutModifier() || this.projetId() === '') return;
    this.dialog.open<TacheFormulaire, DonneesTacheFormulaire>(TacheFormulaire, {
      data: { tache, projetId: this.projetId() },
      width: '640px',
      maxWidth: '95vw',
    });
  }

  /** F25-C8 : glisser une barre (dates décalées) ou son bord droit (date de fin) ; sous 4 px, le geste reste un clic. */
  protected demarrerGlisser(evenement: PointerEvent, tache: Tache, mode: Glisse['mode']): void {
    if (evenement.button !== 0 || !this.peutModifier() || this.glisse()) return;
    const departX = evenement.clientX;
    const largeurJour = this.largeurJour();
    this.glisse.set({ tacheId: tache.id, mode, actif: false, jours: 0 });

    const deplacer = (ev: PointerEvent): void => {
      const g = this.glisse();
      if (!g) return;
      const dx = ev.clientX - departX;
      if (!g.actif && Math.abs(dx) < SEUIL_GLISSER_PX) return;
      this.glisse.set({ ...g, actif: true, jours: Math.round(dx / largeurJour) });
    };
    const nettoyer = (): void => {
      document.removeEventListener('pointermove', deplacer);
      document.removeEventListener('pointerup', terminer);
      document.removeEventListener('pointercancel', terminer);
      this.nettoyerGlisser = null;
    };
    const terminer = (ev: PointerEvent): void => {
      nettoyer();
      const g = this.glisse();
      this.glisse.set(null);
      if (!g?.actif) return;
      this.clicSupprime = true;
      setTimeout(() => (this.clicSupprime = false));
      if (ev.type === 'pointercancel') return;
      const dates = datesApresGlisser(tache, g);
      if (dates.dateDebut === tache.dateDebut && dates.dateFin === tache.dateFin) return;
      this.appliquerModificationTache(tache, { ...tache, ...dates });
    };
    document.addEventListener('pointermove', deplacer);
    document.addEventListener('pointerup', terminer);
    document.addEventListener('pointercancel', terminer);
    this.nettoyerGlisser = nettoyer;
  }

  /**
   * Point d'entrée unique de la mise à jour d'une tâche par le Gantt.
   * F27 : passe par CascadeService, qui enregistre la tâche et propose de décaler les successeurs en conflit
   * (et notifie lui-même « N tâche(s) décalée(s). » avec « Annuler »). Sans cascade, on notifie le déplacement.
   */
  protected appliquerModificationTache(avant: Tache, apres: Tache): void {
    this.cascade.appliquer(avant, apres).then(
      (decalees) => {
        if (decalees === 0) this.notifications.succes('Tâche déplacée.');
      },
      () => this.notifications.erreur(),
    );
  }
}
