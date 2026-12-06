// Tiny static server for local tests: node tests/serve-fixtures.ts <dir> <port>
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { join, extname, normalize } from 'node:path';
const [dir = 'tests/fixtures/sites', port = '4599'] = process.argv.slice(2);
const types: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.json': 'application/json', '.xml': 'application/xml', '.txt': 'text/plain', '.woff2': 'font/woff2' };
export function serve(root: string, p: number) {
  return createServer(async (req, res) => {
    let path = normalize(decodeURIComponent((req.url ?? '/').split('?')[0])).replace(/^(\.\.[/\\])+/, '');
    let file = join(root, path);
    try { if ((await stat(file)).isDirectory()) file = join(file, 'index.html'); } catch { /* fallthrough */ }
    try {
      const body = await readFile(file);
      res.writeHead(200, { 'Content-Type': types[extname(file)] ?? 'application/octet-stream' }).end(body);
    } catch { res.writeHead(404).end('not found'); }
  }).listen(p);
}
if (process.argv[1]?.endsWith('serve-fixtures.ts')) { serve(dir, Number(port)); console.log(`serving ${dir} on ${port}`); }
