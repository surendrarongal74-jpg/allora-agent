/**
 * Built-in skills for building websites, apps and Android apps on the bot's computer.
 * Generic how-tos only; the QA command they name ships in the computer image.
 */
export const FRONTEND_SKILLS: Array<{ name: string; description: string; body: string }> = [
  {
    name: "Build a website",
    description: "Design and build a production-quality website or web app, then QA it",
    body: `Build a real, working site the user would ship, not a demo. It is done only when Visual QA passes, never just because it compiles.

## 1. Understand before designing
- Pin down the goal, audience, the one action a visitor should take, required pages, real content (copy, images, products, prices) and any brand assets. Ask only for what you cannot infer; never invent business facts, testimonials, logos or metrics. Mark placeholders clearly.
- Pick the category and start from its proven structure, then adapt it:
  - Landing: hero with one call to action, proof, features, pricing or offer, FAQ, final call to action, footer.
  - SaaS: landing plus pricing, sign in and sign up, an app shell (sidebar or top nav, settings).
  - Portfolio: intro, selected work grid, case-study page, about, contact.
  - E-commerce: catalog with filters, product page, cart, checkout form, order confirmation.
  - Dashboard: shell with navigation, summary metrics, charts and tables with empty, loading and error states.
- Write a short design direction in DESIGN.md: tone, one typeface pair, a type scale, a 4 or 8 px spacing scale, radii, one neutral ramp plus one accent and the semantic colors (success, warning, destructive), and a sitemap with the navigation. Choose from the content and audience, not habit. Avoid generic AI looks: no gradient blobs, glows or rainbow accents, no random colors, no walls of identical cards, no emoji as icons. Restraint, real hierarchy and generous whitespace read as professional.

## 2. Scaffold
- Check node and npm. If missing, download the current LTS Linux .tar.gz for this architecture from nodejs.org/dist, verify it against SHASUMS256.txt, extract it under ~/.local and put its bin on PATH.
- Default stack: Vite + React + TypeScript + Tailwind CSS. Use Next.js only when the site needs server rendering, API routes or server-side auth. Initialise shadcn/ui with \`npx shadcn@latest init\`.
- Turn DESIGN.md into one tokens source (CSS variables in the global stylesheet mapped in the Tailwind theme). Components read tokens only, never raw hex values or ad hoc spacing.

## 3. Reuse components before writing them
- Search registries first: shadcn/ui (\`npx shadcn@latest search @shadcn -q <term>\`, then \`npx shadcn@latest add <name>\`) for primitives, forms, dialogs, tables and charts; Radix UI or Base UI for unstyled accessible primitives; Lucide for icons; Tremor blocks for dashboards; Magic UI or React Bits for a single tasteful motion moment. Add a third-party registry item by URL only after reading its source.
- Before adding any dependency, check its license and maintenance: \`npm view <pkg> license version time.modified\`. Prefer MIT, ISC, Apache-2.0 or BSD. Do not ship code under a non-commercial, Commons Clause or unclear license without telling the user. Record each added package and its license in DESIGN.md.
- Compose pages from shared components (Header, Footer, Section, Button, Card, Field). Fix a component once instead of patching copies.

## 4. Make it work
- Every link goes somewhere real, every button does something, mobile navigation opens and closes, forms validate with labeled fields and visible errors and show a success state. Auth uses an established library with sessions, never hand-rolled password storage.
- Mobile first: fluid layouts with flex or grid, \`max-w\` containers, \`min-w-0\` on flex children, responsive images with width, height and alt text, tap targets of at least 44 px on touch.
- Never put secrets in client code or committed files. Read them from an untracked .env.local and commit a .env.example with placeholder values.

## 5. Preview live
- Run the dev server in the background bound to 127.0.0.1 with a fixed port, log to a file, and open the URL with open_path so the user can watch it in the computer's browser. Keep it running while you iterate.

## 6. QA and deliver
- Follow the Visual QA skill on every page until it is clean, then run a production build and QA the built preview too.
- Report what was built, how to run it, the QA results with the screenshots attached, and anything not done. Publishing or deploying anywhere outside the computer needs the user's explicit approval first.`,
  },
  {
    name: "Visual QA",
    description: "Check a web page at phone, tablet and desktop widths and fix what breaks",
    body: `Prove a web page looks right and works before calling it done. Report only results you actually ran.

1. Start the app (dev server or production preview) and wait until the URL answers.
2. Run \`rakazo-frontend-qa <url> --out qa/<page>\`. It saves full-page screenshots at 390, 768 and 1440 px and writes qa/<page>/report.json with errors and warnings: sideways scroll and the elements causing it, content outside the viewport, clipped text, overlapping or covered controls, small tap targets, unnamed controls and unlabeled fields, broken images, console errors, failed requests, broken links and in-page anchors, and buttons that do nothing. Exit code 0 means no errors. If the command is missing, the same checks can be run with Playwright directly.
3. Read every screenshot as an image. The report misses taste: check hierarchy, alignment, spacing rhythm, contrast, awkward wrapping, orphaned words, empty or placeholder areas, and that the design looks intentional at each width.
4. Fix causes, not symptoms: a fixed width, a missing \`min-w-0\` or \`flex-wrap\`, an image without max-width, absolute positioning, a long unbroken string. Never hide overflow on the body to silence the check.
5. Test the flows by hand in the browser: open and close the mobile menu, submit each form empty and valid, follow the main call to action.
6. Re-run until there are no errors and every remaining warning is deliberate.
7. Run \`rakazo-frontend-qa <url> --out qa/<page> --lighthouse --pa11y\` (these need npx). Aim for accessibility 100 and performance 90 or more on the production build, and no WCAG2AA errors.
8. Attach the final screenshots and summarise the real numbers and any remaining issue with its reason.`,
  },
  {
    name: "Build an Android app",
    description: "Build a native Android app with Kotlin, Jetpack Compose and Material 3",
    body: `Build a native Android app the way current Android guidance recommends. Never claim it builds or runs unless you ran it.

## Design
- Clarify the app's core tasks and screens, then sketch navigation (bottom bar for 3 to 5 top-level destinations, otherwise a stack). Use Material 3: dynamic color with a fallback scheme generated from one seed color, the Material type scale, and adaptive layouts for compact, medium and expanded widths (NavigationSuiteScaffold or window size classes).

## Architecture (Now in Android style)
- Single activity, Jetpack Compose, Navigation Compose with type-safe routes.
- Layers: ui (stateless composables plus a ViewModel per screen exposing one UiState through StateFlow, collected with collectAsStateWithLifecycle), domain (use cases only when logic is shared), data (repositories as the single source of truth over Room and network sources, with Kotlin coroutines and Flow).
- Split features into modules once the app grows (feature:*, core:data, core:designsystem, core:model). Dependency injection with Hilt when there is more than a handful of dependencies; manual constructors are fine for small apps.
- A core design system module holds the theme, typography and shared components; screens never hardcode colors or sizes.

## Motion
- Use Compose animation APIs with purpose: animate*AsState for value changes, AnimatedVisibility and AnimatedContent for state changes, updateTransition for coordinated changes, shared element transitions between list and detail. Use Lottie (lottie-compose) only for illustrative moments such as onboarding or empty states. Respect the system's reduced motion setting.

## Build
- Use the Gradle wrapper with a version catalog (gradle/libs.versions.toml), Kotlin DSL, the current stable Android Gradle Plugin and Compose BOM, minSdk 24 or higher.
- Check for a JDK 17+ and an Android SDK (ANDROID_HOME or sdkmanager). If either is missing and cannot be installed without root, still write the full project, then say plainly that it was not built and give the exact commands to build it (\`./gradlew assembleDebug\`, \`./gradlew test\`).
- When the SDK is present: run unit tests, build the debug APK, and attach it with its path. Add Compose UI tests for the main flow and screenshot or preview checks for each screen at phone and tablet sizes.
- Keep keys and signing configs out of the repository; read them from local.properties or the environment.`,
  },
  {
    name: "Screenshot to code",
    description: "Recreate a page from a screenshot or design image, then compare them",
    body: `Recreate a reference image as a working, responsive page, then prove the match.

1. Study the reference: layout grid, column widths, spacing steps, type sizes and weights, colors (sample them from the image), radii, shadows and every piece of text. Write these down as design tokens first.
2. Build it with the Build a website skill's stack and components. Use real text from the image; for images, use clearly marked placeholders of the right size unless the user supplies assets.
3. Screenshot your page at the reference's width with \`rakazo-frontend-qa <url> --out qa/match --viewports ref:<width>x<height>\`.
4. Compare side by side: \`magick reference.png qa/match/ref-<width>.png +append compare.png\`, and \`magick compare reference.png qa/match/ref-<width>.png -compose src diff.png\` to see differing areas (crop both to the same size first). Read both images, list the visible differences and fix the largest first. Repeat until the remaining differences are negligible.
5. The reference shows one width; make the other widths sensible and run the full Visual QA skill before delivering. Attach the comparison image.`,
  },
];
