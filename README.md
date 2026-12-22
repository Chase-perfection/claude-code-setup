# claude-code-setup

Une petite configuration de départ, sûre, pour [Claude Code](https://code.claude.com/docs). Elle réduit le risque de fuite de vos secrets, contrôle les commandes git qui font perdre du travail et donne à Claude quelques règles de travail claires. Vos propres réglages sont conservés.

Ce dépôt est un projet personnel. Ce n'est pas l'extension d'Anthropic du même nom, qui propose des automatisations pour un projet.

![Six outils accrochés à un panneau d'atelier. Seule la hache est derrière une grille fermée par un cadenas.](docs/atelier.jpg)

## Auditer votre configuration sans rien installer

Vous avez déjà une configuration ? Commencez par là : vous saurez ce qui manque avant de changer quoi que ce soit. Sinon, passez à [l'installation](#installer-avec-une-ia).

Collez ce bloc dans Claude Code, depuis l'un de vos projets :

```text
Audite ma configuration Claude Code sans rien modifier, et réponds-moi en français.

1. Vérifie que git et Node.js 20 ou plus récent sont installés. Sinon, dis-moi quoi faire et arrête-toi.
2. Clone https://github.com/Chase-perfection/claude-code-setup dans un nouveau dossier temporaire. N'installe rien et ne lance pas son installeur.
3. Lis en entier claude/skills/audit-config/SKILL.md et claude/skills/audit-config/inventaire.mjs. Signale-moi ce qui te paraît risqué, puis attends mon accord.
4. Après mon accord, suis SKILL.md depuis mon projet actuel.
```

L'audit cherche les protections qui n'en sont pas : une interdiction mal écrite, un hook cassé, une clé écrite en clair. Il essaie de lire des fichiers qui n'existent pas, donc jamais vos secrets, et masque les valeurs sensibles qu'il reconnaît. Il complète les outils d'Anthropic sans les remplacer : `/doctor` contrôle l'installation et `/doctor prompt-audit` vos consignes.

## Installer avec une IA

Copiez tout le bloc ci-dessous et collez-le dans Claude Code :

```text
Installe la configuration Claude Code du dépôt https://github.com/Chase-perfection/claude-code-setup sur mon ordinateur. Suis ces étapes dans l'ordre et réponds-moi en français.

1. Vérifie que git, Node.js 20 ou plus récent et Claude Code 2.1.257 ou plus récent sont installés. S'il en manque un ou s'il est trop ancien, dis-moi quoi faire et arrête-toi.
2. Clone le dépôt dans mon dossier personnel, sous le nom claude-code-setup. S'il y est déjà, mets-le à jour avec : git pull --ff-only
3. Lis README.md, tout le dossier claude (dont claude/hooks/ia-setup/git-guard.cjs, lancé à chaque commande), scripts/setup.mjs, install.ps1 et install.sh. Signale-moi tout ce qui te paraît risqué.
4. Depuis le dossier du dépôt, affiche les changements prévus sans rien modifier :
   - Windows : powershell -ExecutionPolicy Bypass -File ./install.ps1 -DryRun
   - macOS ou Linux : ./install.sh --dry-run
5. Résume-moi ces changements en quelques lignes, puis attends mon accord. N'installe rien avant que j'aie dit oui.
6. Après mon accord, installe :
   - Windows : powershell -ExecutionPolicy Bypass -File ./install.ps1 -Yes
   - macOS ou Linux : ./install.sh --yes
7. Donne-moi l'emplacement de la sauvegarde, la commande pour revenir en arrière, et rappelle-moi de redémarrer Claude Code.

N'ouvre aucun fichier d'identifiants. N'ajoute aucun outil ni aucune extension en plus. En cas d'erreur, montre-moi le message exact et arrête-toi.
```

## Installer soi-même

Il faut Claude Code 2.1.257 ou plus récent (tapez `claude --version`), git et [Node.js](https://nodejs.org) 20 ou plus récent.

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
| Fichiers secrets | `permissions.deny` dans `settings.json` | Empêche Claude de lire ou modifier directement les fichiers secrets les plus courants : `.env`, clés privées, identifiants SSH, AWS, npm, Docker et autres |
| Commandes git risquées | `permissions.deny` et `permissions.ask` | L'envoi forcé et `git reset --hard` sont bloqués ; `git push`, `git clean`, l'ajout global (`git add .`) et les actions publiques (`gh pr create`, `gh pr merge`, `gh repo create`, `gh repo delete`, `npm publish`) demandent votre accord |
| Contrôle `git-guard` | `hooks/ia-setup/` | Un script qui repère les commandes git écrites autrement, comme `git -C app push -uf`. Il demande aussi votre accord quand du travail serait effacé : `git restore`, `git checkout fichier`, `git stash drop`, `git branch -D`, etc. |
| Compétence `publish-check` | `skills/publish-check/` | Contrôle un dépôt, historique compris, avant de le rendre public |
| Compétence `audit-config` | `skills/audit-config/` | Vérifie si les protections de votre configuration marchent vraiment, sans rien modifier. Tapez `/audit-config` pour la lancer |

Rien d'autre n'est ajouté : aucune autorisation automatique, aucun choix de modèle, aucune extension, aucun serveur MCP et aucune option payante.

**Et avec le mode auto ?** Claude Code démarre souvent dans [ce mode](https://code.claude.com/docs/en/permission-modes), qui bloque déjà une partie des commandes dangereuses. Les interdictions et les demandes d'accord de cette configuration s'y appliquent aussi : par exemple, `git push` demandera toujours votre accord. Sans personne pour répondre, par exemple avec `claude -p`, une demande d'accord devient un refus. Si c'est trop pour vous, voyez [Adapter à vos besoins](#adapter-à-vos-besoins).

## Ce que l'installeur fait de vos fichiers

- Il travaille dans `~/.claude`, ou dans `CLAUDE_CONFIG_DIR` si cette variable existe.
- Il sauvegarde chaque fichier avant de le modifier, dans `~/.claude/ia-setup/backups/`. Gardez ce dossier privé : il contient une copie de vos réglages.
- Il ajoute ses règles aux vôtres dans `settings.json`. Vos valeurs restent en place.
- Il n'écrit dans `CLAUDE.md` qu'entre deux repères `ia-setup`. Le reste du fichier vous appartient.
- Il n'écrase jamais un fichier que vous avez écrit ou modifié : il vous prévient et continue.
- Il n'ouvre pas vos identifiants Claude et n'utilise pas Internet.
- Si votre `settings.json` est mal formé, ou si un fichier n'est pas en UTF-8, il s'arrête sans rien changer.
- Si une écriture échoue en route, il annule tout et remet vos fichiers comme avant.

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

- **Vos règles :** écrivez-les dans `~/.claude/CLAUDE.md`, en dehors du bloc délimité. Restez bref, car ce fichier est relu à chaque session. Pour changer une seule des huit règles, retirez tout le bloc et recopiez en dehors les règles que vous gardez : un bloc modifié est remis à la version officielle à chaque mise à jour.
- **Claude en français :** ajoutez `"language": "french"` dans `~/.claude/settings.json`. Les autres réglages sont dans la [documentation officielle](https://code.claude.com/docs/en/settings).
- **Une règle vous gêne :** retirez-la de `~/.claude/settings.json`. Les mises à jour respecteront ce choix, comme la suppression de la compétence ou du bloc de `CLAUDE.md`. Pour une commande git, retirez aussi le hook `git-guard` du même fichier, ou modifiez `~/.claude/hooks/ia-setup/git-guard.cjs` : l'installeur gardera votre version, sans plus la mettre à jour.
- **Une commande bloquée, pour une seule fois :** lancez-la vous-même dans votre terminal.

## Limites

Ces règles évitent les accidents, mais ne sont pas une barrière de sécurité.

- **Secrets :** certaines commandes peuvent encore afficher un `.env` : `grep -r CLE .`, `less .env`, `cat .en*`, `source .env; echo $CLE`, `git show HEAD:.env` si ce fichier est dans un commit, `Get-ChildItem | Select-String CLE`, un chemin PowerShell avec une variable, comme `Get-Content $HOME\.ssh\id_rsa`, ou un script. Seuls les noms de fichiers courants sont couverts. À l'inverse, quelques fichiers sans secret sont bloqués, comme un certificat public en `.pem`, et Claude ne peut pas créer un fichier protégé, même avec `cp .env.example .env.local`.
- **Git :** `git-guard` ne voit pas les commandes cachées dans une autre, comme `bash -c "git push --force"`, ni celles d'un script ou d'un alias git. Il couvre git, pas les autres outils : `pnpm publish` ou `gh release create`, par exemple, ne sont pas contrôlés.
- **Panne :** si le script de contrôle ne peut pas se lancer, vos commandes continuent de fonctionner, sans ce contrôle. Pour tout bloquer dans ce cas, ajoutez `"onFailure": "block"` au hook `git-guard` dans `~/.claude/settings.json` (Claude Code 2.1.295 ou plus récent).
- **Outils qui réécrivent les commandes :** Claude Code vérifie la commande réécrite. Un hook qui change `cat .env` en `outil read .env` contourne donc les interdictions.

Pour une vraie isolation, utilisez un conteneur ou une machine virtuelle. Le [bac à sable](https://code.claude.com/docs/en/sandboxing) de Claude Code (macOS, Linux et WSL2, mais pas Windows seul) limite les dégâts d'une commande, mais n'est pas une barrière de sécurité, selon Anthropic. Il applique aussi les interdictions de lecture : des outils comme npm, gh ou Docker peuvent y perdre l'accès à leurs identifiants.

## Modifier ce dépôt

Lancez les contrôles et les tests avant de proposer un changement :

```sh
node scripts/check.mjs
node --test tests/hooks.test.mjs tests/check.test.mjs tests/setup.test.mjs tests/audit.test.mjs
```

Le premier cherche les secrets, les adresses, les chemins personnels, les liens cassés et les réglages invalides. Pour qu'il cherche aussi vos mots privés (employeur, clients), écrivez-les dans un fichier `.private-terms`, un par ligne ; git ignore ce fichier. GitHub lance les deux commandes sous Windows, Linux et macOS.

## Licence

[MIT](LICENSE). Tous les fichiers ont été écrits pour ce dépôt. L'image a été générée avec Gemini. Les outils cités dans `optional/` appartiennent à leurs auteurs et ne sont pas inclus.
