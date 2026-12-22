# Extensions (guide)

Voici des extensions qui se marient bien avec cette configuration. Aucune n'est installée pour vous : une extension est du code tiers qui s'exécute avec vos droits. Lisez-la d'abord et n'ajoutez que ce qui vous servira. Chacune ajoute aussi du texte à chaque session.

Tapez ces commandes dans Claude Code, une par une.

**[frontend-design](https://github.com/anthropics/claude-plugins-official/tree/main/plugins/frontend-design)** (Apache-2.0) : des conseils pour de plus belles interfaces web.

```text
/plugin install frontend-design@claude-plugins-official
```

**[superpowers](https://github.com/obra/superpowers)** (MIT) : une méthode complète, de l'idée au plan, aux tests et à la relecture. Elle sollicite très souvent ses compétences ; si c'est trop lourd, ne l'activez que dans certains projets.

```text
/plugin install superpowers@claude-plugins-official
```

**[caveman](https://github.com/JuliusBrussee/caveman)** (Apache-2.0) : des réponses très courtes pour économiser des jetons. Les modèles récents écrivent déjà court : évitez-la si vous trouvez leurs réponses difficiles à suivre.

```text
/plugin marketplace add JuliusBrussee/caveman
```

```text
/plugin install caveman@caveman
```

**[claude-hud](https://github.com/jarrodwatts/claude-hud)** (MIT) : une ligne d'état qui affiche le contexte et la consommation.

```text
/plugin marketplace add jarrodwatts/claude-hud
```

```text
/plugin install claude-hud@claude-hud
```

Redémarrez Claude Code, puis tapez `/hud` pour l'activer. Il faut Node.js 22.18 ou plus récent.

Pour retirer une extension, tapez `/plugin`.
