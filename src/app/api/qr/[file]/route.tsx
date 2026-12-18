import { ImageResponse } from "next/og";
import { payQrSvg, readPayQrToken } from "@/lib/server/pay-qr";

export const dynamic = "force-dynamic";

/** "Rs 273" or "Rs 409.50" (the picture's font has no ₹ sign). */
const rupees = (paise: number) =>
  "Rs " + (paise / 100).toLocaleString("en-IN", { minimumFractionDigits: paise % 100 ? 2 : 0, maximumFractionDigits: 2 });

/**
 * GET /api/qr/<token>.png: the QR code picture in the "match finalized" WhatsApp message.
 * Meta downloads it when sending. Only our own unexpired tokens make a picture (encrypted since
 * 18 Dec 2026; old signed ones until they expire). Wide (1200 x 628),
 * because WhatsApp shows a message's picture as a wide strip: a square QR would be cut off
 * in the chat (owner, 28 Nov 2026). Scanners find the code inside the picture.
 */
export async function GET(_: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  const d = file.endsWith(".png") ? readPayQrToken(file.slice(0, -4)) : null;
  if (!d) return new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
  const svg = await payQrSvg(d);
  const qr = `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
  const ref = /^CS-[0-9A-F]{6}/.exec(d.note)?.[0];
  const image = new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", background: "#ffffff", padding: "34px 64px", gap: 56 }}>
        {/* eslint-disable-next-line @next/next/no-img-element -- drawn into a PNG, not a page */}
        <img src={qr} width={560} height={560} alt="" />
        <div style={{ display: "flex", flexDirection: "column", color: "#0b0f14", flex: 1 }}>
          <div style={{ fontSize: 30, color: "#5b6573" }}>Pay with any UPI app</div>
          <div style={{ fontSize: 76, fontWeight: 700, marginTop: 8 }}>{rupees(d.amountPaise)}</div>
          <div style={{ fontSize: 40, marginTop: 6 }}>{`to ${d.payeeName.split(" ")[0]}`}</div>
          {ref && <div style={{ fontSize: 34, marginTop: 28, fontFamily: "monospace", letterSpacing: 2 }}>{ref}</div>}
          <div style={{ fontSize: 26, color: "#5b6573", marginTop: 30 }}>Save this picture, then in your UPI app tap Scan, then the gallery icon.</div>
          <div style={{ fontSize: 26, color: "#0a7a4d", marginTop: 18 }}>CricSplit</div>
        </div>
      </div>
    ),
    { width: 1200, height: 628 },
  );
  const png = new Uint8Array(await image.arrayBuffer());
  return new Response(png, {
    headers: {
      "Content-Type": "image/png",
      "Cache-Control": "private, max-age=3600",
      "X-Robots-Tag": "noindex",
      "Referrer-Policy": "no-referrer",
    },
  });
}
