"use client";

import { ProofView } from "@/components/ProofView";
import { adminViewProof } from "@/lib/actions/reports";

/** "Open payment screenshot" for a dispute that shared it (section T): logged, player and captain told. */
export function AdminProof({ reportId }: { reportId: string }) {
  return <ProofView variant="link" label="Open payment screenshot" load={() => adminViewProof(reportId)} />;
}
