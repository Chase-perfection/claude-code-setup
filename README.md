# claude-code-setup

À chaque nouveau modèle d'IA, une partie de vos anciennes consignes devient inutile, et certaines peuvent même le gêner. Cette petite configuration gratuite pour Claude Code vous aide à **repérer les vieilles consignes et à garder celles qui comptent**, comme vos protections. Pas besoin de savoir programmer.

![Six outils accrochés à un panneau d'atelier. Seule la hache est derrière une grille fermée par un cadenas.](docs/atelier.jpg)

## Trier vos vieilles consignes

Vos consignes sont les textes que Claude relit pour savoir comment travailler avec vous, comme le fichier `CLAUDE.md`. Après un changement de modèle, tapez `/tri-consignes` :

1. Claude lit vos consignes et les compare aux conseils officiels d'Anthropic pour le modèle que vous utilisez.
2. Il vous dit lesquelles retirer, alléger ou garder, et pourquoi.
3. Il ne change rien sans votre accord, et fait d'abord une copie des fichiers concernés.

Anthropic propose un outil proche, `/doctor prompt-audit`, utile pour un deuxième avis. `/tri-consignes` s'adresse à tous, en mots simples, et veille à ne pas retirer vos protections.

C'est un avis, pas une certitude : essayez ensuite une ou deux tâches habituelles, et remettez une consigne si le résultat est moins bon.

Vous pouvez aussi [l'essayer sans rien installer](#essayer-sans-rien-installer).

## Les protections à garder

Claude Code peut lire, modifier et supprimer des fichiers sur votre ordinateur. Quel que soit le modèle, cette configuration lui apprend à vous demander avant de faire une bêtise.

| Claude s'apprête à… | Avec cette configuration |
|---|---|
| supprimer un dossier de photos ou de documents | il s'arrête et vous demande votre accord |
| ouvrir un fichier connu pour contenir des mots de passe ou des clés | c'est bloqué |
| mettre votre travail en ligne avec git, l'outil qui garde l'historique d'un projet | il vous demande d'abord |

Il reçoit aussi huit règles simples, comme « reste sur ce qui est demandé » et « dis-le quand quelque chose a échoué ».

Vos réglages actuels sont conservés, et tout peut être [retiré](#revenir-en-arrière). Rien de payant n'est ajouté.

**Ce n'est pas une garantie.** Ces protections évitent les accidents les plus courants, pas tous. Gardez une sauvegarde de vos fichiers importants, et lisez la demande avant de dire oui.

Vous avez déjà personnalisé Claude Code ? Commencez par [le tri ou l'audit](#essayer-sans-rien-installer), qui ne changent rien sans votre accord.

## Installer avec une IA

Copiez tout le bloc ci-dessous et collez-le dans Claude Code. S'il manque git ou Node.js, deux outils gratuits, Claude vous dira quoi faire. Ensuite, il vous explique ce qu'il va changer et attend votre accord.

```text
Installe la configuration Claude Code du dépôt https://github.com/Chase-perfection/claude-code-setup sur mon ordinateur. Suis ces étapes dans l'ordre et réponds-moi en français.

1. Vérifie que git, Node.js 20 ou plus récent et Claude Code 2.1.257 ou plus récent sont installés. S'il en manque un ou s'il est trop ancien, dis-moi quoi faire et arrête-toi.
2. Clone le dépôt dans mon dossier personnel, sous le nom claude-code-setup. S'il y est déjà, mets-le à jour avec : git pull --ff-only
3. Lis README.md, docs/details.md, tout le dossier claude (dont claude/hooks/ia-setup/git-guard.cjs, lancé à chaque commande), scripts/setup.mjs, install.ps1 et install.sh. Signale-moi tout ce qui te paraît risqué.
4. Depuis le dossier du dépôt, affiche les changements prévus sans rien modifier :
   - Windows : powershell -ExecutionPolicy Bypass -File ./install.ps1 -DryRun
   - macOS ou Linux : ./install.sh --dry-run
5. Résume-moi ces changements en quelques lignes, puis attends mon accord. N'installe rien avant que j'aie dit oui.
6. Après mon accord, installe :
   - Windows : powershell -ExecutionPolicy Bypass -File ./install.ps1 -Yes
   - macOS ou Linux : ./install.sh --yes
7. Donne-moi l'emplacement de la sauvegarde, la commande pour revenir en arrière, et rappelle-moi de redémarrer Claude Code, puis de taper /bienvenue.

N'ouvre aucun fichier d'identifiants. N'ajoute aucun outil ni aucune extension en plus. En cas d'erreur, montre-moi le message exact et arrête-toi.
```

## Premiers pas

Après l'installation, redémarrez Claude Code et tapez `/bienvenue`. Un petit assistant vous demande ce qui vous amène, puis vous aide à faire le premier pas :

- **commencer un projet**, même avec une idée vague : il propose une organisation de fichiers adaptée, par exemple pour un site web, puis avance avec vous par petites étapes jusqu'à ce qu'il soit terminé. Si une compétence externe peut vraiment aider, il la recommande et ne l'installe qu'avec votre accord ;
- **avancer sur des fichiers que vous avez déjà** ;
- **découvrir par curiosité**, avec une démonstration sans risque ;
- **mieux utiliser Claude**, avec un conseil adapté à votre cas.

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

L'installeur montre ce qu'il va changer et demande votre accord avant de toucher à quoi que ce soit. Répondez `o` pour accepter, redémarrez Claude Code, puis tapez `/bienvenue`.

Pour voir les changements sans rien installer, ajoutez `-DryRun` sous Windows, ou `--dry-run` sous macOS et Linux.

## Mettre à jour

Depuis le dossier `claude-code-setup`, lancez cette commande, puis relancez l'installeur. Le lancer plusieurs fois est sans danger.

```sh
git pull --ff-only
```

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

## Essayer sans rien installer

Pour ceux qui ont déjà une configuration.

### Trier vos vieilles consignes

Collez ce bloc dans Claude Code, depuis l'un de vos projets :

```text
Trie mes vieilles consignes Claude Code sans rien modifier, et réponds-moi en français.

1. Vérifie que git est installé. Sinon, dis-moi quoi faire et arrête-toi.
2. Clone https://github.com/Chase-perfection/claude-code-setup dans un nouveau dossier temporaire. N'installe rien et ne lance pas son installeur.
3. Lis en entier claude/skills/tri-consignes/SKILL.md. Signale-moi ce qui te paraît risqué, puis attends mon accord.
4. Après mon accord, suis SKILL.md depuis mon projet actuel, et arrête-toi après le rapport.
```

### Auditer vos protections

Vous saurez ce qui manque avant de changer quoi que ce soit. Collez ce bloc dans Claude Code, depuis l'un de vos projets :

```text
Audite ma configuration Claude Code sans rien modifier, et réponds-moi en français.

1. Vérifie que git et Node.js 20 ou plus récent sont installés. Sinon, dis-moi quoi faire et arrête-toi.
2. Clone https://github.com/Chase-perfection/claude-code-setup dans un nouveau dossier temporaire. N'installe rien et ne lance pas son installeur.
3. Lis en entier claude/skills/audit-config/SKILL.md et claude/skills/audit-config/inventaire.mjs. Signale-moi ce qui te paraît risqué, puis attends mon accord.
4. Après mon accord, suis SKILL.md depuis mon projet actuel.
```

L'audit cherche les protections qui n'en sont pas : une interdiction mal écrite, un hook cassé, une clé écrite en clair. Il essaie de lire des fichiers qui n'existent pas, donc jamais vos secrets, et masque les valeurs sensibles qu'il reconnaît. Il complète les outils d'Anthropic sans les remplacer : `/doctor` contrôle l'installation.

## En savoir plus

[Tous les détails](docs/details.md) : la liste exacte de ce qui est ajouté, comment l'adapter, ses limites, et comment garder des conversations rapides et moins chères.

Ce dépôt est un projet personnel. Ce n'est pas l'extension d'Anthropic du même nom, qui propose des automatisations pour un projet.

## Licence

[MIT](LICENSE). Tous les fichiers ont été écrits pour ce dépôt. L'image a été générée avec Gemini. Les outils cités dans `optional/` appartiennent à leurs auteurs et ne sont pas inclus.
