# claude-code-setup

A small, safe starting configuration for [Claude Code](https://code.claude.com/docs). It protects your secrets, blocks the git commands that lose work, and gives Claude a few clear working rules. It leaves your own settings alone.

[Version française](README.fr.md)

## What you get

| Piece | Where it goes | Why it is there |
|---|---|---|
| Working rules | a marked block in `CLAUDE.md` | Seven short rules Claude cannot guess, such as staying on the task, reporting failed checks and asking before anything irreversible |
| Secret files | `permissions.deny` in `settings.json` | Claude cannot open `.env` files, private keys, or the credential files of SSH, AWS, npm, Docker and others |
| Risky git commands | `permissions.deny` and `ask` | Force push, `git reset --hard` and blanket `git add` are blocked; `--force-with-lease` and `git clean` ask you first |
| `git-guard` hook | `hooks/ia-setup/` | Catches the same git commands written another way, such as `git -C app push -uf` or `git push origin +main` |
| `publish-check` skill | `skills/publish-check/` | Checks a repository, including its history, before you make it public |

It does **not** add any allow rule, model choice, plugin, MCP server, background agent or paid option. There is no custom subagent and no skill for code review, because Claude Code already ships with good ones.

## Install

You need Claude Code, git and [Node.js](https://nodejs.org) 20 or newer.

```
git clone https://github.com/Chase-perfection/claude-code-setup.git
cd claude-code-setup
```

**Windows** (PowerShell 5.1 or newer)

```powershell
powershell -ExecutionPolicy Bypass -File .\install.ps1 -DryRun
powershell -ExecutionPolicy Bypass -File .\install.ps1
```

**macOS and Linux**

```sh
./install.sh --dry-run
./install.sh
```

The first command only shows the plan. The second shows it again and asks before changing anything. Restart Claude Code afterwards.

To update, run `git pull` and install again. Running it twice is harmless.

### What the installer does to your files

- It works in `~/.claude`, or in `CLAUDE_CONFIG_DIR` if you set it.
- It backs up every file it is about to change in `~/.claude/ia-setup/backups/`. A backup of `settings.json` contains whatever yours contains, so treat that folder as private.
- `settings.json`: it adds its rules to your lists. Your own values always stay.
- `CLAUDE.md`: it adds one block between two `ia-setup` markers. Text outside the block is yours.
- It never overwrites a file that you wrote or edited; it tells you and moves on.
- It never opens your Claude credentials, and it does not use the network.
- If your `settings.json` is not valid JSON, it stops before changing anything.

## Uninstall or go back

| | Windows | macOS and Linux |
|---|---|---|
| Remove what was added, keep your later changes | `install.ps1 -Uninstall` | `./install.sh --uninstall` |
| Put the files back exactly as before the first install | `install.ps1 -Restore` | `./install.sh --restore` |
| List the backups | `install.ps1 -ListBackups` | `./install.sh --list-backups` |
| Go back to one backup | `install.ps1 -Restore -Backup NAME` | `./install.sh --restore NAME` |

Uninstalling keeps the backups. Delete `~/.claude/ia-setup` when you no longer want them.

## Optional packs

Nothing here is on by default.

| Pack | What it does | How |
|---|---|---|
| [rtk](optional/rtk/README.md) | Shortens command output to save tokens (needs the rtk program) | `--with rtk` |
| [compact-subagent](optional/compact-subagent/README.md) | Makes the general-purpose subagent stick to its task and report briefly | `--with compact-subagent` |
| [playwright](optional/playwright/README.md) | Lets Claude drive a browser | guide |
| [plugins](optional/plugins/README.md) | A short list of plugins worth a look | guide |
| [ruflo](optional/ruflo/README.md) | Runs teams of agents; for advanced use | guide |

In PowerShell, write `-With rtk`. Combine packs with a comma. Your choice is remembered; `--without rtk` removes a pack.

## Make it yours

- **Your own rules:** write them in `~/.claude/CLAUDE.md`, outside the marked block. Keep the file short: each line is read in every session.
- **Your language, model and so on:** add them to `~/.claude/settings.json`, for example `"language": "french"`. See the [list of settings](https://code.claude.com/docs/en/settings).
- **A rule is in your way:** a deny rule always beats an allow rule, so you have to remove it. If you delete it from `~/.claude/settings.json`, the next install puts it back. To remove it for good, delete it from `claude/settings.json` in your clone and install again. For the git commands, also edit `claude/hooks/ia-setup/git-guard.cjs`.
- **One blocked command, just once:** run it yourself in your own terminal.

## Limits

These rules prevent accidents. They are not a security boundary: a script that Claude runs can still read a file or call git. For real isolation, use Claude Code's [sandbox](https://code.claude.com/docs/en/sandboxing) or a container. The hook also fails open, so if it breaks, your commands still run.

## Work on this repository

```
node scripts/check.mjs
node --test tests/hooks.test.mjs tests/check.test.mjs tests/setup.test.mjs
```

`check.mjs` looks for secrets, email addresses, personal paths, broken links and invalid settings. To make it look for your own private words as well (employer, clients), list them one per line in a `.private-terms` file, which git ignores. GitHub Actions runs both commands on Windows, Linux and macOS.

## Licence

[MIT](LICENSE). All files here were written for this repository; the tools named in `optional/` belong to their authors and are not included.
