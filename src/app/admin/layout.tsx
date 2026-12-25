import { notFound } from "next/navigation";
import { ConfirmItsYou } from "@/components/ConfirmItsYou";
import { EmailCodeCheck } from "@/components/EmailCodeCheck";
import { adminCheck } from "./check";
import { AdminGround } from "./frames";

export const dynamic = "force-dynamic";

/**
 * Every /admin page: admins only, only within 30 minutes of a fresh WhatsApp
 * code, and only after this login's email code (security round, group 2). The
 * database checks all three again for each request.
 */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const check = await adminCheck();
  if (!check.admin) notFound();
  const fresh = Boolean(check.fresh_until);
  if (fresh && check.email_ok === true) return <>{children}</>;
  return (
    <AdminGround line="Locked. Confirm it's you to open it.">
      {fresh ? (
        <EmailCodeCheck email={check.email ?? null} title="One more step: your email"
          intro="Each new admin login also needs a code sent to your email, so a lost phone alone can't open the admin pages." />
      ) : (
        <>
          <ConfirmItsYou phone={check.login_phone ?? null} title="Confirm it's you" next="/admin" admin
            codeLabel="Enter the code we just sent to open the admin pages" />
          <p className="mt-3 text-center text-sm text-muted">
            The admin pages can see every team, so they ask for a fresh code. It lasts 30 minutes.
          </p>
        </>
      )}
    </AdminGround>
  );
}
