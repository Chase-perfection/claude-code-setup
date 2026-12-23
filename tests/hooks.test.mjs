import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const guard = path.join(root, 'claude/hooks/ia-setup/git-guard.cjs');

function run(script, input, env = process.env) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [script], { env });
    let out = '';
    let err = '';
    child.stdout.on('data', (d) => { out += d; });
    child.stderr.on('data', (d) => { err += d; });
    child.on('close', (code) => resolve({ code, out, err }));
    child.stdin.end(typeof input === 'string' ? input : JSON.stringify(input));
  });
}
// Un dossier avec package.txt et src/a.js, pour distinguer un fichier d'une branche.
const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'git-guard-'));
fs.mkdirSync(path.join(cwd, 'src'));
for (const f of ['package.txt', 'src/a.js']) fs.writeFileSync(path.join(cwd, f), '');
after(() => fs.rmSync(cwd, { recursive: true, force: true }));
const call = (command, tool = 'Bash') => ({ hook_event_name: 'PreToolUse', cwd, tool_name: tool, tool_input: { command } });

const blocked = [
  'git push --force', 'git push -f origin main', 'git push origin main --force', 'git push -uf origin main',
  'git push origin +main', 'git push --mirror', 'git -C ../app push --force', 'git -c a.b=c push -f',
  'npm test && git push --force', 'cd x; git push -f', 'GIT_TRACE=1 git push -f', 'timeout 30 git push -f',
  'sudo /usr/bin/git push -f', 'echo $(git push -f)', 'rtk git push --force', 'git push \\\n  --force',
  'git reset --hard', 'git reset --hard HEAD~1', 'git reset HEAD~1 --hard',
  'git reset --har', 
  'sudo -u bob git push -f', 'git -C . reset HEAD@{1} --hard', 'echo "$(git -C app push --force)"', 'echo "a << b"\ngit push -f',
  'echo $((1 << n))\ngit push -f', '{ git push -f; }', 'git commit -m "$(cat <<\'EOF\'\ntexte\nEOF\n)" && git push -f',
  'git push && git push -f', 'git -C $(pwd) push -f', 'git -C `pwd` push -f', 'echo "`git push -f`"',
  'git push origin $(git branch --show-current) --force', 'echo $(echo ")") && git push -f', 'x=$(git push -f)',
  'rm -rf build && git push -f', 'until git push -f; do sleep 1; done', 'stdbuf -oL git push -f',
];
const asked = [
  'cd src && git checkout a.js', 'cd src; cd .. && git checkout package.txt', 'git checkout src/*.js',
  'git -C $(pwd) push', 'git push origin "$(git branch --show-current)"',
  'git checkout stash@{0} -- package.txt', 'git checkout HEAD@{1} -- package.txt', 'git stash drop stash@{0}',
  'git add -A', 'git add --all', 'git add .', 'git add ./', 'git add -Av', 'git add -- .', 'git add "."', 'git add --al',
  'git stage .', 'git add ..', 'git add -A ../', 'if true; then git add .; fi', 'git add -f .env', 'git add --force .env',
  'git checkout package.txt', 'git checkout HEAD~1 src/', 'git -C src checkout a.js', 'git reset --merge', 'git worktree remove -f x',
  'git push', 'git push -u origin feature', 'git push --force-with-lease', 'git -C app push --force-with-lease',
  'git push -o ci.fast origin x', 'git push origin feature-f', 'git push origin --delete main', 'npm test && git push',
  'git clean -fd', 'git -C app clean -fd', 'git restore .', 'git restore src/a.js', 'git restore -SW a.js',
  'git checkout -- .', 'git checkout .', 'git checkout -- a.js', 'git checkout -f main', 'git switch --discard-changes main',
  'git stash drop', 'git stash clear', 'git branch -D x', 'git branch -d -f x', 'git branch --delete --force x',
];
asked.push(
  'rm a.txt', 'rm -rf Photos', '/bin/rm -rf x', 'sudo rm x', 'FOO=1 rm x', 'cd x && rm -f *.jpg', 'unlink a', 'shred -u a',
  'echo "$(rm x)"', 'ls | xargs rm', 'ls | xargs -I {} rm {}', 'find . -name "*.jpg" -delete', 'find . -exec rm {} \\;',
  'find . -type f -execdir /bin/rm -f {} +', 'for f in *; do rm "$f"; done', 'cmd //c "rd /s /q Photos"', 'cmd.exe /c del a.txt',
);
const allowed = [
  'rmdir vide', 'echo rm x', 'git rm --cached a.txt', 'npm rm lodash', 'docker rm x', 'git commit -m "rm -rf x"', 'grep -r "rm -rf" .',
  'find . -name rm', 'find . -exec grep rm {} \\;', 'cmd //c dir', 'cmd /c "echo del"', 'ls del', "cat <<'EOF'\nrm -rf x\nEOF",
  'git reset --soft HEAD~1', 'git reset file.txt', 'git add src/a.js .gitignore', 'git add -A src/app', 'git add ../lib/a.js',
  'git add -n .', 'git add --dry-run -A', 'git add -p', 'git add -u', 'git status', 'git log --all', 'git branch --force x',
  'git branch -d x', 'git clean -n', 'git restore --staged a.js', 'git restore -S .', 'git checkout main', 'git checkout -b x', 'git checkout -b src',
  'git checkout src-2', 'git worktree remove x',
  'git switch -c x', 'git stash', 'git stash pop', 'git commit -m "explain git push --force"', "echo 'git reset --hard'",
  'grep -r "git add ." docs', "git commit -F - <<'EOF'\ngit push --force\nEOF", '# git push --force', 'git show HEAD@{1}', 'git log $(git merge-base main HEAD)',
  "echo '$(git push -f)'", 'git add $(git diff --name-only)',
  'cd src && git checkout main', 'cd src && git checkout package.txt', "cat <<'FIN-MSG'\ngit push --force\nFIN-MSG",
  'git commit -m "$(cat <<\'EOF\'\ngit push --force (non)\nEOF\n)"', 'npm test', '', 'git',
];

describe('git-guard', { concurrency: 8 }, () => {
  for (const [title, list, decision] of [['bloque', blocked, 'deny'], ['demande', asked, 'ask']]) {
    for (const c of list) {
      test(`${title} : ${JSON.stringify(c)}`, async () => {
        const r = await run(guard, call(c));
        assert.equal(r.code, 0);
        const o = JSON.parse(r.out).hookSpecificOutput;
        assert.equal(o.hookEventName, 'PreToolUse');
        assert.equal(o.permissionDecision, decision);
        assert.ok(o.permissionDecisionReason.length > 20);
      });
    }
  }
  for (const c of allowed) {
    test(`laisse passer : ${JSON.stringify(c)}`, async () => assert.deepEqual(await run(guard, call(c)), { code: 0, out: '', err: '' }));
  }
  test('syntaxe PowerShell', async () => {
    for (const c of ['git push --force', '& git.exe reset --hard', 'cd C:\\x; git push -f', 'git push `\n -f', 'git -C $(Get-Location) push -f', 'if ($x) {git push -f}', 'git stash drop stash@{0}; git push -f']) {
      assert.match((await run(guard, call(c, 'PowerShell'))).out, /"deny"/, c);
    }
    assert.equal((await run(guard, call("git commit -m @'\ngit push --force\n'@", 'PowerShell'))).out, '');
  });
  test('suppressions en PowerShell', async () => {
    for (const c of ['Remove-Item x', 'remove-item -Recurse -Force x', 'ri x', 'del x', 'erase x', 'rd x', 'rmdir x', 'rm x', 'Clear-RecycleBin -Force',
      'Get-ChildItem *.jpg | Remove-Item', 'Get-ChildItem | ForEach-Object { Remove-Item $_ }', 'if (Test-Path x) { Remove-Item x }', 'cmd /c "rmdir /s /q x"', 'cmd /c rd/s x', 'cmd /s /c "cd x && del a"']) {
      assert.match((await run(guard, call(c, 'PowerShell'))).out, /"ask"/, c);
    }
    for (const c of ['Get-ChildItem x', 'Write-Output "Remove-Item x"', 'Get-Help Remove-Item', 'New-Item del', 'cmd /c dir']) {
      assert.equal((await run(guard, call(c, 'PowerShell'))).out, '', c);
    }
  });
  test('ne bloque rien si les données reçues sont invalides', async () => {
    for (const other of ['{}', { tool_name: 'Bash' }, { tool_name: 'Bash', tool_input: { command: 5 } }, { tool_name: 'Read', tool_input: { command: 'git push -f' } }]) {
      assert.deepEqual(await run(guard, other), { code: 0, out: '', err: '' });
    }
    // Une vraie panne est signalée par un code 1, que Claude Code ne prend pas pour un refus.
    for (const bad of ['', 'not json', 'null']) {
      const r = await run(guard, bad);
      assert.deepEqual([r.code, r.out], [1, '']);
      assert.match(r.err, /^git-guard : /);
    }
  });
});
