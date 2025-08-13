#!/usr/bin/env node
import http from 'node:http';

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

server.listen(port, () => {
  console.log(`[dev] listening on http://localhost:${port}`);
});
