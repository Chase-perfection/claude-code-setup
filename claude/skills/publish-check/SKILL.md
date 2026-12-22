---
name: publish-check
description: Check a git repository for secrets, personal data, licence gaps and private history before it is made public or shared outside the team. Use when the user is about to open-source a project, change a repository to public, or hand its code to someone outside, or asks whether a repo is safe to share. Not for ordinary code review or a security audit of the code itself.
---

# Publish check

Read-only. Do not change visibility, rewrite history, push or delete anything during this check.

Making a repository public also publishes every commit, branch, tag, pull request, issue and Actions log. Check the history as carefully as the files.

1. **Tracked files.** Search `git ls-files` for API keys, tokens, private keys, connection strings, `.env` files, email addresses, home-folder paths, internal host names, and employer, client or project names. Ask the user which names count as private if you cannot tell.
2. **History.** List identities with `git log --all --format='%an <%ae>%n%cn <%ce>' | sort -u`. List files that were once committed with `git log --all --diff-filter=D --name-only --format=`. Search old content with `git log --all --oneline -G '<pattern>'` using the patterns from step 1.
3. **Licence.** Is there a `LICENSE` file? Which files were copied from elsewhere, and do their licences allow redistribution with the required notices?
4. **What strangers will hit.** Does the README explain what the project is and how to install it? Do any scripts or links depend on one machine or on a private service?
5. **GitHub side**, if `gh` is available: workflows that use secrets, open pull requests and issues with private content, releases and their attached files.

Report one table: finding, where (file and line, or commit), severity, fix. Give the location of a secret, never its value. State what you could not check.

Then recommend a route:

- **History is clean:** publish the repository as it is.
- **History holds private data:** start a new repository from the clean files with one new commit and a noreply address, and keep the old one private. This is simpler and safer than rewriting history, because old commits can survive in forks, pull requests and caches.
- **A real secret was ever committed:** it must be revoked and replaced first, whichever route is chosen.
