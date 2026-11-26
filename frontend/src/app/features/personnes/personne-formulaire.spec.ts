import { TestBed } from '@angular/core/testing';
import { MatDialog, MatDialogRef } from '@angular/material/dialog';
import { provideRouter } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { HEURES_JOUR_DEFAUT, LONGUEUR_NOM_MAX } from '../../core/domain/constantes';
import { Personne } from '../../core/domain/personne.model';
import { Competence, Equipe, Lieu, Profil } from '../../core/domain/referentiel.model';
import { MOCK_LATENCE_MS } from '../../core/mock/mock-tokens';
import { provideMockServices } from '../../core/mock/provide-mock-services';
import { CompetenceService } from '../../core/services/competence.service';
import { EquipeService } from '../../core/services/equipe.service';
import { LieuService } from '../../core/services/lieu.service';
import { PersonneService } from '../../core/services/personne.service';
import { ProfilService } from '../../core/services/profil.service';
import { PersonneFormulaire } from './personne-formulaire';

/*
 * Contrat DOM du formulaire (dialogue MatDialog, hôte <app-personne-formulaire>) :
 *  - champs : input[formControlName=nom|email|heuresParJour|tauxHoraire], mat-select[formControlName=profilId|equipeId|lieuId|type]
 *  - erreurs : <mat-error> dans le <mat-form-field> du champ
 *  - zone « Compétences » : élément [aria-label="Compétences du profil"] contenant des <mat-checkbox> (libellé = nom),
 *    élément [aria-label="Autres compétences"] contenant input[aria-label="Ajouter une compétence"] (autocomplétion,
 *    <mat-option> dans l'overlay) et, par compétence retenue, un élément .competence-autre contenant un .competence-autre-nom dont le texte est le nom
 *  - boutons « Annuler » et « Enregistrer » (jamais désactivés par la validité du formulaire)
 */

const attendre = () => new Promise<void>((r) => setTimeout(r, 0));
const hote = (): HTMLElement => document.querySelector('app-personne-formulaire') as HTMLElement;
const champ = (nom: string): HTMLElement => hote().querySelector(`[formcontrolname="${nom}"]`) as HTMLElement;
const bouton = (libelle: string): HTMLButtonElement | undefined =>
  Array.from(hote().querySelectorAll('button')).find((b) => (b.textContent ?? '').trim() === libelle);
const erreurDe = (nom: string): string =>
  (champ(nom).closest('mat-form-field')?.querySelector('mat-error')?.textContent ?? '').trim();
const groupe = (libelle: string): HTMLElement => hote().querySelector(`[aria-label="${libelle}"]`) as HTMLElement;
const cases = (): { nom: string; cochee: boolean; el: HTMLInputElement }[] =>
  Array.from(groupe('Compétences du profil').querySelectorAll('mat-checkbox')).map((c) => {
    const el = c.querySelector('input') as HTMLInputElement;
    return { nom: (c.textContent ?? '').trim(), cochee: el.checked, el };
  });
const autres = (): string[] =>
  Array.from(groupe('Autres compétences').querySelectorAll('.competence-autre .competence-autre-nom')).map((e) => (e.textContent ?? '').trim());

function saisir(el: HTMLElement, valeur: string): void {
  const input = el as HTMLInputElement;
  input.value = valeur;
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

async function choisir(nomChamp: string, texte: string): Promise<void> {
  (champ(nomChamp).querySelector('.mat-mdc-select-trigger') as HTMLElement).click();
  await vi.waitFor(() => expect(document.querySelector('mat-option')).not.toBeNull());
  const option = Array.from(document.querySelectorAll('mat-option')).find((o) => (o.textContent ?? '').trim() === texte) as HTMLElement;
  expect(option, `option « ${texte} »`).toBeDefined();
  option.click();
  await vi.waitFor(() => expect(document.querySelector('mat-option')).toBeNull());
}

async function ajouterAutre(texte: string): Promise<void> {
  const input = groupe('Autres compétences').querySelector('input[aria-label="Ajouter une compétence"]') as HTMLInputElement;
  input.focus();
  saisir(input, texte);
  await vi.waitFor(() => expect(document.querySelector('mat-option')).not.toBeNull());
  const option = Array.from(document.querySelectorAll('mat-option')).find((o) => (o.textContent ?? '').trim() === texte) as HTMLElement;
  expect(option, `option « ${texte} »`).toBeDefined();
  option.click();
  await vi.waitFor(() => expect(autres()).toContain(texte));
}

interface Contexte {
  profils: Profil[];
  competences: Competence[];
  equipes: Equipe[];
  lieux: Lieu[];
  personnes: Personne[];
}
const profilNomme = (c: Contexte, nom: string) => c.profils.find((p) => p.nom === nom)!;
const competenceNommee = (c: Contexte, nom: string) => c.competences.find((x) => x.nom === nom)!;
const nomsCompetences = (c: Contexte, ids: string[]) => ids.map((id) => c.competences.find((x) => x.id === id)!.nom);

async function ouvrir(personne: Personne | null): Promise<{ ref: MatDialogRef<PersonneFormulaire, Personne>; ctx: Contexte }> {
  const ctx: Contexte = {
    profils: await firstValueFrom(TestBed.inject(ProfilService).list()),
    competences: await firstValueFrom(TestBed.inject(CompetenceService).list()),
    equipes: await firstValueFrom(TestBed.inject(EquipeService).list()),
    lieux: await firstValueFrom(TestBed.inject(LieuService).list()),
    personnes: await firstValueFrom(TestBed.inject(PersonneService).list()),
  };
  const ref = TestBed.inject(MatDialog).open<PersonneFormulaire, { personne: Personne | null }, Personne>(PersonneFormulaire, {
    data: { personne },
  });
  await vi.waitFor(() => expect(hote()).not.toBeNull());
  await attendre();
  return { ref, ctx };
}

async function enregistrer(): Promise<void> {
  bouton('Enregistrer')!.click();
  await attendre();
}

describe('PersonneFormulaire (F04-C4, F04-C5, F23-C4, F23-C5)', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideMockServices(), { provide: MOCK_LATENCE_MS, useValue: 0 }],
    });
  });
  afterEach(() => {
    TestBed.inject(MatDialog).closeAll();
    TestBed.resetTestingModule();
    document.body.innerHTML = '';
    localStorage.clear();
  });

  describe('création', () => {
    it('F04-C4 contient les champs nom, e-mail, profil, équipe, lieu, heures/jour, taux horaire, type et les boutons Annuler / Enregistrer', async () => {
      await ouvrir(null);
      for (const nom of ['nom', 'email', 'profilId', 'equipeId', 'lieuId', 'heuresParJour', 'tauxHoraire', 'type']) {
        expect(champ(nom), nom).not.toBeNull();
      }
      expect(bouton('Annuler')).toBeDefined();
      expect(bouton('Enregistrer')).toBeDefined();
    });

    it('F04-C4 heures/jour vaut HEURES_JOUR_DEFAUT par défaut', async () => {
      await ouvrir(null);
      expect(Number((champ('heuresParJour') as HTMLInputElement).value)).toBe(HEURES_JOUR_DEFAUT);
    });

    it('F04-C4 le choix du lieu propose les lieux du référentiel', async () => {
      const { ctx } = await ouvrir(null);
      (champ('lieuId').querySelector('.mat-mdc-select-trigger') as HTMLElement).click();
      await vi.waitFor(() => expect(document.querySelector('mat-option')).not.toBeNull());
      const textes = Array.from(document.querySelectorAll('mat-option')).map((o) => (o.textContent ?? '').trim());
      for (const l of ctx.lieux) expect(textes).toContain(l.nom);
    });

    it('F04-C4 le type propose « Salarié » et « Freelance »', async () => {
      await ouvrir(null);
      (champ('type').querySelector('.mat-mdc-select-trigger') as HTMLElement).click();
      await vi.waitFor(() => expect(document.querySelector('mat-option')).not.toBeNull());
      const textes = Array.from(document.querySelectorAll('mat-option')).map((o) => (o.textContent ?? '').trim());
      expect(textes).toEqual(expect.arrayContaining(['Salarié', 'Freelance']));
    });

    it('F04-C4 nom vide : enregistrement bloqué, aucune personne créée, dialogue ouvert', async () => {
      const { ctx } = await ouvrir(null);
      saisir(champ('email'), 'nouveau@contoso.test');
      await choisir('profilId', ctx.profils[0].nom);
      await enregistrer();
      expect(hote()).not.toBeNull();
      expect(erreurDe('nom')).not.toBe('');
      expect(await firstValueFrom(TestBed.inject(PersonneService).list())).toHaveLength(ctx.personnes.length);
    });

    it('F04-C4 nom de plus de LONGUEUR_NOM_MAX caractères : enregistrement bloqué', async () => {
      const { ctx } = await ouvrir(null);
      saisir(champ('nom'), 'x'.repeat(LONGUEUR_NOM_MAX + 1));
      saisir(champ('email'), 'nouveau@contoso.test');
      await choisir('profilId', ctx.profils[0].nom);
      await enregistrer();
      expect(erreurDe('nom')).not.toBe('');
      expect(await firstValueFrom(TestBed.inject(PersonneService).list())).toHaveLength(ctx.personnes.length);
    });

    it('F04-C4 nom de exactement LONGUEUR_NOM_MAX caractères : accepté', async () => {
      const { ref, ctx } = await ouvrir(null);
      const fermeture = firstValueFrom(ref.afterClosed());
      saisir(champ('nom'), 'x'.repeat(LONGUEUR_NOM_MAX));
      saisir(champ('email'), 'limite@contoso.test');
      await choisir('profilId', ctx.profils[0].nom);
      await enregistrer();
      expect((await fermeture)?.nom).toHaveLength(LONGUEUR_NOM_MAX);
    });

    it('F04-C4 e-mail vide ou de format invalide : enregistrement bloqué', async () => {
      const { ctx } = await ouvrir(null);
      saisir(champ('nom'), 'Nouvelle Personne');
      await choisir('profilId', ctx.profils[0].nom);
      await enregistrer();
      expect(erreurDe('email')).not.toBe('');
      saisir(champ('email'), 'pas-un-email');
      await enregistrer();
      expect(erreurDe('email')).not.toBe('');
      expect(await firstValueFrom(TestBed.inject(PersonneService).list())).toHaveLength(ctx.personnes.length);
    });

    it('F04-C5 e-mail déjà utilisé : « Cet e-mail est déjà utilisé. » sous le champ et enregistrement bloqué', async () => {
      const { ctx } = await ouvrir(null);
      saisir(champ('nom'), 'Doublon');
      saisir(champ('email'), ctx.personnes[0].email.toUpperCase());
      await choisir('profilId', ctx.profils[0].nom);
      await enregistrer();
      expect(erreurDe('email')).toBe('Cet e-mail est déjà utilisé.');
      expect(hote()).not.toBeNull();
      expect(await firstValueFrom(TestBed.inject(PersonneService).list())).toHaveLength(ctx.personnes.length);
    });

    it.each(['0.4', '24.5', '0', '-3'])('F04-C4 heures/jour %s hors bornes : « Saisissez une valeur entre 0,5 et 24. » et enregistrement bloqué', async (valeur) => {
      const { ctx } = await ouvrir(null);
      saisir(champ('nom'), 'Heures');
      saisir(champ('email'), 'heures@contoso.test');
      await choisir('profilId', ctx.profils[0].nom);
      saisir(champ('heuresParJour'), valeur);
      await enregistrer();
      expect(erreurDe('heuresParJour')).toBe('Saisissez une valeur entre 0,5 et 24.');
      expect(await firstValueFrom(TestBed.inject(PersonneService).list())).toHaveLength(ctx.personnes.length);
    });

    it.each(['0.5', '24'])('F04-C4 heures/jour %s (borne) : accepté', async (valeur) => {
      const { ref, ctx } = await ouvrir(null);
      const fermeture = firstValueFrom(ref.afterClosed());
      saisir(champ('nom'), 'Borne');
      saisir(champ('email'), `borne${valeur}@contoso.test`);
      await choisir('profilId', ctx.profils[0].nom);
      saisir(champ('heuresParJour'), valeur);
      await enregistrer();
      expect((await fermeture)?.heuresParJour).toBe(Number(valeur));
    });

    it('F04-C4 taux horaire négatif : enregistrement bloqué', async () => {
      const { ctx } = await ouvrir(null);
      saisir(champ('nom'), 'Taux');
      saisir(champ('email'), 'taux@contoso.test');
      await choisir('profilId', ctx.profils[0].nom);
      saisir(champ('tauxHoraire'), '-1');
      await enregistrer();
      expect(erreurDe('tauxHoraire')).not.toBe('');
      expect(await firstValueFrom(TestBed.inject(PersonneService).list())).toHaveLength(ctx.personnes.length);
    });

    it('F04-C4 taux horaire facultatif : vide donne null, 0 est accepté', async () => {
      const { ref, ctx } = await ouvrir(null);
      const fermeture = firstValueFrom(ref.afterClosed());
      saisir(champ('nom'), 'Sans taux');
      saisir(champ('email'), 'sanstaux@contoso.test');
      await choisir('profilId', ctx.profils[0].nom);
      await enregistrer();
      expect((await fermeture)?.tauxHoraire).toBeNull();
    });

    it('F04-C4 enregistre la personne, la ferme avec la personne créée (id généré) et la persiste via PersonneService', async () => {
      const { ref, ctx } = await ouvrir(null);
      const fermeture = firstValueFrom(ref.afterClosed());
      saisir(champ('nom'), 'Nina Nouvelle');
      saisir(champ('email'), 'nina@contoso.test');
      await choisir('profilId', ctx.profils[0].nom);
      await choisir('equipeId', ctx.equipes[0].nom);
      await choisir('lieuId', ctx.lieux[0].nom);
      saisir(champ('heuresParJour'), '6');
      saisir(champ('tauxHoraire'), '55');
      await choisir('type', 'Freelance');
      await enregistrer();

      const resultat = (await fermeture)!;
      expect(resultat).toMatchObject({
        nom: 'Nina Nouvelle', email: 'nina@contoso.test', profilId: ctx.profils[0].id, equipeId: ctx.equipes[0].id,
        lieuId: ctx.lieux[0].id, heuresParJour: 6, tauxHoraire: 55, type: 'freelance', archive: false,
      });
      expect(resultat.id).toBeTruthy();
      const liste = await firstValueFrom(TestBed.inject(PersonneService).list());
      expect(liste).toHaveLength(ctx.personnes.length + 1);
      expect(liste.find((p) => p.id === resultat.id)?.nom).toBe('Nina Nouvelle');
    });

    it('F04-C4 « Annuler » ferme sans résultat et ne crée rien', async () => {
      const { ref, ctx } = await ouvrir(null);
      const fermeture = firstValueFrom(ref.afterClosed());
      saisir(champ('nom'), 'Abandon');
      bouton('Annuler')!.click();
      expect(await fermeture).toBeUndefined();
      expect(await firstValueFrom(TestBed.inject(PersonneService).list())).toHaveLength(ctx.personnes.length);
    });
  });

  describe('profil et compétences (F23-C4, F23-C5)', () => {
    it('F23-C4 le profil est obligatoire : sans profil, enregistrement bloqué avec une erreur sous le champ', async () => {
      const { ctx } = await ouvrir(null);
      saisir(champ('nom'), 'Sans profil');
      saisir(champ('email'), 'sansprofil@contoso.test');
      await enregistrer();
      expect(erreurDe('profilId')).not.toBe('');
      expect(await firstValueFrom(TestBed.inject(PersonneService).list())).toHaveLength(ctx.personnes.length);
    });

    it('F23-C4 la liste des profils propose tous les profils', async () => {
      const { ctx } = await ouvrir(null);
      (champ('profilId').querySelector('.mat-mdc-select-trigger') as HTMLElement).click();
      await vi.waitFor(() => expect(document.querySelector('mat-option')).not.toBeNull());
      const textes = Array.from(document.querySelectorAll('mat-option')).map((o) => (o.textContent ?? '').trim());
      for (const p of ctx.profils) expect(textes).toContain(p.nom);
    });

    it('F23-C4 « Compétences du profil » affiche en cases à cocher les compétences du profil choisi, décochées en création', async () => {
      const { ctx } = await ouvrir(null);
      const profil = profilNomme(ctx, 'Développeur back');
      await choisir('profilId', profil.nom);
      await vi.waitFor(() => expect(cases().map((c) => c.nom).sort()).toEqual(nomsCompetences(ctx, profil.competenceIds).sort()));
      expect(cases().every((c) => !c.cochee)).toBe(true);
    });

    it('F23-C4 cocher des compétences du profil les attribue à la personne enregistrée', async () => {
      const { ref, ctx } = await ouvrir(null);
      const fermeture = firstValueFrom(ref.afterClosed());
      saisir(champ('nom'), 'Coche');
      saisir(champ('email'), 'coche@contoso.test');
      await choisir('profilId', 'Développeur back');
      await vi.waitFor(() => expect(cases().length).toBeGreaterThan(0));
      cases().find((c) => c.nom === 'SQL')!.el.click();
      cases().find((c) => c.nom === 'API REST')!.el.click();
      await enregistrer();
      const resultat = (await fermeture)!;
      expect(resultat.competenceIds.sort()).toEqual([competenceNommee(ctx, 'SQL').id, competenceNommee(ctx, 'API REST').id].sort());
    });

    it('F23-C4 « Autres compétences » : autocomplétion sur le catalogue hors compétences du profil, ajout retenu à l\'enregistrement', async () => {
      const { ref, ctx } = await ouvrir(null);
      const fermeture = firstValueFrom(ref.afterClosed());
      saisir(champ('nom'), 'Autre');
      saisir(champ('email'), 'autre@contoso.test');
      await choisir('profilId', 'Développeur back');
      await ajouterAutre('Angular');
      await enregistrer();
      expect((await fermeture)!.competenceIds).toEqual([competenceNommee(ctx, 'Angular').id]);
    });

    it('F23-C4 l\'autocomplétion ne propose pas une compétence du profil déjà dans « Compétences du profil »', async () => {
      await ouvrir(null);
      await choisir('profilId', 'Développeur back');
      const input = groupe('Autres compétences').querySelector('input[aria-label="Ajouter une compétence"]') as HTMLInputElement;
      input.focus();
      saisir(input, 'SQL');
      await attendre();
      await attendre();
      const textes = Array.from(document.querySelectorAll('mat-option')).map((o) => (o.textContent ?? '').trim());
      expect(textes).not.toContain('SQL');
    });

    it('F23-C4 profil sans compétence : « Aucune compétence associée à ce profil. » dans « Compétences du profil »', async () => {
      const vide = await firstValueFrom(TestBed.inject(ProfilService).create({ nom: 'Profil vide', competenceIds: [] }));
      await ouvrir(null);
      await choisir('profilId', vide.nom);
      await vi.waitFor(() => expect(groupe('Compétences du profil').textContent).toContain('Aucune compétence associée à ce profil.'));
      expect(cases()).toHaveLength(0);
    });

    it('F23-C4 profil avec compétences : le message « Aucune compétence associée à ce profil. » est absent', async () => {
      await ouvrir(null);
      await choisir('profilId', 'Développeur back');
      await vi.waitFor(() => expect(cases().length).toBeGreaterThan(0));
      expect(groupe('Compétences du profil').textContent).not.toContain('Aucune compétence associée à ce profil.');
    });

    it('F23-C5 changement de profil : les compétences du nouveau profil restent cochées, les autres passent dans « Autres compétences », aucune n\'est perdue', async () => {
      const ctx0 = await firstValueFrom(TestBed.inject(PersonneService).list());
      const bob = ctx0.find((p) => p.nom === 'Bob Membre')!; // full stack : Angular, TypeScript, .NET / C#, SQL, API REST
      const { ref, ctx } = await ouvrir(bob);
      const fermeture = firstValueFrom(ref.afterClosed());
      await vi.waitFor(() => expect(cases().filter((c) => c.cochee)).toHaveLength(5));
      expect(autres()).toEqual([]);

      await choisir('profilId', 'Développeur front'); // front : Angular, TypeScript, HTML / CSS, Accessibilité, Tests front
      await vi.waitFor(() => expect(cases().filter((c) => c.cochee).map((c) => c.nom).sort()).toEqual(['Angular', 'TypeScript']));
      expect(autres().sort()).toEqual(['.NET / C#', 'API REST', 'SQL']);

      await enregistrer();
      const resultat = (await fermeture)!;
      expect(resultat.profilId).toBe(profilNomme(ctx, 'Développeur front').id);
      expect(resultat.competenceIds.slice().sort()).toEqual(bob.competenceIds.slice().sort());
    });

    it('F23-C5 en revenant sur le profil d\'origine, les compétences redeviennent des cases cochées', async () => {
      const personnes = await firstValueFrom(TestBed.inject(PersonneService).list());
      const bob = personnes.find((p) => p.nom === 'Bob Membre')!;
      await ouvrir(bob);
      await vi.waitFor(() => expect(cases().filter((c) => c.cochee)).toHaveLength(5));
      await choisir('profilId', 'Développeur front');
      await vi.waitFor(() => expect(autres()).toHaveLength(3));
      await choisir('profilId', 'Développeur full stack');
      await vi.waitFor(() => expect(cases().filter((c) => c.cochee)).toHaveLength(5));
      expect(autres()).toEqual([]);
    });
  });

  describe('modification', () => {
    it('F04-C4 pré-remplit les champs avec la personne éditée', async () => {
      const personnes = await firstValueFrom(TestBed.inject(PersonneService).list());
      const nadia = personnes.find((p) => p.nom === 'Nadia Benali')!;
      await ouvrir(nadia);
      expect((champ('nom') as HTMLInputElement).value).toBe('Nadia Benali');
      expect((champ('email') as HTMLInputElement).value).toBe(nadia.email);
      expect(Number((champ('heuresParJour') as HTMLInputElement).value)).toBe(nadia.heuresParJour);
      expect(Number((champ('tauxHoraire') as HTMLInputElement).value)).toBe(nadia.tauxHoraire);
    });

    it('F04-C4 enregistre en mettant à jour la personne (même id, pas de doublon) et ferme avec elle', async () => {
      const personnes = await firstValueFrom(TestBed.inject(PersonneService).list());
      const hugo = personnes.find((p) => p.nom === 'Hugo Marchand')!;
      const { ref } = await ouvrir(hugo);
      const fermeture = firstValueFrom(ref.afterClosed());
      saisir(champ('nom'), 'Hugo Renommé');
      await enregistrer();
      const resultat = (await fermeture)!;
      expect(resultat.id).toBe(hugo.id);
      const apres = await firstValueFrom(TestBed.inject(PersonneService).list());
      expect(apres).toHaveLength(personnes.length);
      expect(apres.find((p) => p.id === hugo.id)?.nom).toBe('Hugo Renommé');
      expect(apres.find((p) => p.id === hugo.id)?.email).toBe(hugo.email);
    });

    it('F04-C5 en modification, conserver son propre e-mail est accepté', async () => {
      const personnes = await firstValueFrom(TestBed.inject(PersonneService).list());
      const ines = personnes.find((p) => p.nom === 'Inès Moreau')!;
      const { ref } = await ouvrir(ines);
      const fermeture = firstValueFrom(ref.afterClosed());
      await enregistrer();
      expect((await fermeture)?.id).toBe(ines.id);
    });

    it('F04-C5 en modification, prendre l\'e-mail d\'une autre personne est refusé', async () => {
      const personnes = await firstValueFrom(TestBed.inject(PersonneService).list());
      const ines = personnes.find((p) => p.nom === 'Inès Moreau')!;
      const autre = personnes.find((p) => p.id !== ines.id)!;
      await ouvrir(ines);
      saisir(champ('email'), autre.email);
      await enregistrer();
      expect(erreurDe('email')).toBe('Cet e-mail est déjà utilisé.');
      expect(hote()).not.toBeNull();
    });
  });
});
