import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'ia setup ')); // l'espace est voulue
after(() => fs.rmSync(temp, { recursive: true, force: true }));

let n = 0;
function home(files = {}) {
  const dir = path.join(temp, `home${++n}`, '.claude');
  fs.mkdirSync(dir, { recursive: true });
  for (const [rel, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    fs.writeFileSync(path.join(dir, rel), text);
  }
  return dir;
}
// HOME pointe aussi vers le dossier temporaire : une erreur ne peut pas toucher le vrai.
const env = { ...process.env, HOME: temp, USERPROFILE: temp, CLAUDE_CONFIG_DIR: path.join(temp, 'default') };
function run(command, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { env, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    child.stdout.on('data', (d) => { out += d; });
    child.stderr.on('data', (d) => { out += d; });
    child.on('error', reject);
    child.on('close', (code) => resolve({ code, out }));
  });
}
const setup = (dir, ...args) => run(process.execPath, [path.join(root, 'scripts/setup.mjs'), '--target', dir, ...args]);
const ok = async (dir, ...args) => { const r = await setup(dir, '--yes', ...args); assert.equal(r.code, 0, r.out); return r.out; };
const read = (dir, rel) => fs.readFileSync(path.join(dir, rel), 'utf8');
const json = (dir) => JSON.parse(read(dir, 'settings.json'));
// Tous les fichiers, sauf notre état et nos sauvegardes.
function snapshot(dir) {
  return Object.fromEntries(fs.readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile())
    .map((e) => path.relative(dir, path.join(e.parentPath ?? e.path, e.name)).split(path.sep).join('/'))
    .filter((f) => !f.startsWith('ia-setup/')).sort().map((f) => [f, read(dir, f)]));
}

const MINE = {
  '.credentials.json': '{"do-not":"touch"}',
  'CLAUDE.md': '# Mine\r\n\r\nAlways use tabs.',
  'settings.json': JSON.stringify({
    model: 'opus',
    permissions: { allow: ['Bash(npm test *)'], deny: ['Read(//**/.env)', 'WebFetch'] },
    hooks: { PreToolUse: [{ matcher: 'Edit', hooks: [{ type: 'command', command: 'echo hi' }] }], Stop: [{ hooks: [] }] },
  }, null, 4),
  'skills/mine/SKILL.md': 'my skill',
};

describe('setup', { concurrency: 4 }, () => {
  test('installe dans un dossier vide, puis retire tout', async () => {
    const dir = home();
    assert.match(await ok(dir), /Tapez ensuite \/bienvenue/);
    assert.ok(fs.existsSync(path.join(dir, 'skills/bienvenue/SKILL.md')));
    const hook = json(dir).hooks.PreToolUse[0].hooks[0];
    assert.equal(hook.command, 'node');
    assert.ok(path.isAbsolute(hook.args[0]) && fs.existsSync(hook.args[0]));
    assert.doesNotMatch(read(dir, 'settings.json'), /\{\{/);
    assert.doesNotMatch(await ok(dir, '--uninstall'), /Tapez ensuite \/bienvenue/);
    assert.deepEqual(snapshot(dir), {});
  });

  test("complète les réglages existants et garde ceux de l'utilisateur", async () => {
    const dir = home(MINE);
    await ok(dir);
    const s = json(dir);
    const before = JSON.parse(MINE['settings.json']);
    assert.equal(s.model, 'opus');
    assert.deepEqual(s.permissions.allow, before.permissions.allow);
    assert.deepEqual(s.permissions.deny.slice(0, 2), before.permissions.deny);
    assert.equal(s.permissions.deny.filter((r) => r === 'Read(//**/.env)').length, 1);
    assert.deepEqual(s.hooks.PreToolUse[0], before.hooks.PreToolUse[0]);
    assert.equal(s.hooks.PreToolUse.length, 2);
    assert.match(read(dir, 'settings.json'), /\n {4}"model"/);
    assert.ok(read(dir, 'CLAUDE.md').startsWith(MINE['CLAUDE.md']));
    assert.doesNotMatch(read(dir, 'CLAUDE.md'), /[^\r]\n/);
    assert.equal(read(dir, '.credentials.json'), MINE['.credentials.json']);
  });

  test('relancer ne change rien', async () => {
    const dir = home(MINE);
    await ok(dir);
    const first = snapshot(dir);
    assert.match(await ok(dir), /déjà à jour/);
    assert.deepEqual(snapshot(dir), first);
    assert.equal(fs.readdirSync(path.join(dir, 'ia-setup/backups')).length, 1);
  });

  test("restaurer rend les fichiers à l'octet près", async () => {
    const dir = home(MINE);
    await ok(dir);
    fs.appendFileSync(path.join(dir, 'CLAUDE.md'), 'Added later.');
    await ok(dir, '--restore');
    assert.deepEqual(snapshot(dir), MINE);
    assert.match(await ok(dir), /Terminé/); // et on peut réinstaller
  });

  test("désinstaller ne retire que nos ajouts et garde les changements faits après", async () => {
    const dir = home(MINE);
    await ok(dir);
    const s = json(dir);
    s.permissions.deny.push('Read(//later)');
    fs.writeFileSync(path.join(dir, 'settings.json'), JSON.stringify(s, null, 4));
    fs.appendFileSync(path.join(dir, 'CLAUDE.md'), 'Added later.\r\n');
    await ok(dir, '--uninstall');
    const want = JSON.parse(MINE['settings.json']);
    want.permissions.deny.push('Read(//later)');
    assert.deepEqual(json(dir), want);
    assert.equal(read(dir, 'CLAUDE.md'), `${MINE['CLAUDE.md']}\r\nAdded later.\r\n`);
    assert.deepEqual(Object.keys(snapshot(dir)), Object.keys(MINE).sort());
  });

  const editSettings = (dir, change) => {
    const s = json(dir);
    change(s);
    fs.writeFileSync(path.join(dir, 'settings.json'), JSON.stringify(s, null, 2));
  };

  test('un hook modifié est gardé sans doublon, puis retiré à la désinstallation', async () => {
    const dir = home();
    await ok(dir);
    const extra = { type: 'command', command: 'echo mine' };
    editSettings(dir, (s) => {
      Object.assign(s.hooks.PreToolUse[0].hooks[0], { timeout: 30, onFailure: 'block' });
      s.hooks.PreToolUse[0].hooks.push(extra);
    });
    await ok(dir);
    assert.equal(json(dir).hooks.PreToolUse.length, 1);
    assert.equal(json(dir).hooks.PreToolUse[0].hooks[0].timeout, 30);
    await ok(dir, '--uninstall');
    assert.deepEqual(json(dir), { hooks: { PreToolUse: [{ matcher: 'Bash|PowerShell', hooks: [extra] }] } });
    assert.deepEqual(Object.keys(snapshot(dir)), ['settings.json']);
  });

  test('un hook déplacé vers un autre évènement est retiré proprement', async () => {
    const dir = home();
    await ok(dir);
    editSettings(dir, (s) => { s.hooks = { PermissionRequest: s.hooks.PreToolUse }; });
    await ok(dir, '--uninstall');
    assert.deepEqual(snapshot(dir), {});
  });

  test('ne remet pas une règle que vous avez retirée', async () => {
    const dir = home();
    const rule = 'Bash(git push *)';
    await ok(dir);
    editSettings(dir, (s) => { s.permissions.ask = s.permissions.ask.filter((r) => r !== rule); });
    for (let i = 0; i < 2; i++) {
      assert.match(await ok(dir), /ne sont pas remis : Bash\(git push \*\)/);
      assert.ok(!json(dir).permissions.ask.includes(rule));
    }
    fs.rmSync(path.join(dir, 'settings.json'));
    await ok(dir);
    assert.ok(json(dir).permissions.ask.includes(rule));
    await ok(dir, '--uninstall');
    assert.deepEqual(snapshot(dir), {});
  });

  test("n'écrase jamais un fichier écrit ou modifié par l'utilisateur", async () => {
    const skill = 'skills/publish-check/SKILL.md';
    const dir = home({ [skill]: 'my own' });
    assert.match(await ok(dir), /reste donc tel quel/);
    assert.equal(read(dir, skill), 'my own');
    const hook = path.join(dir, 'hooks/ia-setup/git-guard.cjs');
    fs.appendFileSync(hook, '// edited');
    assert.match((await setup(dir, '--yes', '--uninstall')).out, /est donc conservé/);
    assert.ok(fs.existsSync(hook));
    assert.equal(read(dir, skill), 'my own');
  });

  test('met à jour les règles qui ont changé entre deux versions', async () => {
    const dir = home();
    await ok(dir);
    // Fait comme si une ancienne version avait fourni une règle de plus.
    const stateFile = path.join(dir, 'ia-setup/state.json');
    const state = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
    const s = json(dir);
    s.permissions.deny.push('Old(rule)');
    state.settings.items.push({ path: ['permissions', 'deny'], list: true, value: 'Old(rule)' });
    fs.writeFileSync(path.join(dir, 'settings.json'), JSON.stringify(s, null, 2));
    fs.writeFileSync(stateFile, JSON.stringify(state));
    await ok(dir);
    assert.ok(!json(dir).permissions.deny.includes('Old(rule)'));
  });

  test("s'arrête sans rien changer en cas de doute", async () => {
    for (const files of [{ 'settings.json': '{ // comment\n}' }, { 'settings.json': '[]' }, { 'settings.json': '{"permissions":{"deny":"x"}}' }, { 'CLAUDE.md': '<!-- ia-setup:start -->\nno end' }]) {
      const dir = home(files);
      const r = await setup(dir, '--yes');
      assert.equal(r.code, 1, r.out);
      assert.match(r.out, /rien n'a été modifié/);
      assert.deepEqual(snapshot(dir), files);
    }
  });

  test("la simulation et l'absence de terminal ne changent rien", async () => {
    const dir = home(MINE);
    assert.match((await setup(dir, '--dry-run')).out, /Simulation/);
    assert.equal((await setup(dir)).code, 1);
    assert.deepEqual(snapshot(dir), MINE);
    assert.ok(!fs.existsSync(path.join(dir, 'ia-setup')));
  });

  test("refuse un fichier qui n'est pas en UTF-8, sans l'abîmer", async () => {
    for (const rel of ['CLAUDE.md', 'settings.json']) {
      for (const data of [Buffer.from('"r\xe8gles"', 'latin1'), Buffer.from('\ufeff"règles"', 'utf16le'), Buffer.from('"regles"', 'utf16le')]) {
        const dir = home({ [rel]: data });
        const r = await setup(dir, '--yes');
        assert.equal(r.code, 1, r.out);
        assert.match(r.out, /UTF-8[\s\S]*rien n'a été modifié/);
        assert.ok(fs.readFileSync(path.join(dir, rel)).equals(data));
        assert.deepEqual(fs.readdirSync(dir), [rel]);
      }
    }
  });

  test('une erreur en cours de route annule tout', async () => {
    const files = { ...MINE, hooks: 'un fichier, pas un dossier' };
    const dir = home(files);
    const r = await setup(dir, '--yes');
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /impossible d'écrire hooks[\s\S]*vos fichiers sont comme avant/);
    assert.deepEqual(snapshot(dir), files);
    assert.ok(!fs.existsSync(path.join(dir, 'ia-setup/state.json')));
    fs.rmSync(path.join(dir, 'hooks'));
    await ok(dir);
    await ok(dir, '--restore');
    assert.deepEqual(snapshot(dir), MINE);
  });

  test("sans fichier d'état, la mise à jour et la désinstallation marchent", async () => {
    for (const reinstall of [true, false]) {
      const dir = home({ 'CLAUDE.md': '# Mine\n' });
      await ok(dir);
      fs.rmSync(path.join(dir, 'ia-setup/state.json'));
      if (reinstall) assert.match(await ok(dir), /reconstitué/);
      await ok(dir, '--uninstall');
      assert.deepEqual(Object.keys(snapshot(dir)), ['CLAUDE.md', 'settings.json']);
      assert.deepEqual(json(dir), {});
      assert.equal(read(dir, 'CLAUDE.md').trim(), '# Mine');
    }
  });

  test('un suivi abîmé est reconstitué, même sans le bloc de CLAUDE.md', async () => {
    for (const bad of ['{}', '[]', '{"files":{}}', 'pas du json', null]) {
      const dir = home();
      const state = path.join(dir, 'ia-setup/state.json');
      await ok(dir);
      if (bad === null) fs.rmSync(state); else fs.writeFileSync(state, bad);
      fs.rmSync(path.join(dir, 'CLAUDE.md'));
      assert.match(await ok(dir, '--uninstall'), /reconstitué/);
      assert.deepEqual(json(dir), {});
      assert.deepEqual(Object.keys(snapshot(dir)), ['settings.json']);
    }
    assert.match(await ok(home(MINE), '--uninstall'), /Rien à désinstaller/);
  });

  test('ne remet pas le bloc retiré de CLAUDE.md', async () => {
    const dir = home();
    await ok(dir);
    fs.writeFileSync(path.join(dir, 'CLAUDE.md'), '# A moi\n');
    for (let i = 0; i < 2; i++) {
      assert.match(await ok(dir), /vous avez retiré le bloc/);
      assert.equal(read(dir, 'CLAUDE.md'), '# A moi\n');
    }
    await ok(dir, '--uninstall');
    assert.deepEqual(snapshot(dir), { 'CLAUDE.md': '# A moi\n' });
  });

  test('ne remet pas une compétence supprimée et signale un bloc modifié', async () => {
    const dir = home();
    await ok(dir);
    fs.rmSync(path.join(dir, 'skills'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'CLAUDE.md'), read(dir, 'CLAUDE.md').replace('# Règles de travail', '# Autre'));
    const out = await ok(dir);
    assert.match(out, /vous avez supprimé ce fichier/);
    assert.doesNotMatch(out, /Tapez ensuite \/bienvenue/);
    assert.match(out, /vous avez modifié le bloc/);
    assert.ok(!fs.existsSync(path.join(dir, 'skills')));
    await ok(dir, '--uninstall');
    assert.deepEqual(snapshot(dir), {});
  });

  test("s'arrête si un fichier change pendant la question", async () => {
    // Fait croire à un terminal, pour que la question soit posée.
    const tty = "data:text/javascript,Object.defineProperty(process.stdin,'isTTY',{value:true})";
    const answer = (dir, before) => new Promise((resolve, reject) => {
      const child = spawn(process.execPath, ['--import', tty, path.join(root, 'scripts/setup.mjs'), '--target', dir], { env });
      let out = '';
      let asked = false;
      const read = (d) => {
        out += d;
        if (asked || !out.includes('[o/N]')) return;
        asked = true;
        before();
        child.stdin.end('o\n');
      };
      child.stdout.on('data', read);
      child.stderr.on('data', read);
      child.on('error', reject);
      child.on('close', (code) => resolve({ code, out }));
    });
    const dir = home(MINE);
    const changed = '{"model":"sonnet"}';
    const r = await answer(dir, () => fs.writeFileSync(path.join(dir, 'settings.json'), changed));
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /ont changé pendant la question/);
    assert.deepEqual(snapshot(dir), { ...MINE, 'settings.json': changed });
    const again = await answer(dir, () => {});
    assert.equal(again.code, 0, again.out);
    assert.equal(json(dir).model, 'sonnet');
  });

  test('nomme le fichier quand un dossier occupe sa place', async () => {
    const dir = home({ 'settings.json/a.txt': 'x' });
    const r = await setup(dir, '--yes');
    assert.equal(r.code, 1);
    assert.match(r.out, /settings\.json est un dossier/);
    assert.deepEqual(snapshot(dir), { 'settings.json/a.txt': 'x' });
  });

  test('accepte un dossier au nom inhabituel', async () => {
    const dir = path.join(home(), "a $& $1 é'b");
    await ok(dir);
    const { args } = json(dir).hooks.PreToolUse[0].hooks[0];
    assert.ok(fs.existsSync(args[0]), args[0]);
  });

  test('explique une option inconnue', async () => {
    const r = await setup(home(), '--nope');
    assert.equal(r.code, 1);
    assert.match(r.out, /option inconnue[\s\S]*Utilisation/);
  });

  test('écrit à travers un lien symbolique', { skip: process.platform === 'win32' }, async () => {
    const dir = home({ 'dotfiles.json': '{}' });
    fs.symlinkSync(path.join(dir, 'dotfiles.json'), path.join(dir, 'settings.json'));
    await ok(dir);
    assert.ok(fs.lstatSync(path.join(dir, 'settings.json')).isSymbolicLink());
    assert.ok(JSON.parse(read(dir, 'dotfiles.json')).permissions);
  });

  // install.ps1 ou install.sh, avec des options données par paires [Windows, ailleurs].
  const win = process.platform === 'win32';
  const launch = async (dir, ...options) => {
    const args = options.flatMap((o) => o[win ? 0 : 1]);
    const r = await (win
      ? run('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(root, 'install.ps1'), '-Target', dir, ...args])
      : run('sh', [path.join(root, 'install.sh'), '--target', dir, ...args]));
    assert.equal(r.code, 0, r.out);
    return r.out;
  };
  const YES = ['-Yes', '--yes'];

  test('lanceur : simule, puis installe', async () => {
    const dir = home(MINE);
    assert.match(await launch(dir, ['-DryRun', '--dry-run']), /Simulation/);
    assert.deepEqual(snapshot(dir), MINE);
    await launch(dir, YES);
    assert.ok('hooks/ia-setup/git-guard.cjs' in snapshot(dir));
  });
  test('lanceur : restaure', async () => {
    const dir = home(MINE);
    await ok(dir);
    await launch(dir, YES, ['-Restore', '--restore']);
    assert.deepEqual(snapshot(dir), MINE);
  });
  test('lanceur : désinstalle', async () => {
    const dir = home(MINE);
    await ok(dir);
    await launch(dir, YES, ['-Uninstall', '--uninstall']);
    assert.deepEqual(json(dir), JSON.parse(MINE['settings.json']));
    assert.deepEqual(Object.keys(snapshot(dir)), Object.keys(MINE).sort());
  });
  test('lanceur : affiche les sauvegardes', async () => assert.match(await launch(home(), ['-ListBackups', '--list-backups']), /Aucune sauvegarde/));
});
