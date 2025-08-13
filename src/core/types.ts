export type WaitUntil = "load" | "domcontentloaded" | "networkidle";

export type CaptureOptions = {
  url: string;
  outDir: string;
  selectors?: string[];
  viewport: { width: number; height: number };
  fullPage: boolean;
  waitUntil: WaitUntil;
  timeoutMs: number;
  quiet?: boolean;
  json?: boolean;
};

export type ArtifactPaths = {
  screenshot: string;
  dom: string;
  a11y: string;
  cssVars: string;
  computed?: string;
  snapshot: string;
};

export type SnapshotMeta = {
  url: string;
  timestamp: string;
  userAgent: string;
  viewport: { width: number; height: number };
  fullPage: boolean;
};

export type SnapshotSummary = {
  ok: boolean;
  artifacts: ArtifactPaths;
  meta: SnapshotMeta;
  error?: { message: string } | null;
};
