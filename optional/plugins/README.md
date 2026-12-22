# plugins (guide only)

Plugins that work well with this setup. None is installed for you: a plugin is third-party code that runs with your permissions, so read it first and add only what you will use. Each one also adds text to every session.

| Plugin | What it does | Licence | Install |
|---|---|---|---|
| [frontend-design](https://github.com/anthropics/claude-plugins-official/tree/main/plugins/frontend-design) | Guidance for better-looking web interfaces | Apache-2.0 | `/plugin install frontend-design@claude-plugins-official` |
| [superpowers](https://github.com/obra/superpowers) | A full method: brainstorm, plan, test first, review | MIT | `/plugin install superpowers@claude-plugins-official` |
| [caveman](https://github.com/JuliusBrussee/caveman) | Very terse replies to save tokens | Apache-2.0 / MIT | `/plugin marketplace add JuliusBrussee/caveman` then `/plugin install caveman@caveman` |
| [claude-hud](https://github.com/jarrodwatts/claude-hud) | Status line with context and usage | MIT | `/plugin marketplace add jarrodwatts/claude-hud` then `/plugin install claude-hud@claude-hud` |

Run these inside Claude Code. Remove a plugin with `/plugin`.

superpowers asks Claude to use its skills very often. If that feels heavy for small tasks, turn the plugin off and enable it only in the projects that need it.
