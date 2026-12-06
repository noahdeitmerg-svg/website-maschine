// Cloudflare Pages: one project per site. wrangler for uploads, REST API for projects and domains.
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
  requireCloudflare();
  await ensureProject(name);
  const r = spawnSync(join(ROOT, 'node_modules', '.bin', 'wrangler'),
    ['pages', 'deploy', dir, '--project-name', name, '--branch', 'main', '--commit-dirty=true'], {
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
