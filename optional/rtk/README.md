# rtk

[rtk](https://github.com/rtk-ai/rtk) raccourcit la sortie des commandes courantes (git, tests, compilation) avant que Claude ne la lise, ce qui économise des jetons. Ce pack ajoute un script qui fait passer les commandes Bash par `rtk rewrite`. Si rtk est absent, échoue ou ne connaît pas une commande, celle-ci s'exécute sans changement.

1. Installez rtk.

   Windows :

   ```powershell
   winget install rtk-ai.rtk
   ```

   macOS et Linux, avec Homebrew :

   ```sh
   brew install rtk
   ```

2. Installez le pack depuis le dossier `claude-code-setup`.

   Windows :

   ```powershell
   powershell -ExecutionPolicy Bypass -File .\install.ps1 -With rtk
   ```

   macOS et Linux :

   ```sh
   ./install.sh --with rtk
   ```

À savoir :

- rtk peut installer son propre script avec `rtk init -g`. Utilisez l'un ou l'autre, pas les deux.
- Claude voit une sortie filtrée. S'il semble manquer un détail, demandez-lui de lancer `rtk proxy` suivi de la commande.
- Une commande réécrite commence par `rtk`. Vos propres autorisations, comme `Bash(npm test *)`, peuvent donc ne plus s'appliquer.
- Licence : le script a été écrit pour ce dépôt. rtk est un projet séparé (Apache-2.0, avec des parties sous BUSL-1.1 dans sa version par défaut) et n'est pas inclus ici.
