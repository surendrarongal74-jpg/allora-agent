import { Trans, useLingui } from "@lingui/react/macro";
import { Progress, SectionHeading } from "@rakazo/ui-web";
import { useQuery } from "@tanstack/react-query";
import { useSpaceQueries } from "../../lib/query/query";

/** Today's use of the free built-in model against its limits; hidden when there are none. */
export function FreeModelUsageMeter() {
  const { t, i18n } = useLingui();
  const queries = useSpaceQueries();
  const { data } = useQuery({ ...queries.freeModelUsage.queryOptions(), staleTime: 30_000 });
  if (!data?.limited) return null;
  const count = new Intl.NumberFormat(i18n.locale);
  const resets = data.resetsAt
    ? new Date(data.resetsAt).toLocaleTimeString(i18n.locale, {
        hour: "numeric",
        minute: "2-digit",
      })
    : null;
  const meters = [
    { label: t`Messages`, ...data.requests },
    ...(data.tokens ? [{ label: t`Tokens`, ...data.tokens }] : []),
  ];
  return (
    <section
      data-testid="free-model-usage"
      className="space-y-3 rounded-xl border border-border p-4"
    >
      <SectionHeading>
        <Trans>Free model today</Trans>
      </SectionHeading>
      {meters.map((meter) => (
        <Progress
          key={meter.label}
          value={Math.min(100, (meter.used / meter.limit) * 100)}
          aria-label={meter.label}
        >
          <div className="flex w-full justify-between text-body-sm">
            <span className="text-muted-foreground">{meter.label}</span>
            <span className="tabular-nums text-foreground">
              {count.format(meter.used)} / {count.format(meter.limit)}
            </span>
          </div>
        </Progress>
      ))}
      <p className="text-body-sm text-muted-foreground">
        {resets ? <Trans>Resets at {resets}. </Trans> : null}
        <Trans>Your own model keys are not limited.</Trans>
      </p>
    </section>
  );
}
