// Plain HTTP on :8080 serving one file: the mkcert PUBLIC CA root, so an iPhone can
// install it before it is able to trust anything we serve over HTTPS.
// Never serves rootCA-key.pem. Dev-only; stop it when the cert is installed.
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';

const pem = readFileSync(new URL('../certs/rootCA.crt', import.meta.url));

createServer((req, res) => {
  if (req.url?.startsWith('/rootCA')) {
    res.writeHead(200, {
      'content-type': 'application/x-x509-ca-cert',
      'content-disposition': 'attachment; filename="rootCA.crt"',
    });
    return res.end(pem);
  }
  res.writeHead(200, { 'content-type': 'text/html' });
  res.end('<meta name="viewport" content="width=device-width,initial-scale=1">'
    + '<h2>Quoteworthy dev CA</h2><p><a href="/rootCA.crt">Tap to install the certificate</a></p>');
}).listen(8080, '0.0.0.0', () => console.log('CA on http://192.168.100.131:8080 — Ctrl+C when done'));
