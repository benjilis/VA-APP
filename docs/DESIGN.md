# Design Planif

Référence visuelle pour toutes les vagues. Tokens dans `frontend/src/styles.scss` (variables CSS `--pl-*`), thème Angular Material 3 personnalisé, constantes de couleurs de projet dans `core/domain/constantes.ts`.

## 1. Brief et parti pris

Outil métier pour chefs de projet et équipes de développement, ouvert toute la journée. La grille de planning (personnes x jours, barres d'affectation colorées en heures par jour) est l'élément central : tout le reste est calme, dense et lisible pour lui laisser la couleur.

Parti pris : les **couleurs fortes appartiennent aux projets**. L'interface (rail, en-têtes, cartes, formulaires) reste dans des verts-gris froids et neutres, avec un seul accent sarcelle. Une personne qui parcourt la grille lit d'abord les projets, ensuite l'alerte de charge.

Écarts volontaires avec les habitudes : pas de fond crème ni d'accent terracotta, pas de mode sombre pour l'instant, pas de dégradés ni d'ombres décoratives, pas de petites majuscules espacées en étiquette. La séparation passe par des bordures fines et des aplats de fond.

## 2. Couleurs de base (6 valeurs nommées)

| Nom | Token | Valeur | Rôle |
|---|---|---|---|
| Pin | `--pl-pin` | `#12343B` | Barre latérale, écran de connexion |
| Papier | `--pl-papier` | `#F3F6F5` | Fond de l'application |
| Surface | `--pl-surface` | `#FFFFFF` | En-tête, cartes, tableaux, grille |
| Encre | `--pl-encre` | `#14232A` | Texte principal (14,8:1 sur Papier) |
| Sarcelle | `--pl-accent` | `#0B7A75` | Actions, liens, onglet actif (5,2:1 sur Surface) |
| Menthe | `--pl-menthe` | `#7CC6A4` | Repère actif et marque, uniquement sur fond Pin |

Dérivés : `--pl-encre-2` `#4A5C60` (texte secondaire, 6,5:1 sur Papier), `--pl-bordure` `#D5DEDC`, `--pl-accent-fonce` `#095A57`, `--pl-accent-clair` `#D3EEEA`, `--pl-pin-texte` `#B9D3D0` (8,4:1 sur Pin), `--pl-pin-survol`, `--pl-pin-actif`.

États de charge (F07, F08) : `--pl-surcharge` `#B42318` (6,6:1 sur Surface), `--pl-alerte-fond` / `--pl-alerte-texte`, `--pl-sous-utilisation` `#8A5A00` sur `--pl-sous-utilisation-fond` `#FFF4D6` (5,4:1), `--pl-weekend`, `--pl-ferie`. La couleur ne porte jamais seule l'information : surallocation = bordure rouge + icône d'alerte, sous-utilisation = libellé ou icône, provisoire = hachures (voir section 5).

Thème Material : palette primaire `cyan` (teintes dérivées) avec `--mat-sys-primary` ramené sur Sarcelle ; densité -1 ; surfaces Material alignées sur Papier et Encre. Utiliser les composants Material pour formulaires, dialogues, menus, tableaux ; ne pas leur redéfinir de couleurs en dur.

## 3. Typographie

- **Titres (h1 à h3, nom de marque)** : Bricolage Grotesque 600/700, `letter-spacing: -0.01em`. Variable `--mat-sys-brand-font`.
- **Interface et données** : IBM Plex Sans 400/500/600 (accents français, chiffres lisibles). `font-variant-numeric: tabular-nums` sur tout le corps pour aligner les heures et les pourcentages.
- Échelle : celle de Material 3 (`--mat-sys-headline-small` pour le titre de page, `title-large` pour les sections, `body-medium` 14 px par défaut, `label-large` pour onglets et boutons). Dans la grille : 12 px pour les barres et en-têtes de jours, jamais en dessous.
- Casse : phrase (majuscule initiale seulement). Pas de tout-majuscules, pas de libellé décoratif au-dessus d'un titre.
- Longueur de ligne des textes courants : 60 caractères (`max-width: 60ch`).
- Icônes : Material Symbols Outlined via `<mat-icon fontSet="material-symbols-outlined" aria-hidden="true">`.

## 4. Mise en page

```
+------+-----------------------------------------------------+
| rail | en-tête 52 px : date du jour      avatar Nom  Déconn. |
| 84px +-----------------------------------------------------+
| P    | [bandeau de persistance, si besoin]                  |
| icône|  contenu (défile ici, jamais la page entière)        |
| Plan.|  titre h1, onglets, puis contenu                     |
| ...  |                                                      |
+------+-----------------------------------------------------+
```

- Barre latérale fixe de 84 px, icône 24 px au-dessus d'un libellé de 11 px, fond Pin. Entrée active : fond `--pl-pin-actif`, texte blanc, filet Menthe de 3 px à gauche et `aria-current="page"`. Pas de repli (hors périmètre).
- En-tête de 52 px sur Surface, séparé par une bordure. Le contenu défile dans `.contenu` ; la page ne défile jamais horizontalement à 1280 px (`LARGEUR_MIN_PX`). Les larges composants (grille) défilent dans leur propre conteneur.
- Contenu aligné à gauche, marges 20 px / 24 px, espacements sur 4 px (`--pl-espace-1` à `--pl-espace-5`).
- Rayons : 4 px pour barres et puces, 8 px pour cartes et champs, 12 px pour dialogues. Pas d'ombre sauf celles de Material (menus, dialogues).
- Pages avec onglets : composant partagé `shared/ui/onglets-nav.ts` (`<app-onglets-nav base="..." [onglets]="...">`). Le premier onglet est l'onglet par défaut et reste actif sur l'URL de base sans redirection.
- Pages vides : composant `shared/ui/bientot-disponible.ts`, à remplacer par le vrai contenu.

## 5. Couleurs de projet (`PALETTE_PROJETS`)

12 couleurs, distinctes entre elles (écart CIELAB minimal 26), choisies pour porter du texte. Le texte à utiliser est fourni par `TEXTE_SUR_COULEUR` / `texteSurCouleur(couleur)` (`constantes.ts`) : ne jamais choisir le blanc ou le sombre au jugé.

| # | Nom | Couleur | Texte | Contraste |
|---|---|---|---|---|
| 1 | Sarcelle | `#0B7A75` | blanc | 5,18 |
| 2 | Cobalt | `#2F5FD0` | blanc | 5,72 |
| 3 | Violet | `#7A3FB5` | blanc | 6,55 |
| 4 | Prune | `#B8337A` | blanc | 5,54 |
| 5 | Brique | `#C2410C` | blanc | 5,18 |
| 6 | Ocre | `#996300` | blanc | 5,07 |
| 7 | Vert | `#3F7D20` | blanc | 5,04 |
| 8 | Corail | `#F0746E` | sombre `#14232A` | 5,70 |
| 9 | Ambre | `#F2B632` | sombre | 8,83 |
| 10 | Menthe | `#7CC6A4` | sombre | 8,03 |
| 11 | Ciel | `#6FB1F0` | sombre | 7,08 |
| 12 | Lavande | `#B9A0F0` | sombre | 7,17 |

Règles d'usage :
- La couleur d'un projet sert à : pastille de la liste, barre d'affectation dans la grille, barre de phase, barre de % budgétaire. Jamais en fond de page, de carte ou de bouton.
- Une barre d'affectation = fond couleur du projet, texte `texteSurCouleur(...)`, rayon 4 px, libellé court (nom du projet puis `Nh`). Les affectations confirmées sont pleines.
- Affectation **provisoire** : même couleur en fond clair (mélange à 25 % avec Surface) ou hachures diagonales de la couleur, bordure de 1 px en pointillé de la couleur pleine, texte Encre. Le motif distingue le statut même en niveaux de gris.
- Surallocation : bordure `--pl-surcharge` de 2 px autour de la cellule de la personne ce jour-là + icône d'alerte ; ne pas recolorer les barres de projet.
- Barre de budget au-delà de 100 % : rouge `--pl-surcharge` (F05-C7), avec le pourcentage affiché en texte.
- Les 12 couleurs existent aussi en variables CSS `--pl-projet-1` à `--pl-projet-12` (même ordre) ; en TypeScript, préférer la valeur du projet (`Projet.couleur`).
- Ne pas utiliser ces couleurs pour l'interface (boutons, liens, états) : l'interface reste en Sarcelle et neutres.

## 6. Composants et comportements

- Boutons Material : `matButton="filled"` pour l'action principale d'une vue (une seule), `matButton="outlined"` pour les secondaires, `matButton` (texte) pour les tertiaires. Libellés d'action au verbe : « Enregistrer », « Archiver », « Réinitialiser ».
- Notifications : `NotificationService` (snackbar 3 s pour un succès, 6 s pour une erreur ; l'erreur a un fond Alerte).
- Confirmations : `confirmer(dialog, message, libelle?)` de `shared/ui/confirmation-dialog.ts`.
- Chargement : afficher un indicateur de progression ; vide : phrase d'invitation avec l'action ; erreur : message précis et marche à suivre. Pas d'excuses.
- Focus clavier : contour de 2 px Sarcelle, décalage 2 px, sur tout élément interactif (règle globale `:focus-visible`).
- Mouvement : aucune animation décorative ; seules les réponses à une action (ouverture de dialogue, de menu). `prefers-reduced-motion` respecté.
- Accessibilité : contraste AA sur tous les textes, actions accessibles au clavier, `aria-current` sur la navigation et les onglets actifs, icônes décoratives en `aria-hidden`.

## 7. Principes

1. La couleur est réservée aux projets ; l'interface est neutre.
2. Dense mais respirable : 14 px, espacements sur 4 px, informations numériques alignées (chiffres tabulaires).
3. Un état ne repose jamais sur la couleur seule (icône, motif, libellé).
4. Une seule action principale par vue.
5. Le planning défile dans son conteneur, la page reste fixe.
6. Les mots sont ceux des utilisateurs (projet, affectation, congé), en phrase, au verbe pour les actions.

## 8. Revue du plan contre le brief

Premier jet : rail sombre, accent unique vert-bleu, titres en grotesque expressif. Contrôle contre les habitudes courantes : pas de crème ni de terracotta, pas de fond noir à accent acide, pas de cartes uniformes. Modifié après relecture : (1) l'accent d'abord prévu en vert sapin était trop proche du rail, remplacé par une Sarcelle plus claire et un rail plus profond ; (2) les états de charge sont doublés d'un signe, car la grille sera lue vite ; (3) la palette de 12 couleurs est chargée en tons moyens et clairs pour garder deux couleurs de texte seulement.
