import { apiRoute } from "@/lib/server/api";
import { handleProofUpload } from "@/lib/server/payment-proof";

export const dynamic = "force-dynamic";

/**
 * POST /api/v1/payments/screenshot (multipart: file, team, hash): the app uploads a payment
 * screenshot; answers { path } to pass to claim_payment(p_proof) or replace_payment_proof.
 * The file is checked and re-drawn on the server (src/lib/server/payment-proof.ts).
 */
export const POST = apiRoute(async (request, { supabase }) => handleProofUpload(supabase, request));
