# sightline-capture

A fast, capture-only CLI + MCP-ish tool. Just "eyes": screenshot, DOM, a11y tree, CSS variables, and optional computed styles for selectors.

## Requirements

- Node.js >= 20 (check with `node -v`)
- Dependencies: `npm install`
- Browsers: `npx playwright install chromium`

## Install

```bash
npm i -g sightline-capture
# or run locally
npm i
npm run build
```

## CLI

```bash
sightline-capture run \
  --url http://localhost:3000 \
  --out artifacts/run1 \
  --selectors "h1,.btn,[role=heading]" \
  --viewport "1280x900" \
  --fullpage \
  --wait networkidle \
  --timeout 15000 \
  --json
```

- **--url <string>**: required
- **--out <dir>**: required
- **--selectors "h1,.btn"**: optional
- **--viewport "WxH"**: default 1280x900
- **--fullpage**: default true
- **--wait**: one of networkidle|load|domcontentloaded, default networkidle
- **--timeout <ms>**: default 15000
- **--json**: output machine-readable JSON
- **--quiet**: minimal output

## Artifacts
All artifacts are written under `--out`:

- `screenshot.png`
- `dom.html`
- `a11y.json`
- `css-vars.json`
- `computed.json` (only if `--selectors` provided)
- `snapshot.json` (summary: url, timestamp, user agent, viewport, fullPage, artifact paths)

## Dev smoke test
A tiny Vite server is included for local testing.

```bash
npm run dev &
# in another shell once server is up on 5173
node dist/bin/sightline-capture.js run --url http://localhost:5173 --out artifacts/run1 --selectors "h1,h2"
```

## MCP (Model Context Protocol)

This package includes a minimal stdio MCP server exposing a `capture_page` tool.

Start the server:

```bash
node dist/mcp/server.js
```

It speaks JSON-RPC 2.0 over stdio with `Content-Length` framing (LSP-style). Supported methods:

- `initialize`
- `tools/list` (aka `list_tools`): advertises `capture_page`
- `tools/call` (aka `call_tool`): call with params:

```json
{
  "name": "capture_page",
  "arguments": {
    "url": "http://localhost:5173",
    "out": "artifacts/run1",
    "selectors": ["h1", ".btn"],
    "viewport": { "width": 1280, "height": 900 },
    "fullpage": true,
    "wait": "networkidle",
    "timeout": 15000
  }
}
```

The server returns the same summary as the CLI, including artifact paths.

## Using Sightline Capture in Your Project

This project integrates with **[Sightline Capture](E:\Projects\page-lens\sightline-capture)** to let the AI agent capture **screenshots, DOM, accessibility data, CSS variables, and computed styles** for any running page.  
Captured artifacts are stored locally and used by the agent to make safe, informed front-end changes.

### 1. Prerequisites

- Node.js (same version used in this repo — run `node -v`)
- A working build of Sightline Capture (from its repo: `npm install && npm run build`)
- Your target app running locally (e.g., `http://localhost:3000`)

---

### 2. Add the capture script

Create `scripts/see.mjs` in your project root:

```js
import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";

const url = process.argv[2];
const selectorsCsv = process.argv[3] || "";
if (!url) {
  console.error("Usage: npm run see -- <APP_URL> [selectorsCsv]");
  process.exit(1);
}

const ts = new Date().toISOString().replace(/[:.]/g,"").replace("T","_").slice(0,15);
const outDir = resolve(`artifacts/run_${ts}`);
mkdirSync(outDir, { recursive: true });

const SIGHTLINE_DIR = "E:\\Projects\\page-lens\\sightline-capture";
const NODE = process.execPath;

const args = [
  "dist/bin/sightline-capture.js","run",
  "--url", url,
  "--out", outDir,
  "--json"
];
if (selectorsCsv) args.push("--selectors", selectorsCsv);

const child = spawn(NODE, args, {
  cwd: SIGHTLINE_DIR,
  stdio: ["ignore","pipe","inherit"],
  shell: false
});

let buf = "";
child.stdout.on("data", d => (buf += d));
child.on("error", (err) => {
  console.error("Failed to spawn Sightline:", err.message);
  process.exit(1);
});
child.on("close", (code) => {
  if (code !== 0) {
    console.error("Sightline exited with code", code);
    process.exit(code);
  }
  console.log(buf.trim());
});
 in package.json "scripts": {
  "see": "node scripts/see.mjs"
}
npm run see -- http://localhost:3000/yourpage artifacts will be saved in ./artifacts/run_<timestamp>/
  screenshot.png
  dom.html
  a11y.json
  css-vars.json
  computed.json   # present if selectors provided
  snapshot.json
```
