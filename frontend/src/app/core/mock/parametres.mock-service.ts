import { Injectable, inject } from '@angular/core';
import { Observable, distinctUntilChanged, map } from 'rxjs';
import { Parametres } from '../domain/parametres.model';
import { ParametresService } from '../services/parametres.service';
import { MockDb } from './mock-db';

@Injectable()
export class ParametresMockService extends ParametresService {
  private readonly db = inject(MockDb);

  get(): Observable<Parametres> {
    return this.db.appeler(() => this.db.etat().parametres);
  }

  watch(): Observable<Parametres> {
    return this.db.observer().pipe(
      map((etat) => etat.parametres),
      distinctUntilChanged(),
      map((p) => structuredClone(p)),
    );
  }

  update(p: Parametres): Observable<Parametres> {
    return this.db.appeler(() => {
      this.db.ecrire((etat) => ({ ...etat, parametres: p }));
      return p;
    });
  }
}
