import type { Session } from "@supabase/supabase-js";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { updateRequired } from "@shared/version";
import { CONFIG } from "./config";
import { gateFor, type Gate } from "./gate";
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

interface AppSession {
  gate: Gate;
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
  const meKnown = !userId || loadedFor === userId;
  // After logging out, forget the last player at once (before any new read).
  const current = userId && loadedFor === userId ? { me, hold } : { me: null, hold: null };

  const signOut = useCallback(async () => {
    await supabase.auth.signOut({ scope: "local" });
  }, []);

  const value = useMemo<AppSession>(() => {
    const gate = gateFor({
      loading: !sessionKnown || !meKnown || !version,
      updateRequired: !!version?.updateRequired,
      loggedIn: !!session,
      hasProfile: !!current.me,
      onHold: !!current.hold,
      consented: !!current.me?.consented,
    });
    return {
      gate, session, me: current.me, hold: current.hold, refresh, signOut,
      version: version ?? { updateRequired: false, message: null, url: null },
    };
  }, [sessionKnown, meKnown, version, session, current.me, current.hold, refresh, signOut]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAppSession(): AppSession {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAppSession outside SessionProvider");
  return v;
}
