# Vendor Vortex — Top Trumps Decision Arena

**Built for the [Super MCP World Hackathon](https://supermcpworld.com) — Feb 20-22, 2026.**

**What if technology decisions were a card game?** Vendor Vortex transforms Claude's vendor comparisons into an interactive fighting-game-style card battle arena. Instead of reading walls of comparison text, users watch scored cards deal in with streaming animations, drag sliders to reweight what matters, and see rankings shift in real-time with battle narration — all inside a single MCP widget.

## Demo

```
Prompt: "Compare Postgres vs MySQL vs MongoDB for our e-commerce platform"

  Step 1: Define Arena          Step 2: Weigh & Battle         Step 3: Declare Winner
  ┌──────────────────────┐      ┌──────────────────────┐      ┌──────────────────────┐
  │  ★★★★ PostgreSQL     │      │  Scalability ━━━━ 75 │      │  WINNER: PostgreSQL  │
  │  ★★★  MySQL          │  →   │  Query Power ━━━ 60  │  →   │  Score: 87 / 100     │
  │  ★★   MongoDB        │      │  #1 Postgres  87     │      │  [Brief] [Detailed]  │
  │                      │      │  #2 MongoDB   72     │      │  [Copy to Clipboard] │
  │  [Enter the Arena →] │      │  #3 MySQL     58 KO  │      │  [Back to Arena]     │
  └──────────────────────┘      └──────────────────────┘      └──────────────────────┘
  Cards stream in as            Drag sliders → instant         Export decision brief,
  Claude thinks                 reorder + battle narration     copy & share
```

## MCP Capabilities Demonstrated (8/8)

1. **Streaming UI** — Cards deal in progressively as Claude generates options and criteria
2. **Structured tool output** — `structuredContent` delivers typed card data (options, criteria, rankings)
3. **Widget state** — 3-step wizard progression persisted via `useWidgetState`
4. **Follow-up messages** — "What am I missing?" sends contextual prompt via `useSendFollowUpMessage`
5. **Display modes** — Inline card preview, fullscreen battle arena via `useDisplayMode`
6. **Tool calling from widget** — `recompute-rankings` for narration, `export-decision` for documents
7. **`_meta` for model-invisible data** — Scores and explanations in `_meta` (never pollutes model context)
8. **`data-llm` annotations** — Step context, card state, and slider values annotated for the model

## Quick Start

```bash
bun install
skybridge dev        # Dev server + HMR + devtools at localhost:3000
```

## Architecture

```
                    Claude                        Server                        Widget
                      │                             │                             │
                      │  decision-matrix call       │                             │
                      │ ─────────────────────────── │                             │
                      │  options, criteria,          │                             │
                      │  explanations                │  structuredContent          │
                      │                              │ ───────────────────────────>│ Step 1: Cards deal in
                      │                              │  _meta: { scores,           │ (streaming)
                      │                              │    explanations }           │
                      │                              │                             │
                      │                              │                             │ User drags sliders
                      │                              │                             │ → client-side recalc
                      │                              │                             │   (zero latency)
                      │                              │  recompute-rankings         │
                      │                              │ <────────────────────────── │ On slider release
                      │                              │  rankings + commentary      │
                      │                              │ ───────────────────────────>│ Step 2: Battle narration
                      │                              │                             │
                      │                              │  export-decision            │
                      │                              │ <────────────────────────── │ Step 3: Declare winner
                      │                              │  document                   │
                      │                              │ ───────────────────────────>│ Copy to clipboard
```

**Key pattern:** The server is a **pass-through** — it has no LLM access. Claude provides all options, criteria, and explanations through the `inputSchema`. Scores are generated server-side via deterministic hashing (`hashScore`), enabling reliable **client-side recalculation** during slider drags. `_meta` carries scores and explanations without polluting model context.

## Tech Stack

| Technology | Version | Role |
|-----------|---------|------|
| Skybridge | 0.32+ | MCP App framework (server + widget) |
| React | 19 | Widget UI |
| Zod | 4 | Schema validation |
| Vite | 7 | Build tooling + HMR |
| Biome | 2.4 | Formatting + linting |
| Bun | Latest | Package management + runtime |
| Custom CSS | — | "Neon Colosseum" design system |

## Design System — "Neon Colosseum"

Fighting game character select meets MTG Arena meets cyberpunk HUD. Bold, intentional, memorable.

- **Display font:** Rajdhani (semi-condensed, HUD-like) — card names, scores, headings
- **Body font:** Exo 2 (geometric sans-serif) — stat labels, descriptions, buttons
- **4 rarity tiers:** Common (stone gray), Rare (sapphire blue), Epic (amethyst purple), Legendary (molten gold pulse)
- **Card states:** Deal-in animation, winner gold glow + crown, KO grayscale + tilt + stamp
- **10 keyframe animations:** `dealCard`, `crownPulse`, `slideInGlow`, `shimmer`, `legendaryPulse`, `fillBar`, `scoreReveal`, `koStamp`, `stepPulse`, `arenaFadeIn`
- **Background textures:** Dot grid (light mode), scan lines (dark mode) — pure CSS
- **Dark mode:** Automatic via `useLayout().theme`

## Deployment

```bash
bun run deploy       # Alpic deploy
bun run share        # Expose tunnel (vortex.unfetter.co)
```

Connect in Claude Desktop: Settings > Connectors > Add Custom Connector > `{alpicUrl}/mcp`

## Tools

| Tool | Type | Description |
|------|------|-------------|
| `decision-matrix` | Widget | Creates the arena: receives decision question, options (2-6), criteria (1-8), explanations. Returns scored cards with streaming UI. |
| `recompute-rankings` | Tool | Recomputes rankings with user-adjusted criterion weights. Returns new ordering + battle narration commentary. |
| `export-decision` | Tool | Generates a decision document (brief/detailed/executive format) summarizing the comparison results. |

## License

Built for the [Super MCP World Hackathon](https://supermcpworld.com) — Feb 20-22, 2026.
