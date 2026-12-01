import { Trans, useLingui } from "@lingui/react/macro";
import { Progress, SectionHeading } from "@rakazo/ui-web";
import { useQuery } from "@tanstack/react-query";
import { useSpaceQueries } from "../../lib/query/query";

/** Hours (or minutes, under one hour) until the free budget starts over. */
export function resetsInLabel(
  resetsAt: string,
  now = Date.now(),
): { value: number; unit: "h" | "min" } {
  const minutes = Math.max(1, Math.ceil((new Date(resetsAt).getTime() - now) / 60_000));
  return minutes < 60
    ? { value: minutes, unit: "min" }
    : { value: Math.round(minutes / 60), unit: "h" };
}

/** The share of today's free AI budget left, shared by chat, images and videos. */
export function FreeModelUsageMeter() {
  const { t } = useLingui();
  const queries = useSpaceQueries();
  const { data } = useQuery({ ...queries.freeModelUsage.queryOptions(), staleTime: 30_000 });
  if (!data?.limited) return null;
  const left = data.percentLeft;
  const resets = resetsInLabel(data.resetsAt);
  const resetsIn = resets.unit === "h" ? t`${resets.value} h` : t`${resets.value} min`;
  return (
    <section
      data-testid="free-model-usage"
      className="space-y-3 rounded-xl border border-border p-4"
    >
      <SectionHeading>
        <Trans>Free AI today</Trans>
      </SectionHeading>
      <Progress value={100 - left} aria-label={t`Daily usage used`}>
        <div className="flex w-full justify-between text-body-sm">
          <span className="text-muted-foreground">
            <Trans>Chat, images and videos</Trans>
          </span>
          <span className="tabular-nums text-foreground">
            <Trans>{left}% left</Trans>
          </span>
        </div>
      </Progress>
      <p className="text-body-sm text-muted-foreground">
        {data.exhausted ? (
          <Trans>Today's free usage is used up. It resets in {resetsIn}.</Trans>
        ) : (
          <Trans>
            {left}% of daily usage left, resets in {resetsIn}.
          </Trans>
        )}{" "}
        <Trans>
          Images and videos use more than messages. Your own model keys are not limited.
        </Trans>
      </p>
    </section>
  );
}
