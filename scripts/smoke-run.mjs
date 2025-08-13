#!/usr/bin/env node
import http from 'node:http';
import { spawn } from 'node:child_process';

const port = 5173;

const html = `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>Sightline Dev</title>
    <style>
      :root {
        --brand: #4f46e5;
        --bg: #f8fafc;
      }
      body { font-family: system-ui, sans-serif; margin: 2rem; background: var(--bg); }
      h1 { color: var(--brand); }
      .btn { display: inline-block; padding: 8px 12px; background: #111827; color: white; border-radius: 6px; }
    </style>
  </head>
  <body>
    <h1>Sightline Dev</h1>
    <h2>Subhead</h2>
    <button class="btn">Button</button>
    <div role="heading" aria-level="3">ARIA Heading</div>
  </body>
</html>`;

const server = http.createServer((req, res) => {
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
  res.end(html);
});

function runCapture() {
  return new Promise((resolve) => {
    const args = ['dist/bin/sightline-capture.js','run','--url',`http://localhost:${port}`,'--out','artifacts/test1','--selectors','h1'];
    const proc = spawn('node', args, { stdio: 'inherit' });
    proc.on('close', (code) => resolve(code ?? 1));
  });
}

server.listen(port, async () => {
  try {
    const code = await runCapture();
    server.close(() => process.exit(code ?? 0));
  } catch (err) {
    console.error(err);
    server.close(() => process.exit(1));
  }
});
