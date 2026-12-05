// Minimal static server for the exported Expo web build with SPA fallback.
//
// Serves plain HTTP by default. Pass --cert/--key (or set TLS_CERT/TLS_KEY) to serve HTTPS
// instead, which is what a phone on the LAN needs before the browser will expose the
// microphone or register a service worker. See the mkcert steps in CLAUDE.md.
import { createServer as createHttpServer } from 'node:http';
import { createServer as createHttpsServer } from 'node:https';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';

const args = process.argv.slice(2);
const flag = (name) => {
  const i = args.indexOf(`--${name}`);
  return i === -1 ? undefined : args[i + 1];
};
const positional = args.filter((arg, i) => !arg.startsWith('--') && !args[i - 1]?.startsWith('--'));

const root = positional[0] ?? 'app/dist';
const port = Number(positional[1] ?? 8081);
const certPath = flag('cert') ?? process.env.TLS_CERT;
const keyPath = flag('key') ?? process.env.TLS_KEY;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.ico': 'image/x-icon', '.svg': 'image/svg+xml', '.ttf': 'font/ttf', '.woff2': 'font/woff2' };

if (Boolean(certPath) !== Boolean(keyPath)) {
  console.error(`serving over HTTPS needs both --cert and --key (missing ${certPath ? '--key' : '--cert'})`);
  process.exit(1);
}

const handler = async (req, res) => {
  const url = new URL(req.url ?? '/', 'http://x');
  let file = normalize(join(root, decodeURIComponent(url.pathname)));
  try {
    const s = await stat(file);
    if (s.isDirectory()) file = join(file, 'index.html');
    await stat(file);
  } catch {
    file = join(root, 'index.html');
  }
  try {
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' });
    res.end(body);
  } catch {
    res.writeHead(404);
    res.end('not found');
  }
};

const server = certPath
  ? createHttpsServer({ cert: await readFile(certPath), key: await readFile(keyPath) }, handler)
  : createHttpServer(handler);

server.listen(port, () => console.log(`static server on ${certPath ? 'https' : 'http'}://localhost:${port} serving ${root}`));
