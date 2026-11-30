import { Injectable, signal } from '@angular/core';
import { Observable, throwError } from 'rxjs';
import { DonneesDemoService } from '../services/donnees-demo.service';

@Injectable()
export class DonneesDemoHttpService extends DonneesDemoService {
  readonly persistanceDisponible = signal(true);

  reinitialiser(): Observable<void> {
    return throwError(() => new Error('La réinitialisation des données n\'est pas disponible sur le serveur.'));
  }
}
