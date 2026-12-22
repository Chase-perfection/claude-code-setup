# compact-subagent

Remplace le sous-agent `general-purpose` de Claude Code par une version qui s'en tient à sa tâche et termine par un compte rendu court, au format fixe. La session principale dépense ainsi moins de contexte à lire les résultats.

Installez-le depuis le dossier `claude-code-setup`.

Windows :

```powershell
powershell -ExecutionPolicy Bypass -File .\install.ps1 -With compact-subagent
```

macOS et Linux :

```sh
./install.sh --with compact-subagent
```

Ce pack est optionnel, car votre version prend la place de celle d'Anthropic : vous ne recevez plus les améliorations de cet agent. Il utilise le modèle de votre session, sauf si vous en choisissez un autre avec la variable `CLAUDE_CODE_SUBAGENT_MODEL`.
