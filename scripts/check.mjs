// Vérifie que ce dépôt est valide et peut être partagé. Utilisation : node scripts/check.mjs
// Vos mots privés (employeur, clients, noms), un par ligne, vont dans un fichier
// .private-terms, ignoré par git, ou dans le fichier indiqué par PRIVATE_TERMS_FILE.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const PATTERNS = [
  ["clé d'API ou jeton", /\b(?:sk-[A-Za-z0-9_-]{20,}|gh[pousr]_[A-Za-z0-9]{20,}|github_pat_\w{20,}|AKIA[0-9A-Z]{16}|AIza[\w-]{35}|xox[abprs]-[\w-]{10,}|glpat-[\w-]{20,}|npm_[A-Za-z0-9]{36})/],
  ['clé privée', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ['secret écrit en clair', /["']?(?:api[_-]?key|token|secret|password)["']?\s*[:=]\s*["'][^"'\s<>{}$]{8,}["']/i],
  ['chemin de dossier personnel', /(?:[A-Za-z]:[\\/]+Users[\\/]+|\/[A-Za-z]\/Users\/|(?<![\w.~])\/(?:home|Users)\/)(?!you\b|me\b|runner)[\w.-]+/i],
  ['adresse email', /\b[\w.+-]+@(?!example\.(?:com|org)\b|users\.noreply\.github\.com\b)[\w-]+(?:\.[\w-]+)*\.[a-z]{2,}\b/i],
];

// Rend [{ line, what }] sans le texte trouvé, pour ne jamais répéter un secret.
export function scanText(text, privateTerms = []) {
  return text.split(/\r?\n/).flatMap((content, i) => {
    const found = PATTERNS.filter(([, re]) => re.test(content)).map(([what]) => what);
    const lower = content.toLowerCase();
    if (privateTerms.some((t) => lower.includes(t.toLowerCase()))) found.push('mot privé');
    return found.map((what) => ({ line: i + 1, what }));
  });
}

// Dans les octets compressés d'une image, un mot privé court apparaît par hasard. Ne garde
// que les suites d'au moins 8 caractères lisibles, une par ligne : les métadonnées y sont.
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
    for (const { what } of scanText(f, terms)) report(f, `${what} dans le nom du fichier`);
    if (/(^|\/)(\.env|\.credentials\.json|settings\.local\.json)$/.test(f)) report(f, 'ne doit jamais être suivi par git');
    if (f.endsWith('.json')) { try { JSON.parse(text); } catch (e) { report(f, `JSON invalide (${e.message})`); } }
    // PowerShell 5.1 lit mal les caractères non ASCII d'un script sans BOM.
    if (f.endsWith('.ps1') && /[^\x00-\x7F]/.test(text)) report(f, 'doit être en ASCII pur pour PowerShell 5.1');
    if (f.endsWith('.md')) {
      for (const [, link] of text.matchAll(/\]\((?!https?:|#|mailto:)([^)#\s]+)/g)) {
        if (!fs.existsSync(path.join(root, path.dirname(f), link))) report(f, `lien cassé vers ${link}`);
      }
    }
    if (/\/skills\/[^/]+\/SKILL\.md$/.test(f) || /\/agents\/[^/]+\.md$/.test(f)) {
      const meta = frontmatter(text);
      const name = f.endsWith('SKILL.md') ? path.basename(path.dirname(f)) : path.basename(f, '.md');
      if (!meta?.description) report(f, "il manque une description dans l'en-tête");
      else if (meta.description.length > 1536) report(f, 'la description dépasse 1536 caractères et serait coupée');
      if (meta?.name !== name) report(f, `le nom dans l'en-tête doit être « ${name} »`);
    }
  }

  // Réglages : seulement des clés choisies exprès, aucune règle allow, chaque script de hook présent.
  const packs = fs.readdirSync(path.join(root, 'optional'));
  for (const name of packs) if (!has(`optional/${name}/README.md`)) report(`optional/${name}`, 'il manque un README.md');
  const sources = [['claude/settings.json', ['claude']],
    ...packs.filter((p) => has(`optional/${p}/settings.json`)).map((p) => [`optional/${p}/settings.json`, ['claude', `optional/${p}/files`]])];
  for (const [file, folders] of sources) {
    let settings;
    try { settings = JSON.parse(read(file)); } catch { continue; } // déjà signalé plus haut
    for (const key of Object.keys(settings)) {
      if (!['$schema', 'permissions', 'hooks'].includes(key)) report(file, `clé inattendue « ${key} » : vérifiez la documentation officielle, puis ajoutez-la à scripts/check.mjs`);
    }
    if (settings.permissions?.allow) report(file, 'ne doit pas ajouter de règle allow');
    for (const [, script] of JSON.stringify(settings).matchAll(/\{\{CLAUDE_DIR\}\}\/([^"]+)"/g)) {
      if (!folders.some((d) => has(`${d}/${script}`))) report(file, `script de hook introuvable : ${script}`);
    }
  }
  const deny = JSON.parse(read('claude/settings.json')).permissions.deny;
  for (const rule of ['Read(//**/.env)', 'Read(~/.ssh/**)', ...['Bash', 'PowerShell'].flatMap((t) => [`${t}(git push --force *)`, `${t}(git reset --hard *)`, `${t}(git add -A *)`])]) {
    if (!deny.includes(rule)) report('claude/settings.json', `règle deny manquante : ${rule}`);
  }
  if (read('claude/CLAUDE.md').split('\n').length > 40) report('claude/CLAUDE.md', 'doit rester sous 40 lignes');
  return { problems, count: files.length, terms: terms.length };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const { problems, count, terms } = runChecks();
  for (const p of problems) console.error(`ÉCHEC ${p}`);
  console.log(`${count} fichiers contrôlés, ${problems.length} problème(s), ${terms} mot(s) privé(s) chargé(s).`);
  process.exitCode = problems.length ? 1 : 0;
}
