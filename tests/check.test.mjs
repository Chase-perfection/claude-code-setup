import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readableText, runChecks, scanText } from '../scripts/check.mjs';

test('ce dépôt passe ses propres contrôles', () => assert.deepEqual(runChecks().problems, []));

// Les exemples sont assemblés ici pour que ce fichier ne déclenche pas le contrôle.
test('trouve les secrets et les données personnelles', () => {
  const samples = {
    "clé d'API ou jeton": ['ghp' + '_' + 'a'.repeat(36), 'AKIA' + 'A'.repeat(16), 'sk' + '-ant-' + 'x'.repeat(30)],
    'clé privée': ['-----BEGIN RSA ' + 'PRIVATE KEY-----'],
    'secret écrit en clair': ['"pass' + 'word": "hunter2hunter2"'],
    'chemin de dossier personnel': ['C:' + '\\Users\\jdoe\\x', 'C:' + '\\\\Users\\\\jdoe', '/home' + '/jdoe/x', '/Users' + '/jdoe', '/c/Users' + '/jdoe'],
    'adresse email': ['jdoe' + '@corp.example.net'],
  };
  for (const [what, list] of Object.entries(samples)) {
    for (const s of list) assert.ok(scanText(`x ${s} y`).some((f) => f.what === what), `${what}: ${s}`);
  }
  assert.deepEqual(scanText('Fait par ACME', ['acme']), [{ line: 1, what: 'mot privé' }]);
});

test('accepte un texte ordinaire', () => {
  for (const s of ['~/.claude/settings.json', '%USERPROFILE%\\.claude', 'claude-hud@claude-hud', '1+x@users.noreply.github.com', 'https://example.com/home/page']) {
    assert.deepEqual(scanText(s), [], s);
  }
});

test("lit les métadonnées d'une image, pas ses octets compressés", () => {
  const image = Buffer.from('\0\xffacme\x01\0Author: ACME Corp\0', 'latin1');
  assert.deepEqual(scanText(readableText(image), ['acme']), [{ line: 1, what: 'mot privé' }]);
  assert.deepEqual(scanText(readableText(Buffer.from('\0\xffacme\x01', 'latin1')), ['acme']), []);
  assert.equal(readableText(Buffer.from('déjà vu')), 'déjà vu');
});
