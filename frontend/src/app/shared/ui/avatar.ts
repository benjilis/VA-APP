import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/** Initiales (deux au plus) d'un nom complet, en majuscules. */
export function initiales(nom: string): string {
  return nom
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((mot) => mot[0].toUpperCase())
    .join('');
}

/** Pastille ronde avec les initiales d'une personne ; décorative, le nom étant toujours affiché à côté. */
@Component({
  selector: 'app-avatar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span class="avatar" aria-hidden="true" [style.--taille.px]="taille()">{{ lettres() }}</span>`,
  styles: `
    :host { display: inline-flex; flex-shrink: 0; }
    .avatar {
      display: grid; place-items: center; width: calc(var(--taille) * 1px); height: calc(var(--taille) * 1px);
      border-radius: 50%; background: var(--pl-accent-clair); color: var(--pl-accent-fonce);
      font-size: calc(var(--taille) * 0.38px); font-weight: 600; letter-spacing: 0.02em; line-height: 1;
    }
  `,
})
export class Avatar {
  readonly nom = input.required<string>();
  readonly taille = input(32);
  protected readonly lettres = computed(() => initiales(this.nom()));
}
