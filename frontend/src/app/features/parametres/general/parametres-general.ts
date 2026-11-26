import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AbstractControl, FormControl, FormGroup, ReactiveFormsModule, ValidationErrors } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { Parametres } from '../../../core/domain/parametres.model';
import { NotificationService } from '../../../core/notifications/notification.service';
import { ParametresService } from '../../../core/services/parametres.service';
import { heuresParJourDefautValides, joursOuvresValides, tauxUtilisationValide } from '../parametres.regles';

const JOURS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];

const MESSAGES: Record<string, string> = {
  requis: 'Ce champ est obligatoire.',
  taux: 'Saisissez une valeur entre 1 et 100.',
  heures: 'Saisissez une valeur entre 0,5 et 24.',
};

/** Onglet « Général » des paramètres : jours ouvrés, heures par jour et taux d'utilisation cible (F06-C1). */
@Component({
  selector: 'app-parametres-general',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, MatButtonModule, MatCheckboxModule, MatFormFieldModule, MatInputModule, MatProgressBarModule],
  template: `
    <h2 class="titre">Temps de travail</h2>
    @if (!charge()) {
      @if (echecChargement()) {
        <p class="aide">Impossible de charger les paramètres. Rechargez la page pour réessayer.</p>
      } @else {
        <mat-progress-bar mode="indeterminate" aria-label="Chargement des paramètres" />
      }
    } @else {
      <form class="formulaire" [formGroup]="form" (ngSubmit)="enregistrer()" novalidate>
        <fieldset class="jours">
          <legend>Jours ouvrés</legend>
          <div class="liste-jours" [formGroup]="form.controls.jours">
            @for (jour of jours; track jour; let i = $index) {
              <mat-checkbox [formControlName]="'j' + (i + 1)" [aria-label]="jour">{{ jour }}</mat-checkbox>
            }
          </div>
          @if (soumis() && form.controls.jours.invalid) {
            <p class="erreur" role="alert">Cochez au moins un jour ouvré.</p>
          }
        </fieldset>

        <div class="champs">
          <mat-form-field>
            <mat-label>Heures par jour par défaut</mat-label>
            <input matInput type="number" step="any" formControlName="heures" aria-label="Heures par jour par défaut" />
            <span matTextSuffix>h</span>
            @if (message(form.controls.heures); as m) { <mat-error>{{ m }}</mat-error> }
          </mat-form-field>
          <mat-form-field>
            <mat-label>Taux d'utilisation cible</mat-label>
            <input matInput type="number" step="any" formControlName="taux" aria-label="Taux d'utilisation cible" />
            <span matTextSuffix>%</span>
            @if (message(form.controls.taux); as m) { <mat-error>{{ m }}</mat-error> }
          </mat-form-field>
        </div>

        <div class="actions">
          <button matButton="filled" type="submit">Enregistrer</button>
        </div>
      </form>
    }
  `,
  styles: `
    .titre { margin: 0 0 var(--pl-espace-4); font: var(--mat-sys-title-large); }
    .aide { max-width: 60ch; color: var(--pl-encre-2); }
    .formulaire { max-width: 640px; }
    .jours { margin: 0 0 var(--pl-espace-4); padding: 0; border: 0; }
    .jours legend { padding: 0 0 var(--pl-espace-1); font: var(--mat-sys-label-large); color: var(--pl-encre-2); }
    .liste-jours { display: flex; flex-wrap: wrap; column-gap: var(--pl-espace-3); }
    .erreur { margin: var(--pl-espace-1) 0 0; color: var(--pl-surcharge); font: var(--mat-sys-body-small); }
    .champs { display: flex; gap: var(--pl-espace-4); }
    .champs mat-form-field { flex: 1; }
    .actions { display: flex; justify-content: flex-start; }
  `,
})
export class ParametresGeneral {
  private readonly service = inject(ParametresService);
  private readonly notifications = inject(NotificationService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly jours = JOURS;
  protected readonly charge = signal(false);
  protected readonly echecChargement = signal(false);
  protected readonly soumis = signal(false);
  private readonly enCours = signal(false);

  protected readonly form = new FormGroup({
    jours: new FormGroup(
      Object.fromEntries(JOURS.map((_, i) => [`j${i + 1}`, new FormControl(false, { nonNullable: true })])) as Record<
        string,
        FormControl<boolean>
      >,
      { validators: [(g) => this.validerJours(g)] },
    ),
    heures: new FormControl<number | null>(null, { validators: [(c) => this.validerHeures(c)] }),
    taux: new FormControl<number | null>(null, { validators: [(c) => this.validerTaux(c)] }),
  });

  constructor() {
    this.service
      .get()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (p) => {
          this.remplir(p);
          this.charge.set(true);
        },
        error: () => {
          this.echecChargement.set(true);
          this.notifications.erreur();
        },
      });
  }

  protected message(champ: AbstractControl): string | null {
    const code = Object.keys(champ.errors ?? {})[0];
    return code ? MESSAGES[code] : null;
  }

  protected enregistrer(): void {
    this.soumis.set(true);
    this.form.markAllAsTouched();
    if (this.form.invalid || this.enCours()) return;
    const v = this.form.getRawValue();
    const parametres: Parametres = {
      joursOuvres: JOURS.map((_, i) => i + 1).filter((n) => v.jours[`j${n}`]),
      heuresParJourDefaut: v.heures ?? 0,
      tauxUtilisationCible: v.taux ?? 0,
    };
    this.enCours.set(true);
    this.service.update(parametres).subscribe({
      next: () => {
        this.enCours.set(false);
        this.notifications.succes('Paramètres enregistrés.');
      },
      error: () => {
        this.enCours.set(false);
        this.notifications.erreur();
      },
    });
  }

  private remplir(p: Parametres): void {
    this.form.setValue({
      jours: Object.fromEntries(JOURS.map((_, i) => [`j${i + 1}`, p.joursOuvres.includes(i + 1)])),
      heures: p.heuresParJourDefaut,
      taux: p.tauxUtilisationCible,
    });
  }

  private validerJours(g: AbstractControl): ValidationErrors | null {
    const coches = JOURS.map((_, i) => i + 1).filter((n) => g.get(`j${n}`)?.value === true);
    return joursOuvresValides(coches) ? null : { aucunJour: true };
  }

  private validerHeures(c: AbstractControl<number | null>): ValidationErrors | null {
    if (c.value === null) return { requis: true };
    return heuresParJourDefautValides(c.value) ? null : { heures: true };
  }

  private validerTaux(c: AbstractControl<number | null>): ValidationErrors | null {
    if (c.value === null) return { requis: true };
    return tauxUtilisationValide(c.value) ? null : { taux: true };
  }
}
