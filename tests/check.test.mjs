import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readableText, runChecks, scanText } from '../scripts/check.mjs';

test('this repository passes its own checks', () => assert.deepEqual(runChecks().problems, []));

// Samples are assembled here so that this file does not trip the scan itself.
test('finds secrets and personal data', () => {
  const samples = {
    'API key or token': ['ghp' + '_' + 'a'.repeat(36), 'AKIA' + 'A'.repeat(16), 'sk' + '-ant-' + 'x'.repeat(30)],
    'private key': ['-----BEGIN RSA ' + 'PRIVATE KEY-----'],
    'hard-coded secret': ['"pass' + 'word": "hunter2hunter2"'],
    'personal folder path': ['C:' + '\\Users\\jdoe\\x', 'C:' + '\\\\Users\\\\jdoe', '/home' + '/jdoe/x', '/Users' + '/jdoe', '/c/Users' + '/jdoe'],
    'email address': ['jdoe' + '@corp.example.net'],
  };
  for (const [what, list] of Object.entries(samples)) {
    for (const s of list) assert.ok(scanText(`x ${s} y`).some((f) => f.what === what), `${what}: ${s}`);
  }
  assert.deepEqual(scanText('Made by ACME', ['acme']), [{ line: 1, what: 'private term' }]);
});

test('accepts ordinary text', () => {
  for (const s of ['~/.claude/settings.json', '%USERPROFILE%\\.claude', 'claude-hud@claude-hud', '1+x@users.noreply.github.com', 'https://example.com/home/page']) {
    assert.deepEqual(scanText(s), [], s);
  }
});

test('reads the metadata of an image, not its compressed bytes', () => {
  const image = Buffer.from('\0\xffacme\x01\0Author: ACME Corp\0', 'latin1');
  assert.deepEqual(scanText(readableText(image), ['acme']), [{ line: 1, what: 'private term' }]);
  assert.deepEqual(scanText(readableText(Buffer.from('\0\xffacme\x01', 'latin1')), ['acme']), []);
  assert.equal(readableText(Buffer.from('déjà vu')), 'déjà vu');
});
