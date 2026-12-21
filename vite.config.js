import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'vite';

// Your own recorded skip calls live in ./voice as WAV files (off-1.wav, green-curl-2.wav, ...).
// The dev server lists, serves, saves and deletes them, so recordings made in the game are
// written straight into the project folder and travel with any copy of it.
const DIR = path.resolve('voice');
const FILE = /^[a-z]+(-[a-z]+)*-[1-3]\.wav$/;

function list() {
  const out = {};
  if (!fs.existsSync(DIR)) return out;
  for (const f of fs.readdirSync(DIR).sort()) {
    if (!FILE.test(f)) continue;
    const id = f.replace(/-[1-3]\.wav$/, '');
    (out[id] ||= []).push(f);
  }
  return out;
}

function voice() {
  return {
    name: 'curlybroom-voice',
    configureServer(server) {
      server.middlewares.use('/voice', (req, res) => {
        const url = new URL(req.url, 'http://x');
        const name = decodeURIComponent(url.pathname.replace(/^\//, ''));
        if (req.method === 'GET' && (name === '' || name === 'index.json')) {
          res.setHeader('Content-Type', 'application/json'); res.setHeader('Cache-Control', 'no-store');
          return res.end(JSON.stringify(list()));
        }
        if (!FILE.test(name)) { res.statusCode = 400; return res.end('bad name'); }
        const file = path.join(DIR, name);
        if (req.method === 'GET') {
          if (!fs.existsSync(file)) { res.statusCode = 404; return res.end(); }
          res.setHeader('Content-Type', 'audio/wav'); res.setHeader('Cache-Control', 'no-store');
          return fs.createReadStream(file).pipe(res);
        }
        if (req.method === 'DELETE') {
          if (fs.existsSync(file)) fs.unlinkSync(file);
          return res.end('ok');
        }
        if (req.method === 'POST') {
          const chunks = [];
          let size = 0;
          req.on('data', c => { size += c.length; if (size < 5e6) chunks.push(c); });
          req.on('end', () => {
            if (size >= 5e6) { res.statusCode = 413; return res.end('too big'); }
            fs.mkdirSync(DIR, { recursive: true });
            fs.writeFileSync(file, Buffer.concat(chunks));
            res.end('ok');
          });
          return;
        }
        res.statusCode = 405; res.end();
      });
    },
  };
}

// For the web build: copy the recordings next to the game and write the list the game reads.
function voiceBuild() {
  let outDir;
  return {
    name: 'curlybroom-voice-build', apply: 'build',
    configResolved(c) { outDir = path.resolve(c.root, c.build.outDir); },
    closeBundle() {
      const idx = list(), dest = path.join(outDir, 'voice');
      fs.mkdirSync(dest, { recursive: true });
      for (const names of Object.values(idx)) for (const n of names) fs.copyFileSync(path.join(DIR, n), path.join(dest, n));
      fs.writeFileSync(path.join(dest, 'index.json'), JSON.stringify(idx));
    },
  };
}

export default defineConfig({
  base: './', // works at any address, e.g. mattberan.github.io/curlybroom/
  plugins: [voice(), voiceBuild()],
  server: { watch: { ignored: ['**/voice/**'] } },
});
