# playwright (guide)

[playwright-cli](https://github.com/microsoft/playwright-cli) (Apache-2.0, © Microsoft Corporation) permet à Claude de piloter un navigateur : ouvrir des pages, cliquer, remplir des formulaires, prendre des captures d'écran et écrire des tests Playwright.

Sa compétence n'est pas copiée ici, car l'installeur officiel fournit toujours celle qui correspond à votre version. Depuis le dossier de votre projet :

```sh
npm install -g @playwright/cli@latest
playwright-cli install --skills=claude
```

La compétence est placée dans le dossier `.claude/skills` du projet.
