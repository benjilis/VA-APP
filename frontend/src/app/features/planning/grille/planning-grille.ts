import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, computed, inject, input, output, signal, viewChild } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule, MatMenuTrigger } from '@angular/material/menu';
import { capacitePeriode, ContexteCapacite } from '../../../core/capacity';
import { Id, IsoDate } from '../../../core/domain/commun.model';
import { texteSurCouleur } from '../../../core/domain/constantes';
import { Affectation, Conge } from '../../../core/domain/planning.model';
import { ajouterJours, parseIso, versIso } from '../../../core/utils/dates';
import { CelluleCible, DonneesPlanning } from '../planning.model';
import { GrilleBloc } from './grille-bloc';
import { GrilleIdentite } from './grille-identite';
import { Bloc, BlocConge, CibleMenu, Colonne, Ligne } from './grille.types';
import { formaterHeures, placerAffectations, segmentVisible } from './grille.logique';


const SEUIL_GLISSER_PX = 4;

interface EtatGlisser {
  affectationId: Id;
  mode: 'deplacer' | 'redimensionner';
  actif: boolean;
  decalage: { x: number; y: number };
  /** Décalage en colonnes (jours), arrondi à la largeur d'une colonne. */
  colonnes: number;
  debutIndex: number;
  finIndex: number;
  piste: number;
  ligneSource: Id;
  ligneCible: Id;
  /** Index de colonne de la fin pendant un redimensionnement. */
  fantome: number | null;
}

const COULEUR_PROJET_INCONNU = '#4A5C60';
const formatSemaine = new Intl.DateTimeFormat('fr-FR', { weekday: 'short' });
const formatMois = new Intl.DateTimeFormat('fr-FR', { month: 'short' });

function numeroJourSemaine(date: IsoDate): number {
  return parseIso(date).getDay() || 7;
}

function initialesDe(nom: string): string {
  return nom
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((mot) => mot[0].toUpperCase())
    .join('');
}

/** Grille de planning : une ligne par personne, une colonne par jour, blocs d'affectation empilés par piste (F07, F10). */
@Component({
  selector: 'app-planning-grille',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule, MatMenuModule, GrilleBloc, GrilleIdentite],
  template: `
    <div class="defilement">
      <div class="table" [class.compact]="compact()" [style.--nb-jours]="jours().length">
        <div class="ligne entetes">
          <div class="coin">Personnes<span class="nombre">{{ lignes().length }}</span></div>
          <div class="jours-entete">
            @for (c of colonnes(); track c.date) {
              <div
                class="entete-jour"
                data-testid="entete-jour"
                [attr.data-date]="c.date"
                [attr.title]="c.titre"
                [class.non-ouvre]="c.nonOuvre"
                [class.aujourdhui]="c.aujourdhui"
                [class.ferie]="c.titre !== null"
                [attr.aria-current]="c.aujourdhui ? 'date' : null"
              >
                <span class="semaine">{{ c.jourSemaine }}</span>
                <span class="numero">{{ c.numero }}<span class="mois">{{ c.mois }}</span></span>
              </div>
            }
          </div>
        </div>

        @for (l of lignes(); track l.id) {
          <div class="ligne" data-testid="ligne-personne" [attr.data-personne-id]="l.id" [attr.data-statut]="l.statut" [class.cible]="glisse()?.actif && glisse()?.mode === 'deplacer' && glisse()?.ligneCible === l.id">
            <app-grille-identite [ligne]="l" />

            <div class="jours" [style.--pistes]="l.nbPistes">
              @for (c of l.cellules; track c.date) {
                <div
                  class="cellule"
                  role="presentation"
                  data-testid="cellule"
                  [attr.data-personne-id]="l.id"
                  [attr.data-date]="c.date"
                  [class.non-ouvre]="c.nonOuvre"
                  [class.aujourdhui]="c.aujourdhui"
                  [class.ferie]="c.ferie"
                  [class.surallocation]="c.surallocation"
                  [class.cible-jour]="cibleJour()?.personneId === l.id && cibleJour()?.date === c.date"
                  [style.grid-column]="c.colonne"
                  (click)="celluleClic.emit({ personneId: l.id, date: c.date })"
                  (contextmenu)="ouvrirMenu($event, { type: 'cellule', cellule: { personneId: l.id, date: c.date } })"
                >
                  @if (c.surallocation) {
                    <mat-icon class="alerte" fontSet="material-symbols-outlined" aria-label="Surallocation">warning</mat-icon>
                  }
                </div>
              }
              @for (g of l.conges; track g.id) {
                <div
                  class="conge"
                  [attr.data-testid]="g.attente ? 'bloc-conge-attente' : 'bloc-conge'"
                  [class.attente]="g.attente"
                  [style.grid-column]="g.debutIndex + 1 + ' / ' + (g.finIndex + 2)"
                >
                  <span class="conge-texte">{{ g.texte }}</span>
                </div>
              }
              @if (glisse(); as g) {
                @if (g.actif && g.mode === 'redimensionner' && g.ligneSource === l.id && g.fantome) {
                  <div class="redim-fantome" [style.grid-column]="g.debutIndex + 1 + ' / ' + (g.fantome + 2)" [style.grid-row]="g.piste + 2"></div>
                }
              }
              @for (b of l.blocs; track b.affectation.id) {
                <app-grille-bloc
                  [bloc]="b"
                  [compact]="compact()"
                  [modifiable]="estModifiable()(b.affectation)"
                  [selectionne]="selection().includes(b.affectation.id)"
                  [decalage]="decalageDe(b.affectation.id)"
                  (demarrer)="demarrerGlisser($event)"
                  (activer)="activerBloc($event)"
                  [projetMisEnAvant]="projetMisEnAvant()"
                  (menu)="ouvrirMenu($event.evenement, { type: 'affectation', affectation: $event.affectation })"
                />
              }
            </div>
          </div>
        } @empty {
          <p class="vide" data-testid="aucune-personne">Aucune personne à planifier. Ajoutez des personnes dans l'onglet Personnes.</p>
        }
      </div>
    </div>

    <span class="ancre-menu" [style.left.px]="menuX()" [style.top.px]="menuY()" [matMenuTriggerFor]="menu"></span>
    <mat-menu #menu="matMenu">
      @let cible = cibleMenu();
      @if (cible?.type === 'affectation') {
        @if (affectationMenu()?.statut === 'provisoire') {
          <button mat-menu-item type="button" (click)="confirmer()">Confirmer</button>
        }
        <button mat-menu-item type="button" (click)="modifier()">Modifier l'affectation</button>
      } @else if (cible?.type === 'cellule') {
        <button mat-menu-item type="button" (click)="ajouterCongeMenu()">Ajouter un congé</button>
      }
    </mat-menu>
  `,
  styles: `
    :host {
      --largeur-identite: 296px;
      --hauteur-piste: 28px;
      display: block;
      height: 100%;
      min-height: 0;
      background: var(--pl-surface);
      border: 1px solid var(--pl-bordure);
      border-radius: var(--pl-rayon-m);
      overflow: hidden;
      font-size: 12px;
      line-height: 16px;
    }
    .defilement { height: 100%; overflow: auto; }
    .table {
      --largeur-colonne: 88px;
      min-width: calc(var(--largeur-identite) + var(--nb-jours) * var(--largeur-colonne));
    }
    .table.compact { --largeur-colonne: 46px; }

    .ligne {
      display: grid;
      grid-template-columns: var(--largeur-identite) minmax(0, 1fr);
      border-bottom: 1px solid var(--pl-bordure);
    }
    .ligne:last-child { border-bottom: 0; }

    /* En-tête collant */
    .entetes { position: sticky; top: 0; z-index: 4; background: var(--pl-surface); }
    .coin {
      position: sticky; left: 0; z-index: 5; display: flex; align-items: center; gap: 8px; padding: 0 12px;
      background: var(--pl-surface); border-right: 1px solid var(--pl-bordure);
      font-weight: 600; font-size: 12px; color: var(--pl-encre-2);
    }
    .nombre { padding: 0 6px; border-radius: 8px; background: var(--pl-papier); font-weight: 500; }
    .jours-entete { display: grid; grid-template-columns: repeat(var(--nb-jours), minmax(0, 1fr)); }
    .entete-jour {
      display: flex; flex-direction: column; align-items: center; justify-content: center; height: 44px;
      border-right: 1px solid var(--pl-bordure); color: var(--pl-encre-2);
    }
    .entete-jour:last-child { border-right: 0; }
    .numero { font-size: 14px; font-weight: 600; color: var(--pl-encre); font-variant-numeric: tabular-nums; }
    .mois { margin-left: 3px; font-size: 12px; font-weight: 400; color: var(--pl-encre-2); }
    .table.compact .mois { display: none; }
    .entete-jour.non-ouvre { background: var(--pl-weekend); }
    .entete-jour.ferie { background: var(--pl-ferie); box-shadow: inset 0 -3px 0 var(--pl-encre-2); }
    .entete-jour.aujourdhui { background: var(--pl-accent); color: #fff; }
    .entete-jour.aujourdhui .numero, .entete-jour.aujourdhui .mois { color: #fff; }

    /* Jours : cellules en fond, congés puis blocs par-dessus, tous dans la même grille */
    .jours {
      position: relative; display: grid; grid-template-columns: repeat(var(--nb-jours), minmax(0, 1fr));
      grid-template-rows: 4px repeat(var(--pistes), var(--hauteur-piste)) minmax(16px, 1fr);
    }
    .cellule { position: relative; grid-row: 1 / -1; border-right: 1px solid var(--pl-bordure); cursor: pointer; }
    .cellule:last-of-type { border-right: 0; }
    .cellule:hover { background: var(--pl-papier); }
    .cellule.non-ouvre { background: var(--pl-weekend); }
    .cellule.ferie { background: var(--pl-ferie); }
    .cellule.aujourdhui { background: color-mix(in srgb, var(--pl-accent) 9%, var(--pl-surface)); box-shadow: inset 1px 0 0 var(--pl-accent), inset -1px 0 0 var(--pl-accent); }
    .ligne.cible { background: var(--pl-accent-clair); }
    .cellule.cible-jour { box-shadow: inset 0 -3px 0 var(--pl-accent); background: color-mix(in srgb, var(--pl-accent) 14%, transparent); }
    .redim-fantome {
      z-index: 3; margin: 1px 2px; border: 2px dashed var(--pl-accent); border-radius: var(--pl-rayon-s);
      background: color-mix(in srgb, var(--pl-accent) 18%, transparent); pointer-events: none;
    }
    .cellule.surallocation { box-shadow: inset 0 0 0 2px var(--pl-surcharge); }
    .alerte { position: absolute; right: 2px; bottom: 1px; width: 14px; height: 14px; font-size: 14px; color: var(--pl-surcharge); }

    .conge {
      grid-row: 1 / -1; z-index: 1; pointer-events: none; display: flex; align-items: flex-end; padding: 0 4px 2px;
      background: repeating-linear-gradient(135deg, #d7dedd 0 5px, #e8eeed 5px 10px);
      border-inline: 1px solid var(--pl-bordure); color: var(--pl-encre-2); font-weight: 500;
    }
    .conge.attente {
      background: repeating-linear-gradient(135deg, #fff 0 5px, #eef2f1 5px 10px);
      border: 1px dashed var(--pl-encre-2);
    }
    .conge-texte { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

    .vide { margin: 0; padding: 32px 24px; color: var(--pl-encre-2); font-size: 14px; }
    .ancre-menu { position: fixed; width: 1px; height: 1px; pointer-events: none; }
  `,
})
export class PlanningGrille {
  readonly donnees = input.required<DonneesPlanning>();
  readonly jours = input.required<IsoDate[]>();
  readonly afficherProvisoires = input<boolean>(true);
  readonly selection = input<Id[]>([]);
  /** Vue Plan de projet (F15-C4) : les blocs des autres projets sont grisés. */
  readonly projetMisEnAvant = input<Id | null>(null);
  /** F24 : droit de modifier une affectation (par défaut, tout est modifiable). */
  readonly estModifiable = input<(a: Affectation) => boolean>(() => true);
  /** F24 : droit de saisir un congé pour une personne (par défaut, pour tout le monde). */
  readonly peutSaisirPour = input<(personneId: Id) => boolean>(() => true);

  readonly celluleClic = output<CelluleCible>();
  readonly affectationClic = output<{ affectation: Affectation; ctrl: boolean }>();
  readonly confirmerProvisoire = output<Affectation>();
  readonly ajouterConge = output<CelluleCible>();
  readonly deplacement = output<{ affectation: Affectation; jours: number; personneId: Id | null }>();
  readonly redimensionnement = output<{ affectation: Affectation; nouvelleFin: IsoDate }>();

  private readonly hote = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly glisse = signal<EtatGlisser | null>(null);
  private clicSupprime = false;

  /** Cellule d'arrivée d'un déplacement en cours : soulignée. */
  protected readonly cibleJour = computed(() => {
    const g = this.glisse();
    if (!g?.actif || g.mode !== 'deplacer') return null;
    const date = this.jours()[g.debutIndex + g.colonnes];
    return date ? { personneId: g.ligneCible, date } : null;
  });

  protected readonly menuX = signal(0);
  protected readonly menuY = signal(0);
  protected readonly cibleMenu = signal<CibleMenu | null>(null);
  private readonly declencheur = viewChild.required(MatMenuTrigger);

  protected readonly affectationMenu = computed(() => {
    const cible = this.cibleMenu();
    return cible?.type === 'affectation' ? cible.affectation : null;
  });

  /** Plus de 10 colonnes (vue Mois) : colonnes étroites, libellés abrégés. */
  protected readonly compact = computed(() => this.jours().length > 10);

  protected readonly colonnes = computed<Colonne[]>(() => {
    const { parametres, joursFeries } = this.donnees();
    const aujourdhui = versIso(new Date());
    const compact = this.compact();
    const libellesFeries = new Map<IsoDate, string[]>();
    for (const f of joursFeries) {
      const liste = libellesFeries.get(f.date) ?? [];
      if (!liste.includes(f.libelle)) liste.push(f.libelle);
      libellesFeries.set(f.date, liste);
    }
    return this.jours().map((date) => {
      const d = parseIso(date);
      const semaine = formatSemaine.format(d).replace('.', '');
      return {
        date,
        jourSemaine: compact ? semaine.slice(0, 2) : semaine,
        numero: String(d.getDate()),
        mois: formatMois.format(d),
        nonOuvre: !parametres.joursOuvres.includes(numeroJourSemaine(date)),
        aujourdhui: date === aujourdhui,
        titre: libellesFeries.get(date)?.join(', ') ?? null,
      };
    });
  });

  protected readonly lignes = computed<Ligne[]>(() => {
    const d = this.donnees();
    const jours = this.jours();
    if (jours.length === 0) return [];
    const colonnes = this.colonnes();
    const afficherProvisoires = this.afficherProvisoires();
    const projets = new Map(d.projets.map((p) => [p.id, p]));
    const profils = new Map(d.profils.map((p) => [p.id, p.nom]));
    const competences = new Map(d.competences.map((c) => [c.id, c.nom]));
    const taches = new Map((d.taches ?? []).map((t) => [t.id, t.nom]));

    const affectationsDe = new Map<Id, Affectation[]>();
    for (const a of d.affectations) {
      const liste = affectationsDe.get(a.personneId);
      if (liste) liste.push(a);
      else affectationsDe.set(a.personneId, [a]);
    }
    const congesDe = new Map<Id, Conge[]>();
    for (const c of d.conges) {
      if (c.statut === 'refuse') continue;
      const liste = congesDe.get(c.personneId);
      if (liste) liste.push(c);
      else congesDe.set(c.personneId, [c]);
    }
    const feriesParLieu = new Map<Id, Set<IsoDate>>();
    for (const f of d.joursFeries) {
      const ensemble = feriesParLieu.get(f.lieuId) ?? new Set<IsoDate>();
      ensemble.add(f.date);
      feriesParLieu.set(f.lieuId, ensemble);
    }
    const debut = jours[0];
    const fin = jours[jours.length - 1];

    return d.personnes.map((personne) => {
      const affectations = affectationsDe.get(personne.id) ?? [];
      const conges = congesDe.get(personne.id) ?? [];
      const ctx: ContexteCapacite = { parametres: d.parametres, joursFeries: d.joursFeries, conges, affectations };
      const cap = capacitePeriode(personne, debut, fin, ctx);
      const feries = personne.lieuId ? feriesParLieu.get(personne.lieuId) : undefined;

      const pistes = placerAffectations(
        affectations.filter((a) => afficherProvisoires || a.statut !== 'provisoire'),
        jours,
      );
      const blocs: Bloc[] = [];
      pistes.forEach((piste, index) => {
        for (const a of piste) {
          const segment = segmentVisible(a, jours)!;
          const projet = projets.get(a.projetId);
          const couleur = projet?.couleur ?? COULEUR_PROJET_INCONNU;
          const libelle = a.libelle ?? (a.tacheId ? (taches.get(a.tacheId) ?? null) : null);
          const heures = `${formaterHeures(a.heuresParJour)} h/j`;
          const nomProjet = projet?.nom ?? 'Projet inconnu';
          blocs.push({
            affectation: a,
            piste: index,
            ...segment,
            provisoire: a.statut === 'provisoire',
            projet: nomProjet,
            libelle,
            heures,
            couleur,
            texte: texteSurCouleur(couleur),
            titre: [nomProjet, libelle, heures, a.statut === 'provisoire' ? 'provisoire' : null].filter(Boolean).join(' · '),
          });
        }
      });

      const blocsConge: BlocConge[] = [];
      for (const c of conges) {
        const segment = segmentVisible(c, jours);
        if (!segment) continue;
        const attente = c.statut === 'en_attente';
        const partiel = c.heuresParJour !== null ? ` ${formaterHeures(c.heuresParJour)} h/j` : '';
        blocsConge.push({
          id: c.id,
          debutIndex: segment.debutIndex,
          finIndex: segment.finIndex,
          attente,
          texte: attente ? 'Congé en attente' : `Congé${partiel}`,
        });
      }

      const taux = cap.tauxUtilisation;
      return {
        id: personne.id,
        nom: personne.nom,
        initiales: initialesDe(personne.nom),
        profil: profils.get(personne.profilId) ?? '',
        competences: personne.competenceIds.map((id) => competences.get(id)).filter((n): n is string => !!n),
        statut: cap.statut,
        total: `${formaterHeures(cap.planifieConfirme)} / ${formaterHeures(cap.capaciteBrute)} h`,
        taux: taux === null ? '—' : `${taux} %`,
        surcharge: taux !== null && taux > 100,
        sousUtilisation: cap.statut === 'sous_utilisation',
        provisoires: cap.planifieProvisoire > 0 ? `+ ${formaterHeures(cap.planifieProvisoire)} h provisoires` : null,
        nbPistes: Math.max(pistes.length, 1),
        cellules: colonnes.map((col, i) => ({
          date: col.date,
          colonne: i + 1,
          nonOuvre: col.nonOuvre,
          aujourdhui: col.aujourdhui,
          ferie: feries?.has(col.date) ?? false,
          surallocation: cap.jours[i]?.surallocation ?? false,
        })),
        blocs,
        conges: blocsConge,
      };
    });
  });

  protected decalageDe(id: Id): { x: number; y: number } | null {
    const g = this.glisse();
    return g?.actif && g.mode === 'deplacer' && g.affectationId === id ? g.decalage : null;
  }

  protected activerBloc(evenement: { affectation: Affectation; ctrl: boolean }): void {
    if (this.clicSupprime || !this.estModifiable()(evenement.affectation)) return;
    this.affectationClic.emit(evenement);
  }

  /** Glisser-déposer (F11-C1) et poignée de fin (F11-C4) : en dessous de 4 px, le geste reste un clic. */
  protected demarrerGlisser(e: { evenement: PointerEvent; affectation: Affectation; mode: 'deplacer' | 'redimensionner' }): void {
    if (e.evenement.button !== 0 || this.glisse()) return;
    const trouve = this.lignes()
      .flatMap((l) => l.blocs.map((b) => ({ b, ligne: l.id })))
      .find((x) => x.b.affectation.id === e.affectation.id);
    if (!trouve) return;
    const cellule = this.hote.nativeElement.querySelector<HTMLElement>('[data-testid="cellule"]');
    const largeur = cellule?.getBoundingClientRect().width || 1;
    const depart = { x: e.evenement.clientX, y: e.evenement.clientY };
    this.glisse.set({
      affectationId: e.affectation.id, mode: e.mode, actif: false, decalage: { x: 0, y: 0 }, colonnes: 0,
      debutIndex: trouve.b.debutIndex, finIndex: trouve.b.finIndex, piste: trouve.b.piste,
      ligneSource: trouve.ligne, ligneCible: trouve.ligne, fantome: null,
    });

    const deplacer = (ev: PointerEvent): void => {
      const g = this.glisse();
      if (!g) return;
      const dx = ev.clientX - depart.x;
      const dy = ev.clientY - depart.y;
      if (!g.actif && Math.hypot(dx, dy) < SEUIL_GLISSER_PX) return;
      const colonnes = Math.round(dx / largeur);
      const ligneCible = g.mode === 'deplacer' ? (this.ligneSous(ev) ?? g.ligneSource) : g.ligneSource;
      const fin = Math.min(this.jours().length - 1, Math.max(g.debutIndex, g.finIndex + colonnes));
      this.glisse.set({ ...g, actif: true, decalage: { x: dx, y: dy }, colonnes, ligneCible, fantome: g.mode === 'redimensionner' ? fin : null });
    };
    const nettoyer = (): void => {
      document.removeEventListener('pointermove', deplacer);
      document.removeEventListener('pointerup', terminer);
      document.removeEventListener('pointercancel', terminer);
    };
    const terminer = (ev: PointerEvent): void => {
      nettoyer();
      const g = this.glisse();
      this.glisse.set(null);
      if (!g?.actif) return;
      this.clicSupprime = true;
      setTimeout(() => (this.clicSupprime = false));
      if (ev.type === 'pointercancel') return;
      if (g.mode === 'redimensionner') {
        if (g.colonnes !== 0) this.redimensionnement.emit({ affectation: e.affectation, nouvelleFin: ajouterJours(e.affectation.dateFin, g.colonnes) });
        return;
      }
      const autrePersonne = g.ligneCible !== g.ligneSource ? g.ligneCible : null;
      if (g.colonnes !== 0 || autrePersonne) this.deplacement.emit({ affectation: e.affectation, jours: g.colonnes, personneId: autrePersonne });
    };
    document.addEventListener('pointermove', deplacer);
    document.addEventListener('pointerup', terminer);
    document.addEventListener('pointercancel', terminer);
    this.destroyRef.onDestroy(nettoyer);
  }

  /** Personne de la ligne sous le pointeur ; `null` hors de la grille. */
  private ligneSous(ev: PointerEvent): Id | null {
    const el = document.elementFromPoint(ev.clientX, ev.clientY);
    return el?.closest<HTMLElement>('[data-testid="ligne-personne"]')?.dataset['personneId'] ?? null;
  }

  protected ouvrirMenu(evenement: MouseEvent, cible: CibleMenu): void {
    evenement.preventDefault();
    const autorise = cible.type === 'affectation' ? this.estModifiable()(cible.affectation) : this.peutSaisirPour()(cible.cellule.personneId);
    if (!autorise) return;
    this.menuX.set(evenement.clientX);
    this.menuY.set(evenement.clientY);
    this.cibleMenu.set(cible);
    this.declencheur().openMenu();
  }

  protected confirmer(): void {
    const a = this.affectationMenu();
    if (a) this.confirmerProvisoire.emit(a);
  }

  protected modifier(): void {
    const a = this.affectationMenu();
    if (a) this.affectationClic.emit({ affectation: a, ctrl: false });
  }

  protected ajouterCongeMenu(): void {
    const cible = this.cibleMenu();
    if (cible?.type === 'cellule') this.ajouterConge.emit(cible.cellule);
  }
}
