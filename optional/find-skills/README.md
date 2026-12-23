# Compétences par projet et find-skills (guide)

Une compétence est un petit guide que Claude suit pour mieux faire une tâche précise. `/bienvenue` en recommande une ou deux quand un projet peut en profiter. Rien n'est installé sans votre accord.

**À savoir avant :** une compétence donne des consignes à Claude et peut contenir des scripts, lancés avec vos droits. Un grand nombre d'installations ne prouve pas qu'elle est sûre. Préférez une source connue, et demandez à Claude de lire la compétence avant de l'installer.

Il faut [Node.js](https://nodejs.org) 22.20 ou plus récent, donc une version plus récente que pour le reste de cette configuration.

## Ajouter une compétence à un projet

Depuis le dossier du projet, par exemple pour un site web :

```sh
npx skills add anthropics/skills --skill frontend-design -a claude-code
```

Elle est copiée dans `.claude/skills/`, pour ce projet seulement. Un fichier `skills-lock.json` note d'où elle vient. Si Claude ne la voit pas, redémarrez Claude Code.

Pour la retirer :

```sh
npx skills remove frontend-design
```

## Chercher d'autres compétences

[find-skills](https://github.com/vercel-labs/skills/tree/main/skills/find-skills) (MIT, par Vercel) apprend à Claude à chercher des compétences quand vous le demandez. Pour l'ajouter à un projet :

```sh
npx skills add vercel-labs/skills --skill find-skills -a claude-code
```

Demandez ensuite, par exemple : « Trouve une compétence pour m'aider à écrire des factures ». Vous pouvez aussi chercher sans rien installer :

```sh
npx skills find facture
```

Les mots en anglais donnent souvent plus de résultats.

## Vie privée

L'outil `skills` envoie des statistiques d'usage anonymes à Vercel. Pour les couper, donnez la valeur `1` à la variable `DISABLE_TELEMETRY` avant de le lancer. Cela coupe aussi son contrôle de sécurité automatique ; les résultats de ce contrôle restent visibles sur [skills.sh](https://skills.sh).
