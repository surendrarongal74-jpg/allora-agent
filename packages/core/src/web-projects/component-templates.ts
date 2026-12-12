import type { WebProjectTemplateId } from "./component-catalog.js";

/**
 * Files the component templates add over the shared project skeleton: a theme of semantic color
 * tokens, the component registry config so more official components can be added with one
 * command, `cn`, a few owned UI components on accessible primitives, icons, and, per template,
 * animated landing sections or dashboard blocks. Every reusable component has a story, so the
 * component preview and verification render it on its own.
 */

const COMPONENTS_JSON = `${JSON.stringify(
  {
    $schema: "https://ui.shadcn.com/schema.json",
    style: "new-york",
    rsc: false,
    tsx: true,
    tailwind: {
      config: "",
      css: "src/index.css",
      baseColor: "neutral",
      cssVariables: true,
      prefix: "",
    },
    aliases: {
      components: "@/components",
      utils: "@/lib/utils",
      ui: "@/components/ui",
      lib: "@/lib",
      hooks: "@/hooks",
    },
    iconLibrary: "lucide",
  },
  null,
  2,
)}\n`;

export const THEME_CSS = `@import "tailwindcss";
@import "tw-animate-css";

@custom-variant dark (&:is(.dark *));

:root {
  --radius: 0.625rem;
  --background: oklch(1 0 0);
  --foreground: oklch(0.145 0 0);
  --card: oklch(1 0 0);
  --card-foreground: oklch(0.145 0 0);
  --popover: oklch(1 0 0);
  --popover-foreground: oklch(0.145 0 0);
  --primary: oklch(0.205 0 0);
  --primary-foreground: oklch(0.985 0 0);
  --secondary: oklch(0.97 0 0);
  --secondary-foreground: oklch(0.205 0 0);
  --muted: oklch(0.97 0 0);
  --muted-foreground: oklch(0.5 0 0);
  --accent: oklch(0.97 0 0);
  --accent-foreground: oklch(0.205 0 0);
  --destructive: oklch(0.577 0.245 27.325);
  --border: oklch(0.922 0 0);
  --input: oklch(0.922 0 0);
  --ring: oklch(0.708 0 0);
  --chart-1: oklch(0.646 0.222 41.116);
  --chart-2: oklch(0.6 0.118 184.704);
  --chart-3: oklch(0.398 0.07 227.392);
}

.dark {
  --background: oklch(0.145 0 0);
  --foreground: oklch(0.985 0 0);
  --card: oklch(0.205 0 0);
  --card-foreground: oklch(0.985 0 0);
  --popover: oklch(0.205 0 0);
  --popover-foreground: oklch(0.985 0 0);
  --primary: oklch(0.922 0 0);
  --primary-foreground: oklch(0.205 0 0);
  --secondary: oklch(0.269 0 0);
  --secondary-foreground: oklch(0.985 0 0);
  --muted: oklch(0.269 0 0);
  --muted-foreground: oklch(0.708 0 0);
  --accent: oklch(0.269 0 0);
  --accent-foreground: oklch(0.985 0 0);
  --border: oklch(1 0 0 / 10%);
  --input: oklch(1 0 0 / 15%);
  --ring: oklch(0.556 0 0);
}

@theme inline {
  --color-background: var(--background);
  --color-foreground: var(--foreground);
  --color-card: var(--card);
  --color-card-foreground: var(--card-foreground);
  --color-popover: var(--popover);
  --color-popover-foreground: var(--popover-foreground);
  --color-primary: var(--primary);
  --color-primary-foreground: var(--primary-foreground);
  --color-secondary: var(--secondary);
  --color-secondary-foreground: var(--secondary-foreground);
  --color-muted: var(--muted);
  --color-muted-foreground: var(--muted-foreground);
  --color-accent: var(--accent);
  --color-accent-foreground: var(--accent-foreground);
  --color-destructive: var(--destructive);
  --color-border: var(--border);
  --color-input: var(--input);
  --color-ring: var(--ring);
  --color-chart-1: var(--chart-1);
  --color-chart-2: var(--chart-2);
  --color-chart-3: var(--chart-3);
  --radius-sm: calc(var(--radius) - 4px);
  --radius-md: calc(var(--radius) - 2px);
  --radius-lg: var(--radius);
  --radius-xl: calc(var(--radius) + 4px);
  --animate-marquee: marquee 30s linear infinite;

  @keyframes marquee {
    from {
      transform: translateX(0);
    }
    to {
      transform: translateX(calc(-100% - var(--gap)));
    }
  }
}

@layer base {
  * {
    @apply border-border outline-ring/50;
  }
  body {
    @apply bg-background text-foreground antialiased;
  }
}
`;

const UTILS_TS = `import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
`;

const BUTTON_TSX = `import { cva, type VariantProps } from "class-variance-authority";
import { Slot } from "radix-ui";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-all outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:bg-primary/90",
        secondary: "bg-secondary text-secondary-foreground hover:bg-secondary/80",
        outline: "border bg-background hover:bg-accent hover:text-accent-foreground",
        ghost: "hover:bg-accent hover:text-accent-foreground",
        destructive: "bg-destructive text-white hover:bg-destructive/90",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        default: "h-9 px-4 py-2",
        sm: "h-8 px-3",
        lg: "h-10 px-6",
        icon: "size-9",
      },
    },
    defaultVariants: { variant: "default", size: "default" },
  },
);

function Button({
  className,
  variant,
  size,
  asChild = false,
  ...props
}: ComponentProps<"button"> & VariantProps<typeof buttonVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot.Root : "button";
  return <Comp data-slot="button" className={cn(buttonVariants({ variant, size, className }))} {...props} />;
}

export { Button, buttonVariants };
`;

const BUTTON_STORIES = `import { ArrowRight } from "lucide-react";
import { Button } from "./button";

export default { title: "UI/Button", component: Button };
export const Primary = { args: { children: "Continue" } };
export const Outline = { args: { children: "Cancel", variant: "outline" } };
export const WithIcon = () => (
  <Button>
    Next <ArrowRight aria-hidden="true" />
  </Button>
);
export const Disabled = { args: { children: "Continue", disabled: true } };
`;

const CARD_TSX = `import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

function Card({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      data-slot="card"
      className={cn("flex flex-col gap-6 rounded-xl border bg-card py-6 text-card-foreground shadow-sm", className)}
      {...props}
    />
  );
}

function CardHeader({ className, ...props }: ComponentProps<"div">) {
  return <div data-slot="card-header" className={cn("grid gap-1.5 px-6", className)} {...props} />;
}

function CardTitle({ className, ...props }: ComponentProps<"h3">) {
  return <h3 data-slot="card-title" className={cn("font-semibold leading-none", className)} {...props} />;
}

function CardDescription({ className, ...props }: ComponentProps<"p">) {
  return <p data-slot="card-description" className={cn("text-sm text-muted-foreground", className)} {...props} />;
}

function CardContent({ className, ...props }: ComponentProps<"div">) {
  return <div data-slot="card-content" className={cn("px-6", className)} {...props} />;
}

export { Card, CardContent, CardDescription, CardHeader, CardTitle };
`;

const CARD_STORIES = `import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "./card";

export default { title: "UI/Card", component: Card };
export const Basic = () => (
  <Card className="max-w-sm">
    <CardHeader>
      <CardTitle>Plan</CardTitle>
      <CardDescription>Everything you need to start.</CardDescription>
    </CardHeader>
    <CardContent>Cards group related content and actions.</CardContent>
  </Card>
);
`;

const MARQUEE_TSX = `import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** A row that scrolls on its own, pausing on hover and standing still for reduced motion. */
export function Marquee({ children, className, repeat = 2 }: { children: ReactNode; className?: string; repeat?: number }) {
  return (
    <div className={cn("group flex gap-(--gap) overflow-hidden [--gap:2rem]", className)}>
      {Array.from({ length: repeat }, (_, index) => (
        <div
          key={index}
          aria-hidden={index > 0 ? "true" : undefined}
          className="flex shrink-0 animate-marquee justify-around gap-(--gap) group-hover:[animation-play-state:paused] motion-reduce:animate-none"
        >
          {children}
        </div>
      ))}
    </div>
  );
}
`;

const MARQUEE_STORIES = `import { Marquee } from "./marquee";

export default { title: "Sections/Marquee", component: Marquee };
export const Logos = () => (
  <Marquee>
    {["Fast", "Accessible", "Responsive", "Tested"].map((word) => (
      <span key={word} className="rounded-full border px-4 py-1 text-sm">
        {word}
      </span>
    ))}
  </Marquee>
);
`;

const ANIMATED_HEADING_TSX = `import { motion, useReducedMotion } from "motion/react";

/** A heading whose words rise into place one after another. */
export function AnimatedHeading({ text, className }: { text: string; className?: string }) {
  const reduce = useReducedMotion();
  return (
    <h1 className={className} aria-label={text}>
      {text.split(" ").map((word, index) => (
        <motion.span
          key={word + index}
          aria-hidden="true"
          className="inline-block whitespace-pre"
          initial={reduce ? false : { opacity: 0, y: 16, filter: "blur(6px)" }}
          animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
          transition={{ duration: 0.5, delay: index * 0.08 }}
        >
          {word + " "}
        </motion.span>
      ))}
    </h1>
  );
}
`;

const ANIMATED_HEADING_STORIES = `import { AnimatedHeading } from "./animated-heading";

export default { title: "Sections/AnimatedHeading", component: AnimatedHeading };
export const Hero = { args: { text: "Build something people love", className: "text-4xl font-bold" } };
`;

const KPI_CARD_TSX = `import { TrendingDown, TrendingUp } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

/** One metric with its change since the last period. */
export function KpiCard({ label, value, change }: { label: string; value: string; change: number }) {
  const Icon = change >= 0 ? TrendingUp : TrendingDown;
  return (
    <Card className="gap-2">
      <CardHeader>
        <CardDescription>{label}</CardDescription>
        <CardTitle className="text-3xl tabular-nums">{value}</CardTitle>
      </CardHeader>
      <CardContent className="flex items-center gap-1 text-sm text-muted-foreground">
        <Icon aria-hidden="true" className="size-4" />
        {(change >= 0 ? "+" : "") + change.toFixed(1) + "% from last month"}
      </CardContent>
    </Card>
  );
}
`;

const KPI_CARD_STORIES = `import { KpiCard } from "./kpi-card";

export default { title: "Dashboard/KpiCard", component: KpiCard };
export const Up = { args: { label: "Revenue", value: "$45,231", change: 20.1 } };
export const Down = { args: { label: "Churn", value: "2.4%", change: -0.6 } };
`;

const AREA_CHART_TSX = `import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

type Point = { label: string; value: number };

/** A filled line over time, in the theme's first chart color. */
export function TrendChart({ data, title }: { data: Point[]; title: string }) {
  return (
    <figure className="h-72 w-full" aria-label={title}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ left: 0, right: 8, top: 8 }}>
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis dataKey="label" tickLine={false} axisLine={false} />
          <YAxis tickLine={false} axisLine={false} width={48} />
          <Tooltip />
          <Area type="monotone" dataKey="value" stroke="var(--chart-1)" fill="var(--chart-1)" fillOpacity={0.2} />
        </AreaChart>
      </ResponsiveContainer>
    </figure>
  );
}
`;

const AREA_CHART_STORIES = `import { TrendChart } from "./trend-chart";

export default { title: "Dashboard/TrendChart", component: TrendChart };
export const Monthly = {
  args: {
    title: "Monthly revenue",
    data: [
      { label: "Jan", value: 12 },
      { label: "Feb", value: 18 },
      { label: "Mar", value: 15 },
      { label: "Apr", value: 24 },
    ],
  },
};
`;

const quoted = (title: string) => JSON.stringify(title);

function uiApp(title: string): string {
  return `import { ArrowRight, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

const steps = ["Edit src/App.tsx", "Add components with the component registry", "Verify before shipping"];

export default function App() {
  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col justify-center gap-8 p-8">
      <header className="space-y-3">
        <h1 className="text-4xl font-bold tracking-tight">{${quoted(title)}}</h1>
        <p className="text-lg text-muted-foreground">Components live in src/components/ui.</p>
      </header>
      <Card>
        <CardHeader>
          <CardTitle>Next steps</CardTitle>
          <CardDescription>Everything here is yours to change.</CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="space-y-2">
            {steps.map((step) => (
              <li key={step} className="flex items-center gap-2">
                <Check aria-hidden="true" className="size-4" />
                {step}
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
      <div>
        <Button>
          Get started <ArrowRight aria-hidden="true" />
        </Button>
      </div>
    </main>
  );
}
`;
}

function landingApp(title: string): string {
  return `import { ArrowRight, Gauge, ShieldCheck, Sparkles } from "lucide-react";
import { AnimatedHeading } from "@/components/sections/animated-heading";
import { Marquee } from "@/components/sections/marquee";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

const features = [
  { icon: Sparkles, title: "Polished", text: "Animated sections that respect reduced motion." },
  { icon: Gauge, title: "Fast", text: "A static build that loads quickly." },
  { icon: ShieldCheck, title: "Accessible", text: "Components on accessible primitives." },
];

export default function App() {
  return (
    <main className="flex min-h-screen flex-col gap-24 py-24">
      <section className="mx-auto flex max-w-3xl flex-col items-center gap-6 px-8 text-center">
        <AnimatedHeading text={${quoted(title)}} className="text-5xl font-bold tracking-tight" />
        <p className="text-lg text-muted-foreground">Start editing src/App.tsx.</p>
        <Button size="lg">
          Get started <ArrowRight aria-hidden="true" />
        </Button>
      </section>
      <section aria-label="Highlights">
        <Marquee>
          {["Design", "Build", "Verify", "Ship"].map((word) => (
            <span key={word} className="rounded-full border px-6 py-2 text-muted-foreground">
              {word}
            </span>
          ))}
        </Marquee>
      </section>
      <section className="mx-auto grid max-w-5xl gap-6 px-8 sm:grid-cols-3">
        {features.map(({ icon: Icon, title, text }) => (
          <Card key={title}>
            <CardHeader>
              <Icon aria-hidden="true" className="size-6" />
              <CardTitle>{title}</CardTitle>
              <CardDescription>{text}</CardDescription>
            </CardHeader>
          </Card>
        ))}
      </section>
    </main>
  );
}
`;
}

function dashboardApp(title: string): string {
  return `import { KpiCard } from "@/components/dashboard/kpi-card";
import { TrendChart } from "@/components/dashboard/trend-chart";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

const revenue = [
  { label: "Jan", value: 12 },
  { label: "Feb", value: 18 },
  { label: "Mar", value: 15 },
  { label: "Apr", value: 24 },
  { label: "May", value: 28 },
  { label: "Jun", value: 33 },
];

export default function App() {
  return (
    <main className="mx-auto flex min-h-screen max-w-6xl flex-col gap-6 p-8">
      <h1 className="text-3xl font-bold tracking-tight">{${quoted(title)}}</h1>
      <section aria-label="Key metrics" className="grid gap-4 sm:grid-cols-3">
        <KpiCard label="Revenue" value="$45,231" change={20.1} />
        <KpiCard label="Active users" value="2,350" change={4.3} />
        <KpiCard label="Churn" value="2.4%" change={-0.6} />
      </section>
      <Card>
        <CardHeader>
          <CardTitle>Revenue, thousands</CardTitle>
        </CardHeader>
        <CardContent>
          <TrendChart title="Revenue by month" data={revenue} />
        </CardContent>
      </Card>
    </main>
  );
}
`;
}

export function componentTemplateFiles(
  template: Exclude<WebProjectTemplateId, "starter">,
  title: string,
): Record<string, string> {
  const files: Record<string, string> = {
    "components.json": COMPONENTS_JSON,
    "src/index.css": THEME_CSS,
    "src/lib/utils.ts": UTILS_TS,
    "src/components/ui/button.tsx": BUTTON_TSX,
    "src/components/ui/button.stories.tsx": BUTTON_STORIES,
    "src/components/ui/card.tsx": CARD_TSX,
    "src/components/ui/card.stories.tsx": CARD_STORIES,
  };
  switch (template) {
    case "ui":
      return { ...files, "src/App.tsx": uiApp(title) };
    case "landing":
      return {
        ...files,
        "src/App.tsx": landingApp(title),
        "src/components/sections/marquee.tsx": MARQUEE_TSX,
        "src/components/sections/marquee.stories.tsx": MARQUEE_STORIES,
        "src/components/sections/animated-heading.tsx": ANIMATED_HEADING_TSX,
        "src/components/sections/animated-heading.stories.tsx": ANIMATED_HEADING_STORIES,
      };
    case "dashboard":
      return {
        ...files,
        "src/App.tsx": dashboardApp(title),
        "src/components/dashboard/kpi-card.tsx": KPI_CARD_TSX,
        "src/components/dashboard/kpi-card.stories.tsx": KPI_CARD_STORIES,
        "src/components/dashboard/trend-chart.tsx": AREA_CHART_TSX,
        "src/components/dashboard/trend-chart.stories.tsx": AREA_CHART_STORIES,
      };
  }
}
