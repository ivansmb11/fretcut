// Serve only the editor, even when a user keeps recordings alongside the code.
const { createServer } = require('node:http');
const { readFile } = require('node:fs/promises');
const { extname, join } = require('node:path');
const types = {
  '.js': 'text/javascript',
  '.html': 'text/html',
  '.css': 'text/css',
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml',
};
const port = Number(process.env.PORT || 4173);
createServer(async (req, res) => {
  const path = req.url.split('?')[0];
  const file = path === '/' ? 'index.html' : path.slice(1);
  try {
    if (!/^(index\.html|style\.css|icon\.svg|(?:vendor|src)\/[a-zA-Z0-9-]+\.(?:js|woff2))$/.test(file))
      throw Error();
    const data = await readFile(join(__dirname, file));
    res.writeHead(200, { 'Content-Type': types[extname(file)], 'Cache-Control': 'no-cache' });
    res.end(data);
  } catch {
    res.writeHead(404).end();
  }
}).listen(port, '127.0.0.1', () => console.log('Fretcut at http://127.0.0.1:' + port));
