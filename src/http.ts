import type { IncomingMessage, ServerResponse } from "node:http";
import type { Session } from "./auth.js";

export interface Ctx {
  req: IncomingMessage;
  res: ServerResponse;
  url: URL;
  path: string;
  method: string;
  head: boolean;
  ip: string;
  session: Session | null;
  form: () => Promise<URLSearchParams>;
}

const BASE_HEADERS = {
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "same-origin",
};

export function send(res: ServerResponse, status: number, body: string | Buffer, type = "text/html; charset=utf-8"): void {
  res.writeHead(status, { ...BASE_HEADERS, "Content-Type": type });
  res.end(body);
}

export const json = (res: ServerResponse, status: number, data: unknown): void =>
  send(res, status, JSON.stringify(data), "application/json; charset=utf-8");

export function redirect(res: ServerResponse, location: string): void {
  res.writeHead(302, { ...BASE_HEADERS, Location: location });
  res.end();
}

export function readForm(req: IncomingMessage): Promise<URLSearchParams> {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks: Buffer[] = [];
    req.on("data", (c: Buffer) => {
      size += c.length;
      if (size > 50_000) {
        reject(new Error("body terlalu besar"));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on("end", () => resolve(new URLSearchParams(Buffer.concat(chunks).toString("utf8"))));
    req.on("error", reject);
  });
}

// Pesan sukses/gagal setelah redirect (?ok=...&err=...)
export const withMsg = (path: string, kind: "ok" | "err", msg: string): string =>
  `${path}${path.includes("?") ? "&" : "?"}${kind}=${encodeURIComponent(msg)}`;
