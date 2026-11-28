import { payQrPng, readPayQrToken } from "@/lib/server/pay-qr";

export const dynamic = "force-dynamic";

/**
 * GET /api/qr/<token>.png: the QR code image in the "match finalized" WhatsApp message.
 * Meta downloads it when sending. Only signed, unexpired tokens make an image.
 */
export async function GET(_: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  const data = file.endsWith(".png") ? readPayQrToken(file.slice(0, -4)) : null;
  if (!data) return new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
  const png = await payQrPng(data);
  return new Response(new Uint8Array(png), {
    headers: {
      "Content-Type": "image/png",
      "Cache-Control": "private, max-age=3600",
      "X-Robots-Tag": "noindex",
      "Referrer-Policy": "no-referrer",
    },
  });
}
