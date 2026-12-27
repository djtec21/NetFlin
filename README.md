# NetFlin

Lecteur de vidéothèque locale (Electron + React) pour Mac et Windows.

Prérequis : Node.js 22 ou plus récent.

    npm install
    npm run dev     # développement
    npm run dist    # installateur dans release/ (.dmg sur Mac, .exe sur Windows)

- Chaque installateur se construit de préférence sur son propre système.
- Sans signature, macOS et Windows affichent un avertissement au premier lancement.
- Certains codecs (audio AC3/DTS, une partie du HEVC) ne sont pas lus : utiliser « Ouvrir dans un autre lecteur ».

## Organisation des fichiers

    Films/Borderlands (2024).mkv
    Series/The Last of Us/Saison 1/The Last of Us S01E01.mkv

## Publier une mise à jour

1. Une seule fois : créer un dépôt GitHub public, puis écrire `"updateRepo": "compte/depot"` dans `package.json`.
2. Créer un jeton GitHub autorisé à écrire dans ce dépôt et le mettre dans la variable `GH_TOKEN`
   (Mac : `export GH_TOKEN=...` ; Windows PowerShell : `$env:GH_TOKEN="..."`). Ne jamais l'écrire dans le code.
3. Augmenter `"version"` dans `package.json`.
4. Lancer `npm run release` sur Mac, puis sur Windows.
5. Sur GitHub, ouvrir le brouillon de « Release » et cliquer sur « Publish release ».

Sur Mac, l'installation automatique demande un certificat « Developer ID » et la notarisation
(compte Apple Developer payant). Une fois l'app signée, mettre `"macSigned": true`.
