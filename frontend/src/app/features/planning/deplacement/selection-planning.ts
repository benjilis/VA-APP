import { Injectable, signal } from '@angular/core';
import { Id } from '../../../core/domain/commun.model';

/** Affectations sélectionnées dans la grille (clic, Ctrl+clic) (F11-C3). */
@Injectable({ providedIn: 'root' })
export class SelectionPlanning {
  private readonly _ids = signal<Id[]>([]);
  readonly ids = this._ids.asReadonly();

  basculer(id: Id, ctrl: boolean): void {
    if (!ctrl) {
      this._ids.set([id]);
      return;
    }
    this._ids.update((ids) => (ids.includes(id) ? ids.filter((i) => i !== id) : [...ids, id]));
  }

  vider(): void {
    this._ids.set([]);
  }
}
