import { teamInitials } from "@/components/kit";

/** A match as a ticket: teams, ground and status on the left; the date or an amount on the coloured stub. */
export function Ticket({ title, mark, children, stub, className = "" }: {
  /** Leave it out when the left side is a picture (the QR code). */
  title?: React.ReactNode;
  children?: React.ReactNode;
  stub: React.ReactNode;
  /** A picture behind the words (TeamMark), for the ticket-team look. */
  mark?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`ticket ${className}`}>
      <div className="ticket-main">
        {mark}
        {title && <p className="break-words text-[1.4375rem] font-[450] leading-[1.15] tracking-[-0.03em]">{title}</p>}
        {children && <div className={`text-sm text-muted ${title ? "mt-3" : ""}`}>{children}</div>}
      </div>
      <div className="ticket-stub">{stub}</div>
    </div>
  );
}

/** The team's logo, or its initials, large and faint behind the ticket's words. */
export function TeamMark({ name, logoUrl }: { name: string; logoUrl?: string | null }) {
  return logoUrl
    // eslint-disable-next-line @next/next/no-img-element
    ? <img src={logoUrl} alt="" width={132} height={132} loading="lazy" className="ticket-mark" />
    : <span aria-hidden className="ticket-mark" data-mark={teamInitials(name)} />;
}

/** The stub's three lines: small, big, small ("Mon / 28 / Dec", or "Your share / ₹1,080 / Not paid"). */
export function TicketStub({ top, main, bottom, amount = false }: {
  top?: React.ReactNode; main: React.ReactNode; bottom?: React.ReactNode;
  /** An amount is set smaller than a date, so it fits. */
  amount?: boolean;
}) {
  return (
    <>
      {top && <span className="text-[13px] text-white/85">{top}</span>}
      <span className={`numerals leading-none tracking-[-0.04em] ${amount ? "text-[1.5625rem] font-normal" : "text-4xl font-light"}`}>{main}</span>
      {bottom && <span className="text-[13px] text-white/85">{bottom}</span>}
    </>
  );
}

/** A match date for the ticket: Sat / 22 / Nov. */
export function dateParts(iso: string) {
  const d = new Date(iso + "T00:00:00Z");
  const part = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-IN", { ...o, timeZone: "UTC" }).format(d);
  return { top: part({ weekday: "short" }), main: part({ day: "numeric" }), bottom: part({ month: "short" }) };
}
