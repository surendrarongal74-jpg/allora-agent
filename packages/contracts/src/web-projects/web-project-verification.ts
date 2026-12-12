import * as z from "zod";

/** What a web project verification can look at. Each kind is answered by whichever engine provides it. */
export const VERIFICATION_CHECK_KINDS = [
  "smoke",
  "audit",
  "accessibility",
  "components",
  "visual",
  "design",
] as const;
export type VerificationCheckKind = (typeof VERIFICATION_CHECK_KINDS)[number];

export const AUDIT_CATEGORIES = ["performance", "accessibility", "bestPractices", "seo"] as const;
export type AuditCategory = (typeof AUDIT_CATEGORIES)[number];

export const ISSUE_IMPACTS = ["critical", "serious", "moderate", "minor"] as const;
export type IssueImpact = (typeof ISSUE_IMPACTS)[number];

const text = z.string().max(4_000);
const shortList = z.array(text).max(200);
const score = z.number().min(0).max(100).nullable();

const interactionSchema = z.object({
  step: text,
  ok: z.boolean(),
  error: text.optional(),
});

export const smokeResultSchema = z.object({
  kind: z.literal("smoke"),
  url: text,
  status: z.number().int().nullable(),
  loadMs: z.number().nonnegative().nullable(),
  title: text.optional(),
  consoleErrors: shortList,
  pageErrors: shortList,
  failedRequests: shortList,
  /** The page rendered nothing a person can see: no text and no media. */
  blank: z.boolean(),
  screenshot: text.optional(),
  interactions: z.array(interactionSchema).max(100),
});

export const auditResultSchema = z.object({
  kind: z.literal("audit"),
  scores: z.object({
    performance: score,
    accessibility: score,
    bestPractices: score,
    seo: score,
  }),
  failedAudits: z
    .array(z.object({ id: text, title: text, category: text, score: z.number().nullable() }))
    .max(200),
});

export const accessibilityIssueSchema = z.object({
  code: text,
  message: text,
  selector: text,
  impact: z.enum(ISSUE_IMPACTS),
});

export const accessibilityResultSchema = z.object({
  kind: z.literal("accessibility"),
  issues: z.array(accessibilityIssueSchema).max(500),
});

export const componentResultSchema = z.object({
  kind: z.literal("components"),
  results: z
    .array(
      z.object({
        name: text,
        ok: z.boolean(),
        error: text.optional(),
        consoleErrors: shortList,
        screenshot: text.optional(),
      }),
    )
    .max(200),
});

export const visualResultSchema = z.object({
  kind: z.literal("visual"),
  reference: text,
  screenshot: text,
  similarity: z.number().min(0).max(1),
  /** Areas of the page that differ most, by where they sit (`top-left`, `middle`, ...). */
  regions: z.array(z.object({ area: text, mismatch: z.number().min(0).max(1) })).max(16),
  diffImage: text.optional(),
});

export const DESIGN_RULES = [
  "emoji-icon",
  "inline-style",
  "placeholder",
  "default-theme",
  "default-font",
] as const;

export const designIssueSchema = z.object({
  rule: z.enum(DESIGN_RULES),
  file: text.optional(),
  line: z.number().int().positive().optional(),
  message: text,
});

/** Source patterns that make a page look generated rather than designed. */
export const designResultSchema = z.object({
  kind: z.literal("design"),
  files: z.number().int().nonnegative(),
  issues: z.array(designIssueSchema).max(500),
});

/** A check its engine could not run: a missing tool, a crash, a page that never answered. */
export const erroredCheckSchema = z.object({
  kind: z.enum(VERIFICATION_CHECK_KINDS),
  error: text,
});

export const checkResultSchema = z.union([
  smokeResultSchema,
  auditResultSchema,
  accessibilityResultSchema,
  componentResultSchema,
  visualResultSchema,
  designResultSchema,
  erroredCheckSchema,
]);
export type CheckResult = z.infer<typeof checkResultSchema>;
export type SmokeResult = z.infer<typeof smokeResultSchema>;
export type AuditResult = z.infer<typeof auditResultSchema>;
export type AccessibilityResult = z.infer<typeof accessibilityResultSchema>;
export type ComponentResult = z.infer<typeof componentResultSchema>;
export type VisualResult = z.infer<typeof visualResultSchema>;
export type DesignResult = z.infer<typeof designResultSchema>;
export type DesignIssue = z.infer<typeof designIssueSchema>;

/** What the in-computer runner prints as its last line. */
export const runnerOutputSchema = z.object({ checks: z.array(checkResultSchema).max(20) });

export const verificationThresholdsSchema = z.object({
  /** Minimum audit score per category, 0 to 100. */
  scores: z
    .object({
      performance: z.number().min(0).max(100),
      accessibility: z.number().min(0).max(100),
      bestPractices: z.number().min(0).max(100),
      seo: z.number().min(0).max(100),
    })
    .partial()
    .optional(),
  maxConsoleErrors: z.number().int().min(0).optional(),
  /** Issues at this impact or worse fail accessibility. */
  failAtImpact: z.enum(ISSUE_IMPACTS).optional(),
  /** Minimum similarity to a reference image, 0 to 1. */
  minSimilarity: z.number().min(0).max(1).optional(),
});
export type VerificationThresholds = z.infer<typeof verificationThresholdsSchema>;

const verificationAttemptSchema = z.object({
  attempt: z.number().int().positive(),
  at: z.string(),
  verdict: z.enum(["passed", "failed", "incomplete"]),
  failureKeys: z.array(z.string()).max(500),
});

/** The observation log of one project's verify rounds, kept with the project. */
export const verificationLogSchema = z.object({ attempts: z.array(verificationAttemptSchema) });
export type VerificationLog = z.infer<typeof verificationLogSchema>;
export type VerificationAttempt = z.infer<typeof verificationAttemptSchema>;
