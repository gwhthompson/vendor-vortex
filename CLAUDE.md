# Vendor Vortex — Top Trumps Decision Arena

MCP App that turns technology comparisons into a fighting-game-style card battle. Claude populates the arena with scored cards, users drag sliders to reweight criteria, and rankings reorder instantly with battle narration.

## Architecture Decision: Pass-Through Server

Server has NO LLM access. The LLM provides options, criteria, and explanations through the inputSchema. Scores are generated server-side via deterministic hashing (hashScore) for demo consistency — this ensures identical inputs always produce identical scores, enabling reliable client-side recalculation during slider drags.

## Architecture Decision: Pre-Computed Scores in `_meta`

All per-option per-criterion scores are computed by the LLM during the initial `decision-matrix` call. Delivered in `_meta.scores` and `_meta.explanations`. Widget loads into `useRef` on mount (stays model-invisible — correct since `_meta` data should never leak to model context). Slider drags trigger client-side `calculateWeightedScore()` for instant feedback — ZERO latency, no API calls. Slider RELEASE calls `recompute-rankings` for LLM narration.

## Architecture Decision: Parent-Owns-Fetch for Multi-Step Wizards

When a child step doesn't control WHEN data fetching happens (e.g., export triggered by parent's "Next" button), the parent should own `useCallTool` and pass `isPending`/data as props. Child becomes presentational. This avoids `useEffect`-based triggers and prevents re-fetches on unmount/remount navigation. `useWidgetState` caches survive component unmount — show cached data immediately on re-navigation.

## 3-Step Wizard Flow

1. **Define Arena** — Cards deal in as Claude streams options + criteria (streaming demo)
2. **Weigh & Battle** — Drag sliders to reweight criteria, cards reorder with animation (THE demo moment)
3. **Declare Winner** — Export decision brief, copy-to-clipboard

## State Split

| State | API | LLM-visible? |
|-------|-----|-------------|
| `step`, `decision`, `options[]`, `criteria[]`, `weights{}`, `winner` | `useWidgetState` | Yes |
| `scores{}`, `explanations{}`, `context` (from `_meta`) | `useRef` | No (correct: `_meta` data stays model-invisible) |
| `editingCardId`, `animatingCards` | `useState` | No |

## Tools

1. **`decision-matrix`** (widget) — Receives decision question, options, criteria, scores, explanations
2. **`recompute-rankings`** — Recompute rankings with new weights, returns narration
3. **`export-decision`** — Generate decision document in specified format

## Architecture

```
vendor-vortex/
  server/src/server.ts           # McpServer definition (THE file we edit)
  server/src/index.ts            # Entry point: imports server, calls server.run(), exports AppType
  web/src/helpers.ts             # generateHelpers<AppType>() — type-safe hooks
  web/src/widgets/decision-matrix.tsx  # 3-step wizard widget (main UI)
  web/src/index.css              # "Neon Colosseum" design system (custom CSS, NO Tailwind)
  SPEC.md                        # Source of truth for requirements
  biome.json                     # Biome formatter/linter config
```

## Key Files

- `server/src/server.ts` — McpServer with 1 widget + 2 tools, method-chained. `export default server` + `export type AppType`
- `server/src/index.ts` — Imports server, calls `server.run()`, re-exports AppType. **DO NOT EDIT.**
- `web/src/helpers.ts` — `import type { AppType } from "../../server/src/server"` then `generateHelpers<AppType>()`
- `web/src/widgets/decision-matrix.tsx` — Widget name MUST match filename. Uses `mountWidget(<DecisionMatrix />)`

## Code Style

- **Biome** for formatting + linting (auto-runs via Claude Code hook on every Edit/Write)
- 2-space indent, double quotes (Biome config)
- TypeScript strict mode
- Imports: `skybridge/server` for server, `skybridge/web` for widget, `zod` for schemas (separate package, v4)

## Styling — "Neon Colosseum" Design System

- **Custom CSS** — NO Tailwind. Own CSS custom properties in `web/src/index.css`
- **Display font**: Rajdhani (semi-condensed, HUD-like) — card names, scores, headings
- **Body font**: Exo 2 (geometric sans-serif) — stat labels, descriptions, buttons
- Loaded via Google Fonts `@import` in CSS. Fallback: `system-ui, sans-serif`
- **Dark mode**: `useLayout().theme` → set `class="dark"` on root → CSS `.dark` overrides
- **Color system**: 6 criterion accents, 4 rarity tiers (common/rare/epic/legendary), winner gold glow, KO state
- **Card animations**: `dealCard` entrance, `crownPulse` for winner, `koStamp` for eliminated, `shimmer` for skeleton
- **Background textures**: Pure CSS dot grid (light) / scan lines (dark)
- **Dynamic values**: CSS custom properties set via React `style` prop (e.g., `--bar-width`)

## Skybridge Patterns (validated against official docs)

**Server:**
- `McpServer` from `skybridge/server` — constructor: `new McpServer({ name, version }, { capabilities: {} })`
- `registerWidget(name, resourceConfig, toolConfig, handler)` — 4 args
- `registerTool(name, config, handler)` — 3 args
- Handler returns: `{ structuredContent, content: [{ type: "text", text: "..." }], _meta? }`
- Method chaining required for TypeScript type inference

**Widget:**
- `useToolInfo<"widget-name">()` → `{ input, output, isPending, isSuccess, responseMetadata }` — `output` IS `structuredContent` directly. `responseMetadata` IS `_meta`. `isSuccess` = true when tool finished.
- `useCallTool("tool-name")` → `{ callTool, callToolAsync, data, isPending, isSuccess }` — `data.structuredContent` for tool response data. `callTool(input, { onSuccess })` callback pattern preferred. **`callTool` is NOT stable** — prefer calling from event handlers.
- `useWidgetState(defaults)` → `[state, setState]` — LLM-visible.
- `useDisplayMode()` → `[mode, setMode]` — "inline" | "fullscreen" | "pip"
- `useSendFollowUpMessage()` → `sendMessage("prompt text")` (takes a plain string)
- `useLayout()` → `{ theme, maxHeight, safeArea }` — destructure immediately; wrapper object is new every render

## Streaming

```tsx
const { input, output, isPending, isSuccess } = useToolInfo<"decision-matrix">();
// isPending && input has data → streaming phase (cards dealing in)
// isSuccess && output → complete (full arena ready)
// neither → idle/empty state
```

## Commands

```bash
bun install                           # Install dependencies
skybridge dev                         # Dev server + HMR + devtools at localhost:3000
bun run share                         # SHARE=1 → exposePlugin → Expose tunnel (vortex.unfetter.co)
skybridge build                       # Vite production build
skybridge start                       # Run production server
bun run deploy                        # Alpic deploy
bun run check                         # tsc --noEmit && biome check .
bunx biome check --write <file>       # Format + lint a file
```

## Gotchas

- **`server.run()` required in entry point** — `server/src/index.ts` must import the server and call `server.run()`. Without it, the HTTP server never binds.
- **Two-file server pattern** — `server/src/index.ts` is the entry point (imports server, calls `run()`, exports `AppType`). `server/src/server.ts` is McpServer definition (we edit this). Don't put `server.run()` in `server.ts`.
- **Widget filename = widget name** — `registerWidget("decision-matrix", ...)` requires `web/src/widgets/decision-matrix.tsx`
- **`_meta` never reaches the model** — use for large data (scores, explanations). `structuredContent` is what the LLM reads.
- **`_meta` data must never flow into `useWidgetState`** — both sync to model context. Store `_meta` data in `useRef`.
- **`content` must be array format** — `[{ type: "text", text: "..." }]`, not a plain string
- **`useCallTool().callTool` is NOT stable** — prefer calling from event handlers. If `useEffect` is unavoidable, stabilize with `useRef` + dedup key.
- **`useLayout()` returns a new object every render** — destructure immediately. Individual values are stable.
- **`--use-forwarded-host` required for tunnels** — without it, widget iframe loads Vite modules from `localhost` instead of tunnel URL → white box. Always use `bun run share` (not manual `skybridge dev` + `expose`).
- **Tunnel URL**: `https://vortex.unfetter.co` — Expose `--server=main` maps to `unfetter.co`
- **NO Tailwind** — this project uses custom CSS with own CSS variables. Do NOT add Tailwind.
- **Google Fonts need CSP** — if font loading is blocked, fonts degrade to `system-ui, sans-serif`.
- **Annotations are hints** — `readOnlyHint`, `openWorldHint`, `destructiveHint` (all boolean)
- **Inline display mode constraints** — max 2 CTAs, no overflow scroll. Use `min-h-[400px]` and guide users to fullscreen.

## Skill Routing

- `/mcp-app-builder` — PRIMARY. Use for all development: widgets, tools, state, UI, deployment.
- `/mcp-protocol` — SUPPLEMENTARY. Only for protocol-specific questions (annotations, transports, JSON-RPC).

## Resources

| Resource | URL | When to consult |
|----------|-----|-----------------|
| Skybridge docs | https://docs.skybridge.tech/llms-full.txt | Widget/tool implementation, server patterns, deployment |
| Skybridge API ref | https://docs.skybridge.tech/api-reference.md | Exact API signatures, type definitions |
| MCP protocol | https://modelcontextprotocol.io/llms.txt | Protocol questions: annotations, transports, JSON-RPC |
| Claude/Anthropic | https://platform.claude.com/docs/llms.txt | Claude API, tool use patterns, model capabilities |
| Zod | https://zod.dev/llms.txt | Schema validation API, types |
| Bun | https://bun.sh/llms.txt | Package management, runtime, build tools |
| Biome | https://biomejs.dev/reference/configuration/ | Formatter/linter configuration, rules |
| Alpic deploy | https://docs.alpic.ai/quickstart | Deployment configuration |
| Google Fonts | https://fonts.google.com | Rajdhani + Exo 2 font loading |
