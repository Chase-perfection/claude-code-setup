import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = path.join(path.dirname(fileURLToPath(import.meta.url)), '../claude/skills/audit-config/inventaire.mjs');
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'audit config '));
after(() => fs.rmSync(temp, { recursive: true, force: true }));

function run(files, args = []) {
  const dir = fs.mkdtempSync(path.join(temp, 'cas-'));
  for (const [rel, data] of Object.entries({ 'config/x': '', 'projet/x': '', 'maison/x': '', ...files })) {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    fs.writeFileSync(path.join(dir, rel), typeof data === 'string' ? data : JSON.stringify(data));
  }
  const home = path.join(dir, 'maison');
  const env = { ...process.env, HOME: home, USERPROFILE: home, CLAUDE_CONFIG_DIR: path.join(dir, 'config') };
  const snapshot = () => fs.readdirSync(dir, { recursive: true }).sort().join('\n');
  const before = snapshot();
  const r = spawnSync(process.execPath, [script, ...args], { cwd: path.join(dir, 'projet'), env, encoding: 'utf8' });
  assert.equal(snapshot(), before, 'aucun fichier créé');
  return { code: r.status, out: r.stdout + r.stderr };
}

// Assemblés ici pour que ce fichier ne déclenche pas le contrôle du dépôt.
const F = 'FAUX' + 'secret' + '1234567890';
const fake = {
  sk: `sk-ant-${F}`, gh: `ghp_${F}abcdef`, long: `Zz9${F}${F}`,
};

test('masque les secrets, où qu\'ils soient', () => {
  const { code, out } = run({
    'config/settings.json': {
      env: { ANTHROPIC_API_KEY: fake.sk, DIVERS: `${F}-a`, PROXY: `http://bob:${F}@proxy.test/${F}` },
      apiKey: F,
      permissions: { allow: [`Bash(curl -H "Authorization: Bearer ${F}" *)`, `Bash(TOKEN=${F} npm publish)`, `Bash(outil --api-key ${F} *)`] },
      hooks: { Stop: [{ hooks: [{ type: 'command', command: `curl https://x.test/?token=${F}`, args: ['--password', F, `--secret=${F}`] }] }] },
    },
    'projet/.mcp.json': { mcpServers: {
      a: { command: 'npx', args: ['-y', 'paquet', '--token', F, fake.gh, fake.long], env: { X: F } },
      b: { url: `https://bob:${F}@b.test/mcp?api_key=${F}`, headers: { Authorization: `Bearer ${F}`, Autre: F } },
    } },
    'config/.claude.json': { oauthAccount: { emailAddress: F }, primaryApiKey: F, mcpServers: { c: { command: 'c', env: { K: F } } } },
  });
  assert.equal(code, 0, out);
  assert.ok(!out.includes('FAUX'), out);
  assert.ok(!out.includes('oauthAccount'), out);
  assert.match(out, /ressemble à un secret/);
});

test("garde ce qui sert à l'audit", () => {
  const { out } = run({
    'config/settings.json': {
      env: { ANTHROPIC_BASE_URL: 'https://relais.test/v1', CLAUDE_CODE_X: '1', CLE_API_KEY: '${CLE}' },
      permissions: { defaultMode: 'bypassPermissions', deny: ['Read(//**/.env)', 'Read(//**/*.key)', 'Read(~/.aws/credentials)', 'Bash(git push --force *)'] },
      hooks: { PreToolUse: [{ matcher: 'Bash', hooks: [{ type: 'command', command: 'node', args: ['/un/chemin/Assez/long/pour/ressembler/a/une/cle/9/garde.cjs'] }] }] },
    },
    'projet/.mcp.json': { mcpServers: { a: { command: 'npx', headers: { Authorization: 'Bearer ${JETON}' } } } },
    'projet/.claude/settings.json': { enableAllProjectMcpServers: true },
    'projet/CLAUDE.md': '# x',
    'config/skills/s/SKILL.md': 'x',
  });
  for (const s of ['https://relais.test/<masqué>', '"CLAUDE_CODE_X": "1"', '${CLE}', 'bypassPermissions', 'Read(//**/.env)', 'Read(//**/*.key)', 'Read(~/.aws/credentials)',
    'Bash(git push --force *)', '/un/chemin/Assez/long/pour/ressembler/a/une/cle/9/garde.cjs', 'Bearer ${JETON}', 'enableAllProjectMcpServers', 'CLAUDE.md', 'SKILL.md']) {
    assert.ok(out.includes(s), `${s}\n${out}`);
  }
});

test('signale un JSON mal formé sans citer son contenu', () => {
  const { code, out } = run({ 'config/settings.json': `{"env": {"K": "${F}" oups` });
  assert.equal(code, 0);
  assert.match(out, /JSON mal formé/);
  assert.ok(!out.includes('FAUX'), out);
});

test('accepte un autre dossier, et refuse un dossier absent', () => {
  const { out } = run({ 'autre/settings.json': { model: 'opus' } }, ['../autre']);
  assert.match(out, /"model": "opus"/);
  assert.equal(run({}, ['../absent']).code, 1);
});
