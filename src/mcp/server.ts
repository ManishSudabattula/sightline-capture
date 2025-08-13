#!/usr/bin/env node
import fs from "node:fs";
import { capturePage } from "../core/capture.js";
import { type WaitUntil } from "../core/types.js";

type JsonRpcId = number | string | null;
type JsonRpcRequest = { jsonrpc: "2.0"; id?: JsonRpcId; method: string; params?: any };
type JsonRpcResponse = { jsonrpc: "2.0"; id: JsonRpcId; result?: any; error?: { code: number; message: string; data?: any } };

function sendResponse(resp: JsonRpcResponse) {
  const payload = Buffer.from(JSON.stringify(resp));
  const headers = Buffer.from(`Content-Length: ${payload.length}\r\n\r\n`);
  fs.writeSync(1, headers);
  fs.writeSync(1, payload);
}

function sendError(id: JsonRpcId, code: number, message: string, data?: any) {
  sendResponse({ jsonrpc: "2.0", id, error: { code, message, data } });
}

function sendResult(id: JsonRpcId, result: any) {
  sendResponse({ jsonrpc: "2.0", id, result });
}

// Very small LSP/MCP-style framing parser: Content-Length headers with CRLFCRLF, then JSON body
let buffer = Buffer.alloc(0);
const stdin = process.stdin;
stdin.on("data", (chunk: Buffer) => {
  buffer = Buffer.concat([buffer, chunk]);
  while (true) {
    const headerEnd = buffer.indexOf("\r\n\r\n");
    if (headerEnd === -1) break;
    const header = buffer.slice(0, headerEnd).toString("utf8");
    const match = /Content-Length:\s*(\d+)/i.exec(header);
    if (!match) {
      // Drop invalid header
      buffer = buffer.slice(headerEnd + 4);
      continue;
    }
    const contentLength = Number(match[1]);
    const totalLength = headerEnd + 4 + contentLength;
    if (buffer.length < totalLength) break;
    const body = buffer.slice(headerEnd + 4, totalLength).toString("utf8");
    buffer = buffer.slice(totalLength);
    try {
      const req: JsonRpcRequest = JSON.parse(body);
      handleRequest(req).catch((err) => {
        sendError(req.id ?? null, -32000, err?.message ?? String(err));
      });
    } catch (err: any) {
      // malformed JSON
      sendError(null, -32700, "Parse error", { message: err?.message ?? String(err) });
    }
  }
});

stdin.on("end", () => process.exit(0));

async function handleRequest(req: JsonRpcRequest) {
  const id = req.id ?? null;
  if (!req.method) {
    sendError(id, -32600, "Invalid Request");
    return;
  }

  if (req.method === "initialize") {
    sendResult(id, {
      protocolVersion: "2024-11-05",
      serverInfo: { name: "sightline-capture", version: "0.1.0" },
      capabilities: { tools: {} },
    });
    return;
  }

  if (req.method === "tools/list" || req.method === "list_tools") {
    sendResult(id, {
      tools: [
        {
          name: "capture_page",
          description: "Capture screenshot, DOM, a11y tree, CSS vars, optional computed styles",
          inputSchema: {
            type: "object",
            properties: {
              url: { type: "string" },
              out: { type: "string" },
              selectors: { type: "array", items: { type: "string" } },
              viewport: {
                type: "object",
                properties: {
                  width: { type: "number" },
                  height: { type: "number" },
                },
                required: ["width", "height"],
              },
              fullpage: { type: "boolean" },
              wait: { type: "string", enum: ["networkidle", "load", "domcontentloaded"] },
              timeout: { type: "number" },
            },
            required: ["url", "out"],
          },
        },
      ],
    });
    return;
  }

  if (req.method === "tools/call" || req.method === "call_tool") {
    const params = req.params ?? {};
    const name: string = params.name;
    const args = params.arguments ?? {};
    if (name !== "capture_page") {
      sendError(id, -32601, `Unknown tool: ${name}`);
      return;
    }
    try {
      const summary = await capturePage({
        url: String(args.url),
        outDir: String(args.out),
        selectors: Array.isArray(args.selectors) ? args.selectors : undefined,
        viewport: args.viewport && typeof args.viewport === "object"
          ? { width: Number(args.viewport.width ?? 1280), height: Number(args.viewport.height ?? 900) }
          : { width: 1280, height: 900 },
        fullPage: args.fullpage === undefined ? true : Boolean(args.fullpage),
        waitUntil: (args.wait ?? "networkidle") as WaitUntil,
        timeoutMs: args.timeout ? Number(args.timeout) : 15000,
        json: true,
        quiet: true,
      });
      sendResult(id, summary);
    } catch (err: any) {
      sendError(id, -32000, err?.message ?? String(err));
    }
    return;
  }

  sendError(id, -32601, `Method not found: ${req.method}`);
}
