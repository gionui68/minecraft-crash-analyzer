import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('.', import.meta.url));
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };
const allowed = /^\/(?:web\/[\w.-]+|dist\/[\w.-]+\.js)$/;
const port = Number(process.env.PORT) || 4173;

createServer(async (request, response) => {
  const path = new URL(request.url, 'http://localhost').pathname;
  const target = path === '/' ? '/web/index.html' : path;
  if (!allowed.test(target)) { response.writeHead(404).end('Not found'); return; }
  try {
    const body = await readFile(join(root, normalize(target)));
    response.writeHead(200, { 'Content-Type': types[extname(target)] || 'application/octet-stream' }).end(body);
  } catch {
    response.writeHead(404).end('Not found');
  }
}).listen(port, '127.0.0.1', () => console.log(`Minecraft crash analyzer running at http://localhost:${port}`));
