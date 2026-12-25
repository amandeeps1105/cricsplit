import { CheckIcon, ClockIcon } from "@/components/icons";
import { Steady } from "@/components/Steady";
import { ui } from "@/components/ui";

/** Where a payment just sent stands: Sent, In Review, Paid (owner, 25 Dec 2026). */
export function PaymentSteps({ sentAt, checker }: { /** "10:26 am" */ sentAt: string; /** First name of who approves it. */ checker: string }) {
  const steps = [
    { name: "Sent", line: sentAt, dot: "bg-pitch text-card" },
    { name: "In Review", line: `${checker} checks it`, dot: "bg-bail text-white ring-[5px] ring-bail/25" },
    { name: "Paid", line: "Once approved", dot: "border-2 border-line bg-field" },
  ];
  return (
    <ol aria-label="Where your payment is" data-testid="payment-steps" className={`${ui.card} mb-3.5 flex px-2 pb-4 pt-[1.125rem]`}><Steady>
      {steps.map((s, i) => (
        <li key={s.name} aria-current={i === 1 ? "step" : undefined} className="relative flex min-w-0 flex-1 flex-col items-center gap-2 px-1 text-center">
          {/* The line from this step to the next. */}
          {i < 2 && <span aria-hidden className={`absolute left-[calc(50%+18px)] top-3 h-0.5 w-[calc(100%-36px)] ${i === 0 ? "bg-pitch" : "bg-line"}`} />}
          <span aria-hidden className={`grid h-[1.625rem] w-[1.625rem] place-items-center rounded-full ${s.dot}`}>
            {i === 0 ? <CheckIcon size={15} strokeWidth={3.2} /> : i === 1 ? <ClockIcon size={16} strokeWidth={2.4} /> : null}
          </span>
          <span className={`min-w-0 max-w-full break-words text-sm leading-tight ${i === 1 ? "font-[650]" : i === 2 ? "font-medium text-muted" : "font-medium"}`}>
            {s.name}<span className="mt-0.5 block text-[12.5px] font-normal text-muted">{s.line}</span>
          </span>
        </li>
      ))}
    </Steady></ol>
  );
}
