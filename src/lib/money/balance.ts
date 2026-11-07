/**
 * A player's balance with one team.
 *
 *   balance = shares owed
 *           - expenses they paid for upfront
 *           - confirmed payments they made to the team
 *           - dues the captain wrote off
 *           + confirmed reimbursements the team paid back to them
 *
 * Positive: the player owes the team. Negative: the team owes the player.
 * Only finalized matches count; drafts are still being edited.
 */

export interface LedgerShare {
  playerId: string;
  amountPaise: number;
}

export interface LedgerExpense {
  paidBy: string;
  amountPaise: number;
}

export interface LedgerPayment {
  playerId: string;
  amountPaise: number;
  /** "in": player paid the team. "out": team paid the player back. */
  direction: "in" | "out";
  status: "claimed" | "confirmed" | "rejected";
  /** A write-off clears the balance but is never treated as a payment for the Pay Score. */
  method?: "upi" | "cash" | "write_off";
}

export interface PlayerBalance {
  playerId: string;
  owedPaise: number;
  paidUpfrontPaise: number;
  paidInPaise: number;
  writtenOffPaise: number;
  reimbursedPaise: number;
  /** Claimed but not yet confirmed by the treasurer. Not counted in balance. */
  pendingClaimsPaise: number;
  balancePaise: number;
}

export function computeBalances(
  shares: LedgerShare[],
  expenses: LedgerExpense[],
  payments: LedgerPayment[],
): Map<string, PlayerBalance> {
  const balances = new Map<string, PlayerBalance>();
  const get = (playerId: string) => {
    let b = balances.get(playerId);
    if (!b) {
      b = {
        playerId,
        owedPaise: 0,
        paidUpfrontPaise: 0,
        paidInPaise: 0,
        writtenOffPaise: 0,
        reimbursedPaise: 0,
        pendingClaimsPaise: 0,
        balancePaise: 0,
      };
      balances.set(playerId, b);
    }
    return b;
  };

  for (const s of shares) get(s.playerId).owedPaise += s.amountPaise;
  for (const e of expenses) get(e.paidBy).paidUpfrontPaise += e.amountPaise;
  for (const p of payments) {
    const b = get(p.playerId);
    if (p.status === "claimed" && p.direction === "in") b.pendingClaimsPaise += p.amountPaise;
    if (p.status !== "confirmed") continue;
    if (p.method === "write_off") b.writtenOffPaise += p.amountPaise;
    else if (p.direction === "in") b.paidInPaise += p.amountPaise;
    else b.reimbursedPaise += p.amountPaise;
  }

  for (const b of balances.values()) {
    b.balancePaise = b.owedPaise - b.paidUpfrontPaise - b.paidInPaise - b.writtenOffPaise + b.reimbursedPaise;
  }
  return balances;
}
