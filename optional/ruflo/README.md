# ruflo (guide)

[ruflo](https://github.com/ruvnet/ruflo) (MIT, © 2024-2026 ruvnet) coordonne plusieurs agents, avec une mémoire commune et son propre serveur MCP. La plupart des gens n'en ont pas besoin : Claude Code a déjà des sous-agents. ruflo ajoute beaucoup d'outils et d'agents, et son service optionnel lance des sessions Claude en arrière-plan, ce qui consomme des jetons en continu.

Rien de ruflo n'est copié ici. Pour l'essayer, installez-le dans **un seul projet** plutôt que pour tout votre compte :

```sh
npx ruflo@latest init wizard
```

Cette commande télécharge et exécute du code tiers. Lisez ce qu'elle ajoute au dossier `.claude/` du projet avant de l'enregistrer dans git.
