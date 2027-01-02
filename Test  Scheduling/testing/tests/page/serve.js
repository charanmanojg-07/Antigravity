// node tests/page/serve.js - opens the imitated V-Tools page at http://localhost:8766/classroom-bulk-test-scheduling.html?all . Nothing leaves this computer.
const http = require('http'), fs = require('fs'), path = require('path');
http.createServer((q, r) => {
  const url = q.url.split(/[?#]/)[0], ext = url.match(/^\/chrome-extension\/(\w+\.js)$/), own = url.match(/^\/([\w-]+\.(?:js|html))$/);
  const file = ext ? path.join(__dirname, '../../chrome-extension', ext[1]) : own && path.join(__dirname, own[1]);
  if (!file || ext?.[1] === 'writer.js' || !fs.existsSync(file)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': file.endsWith('.js') ? 'text/javascript; charset=utf-8' : 'text/html; charset=utf-8', 'cache-control': 'no-store' });
  r.end(fs.readFileSync(file));
}).listen(8766, '127.0.0.1');
