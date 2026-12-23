"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { BackLink } from "@/components/BackButton";
import { PhotoAmount } from "@/components/GroundHead";
import { BackIcon } from "@/components/icons";
import { parseRupees } from "@/lib/money/split";

/*
 * Pay in two steps (Under Lights, owner 23 Dec 2026): 1. scan the QR code, 2. tell the collector. It is one page: nothing
 * is sent or saved between the steps, and what was typed stays. The phone's own Back goes from step 2 to step 1.
 */
const TELL = "#paid";

interface Steps { step: 1 | 2; amount: string; setAmount: (v: string) => void; tell: () => void }
const Context = createContext<Steps | null>(null);

export function usePaySteps() {
  const steps = useContext(Context);
  if (!steps) throw new Error("usePaySteps needs <PaySteps>");
  return steps;
}

export function PaySteps({ owedPaise, children }: { owedPaise: number; children: React.ReactNode }) {
  const [step, setStep] = useState<1 | 2>(1);
  const [amount, setAmount] = useState(owedPaise > 0 ? String(owedPaise / 100) : "");

  useEffect(() => {
    // Opened fresh (a reload): what was typed is gone, so start at the QR code.
    if (location.hash === TELL) history.replaceState(null, "", location.pathname + location.search);
    const follow = () => setStep(location.hash === TELL ? 2 : 1);
    window.addEventListener("popstate", follow);
    return () => window.removeEventListener("popstate", follow);
  }, []);
  // A new step starts at the top.
  const [moved, setMoved] = useState(false);
  useEffect(() => { if (moved) window.scrollTo(0, 0); }, [step, moved]);

  function tell() {
    history.pushState(null, "", location.pathname + location.search + TELL);
    setMoved(true);
    setStep(2);
  }
  return <Context.Provider value={{ step, amount, setAmount, tell }}>{children}</Context.Provider>;
}

/** The arrow at the top: from step 2 back to the QR code, otherwise back to the team. */
export function PayBack({ href }: { href: string }) {
  const { step } = usePaySteps();
  if (step === 1) return <BackLink href={href} className="sky-btn" />;
  return <button type="button" aria-label="Back to step 1" className="sky-btn" onClick={() => history.back()}><BackIcon size={22} /></button>;
}

export function PayStepLabel() {
  return <span className="block font-semibold" data-testid="pay-step">Step {usePaySteps().step} of 2</span>;
}

/** The amount on the photo: what is being paid now. A long one gets smaller, so it never runs over the bat. */
export function PayAmount() {
  return <PhotoAmount paise={parseRupees(usePaySteps().amount) ?? 0} room={64} testId="pay-amount" />;
}

/** Things that belong to the first step only. */
export function OnFirstStep({ children }: { children: React.ReactNode }) {
  return <div hidden={usePaySteps().step !== 1}>{children}</div>;
}
