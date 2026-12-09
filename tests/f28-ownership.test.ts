import { execFile } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { describeSheetAccess } from '../scripts/google-api';

// F28: the ownership-transfer experiment on the test server reads who owns the bound sheet (counts only, never addresses).
describe('the sheet access line of a deploy', () => {
  it('before a transfer: the deploying account owns it', () => {
    expect(describeSheetAccess({ ownedByMe: true, capabilities: { canEdit: true }, permissions: [{ type: 'user', role: 'owner' }] }))
      .toBe('sheet access: owned by the deploying account=yes, it can edit=yes, access: owner 1, pending owner=0');
  });
  it('a pending transfer and after it: another account owns it, the deploying account is a writer', () => {
    expect(describeSheetAccess({ ownedByMe: true, capabilities: { canEdit: true }, permissions: [{ role: 'owner' }, { type: 'user', role: 'writer', pendingOwner: true }] }))
      .toContain('access: owner 1, writer 1, pending owner=1');
    expect(describeSheetAccess({ ownedByMe: false, capabilities: { canEdit: true }, permissions: [{ role: 'owner' }, { role: 'writer' }, { type: 'anyone', role: 'reader' }] }))
      .toBe('sheet access: owned by the deploying account=no, it can edit=yes, access: owner 1, writer 1, reader(anyone) 1, pending owner=0');
  });
  it('a list it may not read says so', () => {
    expect(describeSheetAccess({ ownedByMe: false, capabilities: { canEdit: false } })).toContain('access: not readable');
  });
});

/** Runs the live test against a local server that answers every request with a Google-like sign-in page. */
async function liveTestAgainstSignInPage(existed: boolean | undefined): Promise<{ code: number; out: string }> {
  const server = createServer((_req, res) => {
    res.writeHead(403, { 'Content-Type': 'text/html' });
    res.end('<html><title>Sign in - Google Accounts</title><body>accounts.google.com</body></html>');
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const port = (server.address() as { port: number }).port;
  const dir = mkdtempSync(join(tmpdir(), 'live-'));
  writeFileSync(join(dir, 'server-test.json'), JSON.stringify({ url: `http://127.0.0.1:${port}/exec`, build: 'abc1234', ...(existed === undefined ? {} : { existed }) }));
  try {
    return await new Promise((resolve) => {
      const env: NodeJS.ProcessEnv = { ...process.env, RUNNER_TEMP: dir, FIXED_KEY: 'k'.repeat(40), NO_PROXY: '127.0.0.1', no_proxy: '127.0.0.1' };
      delete env.LIVE_URL;
      delete env.LIVE_KEY;
      execFile('npx', ['tsx', 'scripts/live-test.ts'], { env }, (err, stdout) =>
        resolve({ code: err ? ((err as { code?: number }).code ?? 1) : 0, out: stdout }));
    });
  } finally {
    server.close();
  }
}

describe('the live test and a sign-in page', () => {
  it('a server created in this run (never approved yet) is only pending', async () => {
    const r = await liveTestAgainstSignInPage(false);
    expect(r.out).toContain('PENDING');
    expect(r.code).toBe(0);
  }, 60_000);
  it('a server that existed before (approved) and now shows a sign-in page fails: it lost its access', async () => {
    const r = await liveTestAgainstSignInPage(true);
    expect(r.out).toContain('lost access');
    expect(r.code).toBe(1);
  }, 60_000);
});
