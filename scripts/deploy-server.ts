import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { bundleHash, deployedAs, describeAs } from './deploy-skip';
import { familyEnv } from './families';
import { describeDeployments, sheetAccess } from './google-api';

/**
 * Deploys the Apps Script server (creates the sheet + script on first run).
 *   usage: tsx scripts/deploy-server.ts test|prod|family <id>
 * Needs CLASP_AUTH_DIR (folder with .clasprc.json). The test build also needs FIXED_KEY.
 * A family's server is a production build of its own (own sheet, script, address and key); see families.ts.
 * Ids are never printed; the script id is stored on the ci-status branch (envs/<env>.json).
 */
const [kind, familyId] = process.argv.slice(2);
if (kind !== 'test' && kind !== 'prod' && !(kind === 'family' && familyId)) throw new Error('usage: deploy-server.ts test|prod|family <id>');
const fam = kind === 'family' ? familyEnv(familyId!) : null;
const env = fam ? fam.env : kind;
const title = fam ? fam.title : env === 'test' ? 'BabyLog TEST' : 'BabyLog';
const authDir = process.env.CLASP_AUTH_DIR;
if (!authDir) throw new Error('CLASP_AUTH_DIR is not set');
const envFile = `.ci-status/envs/${env}.json`;
const outDir = process.env.RUNNER_TEMP ?? tmpdir();
const sha = (process.env.GITHUB_SHA ?? 'local').slice(0, 7);

const clasp = (...args: string[]): string =>
  execFileSync('node_modules/.bin/clasp', ['-A', join(authDir, '.clasprc.json'), ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });

const mask = (v: string) => console.log(`::add-mask::${v}`);

/** Describes the shape of a value without leaking its contents (for debugging blind). */
function shape(v: unknown): string {
  if (Array.isArray(v)) return `array(${v.length})[${v.length ? shape(v[0]) : ''}]`;
  if (v && typeof v === 'object') return `{${Object.entries(v).map(([k, x]) => `${k}:${shape(x)}`).join(',')}}`;
  return typeof v;
}

function json<T>(out: string): T {
  const start = out.search(/[[{]/);
  if (start < 0) throw new Error(`no JSON in clasp output (${out.length} chars)`);
  return JSON.parse(out.slice(start)) as T;
}

interface Deployment {
  deploymentId: string;
  versionNumber?: number;
  description?: string;
}

function listDeployments(): Deployment[] {
  const out = clasp('--json', 'list-deployments');
  const list = json<Deployment[]>(out);
  if (!Array.isArray(list)) throw new Error(`unexpected deployments shape: ${shape(list)}`);
  for (const d of list) if (d.deploymentId) mask(d.deploymentId);
  return list;
}

// 1. Find or create the script (a sheet with a bound script)
let scriptId: string | undefined;
if (existsSync(envFile)) scriptId = (JSON.parse(readFileSync(envFile, 'utf8')) as { scriptId?: string }).scriptId;
if (scriptId) mask(scriptId);

rmSync('.clasp.json', { force: true });
mkdirSync('apps-script/dist', { recursive: true });

if (!scriptId) {
  console.log(`creating "${title}" (sheet + bound script)`);
  const out = clasp('--json', 'create-script', '--type', 'sheets', '--title', title, '--rootDir', 'apps-script/dist');
  const created = json<{ scriptId?: string }>(out);
  if (!created.scriptId) throw new Error(`create-script returned no scriptId: ${shape(created)}`);
  scriptId = created.scriptId;
  mask(scriptId);
  mkdirSync('.ci-status/envs', { recursive: true });
  writeFileSync(envFile, JSON.stringify({ scriptId, title }, null, 2) + '\n');
  // Save the id immediately: a bound script cannot be found again by name.
  execFileSync('bash', ['scripts/status-branch.sh', 'publish', `server id: ${env}`], { stdio: 'inherit' });
  console.log('script created and its id saved');
} else {
  console.log(`using existing ${env} script`);
}
rmSync('.clasp.json', { force: true });

// 2. Build and push. The web app address (/exec) is embedded in the bundle so that printInstallCode()
// prints a working address; the first run has to create the deployment before the address exists.
const build = (execUrl: string) =>
  execFileSync('npx', ['tsx', 'scripts/build-server.ts', ...(env === 'test' ? ['--test'] : fam ? ['--family'] : [])], { stdio: 'inherit', env: { ...process.env, EXEC_URL: execUrl } });
const execUrlOf = (id: string) => `https://script.google.com/macros/s/${id}/exec`;
const push = () => console.log(clasp('push', '-f').trim().split('\n').slice(-3).join('\n'));
const hash = () => bundleHash(readFileSync('apps-script/dist/Code.js', 'utf8'), readFileSync('apps-script/dist/appsscript.json', 'utf8'), sha);
const redeploy = (id: string): Deployment => json<Deployment>(clasp('--json', 'create-deployment', '--deploymentId', id, '--description', describeAs(sha, hash())));
/** The build the web app answers from after this run: this commit's, or an older one when the server did not change. */
let servedBuild = sha;

writeFileSync('.clasp.json', JSON.stringify({ scriptId, rootDir: 'apps-script/dist' }) + '\n');
const webApps = listDeployments().filter((d) => d.versionNumber !== undefined && d.versionNumber !== null);
let deploymentId: string;
if (webApps.length > 0) {
  const current = webApps.sort((a, b) => (b.versionNumber ?? 0) - (a.versionNumber ?? 0))[0]!;
  build(execUrlOf(current.deploymentId));
  const was = deployedAs(current.description);
  if (was && was.hash === hash() && !process.env.FORCE_DEPLOY) {
    // the same server as the one already running: no push, no new version (Apps Script keeps only 200)
    deploymentId = current.deploymentId;
    servedBuild = was.build;
    console.log(`server unchanged since ${was.build}: no new version (version ${current.versionNumber ?? '?'} stays)`);
  } else {
    push();
    const d = redeploy(current.deploymentId);
    deploymentId = d.deploymentId || current.deploymentId;
    console.log(`redeployed existing web app deployment (version ${d.versionNumber ?? '?'})`);
  }
} else {
  build('');
  push();
  const out = clasp('--json', 'create-deployment', '--description', `babylog ${sha}`);
  const created = json<Deployment>(out);
  if (!created.deploymentId) throw new Error(`create-deployment returned no deploymentId: ${shape(created)}`);
  deploymentId = created.deploymentId;
  mask(deploymentId);
  console.log(`created web app deployment (version ${created.versionNumber ?? '?'}); embedding its address`);
  build(execUrlOf(deploymentId));
  push();
  const d = redeploy(deploymentId);
  console.log(`redeployed with the embedded address (version ${d.versionNumber ?? '?'})`);
}
mask(deploymentId);

// 3b. Diagnostics: what access settings does Google report for the deployments?
try {
  for (const line of await describeDeployments(join(authDir, '.clasprc.json'), scriptId)) console.log(line);
} catch (e) {
  console.log(`could not describe deployments: ${e instanceof Error ? e.message : String(e)}`);
}
// F28 (ownership transfer of a family's sheet, tried first on the test server): who owns the bound sheet now. Counts only.
try {
  console.log(await sheetAccess(join(authDir, '.clasprc.json'), scriptId));
} catch (e) {
  console.log(`sheet access: could not read: ${e instanceof Error ? e.message : String(e)}`);
}

// 4. Hand the (secret) URL to later steps of this job only
// `existed`: the web app was there before this run, so its owner approved it long ago and a sign-in page from it is a failure
writeFileSync(join(outDir, `server-${env}.json`), JSON.stringify({ url: `https://script.google.com/macros/s/${deploymentId}/exec`, build: servedBuild, existed: webApps.length > 0 }));
console.log(`${env} server deployed${servedBuild === sha ? '' : ` (unchanged since ${servedBuild})`}`);
