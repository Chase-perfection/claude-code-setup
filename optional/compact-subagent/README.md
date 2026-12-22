# compact-subagent

Replaces Claude Code's built-in `general-purpose` subagent with a version that keeps to its task and ends with a short, fixed-format report. The main session then spends less context reading results.

Install it with `--with compact-subagent` (`-With compact-subagent` in PowerShell).

It is optional because a user agent with the same name takes priority over the built-in one, so you no longer receive Anthropic's updates to that agent. It uses the model of your session (`model: inherit`) and adds no cost by itself.
