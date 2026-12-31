import { createServer } from 'node:http';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

export async function write(site, file, body) {
  const target = path.join(site, file);
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, body);
}

// A static host: serve independent documents and let Rspress's 404 shell
// handle unknown bookmarks at their original URL (no server redirects).
export async function serve(t, mounts) {
  const mime = {
    '.html': 'text/html',
    '.js': 'text/javascript',
    '.css': 'text/css',
    '.json': 'application/json',
    '.png': 'image/png',
    '.xml': 'application/xml',
  };
  const server = createServer(async (req, res) => {
    const pathname = new URL(req.url, 'http://localhost').pathname;
    for (const [base, dir] of mounts) {
      if (!pathname.startsWith(base)) continue;
      const relative = pathname.slice(base.length);
      for (const file of [
        relative,
        relative + '.html',
        path.join(relative, 'index.html'),
        '404.html',
      ]) {
        try {
          const data = await readFile(path.join(dir, file));
          res.writeHead(file === '404.html' ? 404 : 200, {
            'Content-Type':
              mime[path.extname(file)] || 'application/octet-stream',
          });
          res.end(data);
          return;
        } catch (err) {
          if (
            err.code !== 'ENOENT' &&
            err.code !== 'EISDIR' &&
            err.code !== 'ENOTDIR'
          )
            throw err;
        }
      }
      break;
    }
    res.writeHead(404).end();
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  return 'http://127.0.0.1:' + server.address().port;
}
