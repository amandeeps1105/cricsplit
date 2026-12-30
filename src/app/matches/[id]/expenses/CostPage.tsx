import { RopePage } from "@/components/Ground";
import { BackLink } from "@/components/BackButton";
import { COLUMN, GroundHead } from "@/components/GroundHead";
import { PageMain } from "@/components/Steady";

/** Add a Cost and Edit Cost: no photo, the name beside the back arrow, so what it was for, the amount and the number pad fit on one screen. */
export function CostPage({ back, team, title, children }: { back: string; team: string; title: string; children: React.ReactNode }) {
  return (
    <RopePage>
      <GroundHead bell={false} space={[0, 0]} start={
        <div className="flex min-w-0 items-center gap-3.5">
          <BackLink href={back} className="sky-btn" />
          <div className="min-w-0">
            <h1 className="text-lg font-semibold leading-tight">{title}</h1>
            <p className="break-words text-sm font-medium leading-tight text-muted">{team}</p>
          </div>
        </div>
      }>{null}</GroundHead>
      <PageMain className={`${COLUMN} pt-3.5`}>{children}</PageMain>
    </RopePage>
  );
}
