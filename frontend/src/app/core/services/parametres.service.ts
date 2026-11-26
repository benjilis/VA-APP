import { Observable } from 'rxjs';
import { Parametres } from '../domain/parametres.model';

export abstract class ParametresService {
  abstract get(): Observable<Parametres>;
  abstract watch(): Observable<Parametres>;
  abstract update(p: Parametres): Observable<Parametres>;
}
