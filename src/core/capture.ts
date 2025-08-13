import { chromium } from "playwright";
import fs from "node:fs/promises";
import path from "node:path";
import { type CaptureOptions, type SnapshotSummary } from "./types.js";

async function ensureDir(dir: string) {
  await fs.mkdir(dir, { recursive: true });
}

function parseSelectors(selectors?: string[]): string[] | undefined {
  if (!selectors) return undefined;
  return selectors.map((s) => s.trim()).filter(Boolean);
}

export async function capturePage(options: CaptureOptions): Promise<SnapshotSummary> {
  const { url, outDir, viewport, fullPage, waitUntil, timeoutMs } = options;
  const selectors = parseSelectors(options.selectors);
  await ensureDir(outDir);

  const screenshotPath = path.join(outDir, "screenshot.png");
  const domPath = path.join(outDir, "dom.html");
  const a11yPath = path.join(outDir, "a11y.json");
  const cssVarsPath = path.join(outDir, "css-vars.json");
  const computedPath = selectors && selectors.length > 0 ? path.join(outDir, "computed.json") : undefined;
  const snapshotPath = path.join(outDir, "snapshot.json");

  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();

  try {
    await page.goto(url, { waitUntil, timeout: timeoutMs });

    // Screenshot
    await page.screenshot({ path: screenshotPath, fullPage });

    // DOM HTML
    const html = await page.content();
    await fs.writeFile(domPath, html, "utf8");

    // A11y snapshot via Accessibility API
    const snapshot = await page.accessibility.snapshot();
    await fs.writeFile(a11yPath, JSON.stringify(snapshot ?? null, null, 2), "utf8");

    // CSS variables on :root
    const cssVars = await page.evaluate(() => {
      const result = {} as Record<string, string>;
      const root = document.documentElement;
      const styles = getComputedStyle(root);
      for (let i = 0; i < styles.length; i++) {
        const prop = styles[i];
        if (prop.startsWith("--")) {
          result[prop] = styles.getPropertyValue(prop).trim();
        }
      }
      return result;
    });
    await fs.writeFile(cssVarsPath, JSON.stringify(cssVars, null, 2), "utf8");

    // Computed styles for selectors
    if (computedPath && selectors && selectors.length > 0) {
      const computed = await page.evaluate((sels: string[]) => {
        function pickStyles(cs: CSSStyleDeclaration) {
          return {
            color: cs.color,
            fontSize: cs.fontSize,
            fontWeight: cs.fontWeight,
            lineHeight: cs.lineHeight,
            backgroundColor: cs.backgroundColor,
          };
        }
        const out: Array<{ selector: string; styles: Record<string, string> }> = [];
        for (const sel of sels) {
          const el = document.querySelector(sel);
          if (el) {
            const cs = getComputedStyle(el);
            out.push({ selector: sel, styles: pickStyles(cs) });
          }
        }
        return out;
      }, selectors);
      await fs.writeFile(computedPath, JSON.stringify(computed, null, 2), "utf8");
    }

    const userAgent = await page.evaluate(() => navigator.userAgent);
    const meta = {
      url,
      timestamp: new Date().toISOString(),
      userAgent,
      viewport,
      fullPage,
    };

    const artifacts = {
      screenshot: screenshotPath,
      dom: domPath,
      a11y: a11yPath,
      cssVars: cssVarsPath,
      computed: computedPath,
      snapshot: snapshotPath,
    };

    const summary: SnapshotSummary = { ok: true, artifacts, meta, error: null };
    await fs.writeFile(snapshotPath, JSON.stringify({ ...summary }, null, 2), "utf8");

    return summary;
  } catch (err: any) {
    const userAgent = context.browser() ? (await context.newPage().then(p=>p.evaluate(() => navigator.userAgent)).catch(()=>"")) : "";
    const meta = {
      url,
      timestamp: new Date().toISOString(),
      userAgent,
      viewport,
      fullPage,
    };

    const artifacts = {
      screenshot: screenshotPath,
      dom: domPath,
      a11y: a11yPath,
      cssVars: cssVarsPath,
      computed: computedPath,
      snapshot: snapshotPath,
    };

    const summary: SnapshotSummary = { ok: false, artifacts, meta, error: { message: err?.message ?? String(err) } };

    try { await fs.writeFile(snapshotPath, JSON.stringify(summary, null, 2), "utf8"); } catch {}

    return summary;
  } finally {
    await page.close().catch(() => {});
    await context.close().catch(() => {});
    await browser.close().catch(() => {});
  }
}
