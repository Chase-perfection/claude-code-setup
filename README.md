# claude-code-setup

Une petite configuration de départ, sûre, pour [Claude Code](https://code.claude.com/docs). Elle réduit le risque de fuite de vos secrets, contrôle les commandes git qui font perdre du travail et donne à Claude quelques règles de travail claires. Vos propres réglages sont conservés.

![Six outils accrochés à un panneau d'atelier. Seule la hache est derrière une grille fermée par un cadenas.](docs/atelier.jpg)

## Installer avec une IA

Copiez tout le bloc ci-dessous et collez-le dans Claude Code :

```text
Installe la configuration Claude Code du dépôt https://github.com/Chase-perfection/claude-code-setup sur mon ordinateur. Suis ces étapes dans l'ordre et réponds-moi en français.

1. Vérifie que git et Node.js 20 ou plus récent sont installés. S'il en manque un, dis-moi comment l'installer et arrête-toi.
2. Clone le dépôt dans mon dossier personnel, sous le nom claude-code-setup. S'il y est déjà, mets-le à jour avec : git pull --ff-only
3. Lis README.md, claude/CLAUDE.md, claude/settings.json et scripts/setup.mjs. Signale-moi tout ce qui te paraît risqué.
4. Depuis le dossier du dépôt, affiche les changements prévus sans rien modifier :
   - Windows : powershell -ExecutionPolicy Bypass -File .\install.ps1 -DryRun
   - macOS ou Linux : ./install.sh --dry-run
5. Résume-moi ces changements en quelques lignes, puis attends mon accord. N'installe rien avant que j'aie dit oui.
6. Après mon accord, installe :
   - Windows : powershell -ExecutionPolicy Bypass -File .\install.ps1 -Yes
   - macOS ou Linux : ./install.sh --yes
7. Donne-moi l'emplacement de la sauvegarde, la commande pour revenir en arrière, et rappelle-moi de redémarrer Claude Code.

N'ouvre aucun fichier d'identifiants. N'ajoute aucun outil ni aucune extension en plus. En cas d'erreur, montre-moi le message exact et arrête-toi.
```

## Installer soi-même

Il faut Claude Code 2.1.139 ou plus récent (tapez `claude --version`), git et [Node.js](https://nodejs.org) 20 ou plus récent.

**Windows** (PowerShell 5.1 ou plus récent)

```powershell
git clone https://github.com/Chase-perfection/claude-code-setup.git
cd claude-code-setup
powershell -ExecutionPolicy Bypass -File .\install.ps1
```

**macOS et Linux**

```sh
git clone https://github.com/Chase-perfection/claude-code-setup.git
cd claude-code-setup
./install.sh
```

L'installeur montre ce qu'il va changer et demande votre accord avant de toucher à quoi que ce soit. Répondez `o` pour accepter, puis redémarrez Claude Code.

Pour voir les changements sans rien installer, ajoutez `-DryRun` sous Windows, ou `--dry-run` sous macOS et Linux.

## Mettre à jour

Depuis le dossier `claude-code-setup`, lancez cette commande, puis relancez l'installeur. Le lancer plusieurs fois est sans danger.

```sh
git pull --ff-only
```

## Ce qui est ajouté

| Élément | Emplacement dans `~/.claude` | Utilité |
|---|---|---|
| Règles de travail | un bloc délimité dans `CLAUDE.md` | Huit règles courtes : rester sur la tâche, signaler les tests en échec, demander avant toute action irréversible, etc. |
| Fichiers secrets | `permissions.deny` dans `settings.json` | Empêche les lectures directes les plus courantes : fichiers `.env`, clés privées, identifiants SSH, AWS, npm, Docker et autres. Claude ne peut pas non plus créer ou modifier ces fichiers |
| Commandes git risquées | `permissions.deny` et `permissions.ask` | L'envoi forcé, `git reset --hard` et l'ajout global (`git add .`) sont bloqués ; `git push`, `gh pr create` et `git clean` demandent votre accord |
| Contrôle `git-guard` | `hooks/ia-setup/` | Un script qui repère les commandes git écrites autrement, comme `git -C app push -uf`. Il demande aussi votre accord quand du travail serait effacé : `git restore`, `git checkout -- fichier`, `git stash drop`, `git branch -D` |
| Compétence `publish-check` | `skills/publish-check/` | Contrôle un dépôt, historique compris, avant de le rendre public |

Rien d'autre n'est ajouté : aucune autorisation automatique, aucun choix de modèle, aucune extension, aucun serveur MCP et aucune option payante.

## Ce que l'installeur fait de vos fichiers

- Il travaille dans `~/.claude`, ou dans `CLAUDE_CONFIG_DIR` si cette variable existe.
- Il sauvegarde chaque fichier avant de le modifier, dans `~/.claude/ia-setup/backups/`. Gardez ce dossier privé : il contient une copie de vos réglages.
- Il ajoute ses règles aux vôtres dans `settings.json`. Vos valeurs restent en place.
- Il n'écrit dans `CLAUDE.md` qu'entre deux repères `ia-setup`. Le reste du fichier vous appartient.
- Il n'écrase jamais un fichier que vous avez écrit ou modifié : il vous prévient et continue.
- Il n'ouvre pas vos identifiants Claude et n'utilise pas Internet.
- Si votre `settings.json` est mal formé, il s'arrête sans rien changer.

## Revenir en arrière

Lancez ces commandes depuis le dossier `claude-code-setup`.

**Retirer les ajouts et garder vos changements récents**

Windows :

```powershell
powershell -ExecutionPolicy Bypass -File .\install.ps1 -Uninstall
```

macOS et Linux :

```sh
./install.sh --uninstall
```

**Retrouver vos fichiers exactement comme avant l'installation**

Windows :

```powershell
powershell -ExecutionPolicy Bypass -File .\install.ps1 -Restore
```

macOS et Linux :

```sh
./install.sh --restore
```

Les sauvegardes sont conservées. Pour en voir la liste : `-ListBackups` sous Windows, `--list-backups` ailleurs. Pour en choisir une : `-Restore -Backup NOM` sous Windows, `--restore NOM` ailleurs.

## Guides optionnels

Ces outils ne sont pas installés. Chaque guide explique comment les ajouter vous-même.

- [playwright](optional/playwright/README.md) : permet à Claude de piloter un navigateur.
- [plugins](optional/plugins/README.md) : quelques extensions intéressantes.

## Cache et contexte

Plus une conversation est longue, plus chaque message coûte cher et plus Claude risque de perdre le fil. Une des huit règles dit quoi garder quand la conversation est résumée. La configuration elle-même reste légère : seuls les huit règles et le nom des compétences, avec leur description, sont chargés à chaque session.

Claude Code gère déjà [le cache](https://code.claude.com/docs/en/prompt-caching) et résume les longues conversations tout seul. Il n'y a donc rien à préchauffer, et l'installeur ne change aucun de ces réglages. Ce qui compte, ce sont vos habitudes :

| Moment | À faire |
|---|---|
| Vous changez de sujet | `/clear` : c'est le geste le plus utile |
| Une étape est finie, ou vous partez pour plus d'une heure | `/compact`, avec ce qu'il faut garder, par exemple `/compact garde les décisions et les tests` |
| Claude s'est trompé deux fois de suite | `/rewind`, ou `/clear` avec une meilleure demande |
| Vous choisissez le modèle ou le mode rapide | Au début de la session : en changer en route peut obliger à tout relire sans le cache. Avec les modèles récents, le niveau d'effort peut changer sans cet inconvénient |
| Vous voulez vérifier | `/usage` montre la part lue depuis le cache, `/context` ce qui prend de la place |

Deux réglages existent pour des cas précis :

- **Vous payez à l'usage, avec une clé API :** le cache dure 5 minutes, contre une heure avec un abonnement. Si vous faites souvent des pauses plus longues, ajoutez `"promptCacheTtl": "1h"` dans `~/.claude/settings.json`. L'écriture du cache coûte alors plus cher : sans pauses, gardez la valeur par défaut.
- **Vos très longues sessions perdent en qualité :** tapez `/autocompact 200k` pour que le résumé arrive plus tôt. Il fait perdre des détails ; la valeur automatique, recommandée par Anthropic, convient à la plupart des gens.

Évitez les messages automatiques envoyés pour garder le cache actif : chacun fait relire toute la conversation, même si vous ne revenez pas.

## Adapter à vos besoins

- **Vos règles :** écrivez-les dans `~/.claude/CLAUDE.md`, en dehors du bloc délimité. Restez bref, car ce fichier est relu à chaque session.
- **Claude en français :** ajoutez `"language": "french"` dans `~/.claude/settings.json`. Les autres réglages sont dans la [documentation officielle](https://code.claude.com/docs/en/settings).
- **Une règle vous gêne :** retirez-la de `~/.claude/settings.json`. Les mises à jour respecteront ce choix. Pour une commande git, retirez aussi le hook `git-guard` du même fichier, ou modifiez `~/.claude/hooks/ia-setup/git-guard.cjs` : l'installeur gardera votre version, sans plus la mettre à jour.
- **Une commande bloquée, pour une seule fois :** lancez-la vous-même dans votre terminal.

## Limites

Ces règles évitent les accidents, mais ne sont pas une barrière de sécurité.

- **Secrets :** une recherche dans tout un dossier, comme `grep -r CLE .`, ou un script lancé par Claude peut encore afficher le contenu d'un `.env`. Seuls les noms de fichiers courants sont couverts.
- **Git :** `git-guard` ne voit pas les commandes cachées dans une autre, comme `bash -c "git push --force"`, ni celles d'un script ou d'un alias git.
- **Panne :** si le script de contrôle ne peut pas se lancer, vos commandes continuent de fonctionner, sans ce contrôle.
- **Outils qui réécrivent les commandes :** Claude Code vérifie la commande réécrite. Un hook qui change `cat .env` en `outil read .env` contourne donc les interdictions.

Pour une vraie isolation, utilisez le [bac à sable](https://code.claude.com/docs/en/sandboxing) de Claude Code (macOS, Linux et WSL2, mais pas Windows seul) ou un conteneur.

## Modifier ce dépôt

Lancez les contrôles et les tests avant de proposer un changement :

```sh
node scripts/check.mjs
node --test tests/hooks.test.mjs tests/check.test.mjs tests/setup.test.mjs
```

Le premier cherche les secrets, les adresses, les chemins personnels, les liens cassés et les réglages invalides. Pour qu'il cherche aussi vos mots privés (employeur, clients), écrivez-les dans un fichier `.private-terms`, un par ligne ; git ignore ce fichier. GitHub lance les deux commandes sous Windows, Linux et macOS.

## Licence

[MIT](LICENSE). Tous les fichiers ont été écrits pour ce dépôt. L'image a été générée avec Gemini. Les outils cités dans `optional/` appartiennent à leurs auteurs et ne sont pas inclus.
