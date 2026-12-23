import Link from "next/link";

/** The line under the login form, on the front page and Log in. */
export function LoginLegal() {
  return (
    <p className="mt-5 text-balance text-center text-[15px] text-muted">
      By continuing you agree to our{" "}
      <Link href="/terms" className="font-semibold text-ink underline decoration-ink/25 underline-offset-4">Terms of Service</Link> and{" "}
      <Link href="/privacy" className="font-semibold text-ink underline decoration-ink/25 underline-offset-4">Privacy Notice</Link>.
    </p>
  );
}
