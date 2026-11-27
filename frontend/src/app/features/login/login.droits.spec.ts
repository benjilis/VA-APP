import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AuthService, MockEntraIdAuthService } from '../../core/auth/auth.service';
import { MOCK_USERS } from '../../core/auth/mock-users';
import { MOCK_LATENCE_MS } from '../../core/mock/mock-tokens';
import { provideMockServices } from '../../core/mock/provide-mock-services';
import { PersonneService } from '../../core/services/personne.service';
import { Login } from './login';

/*
 * API imposée (F24-C8) : chaque compte de l'écran de connexion est un élément [data-testid="compte"]
 * (le bouton ou son <li>) contenant le nom, l'e-mail et, dans [data-testid="role-compte"], le libellé du rôle principal.
 */
const texte = (el: Element | null | undefined): string => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();

describe('Login : comptes et rôles (F24-C8)', () => {
  beforeEach(() => {
    sessionStorage.clear();
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [Login],
      providers: [
        provideRouter([]),
        provideMockServices(),
        { provide: MOCK_LATENCE_MS, useValue: 0 },
        { provide: AuthService, useClass: MockEntraIdAuthService },
      ],
    });
  });
  afterEach(() => {
    sessionStorage.clear();
    localStorage.clear();
  });

  async function comptes(): Promise<HTMLElement[]> {
    const fixture = TestBed.createComponent(Login);
    await fixture.whenStable();
    return Array.from((fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('[data-testid="compte"]'));
  }

  it("F24-C8 l'écran liste exactement 3 comptes", async () => {
    expect(await comptes()).toHaveLength(3);
  });

  it('F24-C8 chaque compte affiche son rôle : Administrateur, Membre, Chef de projet', async () => {
    const cs = await comptes();
    const role = (nom: string): string => texte(cs.find((c) => texte(c).includes(nom))?.querySelector('[data-testid="role-compte"]'));
    expect(role('Alice Admin')).toBe('Administrateur');
    expect(role('Bob Membre')).toBe('Membre');
    expect(role('Camille Lefèvre')).toBe('Chef de projet');
  });

  it('F24-C8 un seul rôle est affiché par compte (pas de doublon pour Alice Admin + ProjectManager)', async () => {
    for (const c of await comptes()) expect(c.querySelectorAll('[data-testid="role-compte"]')).toHaveLength(1);
  });

  it('F24-C8 chaque compte simulé correspond à une personne du jeu de démo (même nom, même e-mail)', async () => {
    const personnes = await firstValueFrom(TestBed.inject(PersonneService).list());
    const cs = await comptes();
    for (const u of MOCK_USERS) {
      const p = personnes.find((x) => x.email.toLowerCase() === u.email.toLowerCase());
      expect(p, `personne de ${u.email}`).toBeDefined();
      expect(p!.nom).toBe(u.name);
      expect(cs.some((c) => texte(c).includes(u.name) && texte(c).includes(u.email))).toBe(true);
    }
  });
});
