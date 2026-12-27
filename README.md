<p align="center">
  <img src="build/icon.png" alt="Logo NetFlin" width="120">
</p>

<h1 align="center">NetFlin</h1>

<p align="center">Votre médiathèque vidéo personnelle, sur Mac et Windows, sans serveur à installer.</p>

NetFlin parcourt les dossiers vidéo de votre ordinateur, récupère affiches et résumés, et les présente dans une interface inspirée des plateformes de streaming. Vos fichiers restent chez vous et ne sont jamais modifiés.

## Fonctionnalités

**Bibliothèque**
- Films, séries (classées par saison) et catégories personnalisées : mangas, spectacles, etc.
- Fiches TMDB en français : affiche, résumé, note, genres et acteurs.
- Correction d’une fiche par titre, lien IMDb ou numéro TMDB.
- Recherche par titre, titre original, saga, acteur ou genre.
- Vu / non vu, note sur 5, j’aime / je n’aime pas.
- Ajouts récents, reprise de lecture et suggestions.

**Lecteur**
- Conversion à la volée, avec FFmpeg, des formats audio et vidéo non pris en charge.
- Pistes audio et sous-titres (intégrés ou externes), avec langues par défaut.
- Liste des épisodes, épisode suivant, image dans l’image et plein écran.


![Accueil de NetFlin](screenhost/accueil.png)

![Bibliothèque](screenhost/bibliotheque.png)

![Fiche de film](screenhost/fiche.png)

![Fiche de série](screenhost/serie.png)

![Réglage de NetFlin](screenhost/reglages.png)

![Lecteur de NetFlin](screenhost/lecteur.png)

## Installation

Téléchargez la dernière version sur la page [Releases](https://github.com/djtec21/NetFlin/releases/latest).

=======
## Installation

Téléchargez la dernière version sur la page [Releases](https://github.com/djtec21/NetFlin/releases/latest).

| Système | Fichier |
|---|---|
| Windows | `.exe` |
| macOS (puce Apple) | `.dmg` |

L’application n’est pas signée, un avertissement s’affiche donc à la première ouverture :

- **Windows** : cliquez sur « Informations complémentaires », puis « Exécuter quand même ».
- **macOS** : ouvrez Réglages Système > Confidentialité et sécurité, puis « Ouvrir quand même ».

### Première ouverture sur macOS

L’application n’est pas certifiée par Apple. Glissez-la dans Applications, puis lancez dans le Terminal :

```bash
xattr -cr /Applications/NetFlin.app
```

Cette commande contourne une protection de macOS : ne l’exécutez que si vous faites confiance à l’application.

## Premiers pas

1. Dans **Réglages > Bibliothèques**, ajoutez vos dossiers.
2. Créez un compte sur [themoviedb.org](https://www.themoviedb.org) et demandez une clé d’API.
3. Collez-la dans **Réglages > Fiches et affiches**.
4. Choisissez vos langues dans **Réglages > Lecture**.

### Nommer les fichiers

```
Films/
  Media01.mkv
  Media01.fr.srt
Series/
  Ma série/
    Saison 1/
      Ma serie S01E01.mkv
```

Formats reconnus : MP4, M4V, MKV, MOV, WebM, AVI, MPG, MPEG, WMV, TS et FLV.

## Raccourcis du lecteur

| Touche | Action |
|---|---|
| Espace | Lecture ou pause |
| ← / → | Reculer ou avancer de 10 secondes |
| F | Plein écran |
| M | Couper ou remettre le son |
| P | Image dans l’image |
| Échap | Quitter le plein écran, puis le lecteur |

## Mises à jour

NetFlin vérifie les nouvelles versions au lancement puis toutes les 6 heures. Sur Windows, elles s’installent automatiquement. Sur macOS, l’application propose de les télécharger.

## Données et vie privée

Les réglages, la progression et la clé TMDB sont enregistrés uniquement sur votre ordinateur, sans chiffrement :

- macOS : `~/Library/Application Support/mediatheque`
- Windows : `%APPDATA%\mediatheque`

L’application contacte TMDB pour les fiches (avec les titres à rechercher) et GitHub pour les mises à jour.

## Développement

Construit avec [Electron](https://www.electronjs.org), [React](https://react.dev), [Vite](https://vite.dev) et FFmpeg. Node.js 22.12 ou plus récent est nécessaire.

```bash
git clone https://github.com/djtec21/NetFlin.git
cd NetFlin
npm install
npm run dev     # lance l'application en développement
npm run dist    # crée l'installateur dans release/
```

### Structure

```
electron/   processus principal : bibliothèque, lecture, mises à jour
src/        interface React et lecteur
build/      icône de l'application
.github/    compilation et publication automatiques
```

### Publier une version

1. Augmentez `"version"` dans `package.json`, puis envoyez la modification sur GitHub.
2. Dans **Actions > Publier NetFlin**, cliquez sur **Run workflow**.
3. Dans **Releases**, vérifiez le brouillon et publiez-le.

## Crédits

This product uses the TMDB API but is not endorsed or certified by TMDB.

La lecture et la conversion des vidéos reposent sur [FFmpeg](https://ffmpeg.org).
