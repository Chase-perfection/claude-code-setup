# claude-code-setup

Une petite configuration de départ, sûre, pour [Claude Code](https://code.claude.com/docs). Elle protège vos secrets, bloque les commandes git qui font perdre du travail et donne à Claude quelques règles claires. Vos propres réglages ne sont pas touchés.

La [version anglaise](README.md) est la référence complète.

## Ce que ça ajoute

- **Sept règles de travail** dans un bloc délimité de `CLAUDE.md` : rester sur la tâche, signaler les tests en échec, demander avant toute action irréversible, etc.
- **Des fichiers interdits de lecture :** `.env`, clés privées, identifiants SSH, AWS, npm, Docker, etc.
- **Des commandes git bloquées :** push forcé, `git reset --hard`, `git add` global. Un petit hook repère aussi leurs variantes.
- **Une skill `publish-check`** qui contrôle un dépôt, historique compris, avant de le rendre public.

Aucune autorisation automatique, aucun plugin, aucun choix de modèle et aucune option payante ne sont ajoutés.

## Installer

Il faut Claude Code, git et [Node.js](https://nodejs.org) 20 ou plus récent. Clonez le dépôt et ouvrez son dossier :

```
git clone https://github.com/Chase-perfection/claude-code-setup.git
cd claude-code-setup
```

**Windows**

```powershell
powershell -ExecutionPolicy Bypass -File .\install.ps1 -DryRun
powershell -ExecutionPolicy Bypass -File .\install.ps1
```

**macOS et Linux**

```sh
./install.sh --dry-run
./install.sh
```

La première commande montre seulement ce qui va changer. La seconde demande confirmation, sauvegarde vos fichiers, puis fusionne. Redémarrez ensuite Claude Code.

Pour que Claude réponde en français, ajoutez `"language": "french"` dans `~/.claude/settings.json`.

## Revenir en arrière

- **Retirer seulement les ajouts :** `install.ps1 -Uninstall` ou `./install.sh --uninstall`
- **Retrouver les fichiers d'avant l'installation :** `install.ps1 -Restore` ou `./install.sh --restore`

## Options

Rien n'est activé par défaut. `-With rtk` (ou `--with rtk`) raccourcit la sortie des commandes ; `-With compact-subagent` rend le sous-agent généraliste plus concis. Les dossiers `optional/playwright`, `optional/plugins` et `optional/ruflo` sont de simples guides.

## Limites

Ces règles évitent les accidents, mais ne sont pas une barrière de sécurité : un script lancé par Claude peut encore lire un fichier ou appeler git.

## Licence

[MIT](LICENSE)
