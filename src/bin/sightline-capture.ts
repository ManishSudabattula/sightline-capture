#!/usr/bin/env node
import { z } from "zod";
import path from "node:path";
import fs from "node:fs/promises";
import { capturePage } from "../core/capture.js";
import { type WaitUntil } from "../core/types.js";
import chalk from "chalk";

const runSchema = z.object({
  url: z.string().url("--url must be a valid URL"),
  out: z.string().min(1, "--out is required"),
  selectors: z.string().optional(),
  viewport: z.string().regex(/^\d+x\d+$/, "--viewport must be like 1280x900").default("1280x900"),
  fullpage: z.boolean().optional().default(true),
  wait: z.enum(["networkidle", "load", "domcontentloaded"]).default("networkidle"),
  timeout: z.coerce.number().int().positive().max(120000).default(15000),
  json: z.boolean().optional().default(false),
  quiet: z.boolean().optional().default(false),
});

function parseArgv(argv: string[]) {
  const args: Record<string, string | boolean> = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith("--")) continue;
    const key = a.slice(2);
    const next = argv[i + 1];
    if (next && !next.startsWith("--")) {
      args[key] = next;
      i++;
    } else {
      args[key] = true;
    }
  }
  return args;
}

function parseViewport(vp: string) {
  const [w, h] = vp.split("x");
  return { width: Number(w), height: Number(h) };
}

function printHumanOk(artifacts: any, meta: any) {
  console.log(chalk.green("✓ Capture complete"));
  console.log(`${chalk.bold("URL:")} ${meta.url}`);
  console.log(`${chalk.bold("User-Agent:")} ${meta.userAgent}`);
  console.log(`${chalk.bold("Viewport:")} ${meta.viewport.width}x${meta.viewport.height}`);
  console.log(`${chalk.bold("Artifacts:")}`);
  console.log(`  screenshot: ${artifacts.screenshot}`);
  console.log(`  dom:        ${artifacts.dom}`);
  console.log(`  a11y:       ${artifacts.a11y}`);
  console.log(`  css-vars:   ${artifacts.cssVars}`);
  if (artifacts.computed) console.log(`  computed:   ${artifacts.computed}`);
  console.log(`  snapshot:   ${artifacts.snapshot}`);
}

function printHumanErr(message: string) {
  console.error(chalk.red("✗ Capture failed:"), message);
}

async function ensureOutDir(dir: string) {
  await fs.mkdir(dir, { recursive: true });
}

function printHelpAndExit(exitCode = 0) {
  const usage = [
    "Usage:",
    "  sightline-capture run --url <url> --out <dir> [options]",
    "",
    "Options:",
    "  --url <string>           Page URL (required)",
    "  --out <dir>              Output directory (required)",
    "  --selectors \"h1,.btn\"   Optional comma-separated selectors for computed styles",
    "  --viewport 1280x900      Viewport WxH (default 1280x900)",
    "  --fullpage               Capture full page screenshot (default true)",
    "  --wait <event>           load | domcontentloaded | networkidle (default networkidle)",
    "  --timeout <ms>           Navigation timeout in ms (default 15000)",
    "  --json                   Machine-readable JSON output",
    "  --quiet                  Minimal output",
    "  --help                   Show this help",
  ].join("\n");
  console.log(usage);
  process.exit(exitCode);
}

async function main() {
  const [,, cmd, ...rest] = process.argv;
  if (!cmd || cmd === "help" || cmd === "--help" || cmd === "-h") {
    printHelpAndExit(0);
  }
  if (cmd !== "run") {
    printHelpAndExit(1);
  }

  const parsedFlags = parseArgv(rest);
  const result = runSchema.safeParse({
    url: parsedFlags.url,
    out: parsedFlags.out,
    selectors: parsedFlags.selectors as string | undefined,
    viewport: (parsedFlags.viewport as string | undefined) ?? "1280x900",
    fullpage: parsedFlags.fullpage === undefined ? true : Boolean(parsedFlags.fullpage),
    wait: (parsedFlags.wait as any) ?? "networkidle",
    timeout: parsedFlags.timeout as any,
    json: parsedFlags.json ? true : false,
    quiet: parsedFlags.quiet ? true : false,
  });

  if (!result.success) {
    const msg = result.error.issues.map(i => `${i.message}`).join("\n");
    if (parsedFlags.json) {
      console.log(JSON.stringify({ ok: false, error: { message: msg } }));
    } else {
      printHumanErr(msg);
    }
    process.exit(1);
  }

  const flags = result.data;

  const outDir = path.resolve(process.cwd(), flags.out);
  await ensureOutDir(outDir);

  const selectors = flags.selectors ? flags.selectors.split(",") : undefined;
  const vp = parseViewport(flags.viewport);

  const summary = await capturePage({
    url: flags.url,
    outDir,
    selectors,
    viewport: vp,
    fullPage: flags.fullpage,
    waitUntil: flags.wait as WaitUntil,
    timeoutMs: flags.timeout,
    json: flags.json,
    quiet: flags.quiet,
  });

  if (flags.json) {
    console.log(JSON.stringify({ ok: summary.ok, artifacts: summary.artifacts, meta: summary.meta, error: summary.error ?? null }, null, 2));
    process.exit(summary.ok ? 0 : 1);
  }

  if (!flags.quiet) {
    if (summary.ok) {
      printHumanOk(summary.artifacts, summary.meta);
    } else {
      printHumanErr(summary.error?.message ?? "Unknown error");
    }
  }

  process.exit(summary.ok ? 0 : 1);
}

main().catch((err) => {
  printHumanErr(err?.message ?? String(err));
  process.exit(1);
});
