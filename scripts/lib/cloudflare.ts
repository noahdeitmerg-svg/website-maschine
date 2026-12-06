// Cloudflare Pages: one project per site. wrangler for uploads, REST API for projects and domains.
import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { config, ROOT } from './config.ts';

const API = 'https://api.cloudflare.com/client/v4';

async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API}/accounts/${config.cloudflare.accountId}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${config.cloudflare.token}`, 'Content-Type': 'application/json', ...(init.headers ?? {}) },
  });
  const body = (await res.json()) as { success: boolean; result: T; errors: { code: number; message: string }[] };
  if (!body.success) throw new Error(`Cloudflare ${path}: ${body.errors.map((e) => `${e.code} ${e.message}`).join('; ')}`);
  return body.result;
}

export function requireCloudflare(): void {
  if (!config.cloudflare.token || !config.cloudflare.accountId) throw new Error('CLOUDFLARE_API_TOKEN / CLOUDFLARE_ACCOUNT_ID fehlen in .env');
}

export async function ensureProject(name: string): Promise<void> {
  try {
    await api(`/pages/projects/${name}`);
  } catch {
    await api('/pages/projects', { method: 'POST', body: JSON.stringify({ name, production_branch: 'main' }) });
  }
}

/** Deploys a static dir; returns the stable URL https://<name>.pages.dev */
export async function deployDir(name: string, dir: string): Promise<string> {
  if (existsSync(join(dir, '.local-only'))) throw new Error('Diese Seite enthält Fotos des Ladens ohne Zustimmung – nur intern zeigen, nicht veröffentlichen (Regel 4).');
  requireCloudflare();
  await ensureProject(name);
  const r = spawnSync(process.execPath,
    [join(ROOT, 'node_modules', 'wrangler', 'bin', 'wrangler.js'), 'pages', 'deploy', dir, '--project-name', name, '--branch', 'main', '--commit-dirty=true'], {
      cwd: ROOT, encoding: 'utf8',
      env: { ...process.env, CLOUDFLARE_API_TOKEN: config.cloudflare.token, CLOUDFLARE_ACCOUNT_ID: config.cloudflare.accountId, WRANGLER_SEND_METRICS: 'false' },
    });
  if (r.status !== 0) throw new Error(`wrangler deploy fehlgeschlagen:\n${(r.stderr || r.stdout).slice(-1500)}`);
  return `https://${name}.pages.dev`;
}

export async function deleteProject(name: string): Promise<void> {
  requireCloudflare();
  await api(`/pages/projects/${name}`, { method: 'DELETE' });
}

export async function addDomain(project: string, domain: string): Promise<{ status: string }> {
  requireCloudflare();
  try {
    return await api(`/pages/projects/${project}/domains`, { method: 'POST', body: JSON.stringify({ name: domain }) });
  } catch (e) {
    if (/already/i.test((e as Error).message)) return domainStatus(project, domain);
    throw e;
  }
}

export async function domainStatus(project: string, domain: string): Promise<{ status: string }> {
  return api(`/pages/projects/${project}/domains/${domain}`);
}

// ---------- DNS zone for customer domains (customer only changes 2 nameservers at the registrar) ----------
async function zoneApi<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${config.cloudflare.token}`, 'Content-Type': 'application/json', ...(init.headers ?? {}) },
  });
  const body = (await res.json()) as { success: boolean; result: T; errors: { code: number; message: string }[] };
  if (!body.success) throw new Error(`Cloudflare ${path}: ${body.errors.map((e) => `${e.code} ${e.message}`).join('; ')}`);
  return body.result;
}

export type Zone = { id: string; name: string; status: string; name_servers: string[] };

export async function ensureZone(domain: string): Promise<Zone> {
  requireCloudflare();
  const found = await zoneApi<Zone[]>(`/zones?name=${encodeURIComponent(domain)}&account.id=${config.cloudflare.accountId}`);
  if (found[0]) return found[0];
  return zoneApi<Zone>('/zones', { method: 'POST', body: JSON.stringify({ name: domain, account: { id: config.cloudflare.accountId }, type: 'full', jump_start: true }) });
}

/** apex + www -> <project>.pages.dev (Cloudflare flattens the apex CNAME). Keeps existing MX/TXT (jump_start imports them). */
export async function pointZoneToPages(zone: Zone, project: string): Promise<void> {
  const target = `${project}.pages.dev`;
  const existing = await zoneApi<{ id: string; type: string; name: string }[]>(`/zones/${zone.id}/dns_records?per_page=100`);
  for (const host of [zone.name, `www.${zone.name}`]) {
    for (const r of existing.filter((x) => x.name === host && ['A', 'AAAA', 'CNAME'].includes(x.type))) {
      await zoneApi(`/zones/${zone.id}/dns_records/${r.id}`, { method: 'DELETE' });
    }
    await zoneApi(`/zones/${zone.id}/dns_records`, { method: 'POST', body: JSON.stringify({ type: 'CNAME', name: host, content: target, proxied: true, ttl: 1 }) });
  }
}
