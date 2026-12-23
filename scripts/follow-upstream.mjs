// Moves the pins to the latest releases of what this repository ports: purchases-hybrid-common (the native layer both
// plugins call) and purchases-capacitor / -ui (the bridge they are a port of, and the reference of the parity test).
// Run by scripts/follow-upstream.sh (writer-server runs it every day). Changes nothing when both are up to date; prints what it moved, with
// upstream's bridge diff, as the pull request's body.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const run = (cmd, args, options = {}) =>
  execFileSync(cmd, args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, ...options }).trim();
const read = (path) => readFileSync(path, 'utf8');
const readJson = (path) => JSON.parse(read(path));
const writeJson = (path, value) => writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`);
const published = (name, version) => {
  try {
    return run('npm', ['view', `${name}@${version}`, 'version'], { stdio: 'pipe' }) === version;
  } catch {
    return false;
  }
};

const CRATES = ['purchases-tauri', 'purchases-tauri-ui'];
const CAPACITOR = ['@revenuecat/purchases-capacitor', '@revenuecat/purchases-capacitor-ui'];
const TYPES = '@revenuecat/purchases-typescript-internal-esm';
const MAPPINGS = '@revenuecat/purchases-js-hybrid-mappings';

const phc = /purchases-hybrid-common\.git", exact: "([\d.]+)"/.exec(
  read('crates/purchases-tauri/ios/Package.swift'),
)[1];
const root = readJson('package.json');
const capacitor = root.devDependencies[CAPACITOR[0]];

// A release is taken only once its npm packages are out too
// GitHub's API by fetch, not gh: writer-server's daily run has no gh (scripts/follow-upstream.sh)
const latestRelease = async (repo) => {
  const token = process.env.GH_TOKEN || process.env.GITHUB_TOKEN;
  const res = await fetch(`https://api.github.com/repos/${repo}/releases/latest`, {
    headers: {
      accept: 'application/vnd.github+json',
      'user-agent': 'purchases-tauri-follow-upstream',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
  });
  if (!res.ok) throw new Error(`GitHub ${res.status} releases/latest of ${repo}`);
  return (await res.json()).tag_name;
};
let nextPhc = await latestRelease('RevenueCat/purchases-hybrid-common');
if (![TYPES, MAPPINGS].every((name) => published(name, nextPhc))) nextPhc = phc;
let nextCapacitor = run('npm', ['view', CAPACITOR[0], 'version']);
if (!published(CAPACITOR[1], nextCapacitor)) nextCapacitor = capacitor;

if (nextPhc === phc && nextCapacitor === capacitor) {
  console.log(`up to date: purchases-hybrid-common ${phc}, purchases-capacitor ${capacitor}`);
  process.exit(0);
}

for (const crate of CRATES) {
  const swift = `crates/${crate}/ios/Package.swift`;
  writeFileSync(swift, read(swift).replace(`.git", exact: "${phc}"`, `.git", exact: "${nextPhc}"`));
  const gradle = `crates/${crate}/android/build.gradle.kts`;
  writeFileSync(gradle, read(gradle).replace(/(purchases-hybrid-common(?:-[a-z]+)*):[\d.]+/g, `$1:${nextPhc}`));
  const path = `crates/${crate}/package.json`;
  const pkg = readJson(path);
  for (const name of [TYPES, MAPPINGS]) if (pkg.dependencies[name]) pkg.dependencies[name] = nextPhc;
  writeJson(path, pkg);
}
for (const name of CAPACITOR) root.devDependencies[name] = nextCapacitor;
// The Capacitor packages pin the types of an older common release, so two copies would be installed and the API
// testers would not compile: one version for all, the common layer's
root.overrides = { ...root.overrides, [TYPES]: nextPhc };
writeJson('package.json', root);
// npm keeps the old placements in package-lock.json, which leaves two copies of the types (the override unused) and
// moves the web packages under the crate, out of the unit tests' mock: let it place RevenueCat's packages anew
const lock = readJson('package-lock.json');
for (const key of Object.keys(lock.packages)) {
  if (key.includes('node_modules/@revenuecat/')) delete lock.packages[key];
}
writeJson('package-lock.json', lock);

console.log(`purchases-hybrid-common ${phc} -> ${nextPhc}, purchases-capacitor ${capacitor} -> ${nextCapacitor}`);
console.log(`
- [purchases-hybrid-common ${nextPhc}](https://github.com/RevenueCat/purchases-hybrid-common/releases/tag/${nextPhc})
- [purchases-capacitor ${nextCapacitor}](https://github.com/RevenueCat/purchases-capacitor/releases/tag/${nextCapacitor})

Before merging: port what changed in the Capacitor bridge (the diff below) to the Swift / Kotlin plugins, and raise the
version (docs/WORKFLOW.md §2, §6).`);

if (nextCapacitor !== capacitor) {
  const dir = mkdtempSync(join(tmpdir(), 'capacitor-'));
  run('git', ['clone', '--quiet', 'https://github.com/RevenueCat/purchases-capacitor.git', dir], { stdio: 'pipe' });
  const paths = ['', 'purchases-capacitor-ui/'].flatMap((p) => [`${p}src`, `${p}ios/Sources`, `${p}android/src/main`]);
  const diff = run('git', ['-C', dir, 'diff', capacitor, nextCapacitor, '--', ...paths]);
  // GitHub rejects a body over 65536 characters
  console.log(`\n\`\`\`diff\n${diff.slice(0, 55000)}\n\`\`\``);
}
