// Check that this repository is valid and safe to share. Usage: node scripts/check.mjs
// Your own private words (employer, clients, names), one per line, can go in a
// .private-terms file, which git ignores, or in a file named by PRIVATE_TERMS_FILE.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const PATTERNS = [
  ['API key or token', /\b(?:sk-[A-Za-z0-9_-]{20,}|gh[pousr]_[A-Za-z0-9]{20,}|github_pat_\w{20,}|AKIA[0-9A-Z]{16}|AIza[\w-]{35}|xox[abprs]-[\w-]{10,}|glpat-[\w-]{20,}|npm_[A-Za-z0-9]{36})/],
  ['private key', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ['hard-coded secret', /["']?(?:api[_-]?key|token|secret|password)["']?\s*[:=]\s*["'][^"'\s<>{}$]{8,}["']/i],
  ['personal folder path', /(?:[A-Za-z]:[\\/]+Users[\\/]+|\/[A-Za-z]\/Users\/|(?<![\w.~])\/(?:home|Users)\/)(?!you\b|me\b|runner)[\w.-]+/i],
  ['email address', /\b[\w.+-]+@(?!example\.(?:com|org)\b|users\.noreply\.github\.com\b)[\w-]+(?:\.[\w-]+)*\.[a-z]{2,}\b/i],
];

// Returns [{ line, what }] without the matched text, so a report never repeats a secret.
export function scanText(text, privateTerms = []) {
  return text.split(/\r?\n/).flatMap((content, i) => {
    const found = PATTERNS.filter(([, re]) => re.test(content)).map(([what]) => what);
    const lower = content.toLowerCase();
    if (privateTerms.some((t) => lower.includes(t.toLowerCase()))) found.push('private term');
    return found.map((what) => ({ line: i + 1, what }));
  });
}

// An image is compressed bytes, where a short private word appears by chance. Keep only
// its runs of 8 or more readable characters, one per line: that is where metadata shows.
export function readableText(buffer) {
  return buffer.includes(0) ? (buffer.toString('latin1').match(/[\x20-\x7E]{8,}/g) ?? []).join('\n') : buffer.toString('utf8');
}

function frontmatter(text) {
  const block = text.match(/^---\n([\s\S]*?)\n---\n/)?.[1];
  return block && Object.fromEntries(block.split('\n').map((l) => l.match(/^([\w-]+):\s*(.*)$/)).filter(Boolean).map((m) => [m[1], m[2]]));
}

export function runChecks(root = ROOT) {
  const problems = [];
  const report = (file, message) => problems.push(`${file}: ${message}`);
  const files = execFileSync('git', ['-C', root, 'ls-files', '-co', '--exclude-standard'], { encoding: 'utf8' })
    .split('\n').filter((f) => f && fs.existsSync(path.join(root, f)));
  const read = (f) => readableText(fs.readFileSync(path.join(root, f))).replace(/\r\n/g, '\n');
  const has = (f) => fs.existsSync(path.join(root, f));

  const termsFile = process.env.PRIVATE_TERMS_FILE || path.join(root, '.private-terms');
  const terms = fs.existsSync(termsFile)
    ? fs.readFileSync(termsFile, 'utf8').split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#')) : [];

  for (const f of files) {
    const text = read(f);
    for (const { line, what } of scanText(text, terms)) report(`${f}:${line}`, what);
    for (const { what } of scanText(f, terms)) report(f, `${what} in the file name`);
    if (/(^|\/)(\.env|\.credentials\.json|settings\.local\.json)$/.test(f)) report(f, 'must never be tracked');
    if (f.endsWith('.json')) { try { JSON.parse(text); } catch (e) { report(f, `invalid JSON (${e.message})`); } }
    // PowerShell 5.1 misreads non-ASCII characters in a script without a BOM.
    if (f.endsWith('.ps1') && /[^\x00-\x7F]/.test(text)) report(f, 'must be plain ASCII for PowerShell 5.1');
    if (f.endsWith('.md')) {
      for (const [, link] of text.matchAll(/\]\((?!https?:|#|mailto:)([^)#\s]+)/g)) {
        if (!fs.existsSync(path.join(root, path.dirname(f), link))) report(f, `broken link to ${link}`);
      }
    }
    if (/\/skills\/[^/]+\/SKILL\.md$/.test(f) || /\/agents\/[^/]+\.md$/.test(f)) {
      const meta = frontmatter(text);
      const name = f.endsWith('SKILL.md') ? path.basename(path.dirname(f)) : path.basename(f, '.md');
      if (!meta?.description) report(f, 'needs a description in its frontmatter');
      else if (meta.description.length > 1536) report(f, 'description is over 1536 characters and would be cut');
      if (meta?.name !== name) report(f, `frontmatter name must be "${name}"`);
    }
  }

  // Settings: only keys chosen on purpose, no allow rules, every hook script present.
  const packs = fs.readdirSync(path.join(root, 'optional'));
  for (const name of packs) if (!has(`optional/${name}/README.md`)) report(`optional/${name}`, 'needs a README.md');
  const sources = [['claude/settings.json', ['claude']],
    ...packs.filter((p) => has(`optional/${p}/settings.json`)).map((p) => [`optional/${p}/settings.json`, ['claude', `optional/${p}/files`]])];
  for (const [file, folders] of sources) {
    let settings;
    try { settings = JSON.parse(read(file)); } catch { continue; } // reported above
    for (const key of Object.keys(settings)) {
      if (!['$schema', 'permissions', 'hooks'].includes(key)) report(file, `unexpected key "${key}": check the official docs, then add it to scripts/check.mjs`);
    }
    if (settings.permissions?.allow) report(file, 'must not add allow rules');
    for (const [, script] of JSON.stringify(settings).matchAll(/\{\{CLAUDE_DIR\}\}\/([^"]+)"/g)) {
      if (!folders.some((d) => has(`${d}/${script}`))) report(file, `hook script not found: ${script}`);
    }
  }
  const deny = JSON.parse(read('claude/settings.json')).permissions.deny;
  for (const rule of ['Read(//**/.env)', 'Read(~/.ssh/**)', ...['Bash', 'PowerShell'].flatMap((t) => [`${t}(git push --force *)`, `${t}(git reset --hard *)`, `${t}(git add -A *)`])]) {
    if (!deny.includes(rule)) report('claude/settings.json', `missing deny rule ${rule}`);
  }
  if (read('claude/CLAUDE.md').split('\n').length > 40) report('claude/CLAUDE.md', 'keep it under 40 lines');
  return { problems, count: files.length, terms: terms.length };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const { problems, count, terms } = runChecks();
  for (const p of problems) console.error(`FAIL ${p}`);
  console.log(`${count} files checked, ${problems.length} problem(s), ${terms} private term(s) loaded.`);
  process.exitCode = problems.length ? 1 : 0;
}
