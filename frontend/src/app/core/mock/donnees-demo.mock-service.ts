import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { DonneesDemoService } from '../services/donnees-demo.service';
import { MockDb } from './mock-db';

@Injectable()
export class DonneesDemoMockService extends DonneesDemoService {
  private readonly db = inject(MockDb);

  readonly persistanceDisponible = this.db.persistanceDisponible.asReadonly();

  reinitialiser(): Observable<void> {
    return this.db.appeler(() => this.db.reinitialiser()).pipe(map(() => undefined));
  }
}
