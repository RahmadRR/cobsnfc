import QRCode from "qrcode";
import { BASE_URL } from "./config.js";
import { send } from "./http.js";
import type { ServerResponse } from "node:http";

// Default: isi QR = /<token> (SAMA dengan URL di chip NFC).
// type=review: isi QR = /<token>?r=1 (langsung ke form ulasan Google).
export async function sendQr(res: ServerResponse, token: string, format: "svg" | "png", type: string): Promise<void> {
  const text = type === "review" ? `${BASE_URL}/${token}?r=1` : `${BASE_URL}/${token}`;
  if (format === "png") {
    const buf = await QRCode.toBuffer(text, { type: "png", width: 600, margin: 2 });
    send(res, 200, buf, "image/png");
  } else {
    const svg = await QRCode.toString(text, { type: "svg", margin: 2 });
    send(res, 200, svg, "image/svg+xml");
  }
}
