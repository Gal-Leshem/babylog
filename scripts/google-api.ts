import { readFileSync } from 'node:fs';

/** Gets a fresh access token from the clasp credential file (refresh-token grant). */
export async function accessToken(authFile: string): Promise<string> {
  const j = JSON.parse(readFileSync(authFile, 'utf8')) as { tokens?: { default?: Record<string, string> } } & Record<string, string>;
  const t = j.tokens?.default ?? (j as Record<string, string>);
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: t.client_id!, client_secret: t.client_secret!, refresh_token: t.refresh_token!, grant_type: 'refresh_token' }),
  });
  const body = (await res.json()) as { access_token?: string; error?: string };
  if (!body.access_token) throw new Error(`token refresh failed: ${body.error ?? res.status}`);
  return body.access_token;
}

interface EntryPoint {
  entryPointType?: string;
  webApp?: { entryPointConfig?: { access?: string; executeAs?: string } };
}
interface ApiDeployment {
  deploymentConfig?: { versionNumber?: number };
  entryPoints?: EntryPoint[];
}

/** One line per deployment: version and web app access settings. Never prints ids or URLs. */
export async function describeDeployments(authFile: string, scriptId: string): Promise<string[]> {
  const token = await accessToken(authFile);
  const res = await fetch(`https://script.googleapis.com/v1/projects/${scriptId}/deployments`, { headers: { Authorization: `Bearer ${token}` } });
  const body = (await res.json()) as { deployments?: ApiDeployment[]; error?: { message?: string } };
  if (!body.deployments) return [`deployments lookup failed: HTTP ${res.status} ${body.error?.message ?? ''}`];
  return body.deployments.map((d) => {
    const eps = (d.entryPoints ?? []).map((e) => `${e.entryPointType}${e.webApp ? `(access=${e.webApp.entryPointConfig?.access}, executeAs=${e.webApp.entryPointConfig?.executeAs})` : ''}`);
    return `deployment version=${d.deploymentConfig?.versionNumber ?? 'HEAD'} entryPoints=[${eps.join(', ')}]`;
  });
}

/** What Drive says about the sheet a script is bound to (F28: ownership transfer to a family). Never e-mail addresses. */
export interface SheetAccess {
  ownedByMe?: boolean;
  capabilities?: { canEdit?: boolean; canShare?: boolean };
  permissions?: { type?: string; role?: string; pendingOwner?: boolean }[];
}

/** One line, counts only: whether the deploying account still owns the sheet, can edit it, and who else has access. */
export function describeSheetAccess(f: SheetAccess): string {
  const yn = (b: boolean | undefined) => (b === undefined ? '?' : b ? 'yes' : 'no');
  const counts = new Map<string, number>();
  let pending = 0;
  for (const p of f.permissions ?? []) {
    const k = `${p.role ?? '?'}${p.type && p.type !== 'user' ? `(${p.type})` : ''}`;
    counts.set(k, (counts.get(k) ?? 0) + 1);
    if (p.pendingOwner) pending++;
  }
  const list = f.permissions ? [...counts].map(([k, n]) => `${k} ${n}`).join(', ') || 'none' : 'not readable';
  return `sheet access: owned by the deploying account=${yn(f.ownedByMe)}, it can edit=${yn(f.capabilities?.canEdit)}, access: ${list}, pending owner=${pending}`;
}

/** Reads the bound sheet's ownership with the clasp credential (scopes script.projects and drive.metadata.readonly). */
export async function sheetAccess(authFile: string, scriptId: string): Promise<string> {
  const token = await accessToken(authFile);
  const h = { headers: { Authorization: `Bearer ${token}` } };
  const p = await fetch(`https://script.googleapis.com/v1/projects/${scriptId}`, h);
  const proj = (await p.json()) as { parentId?: string; error?: { message?: string } };
  if (!proj.parentId) return `sheet access: project lookup failed: HTTP ${p.status} ${proj.error?.message ?? 'no parent sheet'}`;
  const fields = 'ownedByMe,capabilities(canEdit,canShare),permissions(type,role,pendingOwner)';
  const d = await fetch(`https://www.googleapis.com/drive/v3/files/${proj.parentId}?fields=${encodeURIComponent(fields)}`, h);
  const file = (await d.json()) as SheetAccess & { error?: { message?: string } };
  if (!d.ok) return `sheet access: Drive lookup failed: HTTP ${d.status} ${file.error?.message ?? ''}`;
  return describeSheetAccess(file);
}
