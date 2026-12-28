import type { Metadata } from "next";
import { EmptyState, SectionTitle } from "@/components/kit";
import {
  AddPersonIcon, AlertIcon, CalendarIcon, CashIcon, CheckIcon, ClockIcon, LockIcon, MegaphoneIcon, PeopleIcon, ReceiptIcon,
  RefreshIcon, ShieldIcon, UserIcon, WalletIcon,
} from "@/components/icons";
import { ui } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { shortDateTime } from "@/lib/format";
import { markAllRead } from "@/lib/actions/notifications";
import { SeenAnnouncements } from "./SeenAnnouncements";
import { UpdatesFrame } from "./UpdatesFrame";
import { Steady } from "@/components/Steady";
import { mustAnswer } from "@/lib/server/answered";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Notifications" };

type Item = { id: string; kind: string; title: string; body: string; created_at: string; read_at: string | null };
type Announcement = { id: string; title: string; body: string; created_at: string; showing: boolean; seen?: boolean };

/** An icon and colour per kind of item. Red for money that's still due, green for good news. */
function look(kind: string): { icon: React.ReactNode; tone: string } {
  const red = "bg-ball/10 text-ball", green = "bg-pitch/10 text-pitch", gold = "bg-gold-soft text-gold-ink", plain = "bg-wash text-muted";
  switch (kind) {
    case "payment_not_received": return { icon: <AlertIcon size={19} />, tone: red };
    case "payment_reversed": return { icon: <RefreshIcon size={19} />, tone: red };
    case "payment_taken_back": return { icon: <RefreshIcon size={19} />, tone: plain };
    case "dues_reminder": return { icon: <ClockIcon size={19} />, tone: red };
    case "team_request_approved": return { icon: <CheckIcon size={19} />, tone: green };
    case "team_request_waitlisted": return { icon: <ClockIcon size={19} />, tone: gold };
    case "join_request": case "team_request": return { icon: <AddPersonIcon size={19} />, tone: gold };
    case "payment_approved": case "payment_restored": return { icon: <CheckIcon size={19} />, tone: green };
    case "payment_recorded": case "owed_back": return { icon: <CashIcon size={19} />, tone: green };
    case "payment_in_review": case "payment_to_approve": return { icon: <WalletIcon size={19} />, tone: gold };
    case "availability_asked": return { icon: <CalendarIcon size={19} />, tone: gold };
    case "availability_cancelled": case "match_finalized": case "fee_waived": return { icon: <CalendarIcon size={19} />, tone: plain };
    case "amount_changed": case "adjustment_questioned": case "question_answered": return { icon: <ReceiptIcon size={19} />, tone: gold };
    case "write_off": return { icon: <ReceiptIcon size={19} />, tone: plain };
    case "account_changed": return { icon: <ShieldIcon size={19} />, tone: gold };
    case "team_closed": return { icon: <LockIcon size={19} />, tone: plain };
    case "role_changed": return { icon: <UserIcon size={19} />, tone: plain };
    default: return { icon: <PeopleIcon size={19} />, tone: plain };
  }
}

/**
 * One list. New (unread) items stand out: bold, coloured icon, red dot. Read ones
 * fade: grey icon, normal weight, lighter text.
 */
function List({ items, label }: { items: (Item | Announcement)[]; label: string }) {
  return (
    <ul className={`${ui.card} divide-y divide-line overflow-hidden`} aria-label={label}><Steady>
      {items.map((n) => {
        if (!("kind" in n)) return <AnnouncementRow key={n.id} a={n} />;
        const read = !!n.read_at;
        const { icon, tone } = look(n.kind);
        return (
          <li key={n.id}>
            {/* A plain link (no prefetch): opening it marks the item read. */}
            <a href={`/notifications/${n.id}`} data-testid="notification" data-read={read ? "1" : "0"}
              className="flex gap-3 px-[1.125rem] py-4 transition active:bg-wash">
              <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-[0.875rem] ${read ? "bg-wash text-muted/60" : tone}`}>{icon}</span>
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-2">
                  <span className={`min-w-0 break-words ${read ? "font-normal text-muted" : "font-semibold text-ink"}`}>
                    {!read && <span className="sr-only">New: </span>}{n.title}
                  </span>
                  <span className={`numerals shrink-0 text-[13px] ${read ? "text-muted/60" : "text-muted"}`}>{shortDateTime(n.created_at)}</span>
                </span>
                {n.body && <span className={`mt-0.5 block text-sm leading-relaxed ${read ? "text-muted/70" : "text-ink/80"}`}>{n.body}</span>}
              </span>
              {!read && <span aria-hidden className="mt-2 h-2.5 w-2.5 shrink-0 rounded-full bg-ball" />}
            </a>
          </li>
        );
      })}
    </Steady></ul>
  );
}

/** An announcement from CricSplit: gold megaphone while it's new or still showing on Home. */
function AnnouncementRow({ a }: { a: Announcement }) {
  const bright = a.showing || !a.seen;
  return (
    <li className="flex gap-3 px-[1.125rem] py-4" data-testid="announcement" data-seen={a.seen ? "1" : "0"}>
      <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-[0.875rem] ${bright ? "bg-gold-soft text-gold-ink" : "bg-wash text-muted"}`}>
        <MegaphoneIcon size={19} />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-2">
          <p className={a.seen ? "font-[550]" : "font-semibold"}>{!a.seen && <span className="sr-only">New: </span>}{a.title}</p>
          <span className="numerals shrink-0 text-[13px] text-muted">{a.showing ? "Now" : shortDateTime(a.created_at)}</span>
        </div>
        <p className="mt-0.5 whitespace-pre-line text-sm leading-relaxed text-muted">{a.body}</p>
      </div>
    </li>
  );
}

export default async function NotificationsPage() {
  const supabase = await createClient();
  // Every unread item (the bell counts them all), then the newest 100 read ones (13 Dec 2026).
  const cols = "id, kind, title, body, created_at, read_at";
  const [{ data: unreadRows }, { data: readRows }, { data: news }] = await Promise.all([
    supabase.from("notifications").select(cols).is("read_at", null).order("created_at", { ascending: false }),
    supabase.from("notifications").select(cols).not("read_at", "is", null)
      .order("created_at", { ascending: false }).limit(100),
    supabase.rpc("recent_announcements"),
  ]);
  const items = [...(unreadRows ?? []), ...(readRows ?? [])] as Item[];
  const announcements = (news ?? []) as Announcement[];
  // Announcements not seen yet sit at the very top; once seen they join "Earlier" by date.
  const pinned = announcements.filter((a) => a.seen === false);
  const fresh = items.filter((n) => !n.read_at);
  const earlier = [...items.filter((n) => n.read_at), ...announcements.filter((a) => a.seen !== false)]
    .sort((x, y) => y.created_at.localeCompare(x.created_at));
  const unread = fresh.length;

  mustAnswer();
  return (
    <UpdatesFrame tab="notifications" action={unread > 0 ? (
      <form action={markAllRead}>
        <button type="submit" className={ui.buttonSmall}>Mark all read</button>
      </form>
    ) : undefined}>
      <SeenAnnouncements newest={announcements[0]?.created_at ?? null} />
        {items.length === 0 && announcements.length === 0 ? (
          <EmptyState title="Nothing yet">
            Payments, match costs and team news show up here. Kept for 90 days.
          </EmptyState>
        ) : (
          <div className="[&>section:first-child>div]:mt-0"><Steady>
            {pinned.length > 0 && (
              <section aria-labelledby="news-title"><Steady>
                <SectionTitle><span id="news-title">From CricSplit</span></SectionTitle>
                <List items={pinned} label="New from CricSplit" />
              </Steady></section>
            )}
            {fresh.length > 0 && (
              <section aria-labelledby="new-title"><Steady>
                <SectionTitle><span id="new-title">New</span></SectionTitle>
                <List items={fresh} label="New notifications" />
              </Steady></section>
            )}
            {earlier.length > 0 && (
              <section aria-labelledby="earlier-title"><Steady>
                <SectionTitle><span id="earlier-title">Earlier</span></SectionTitle>
                <List items={earlier} label="Earlier notifications" />
              </Steady></section>
            )}
            <p className="mx-auto mt-5 max-w-[19rem] text-center text-sm text-muted">
              Kept for 90 days. WhatsApp messages only for the important ones.
            </p>
          </Steady></div>
        )}
    </UpdatesFrame>
  );
}
