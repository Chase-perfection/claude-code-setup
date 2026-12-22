# rtk

[rtk](https://github.com/rtk-ai/rtk) shortens the output of common commands (git, tests, builds) before Claude reads it, which saves tokens. This pack adds one hook that sends Bash commands through `rtk rewrite`. If rtk is missing, fails, or does not know a command, the command runs unchanged.

1. Install rtk yourself: `winget install rtk-ai.rtk` on Windows, `brew install rtk` on macOS or Linux.
2. Install the pack: `--with rtk` (`-With rtk` in PowerShell).

Good to know:

- rtk can register its own hook with `rtk init -g`. Use that or this pack, not both.
- Claude sees filtered output. When a detail seems to be missing, ask it to run `rtk proxy <command>`.
- A rewritten command starts with `rtk`, so your own allow rules such as `Bash(npm test *)` may stop matching and prompt again.
- Licence: the hook was written for this repository. rtk is a separate project (Apache-2.0, with parts of its default build under BUSL-1.1) and is not included here.
