---
name: publish-check
description: Cherche dans un dépôt git les secrets, les données personnelles, les problèmes de licence et l'historique privé. À utiliser avant de rendre un dépôt public ou de le partager hors de l'équipe, ou quand on demande s'il peut être partagé sans risque.
---

# Contrôle avant publication

Lecture seule. Pendant ce contrôle, ne change pas la visibilité, ne réécris pas l'historique, ne fais aucun push et ne supprime rien.

Rendre un dépôt public publie aussi chaque commit, branche, tag, pull request, ticket et journal GitHub Actions. Contrôle l'historique avec autant de soin que les fichiers.

1. **Fichiers suivis.** Pour ne jamais afficher un secret, cherche avec `git grep -lE '<motif>'`, qui ne donne que les noms de fichiers, puis `git grep -c` si besoin. Cherche les clés d'API, les jetons, les clés privées, les chaînes de connexion, les fichiers `.env`, les adresses email, les chemins de dossiers personnels, les noms de machines internes et les noms d'employeur, de client ou de projet. Si tu ne peux pas savoir quels noms sont privés, demande-le.
2. **Historique.** Liste les identités avec `git log --all --format='%an <%ae>%n%cn <%ce>' | sort -u`. Liste les fichiers supprimés depuis avec `git log --all --diff-filter=D --name-only --format=`. Cherche dans les anciens contenus avec `git log --all --oneline -G '<motif>'`, en reprenant les motifs de l'étape 1. Cherche aussi dans les messages de commit avec `git log --all --format=%h -i -E --grep='<motif>'`, et dans les noms et messages de tags avec `git for-each-ref refs/tags --format='%(refname:short) %(contents)' | grep -ciE '<motif>'`.
3. **Licence.** Y a-t-il un fichier `LICENSE` ? Quels fichiers viennent d'ailleurs, et leur licence permet-elle de les redistribuer avec les mentions demandées ?
4. **Ce que verra un inconnu.** Le README explique-t-il ce qu'est le projet et comment l'installer ? Des scripts ou des liens dépendent-ils d'une seule machine ou d'un service privé ?
5. **Côté GitHub**, si `gh` est disponible : les workflows qui utilisent des secrets, les pull requests et tickets ouverts au contenu privé, les versions publiées et leurs fichiers joints.

Rends un seul tableau : problème, emplacement (fichier et ligne, ou commit), gravité, correction. Donne l'emplacement d'un secret, jamais sa valeur. Indique ce que tu n'as pas pu contrôler.

Recommande ensuite une solution :

- **L'historique est propre :** publier le dépôt tel quel.
- **L'historique contient des données privées :** créer un nouveau dépôt à partir des fichiers propres, avec un seul commit et une adresse noreply, et garder l'ancien privé. C'est plus simple et plus sûr que de réécrire l'historique, car les anciens commits peuvent survivre dans les forks, les pull requests et les caches.
- **Un vrai secret a déjà été dans un commit :** il faut d'abord le révoquer et le remplacer, quelle que soit la solution choisie.
