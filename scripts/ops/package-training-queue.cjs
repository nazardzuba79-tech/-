'use strict';
// Offline source release: verify both directions against the Git object database.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { execFileSync } = require('node:child_process');

const base = 'f8df954cec7875e7528ba3bd916d7ba942bbaffa';
const root = path.resolve(__dirname, '../..');
const destination = process.argv[2];
if (!destination) throw Error('Expected a new output directory');
const out = path.resolve(destination);
if (fs.existsSync(out)) throw Error('Output directory already exists');
const tmpRoot = fs.realpathSync(os.tmpdir());
const scratch = fs.mkdtempSync(path.join(tmpRoot, 'voltex-training-package-'));
const parent = path.dirname(out);
fs.mkdirSync(parent, {recursive:true});
const stage = fs.mkdtempSync(path.join(parent, '.training-release-'));
const git = (args, env = process.env) => execFileSync('git', args, { cwd: root, env, maxBuffer: 64 << 20 });
const rev = ref => git(['rev-parse', '--verify', ref]).toString().trim();
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
try {
  const head = rev('HEAD');
  git(['merge-base', '--is-ancestor', base, head]);
  const indexEnv = { ...process.env, GIT_INDEX_FILE: path.join(scratch, 'index') };
  git(['read-tree', base], indexEnv);
  const transition = (from, to, filename) => {
    const file = path.join(stage, filename);
    fs.writeFileSync(file, git(['diff', '--no-ext-diff', '--no-textconv', '--no-renames', '--binary', '--full-index', from, to]));
    git(['-c', 'core.autocrlf=false', 'apply', '--cached', '--whitespace=nowarn', file], indexEnv);
    if (git(['write-tree'], indexEnv).toString().trim() !== rev(to + '^{tree}'))
      throw Error('Unexpected reconstructed tree: ' + filename);
  };
  transition(base, head, 'install.patch');
  transition(head, base, 'rollback.patch');
  for (const name of ['RELEASE.md', 'schedule.csv', 'replay-manifest.json'])
    fs.writeFileSync(path.join(stage, name), git(['show', head + ':docs/qa/listing-queue/' + name]));
  const files = Object.fromEntries(fs.readdirSync(stage).sort().map(name => {
    const bytes = fs.readFileSync(path.join(stage, name));
    return [name, { bytes: bytes.length, sha256: hash(bytes) }];
  }));
  fs.writeFileSync(path.join(stage, 'manifest.json'), JSON.stringify({
    base, baseTree: rev(base + '^{tree}'), head, headTree: rev(head + '^{tree}'), files,
  }, null, 2) + '\n');
  fs.renameSync(stage, out);
  console.log(JSON.stringify({head, base, out, verifiedTreeTransitions: 2}));
} finally {
  if (path.dirname(stage) === parent && path.basename(stage).startsWith('.training-release-'))
    fs.rmSync(stage, {recursive:true, force:true});
  if (path.dirname(scratch) === tmpRoot && path.basename(scratch).startsWith('voltex-training-package-'))
    fs.rmSync(scratch, {recursive:true, force:true});
}
