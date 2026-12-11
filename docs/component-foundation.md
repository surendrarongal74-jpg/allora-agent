# Component foundation for generated web projects

Web projects the agent builds start from a template with real component libraries already set up, so pages come out accessible and consistent instead of hand-rolled. This covers projects the agent generates in a bot's computer, not ALLORA's own interface.

## Templates

`web_project` `scaffold` takes a `template`:

| Template | For | Comes with |
| --- | --- | --- |
| `ui` (default) | Apps | Tailwind CSS, shadcn/ui config and owned `button` and `card` components on Radix UI primitives, Lucide icons, a theme of semantic color tokens |
| `landing` | Marketing pages | `ui`, plus an animated heading and a marquee section built with Motion, in the style of Magic UI and React Bits |
| `dashboard` | Data views | `ui`, plus KPI cards and a trend chart on Recharts, in the style of Tremor |
| `starter` | No libraries | Plain utility classes |

Every component has a `*.stories.tsx` example, so `web_project_verify` renders each one on its own. Package versions are pinned in `packages/core/src/web-projects/component-catalog.ts` and installed from there, so a project scaffolds the same way on every computer.

## Choosing components

`web_project` `components` takes a plain description of what the page needs and answers from the catalog: which library fits, the items worth using, and the command that adds one.

| Library | Use it for | Added with |
| --- | --- | --- |
| [shadcn/ui](https://ui.shadcn.com) | Buttons, forms, dialogs, menus, tables, tabs | `npx shadcn add <item>` from the official registry |
| [Radix UI](https://www.radix-ui.com) | Accessible primitives under shadcn/ui or a custom widget | the `radix-ui` package |
| [Lucide](https://lucide.dev) | Icons | the `lucide-react` package |
| [Magic UI](https://magicui.design) | Animated marketing sections | its registry, item by item |
| [React Bits](https://reactbits.dev) | Text and background effects | its registry, item by item |
| [Tremor](https://www.tremor.so) | Dashboard charts and KPI blocks | copied components on Recharts |

Magic UI and React Bits items come from third-party registries. The agent is told to read what such a command adds.

## Optional component index

An operator can let `components` also search a hosted component index. It is off by default and needs no code change:

```sh
COMPONENT_DISCOVERY_PROVIDER=21st
COMPONENT_DISCOVERY_API_KEY=<key from the service>
```

The only provider today is [21st.dev](https://21st.dev)'s MCP server (the successor of its Magic MCP), searched with its `search` tool. It lives in `packages/adapters/src/providers/component-discovery/21st/` behind the `ComponentDiscoveryProvider` interface in `packages/adapters/src/web-projects/component-discovery.ts`, so another index can be added beside it. When the index fails, the catalog still answers.

## Interaction patterns

`components` also suggests interaction patterns, such as a hold-to-confirm action, scramble text, a detent knob or a receipt that prints when payment clears. They are listed in `packages/core/src/web-projects/interaction-patterns.ts` as descriptions only: what the interaction is, when to use it and how to build it with Motion and Tailwind. No code comes with them; the agent recreates each idea itself.

These patterns are inspired by the interface studies in [dqnamo's Lab](https://www.dqnamo.com/lab): Tactile Button, Scramble Text, Receipt Printer, Cassette Audio Player, Hold to Confirm, Magnetic Drop Zone, Dynamic Button, Playing Cards, Ticket, Stamp, Scroll Fade List, Advanced Model Selector, Animated Signature, Logo Trace Loader, Iridescent Foil, Detent Knob and Contactless Payment. The Lab publishes no license or install registry, so none of its code is copied or installed.
