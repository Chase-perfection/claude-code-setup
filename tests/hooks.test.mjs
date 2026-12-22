import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const guard = path.join(root, 'claude/hooks/ia-setup/git-guard.cjs');
const rtk = path.join(root, 'optional/rtk/files/hooks/ia-setup/rtk-rewrite.cjs');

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
const call = (command, tool = 'Bash') => ({ hook_event_name: 'PreToolUse', tool_name: tool, tool_input: { command } });

const blocked = [
  'git push --force', 'git push -f origin main', 'git push origin main --force', 'git push -uf origin main',
  'git push origin +main', 'git push --mirror', 'git -C ../app push --force', 'git -c a.b=c push -f',
  'npm test && git push --force', 'cd x; git push -f', 'GIT_TRACE=1 git push -f', 'timeout 30 git push -f',
  'sudo /usr/bin/git push -f', 'echo $(git push -f)', 'rtk git push --force', 'git push \\\n  --force',
  'git reset --hard', 'git reset --hard HEAD~1', 'git reset HEAD~1 --hard',
  'git add -A', 'git add --all', 'git add .', 'git add ./', 'git add -Av', 'git add -- .', 'git add "."',
  'if true; then git add .; fi',
];
const allowed = [
  'git push', 'git push -u origin feature', 'git push --force-with-lease', 'git push -o ci.fast origin x',
  'git push origin feature-f', 'git reset --soft HEAD~1', 'git reset file.txt', 'git add src/a.js .gitignore',
  'git add -n .', 'git add --dry-run -A', 'git add -p', 'git status', 'git log --all', 'git branch --force x',
  'git commit -m "explain git push --force"', "echo 'git reset --hard'", 'grep -r "git add ." docs',
  "git commit -F - <<'EOF'\ngit push --force\nEOF", '# git push --force', 'npm test', '', 'git',
];

describe('git-guard', { concurrency: 8 }, () => {
  for (const c of blocked) {
    test(`bloque : ${JSON.stringify(c)}`, async () => {
      const r = await run(guard, call(c));
      assert.equal(r.code, 0);
      const o = JSON.parse(r.out).hookSpecificOutput;
      assert.equal(o.hookEventName, 'PreToolUse');
      assert.equal(o.permissionDecision, 'deny');
      assert.ok(o.permissionDecisionReason.length > 20);
    });
  }
  for (const c of allowed) {
    test(`laisse passer : ${JSON.stringify(c)}`, async () => assert.deepEqual(await run(guard, call(c)), { code: 0, out: '', err: '' }));
  }
  test('syntaxe PowerShell', async () => {
    for (const c of ['git push --force', '& git.exe reset --hard', 'cd C:\\x; git add .', 'git add .\\', 'git push `\n -f']) {
      assert.match((await run(guard, call(c, 'PowerShell'))).out, /"deny"/, c);
    }
    assert.equal((await run(guard, call("git commit -m @'\ngit push --force\n'@", 'PowerShell'))).out, '');
  });
  test('ne bloque rien si les données reçues sont invalides', async () => {
    for (const bad of ['', 'not json', 'null', '{}', { tool_name: 'Bash' }, { tool_name: 'Bash', tool_input: { command: 5 } }, { tool_name: 'Read', tool_input: { command: 'git push -f' } }]) {
      assert.deepEqual(await run(guard, bad), { code: 0, out: '', err: '' });
    }
  });
});

describe('rtk-rewrite', () => {
  const emptyPath = (dir) => ({ ...Object.fromEntries(Object.entries(process.env).filter(([k]) => k.toUpperCase() !== 'PATH')), PATH: dir });
  test('laisse la commande telle quelle si rtk est absent ou les données invalides', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'no-rtk-'));
    for (const input of [call('git status'), 'not json', '{}']) {
      assert.deepEqual(await run(rtk, input, emptyPath(dir)), { code: 0, out: '', err: '' });
    }
    fs.rmSync(dir, { recursive: true });
  });
  // Un faux rtk est un script avec shebang, que Windows ne peut pas lancer sans shell.
  test('utilise la commande réécrite et garde les autres champs', { skip: process.platform === 'win32' }, async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtk-'));
    fs.writeFileSync(path.join(dir, 'rtk'), '#!/bin/sh\necho "rtk $2"\nexit 3\n', { mode: 0o755 });
    const input = call('git status');
    input.tool_input.timeout = 1000;
    const r = await run(rtk, input, emptyPath(dir));
    assert.deepEqual(JSON.parse(r.out).hookSpecificOutput, { hookEventName: 'PreToolUse', updatedInput: { command: 'rtk git status', timeout: 1000 } });
    fs.rmSync(dir, { recursive: true });
  });
});
