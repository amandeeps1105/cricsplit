import type { Category, MatchExpense, MatchShare } from "@shared/match-view";
import type { PayBack } from "@shared/pay-back";
import type { StatementData } from "./statement-pdf";
import { statementSplit, type StatementPlayer } from "./statement-view";

/** A made-up match for the match PDF's tests: the numbers on both pages add up. Not used by the app. */
const NAMES = ["Amandeep Singh", "Vikram Rao", "Dev Patel", "Rohan Verma", "Karan Singh", "Sahil Khan", "Ammy Gill", "Arjun Mehta", "Imran Ali", "Manish Yadav",
  "Nikhil Joshi", "Rahul Sharma", "Aditya Kumar", "Bilal Ahmed", "Chetan Nair", "Deepak Das", "Farhan Akram", "Gaurav Jain", "Harsh Vora", "Ishaan Roy", "Jatin Sethi",
  "Kunal Bose", "Lokesh Pillai", "Mohit Arora", "Naveen Reddy", "Omkar Patil", "Pranav Iyer", "Qasim Sheikh", "Ritesh Gupta", "Sumit Chawla"];
const KINDS: [Category, number, string | null][] = [["ground", 6000, null], ["balls", 1100, null], ["umpire", 880, null], ["food", 900, null], ["drinks", 600, null], ["travel", 300, null],
  ["equipment", 450, "Stumps and bails"], ["other", 240, "First aid kit"], ["other", 120, "Parking"], ["food", 360, "Bananas and energy bars"]];

export function sampleStatement(o: { players?: number; costs?: number; long?: boolean; settled?: boolean } = {}) {
  const n = o.players ?? 12;
  const names = NAMES.slice(0, n).map((x, i) => (o.long && i % 3 === 1 ? `${x} Chandrasekharan Venkataraman` : x));
  const id = (i: number) => `p${i}`;
  const participants = names.map((_, i) => ({ player_id: id(i), waived: i === 2, waive_reason: i === 2 ? (o.long ? "Player of the match and his birthday on the same day" : "Birthday") : null }));
  const expenses: MatchExpense[] = [];
  const shares: MatchShare[] = [];
  KINDS.slice(0, o.costs ?? 6).forEach(([category, rupees, description], c) => {
    const e: MatchExpense = { id: `e${c}`, category, description, amount_paise: rupees * 100, paid_by: c === 1 || c === 4 ? id(1) : id(0), split_type: c === 5 ? "single" : c >= 3 ? "selected" : "all" };
    expenses.push(e);
    const who = names.map((_, i) => i).filter((i) => (c === 5 ? i === Math.min(5, n - 1) : c === 3 ? i % 2 === 0 || i === 1 : c === 4 ? i !== 2 && i !== 8 : true));
    const fixed = (i: number) => (c === 0 && i === 3 ? 30000 : 0);
    const normal = who.filter((i) => (i !== 2 || c === 5) && !fixed(i));
    let left = e.amount_paise - who.reduce((t, i) => t + fixed(i), 0);
    who.forEach((i) => {
      const at = normal.indexOf(i);
      const amount = fixed(i) || (at < 0 ? 0 : at === normal.length - 1 ? left : Math.floor((e.amount_paise - (c === 0 && n > 3 ? 30000 : 0)) / normal.length / 100) * 100);
      if (!fixed(i)) left -= amount;
      shares.push({ expense_id: e.id, player_id: id(i), amount_paise: amount, adjustment: fixed(i) ? "fixed" : "none", adjustment_reason: fixed(i) ? "Student / not earning" : null });
    });
  });
  const up = (i: number) => expenses.filter((e) => e.paid_by === id(i)).reduce((t, e) => t + e.amount_paise, 0);
  const share = (i: number) => shares.filter((s) => s.player_id === id(i)).reduce((t, s) => t + s.amount_paise, 0);
  const owed = Math.max(0, up(1) - share(1));
  const back = [{ date: "2027-01-02", method: "UPI", amount_paise: owed }];
  const players = names.map((name, i): StatementPlayer => {
    const s = share(i), partly = !o.settled && i === 5, none = !o.settled && i === 4;
    const paid = none ? 0 : partly ? 30000 : s;
    return { name, waived: i === 2, waive_reason: participants[i].waive_reason, share_paise: s, paid_paise: paid, left_paise: s - paid, collector: i === 0, paid_on: [], notes: [], upfront_paise: up(i),
      ...(i === 1 && owed > 0 ? { owed_paise: owed, owed_left_paise: 0, paid_back: back } : {}),
      paid_how: paid && i > 1 ? [{ date: i % 2 ? "2027-01-01" : "2027-01-02", method: i === 3 ? "Cash" : "UPI", app: ["gpay", "phonepe", "cred", null][i % 4] },
        ...(o.long && i === 7 ? [{ date: "2027-01-03", method: "Cash", app: null }, { date: "2027-01-05", method: "UPI", app: "paytm" }] : [])] : [] };
  });
  const payBacks = new Map<string, PayBack>(owed > 0 ? [[id(1), { player_id: id(1), upfront_paise: up(1), share_paise: share(1), left_paise: 0, paid_back: back }]] : []);
  const split = statementSplit({ expenses, shares, participants, payBacks, name: (x) => names[Number(x.slice(1))], collector: id(0) });
  const total = expenses.reduce((t, e) => t + e.amount_paise, 0), left = players.reduce((t, p) => t + p.left_paise, 0);
  const data: StatementData = {
    ref: "CS-2027-00012", token: "fMQL8YLsvHwza3YklhXW6SvD", issued_at: "2027-01-02T11:18:00Z", team_name: o.long ? "Chandigarh Corporate Sky Hawks" : "Sky Hawks", match_date: "2027-01-01",
    opponent: o.long ? "Mohali Thunder Spartans Eleven" : "Spartan XI", venue: "Sector 21 Ground", finalized_at: "2027-01-01T14:00:00Z", match_short_id: "M-ZF5GAA", team_short_id: "T-S669D",
    players, total_paise: total, collected_paise: total - left, left_paise: left,
  };
  return { data, split };
}
