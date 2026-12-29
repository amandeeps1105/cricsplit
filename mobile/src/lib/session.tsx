import type { Session } from "@supabase/supabase-js";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { AppState } from "react-native";
import { updateRequired } from "@shared/version";
import { api } from "./api";
import { CONFIG } from "./config";
import { gateFor, type Gate } from "./gate";
import { clearAppShortcuts } from "@/lib/native";
import { forgetThisPhone } from "@/lib/push";
import { supabase } from "./supabase";

export interface Me {
  id: string;
  fullName: string;
  /** Form (A+ to E), or null while there's no history yet. */
  grade: string | null;
  consented: boolean;
  /** The player's own UPI ID, for pre-filling Welcome. */
  upi: string | null;
}

export interface Hold {
  onHoldUntil: string;
  amountPaise: number;
  teams: string | null;
}

export interface VersionInfo {
  updateRequired: boolean;
  message: string | null;
  url: string | null;
}

/** What a login must do first: an email code (number unused 6 months), or the admin's email code. */
export type EmailCheck = "dormant" | "admin" | null;

interface AppSession {
  gate: Gate;
  /** The login check's answer for this login ("admin": the admin screens ask for the email code). */
  emailCheck: EmailCheck;
  /** Put on hold by CricSplit until this time (my_standing), for the strip at the top; null otherwise. */
  heldUntil: string | null;
  /** The email code was right: check again and read the profile. */
  emailChecked: () => Promise<void>;
  session: Session | null;
  me: Me | null;
  hold: Hold | null;
  version: VersionInfo;
  /** Reads the profile and hold again (after Welcome, or on pull-to-refresh). */
  refresh: () => Promise<void>;
  signOut: () => Promise<void>;
}

const Ctx = createContext<AppSession | null>(null);

/** app_config for this platform. A network problem never locks anyone out. */
async function loadVersion(): Promise<VersionInfo> {
  const { data, error } = await supabase
    .from("app_config")
    .select("min_supported_version, update_message, update_url")
    .eq("platform", CONFIG.platform)
    .maybeSingle();
  if (error || !data) return { updateRequired: false, message: null, url: null };
  return {
    updateRequired: updateRequired(CONFIG.version, data.min_supported_version),
    message: data.update_message,
    url: data.update_url,
  };
}

/**
 * The login check (POST /api/v1/account/session; security round, group 2), right after logging in
 * and whenever the app comes back to the front. It makes this the account's one app login (an
 * older app login ends) and sends the "new login" email. signOut: this login has ended (another
 * phone logged in, "Log out the others" somewhere else, or a ban: owner, 27 Nov 2026, simply logged
 * out, no message). A network problem never locks anyone out.
 */
export async function checkLogin(): Promise<{ signOut: boolean; check: EmailCheck }> {
  const r = await api<{ ended?: boolean; check?: string | null }>("/api/v1/account/session", { method: "POST" });
  if (r.error !== undefined) return { signOut: r.status === 401, check: null };
  return { signOut: r.ended === true, check: r.check === "dormant" || r.check === "admin" ? r.check : null };
}

/** Until when CricSplit has put this account on hold (security round 3a), or null. */
async function loadStanding(): Promise<string | null> {
  const { data, error } = await supabase.rpc("my_standing");
  if (error) return null;
  const row = ((data ?? []) as { state: string; until: string }[])[0];
  return row?.state === "held" ? row.until : null;
}

interface LoginState { signOut: boolean; check: EmailCheck; heldUntil: string | null }

/**
 * The login check and the hold, together; never fails. Also "Last seen" (section Q): the database writes
 * it at most once an hour, so telling it each time the app opens or comes back is fine; errors are ignored.
 */
async function loginState(): Promise<LoginState> {
  const [r, held] = await Promise.all([
    checkLogin().catch(() => ({ signOut: false, check: null as EmailCheck })),
    loadStanding().catch(() => null),
    Promise.resolve(supabase.rpc("touch_last_seen")).catch(() => null),
  ]);
  return { ...r, heldUntil: held };
}

/** The signed-in player's own profile and any hold (same reads as the website's Home and Welcome). */
async function loadMe(): Promise<{ me: Me | null; hold: Hold | null }> {
  const { data: id } = await supabase.rpc("me");
  if (!id) return { me: null, hold: null };
  const [{ data: p }, { data: priv }, { data: holdRows }] = await Promise.all([
    supabase.from("profiles").select("id, full_name, pay_grade, history_consent_at").eq("id", id).single(),
    supabase.rpc("my_private_details"),
    supabase.rpc("my_hold"),
  ]);
  if (!p) return { me: null, hold: null };
  const privRow = (Array.isArray(priv) ? priv[0] : null) as { upi_id: string | null } | null;
  const h = (Array.isArray(holdRows) ? holdRows[0] : null) as { on_hold_until: string; amount_paise: number; teams: string | null } | null;
  return {
    me: {
      id: p.id,
      fullName: p.full_name ?? "",
      grade: p.pay_grade ?? null,
      consented: !!p.history_consent_at,
      upi: privRow?.upi_id ?? null,
    },
    hold: h ? { onHoldUntil: h.on_hold_until, amountPaise: Number(h.amount_paise), teams: h.teams } : null,
  };
}

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [sessionKnown, setSessionKnown] = useState(false);
  const [me, setMe] = useState<Me | null>(null);
  const [hold, setHold] = useState<Hold | null>(null);
  // Whose profile was last read (undefined: not yet). The profile is known once it matches the login.
  const [loadedFor, setLoadedFor] = useState<string | null | undefined>(undefined);
  const [version, setVersion] = useState<VersionInfo | null>(null);
  // The login check's answer, for whose login (undefined: not yet).
  const [emailCheck, setEmailCheck] = useState<EmailCheck>(null);
  const [checkedFor, setCheckedFor] = useState<string | null | undefined>(undefined);
  const [heldUntil, setHeldUntil] = useState<string | null>(null);

  useEffect(() => {
    loadVersion().then(setVersion, () => setVersion({ updateRequired: false, message: null, url: null }));
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setSessionKnown(true);
    });
    const { data } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s);
      setSessionKnown(true);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const userId = session?.user.id ?? null;
  const refresh = useCallback(async () => {
    if (!userId) return; // logged out: nothing to read (see `meKnown` below)
    try {
      const r = await loadMe();
      setMe(r.me);
      setHold(r.hold);
    } finally {
      setLoadedFor(userId);
    }
  }, [userId]);

  useEffect(() => {
    refresh();
  }, [refresh]);
  const signOut = useCallback(async () => {
    clearAppShortcuts();
    await forgetThisPhone();
    await supabase.auth.signOut({ scope: "local" });
  }, []);

  // The login check and the hold strip: now (a new login, or the app opening) and each time the app comes back.
  const apply = useCallback((forUser: string, r: LoginState) => {
    if (r.signOut) return void signOut();
    setEmailCheck(r.check);
    setHeldUntil(r.heldUntil);
    setCheckedFor(forUser);
  }, [signOut]);

  useEffect(() => {
    if (!userId) return;
    let live = true;
    const run = () => { loginState().then((r) => { if (live) apply(userId, r); }); };
    run();
    const sub = AppState.addEventListener("change", (state) => { if (state === "active") run(); });
    return () => { live = false; sub.remove(); };
  }, [userId, apply]);

  const emailChecked = useCallback(async () => {
    if (!userId) return;
    apply(userId, await loginState());
    await refresh();
  }, [userId, apply, refresh]);

  const meKnown = !userId || loadedFor === userId;
  const checked = !userId || checkedFor === userId;
  // After logging out, forget the last player at once (before any new read).
  const current = userId && loadedFor === userId ? { me, hold } : { me: null, hold: null };

  const value = useMemo<AppSession>(() => {
    const gate = gateFor({
      // A login with no profile to show may be a number unused for 6 months: wait for the login check.
      loading: !sessionKnown || !meKnown || !version || (!!session && !current.me && !checked),
      updateRequired: !!version?.updateRequired,
      loggedIn: !!session,
      emailCheck: checked && !!userId && emailCheck === "dormant",
      hasProfile: !!current.me,
      onHold: !!current.hold,
      consented: !!current.me?.consented,
    });
    return {
      gate, session, me: current.me, hold: current.hold, refresh, signOut, emailChecked,
      emailCheck: userId && checkedFor === userId ? emailCheck : null,
      heldUntil: userId && checkedFor === userId ? heldUntil : null,
      version: version ?? { updateRequired: false, message: null, url: null },
    };
  }, [sessionKnown, meKnown, checked, version, session, userId, checkedFor, emailCheck, heldUntil, current.me, current.hold, refresh, signOut, emailChecked]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAppSession(): AppSession {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAppSession outside SessionProvider");
  return v;
}
