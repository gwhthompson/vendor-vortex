# Vendor Vortex — Top Trumps Decision Arena

## 1. Value Proposition

"Top Trumps for technology decisions." Vendor Vortex transforms Claude's vendor comparisons into an interactive card battle arena. Instead of reading a wall of text, users watch cards deal in, drag sliders to reweight what matters, and see rankings shift in real-time with battle narration.

**8 MCP Apps capabilities demonstrated:**
1. Streaming UI (cards deal as Claude thinks)
2. Structured tool output (card data)
3. Widget state (wizard progression)
4. Follow-up messages (ask for more options)
5. Display modes (inline → fullscreen)
6. Tool calling from widget (recompute-rankings, export-decision)
7. `_meta` for model-invisible data (scores, explanations)
8. `data-llm` annotations (step context for model)

## 2. Communication Loop

```
User: "Compare Postgres vs MySQL vs MongoDB for our e-commerce platform"
  → Claude calls decision-matrix tool with scored cards
    → Widget streams cards into arena (Step 1: Define Arena)
      → User drags "Scalability" slider up (Step 2: Weigh & Battle)
        → Client-side instant reorder (from useRef scores)
        → On slider release: callTool("recompute-rankings") → narration
          → User clicks "Declare Winner" (Step 3)
            → Export decision brief → copy to clipboard
              → "What about Redis?" → useSendFollowUpMessage
                → Claude re-calls decision-matrix with 4 options → in-situ update
```

## 3. Tool Schemas

### 3a. `decision-matrix` (widget tool)

**Input Schema:**
```typescript
{
  decision: z.string().describe("The decision question being evaluated"),
  options: z.array(z.object({
    name: z.string().describe("Option name (e.g., 'PostgreSQL')"),
    tagline: z.string().describe("One-line pitch (e.g., 'The enterprise workhorse')"),
    tags: z.array(z.string()).describe("Type tags (e.g., ['SQL', 'OSS', 'ACID'])"),
    rarity: z.enum(["common", "rare", "epic", "legendary"]).describe("Card rarity based on market position"),
  })).describe("Options to compare (2-6)"),
  criteria: z.array(z.object({
    name: z.string().describe("Criterion name (e.g., 'Scalability')"),
    description: z.string().describe("What this criterion measures"),
  })).describe("Evaluation criteria (3-8)"),
  explanations: z.record(z.string(), z.record(z.string(), z.string()))
    .describe("Brief explanation per option per criterion. Key: optionName, Value: { criterionName: explanation }"),
  context: z.string().optional().describe("Additional context about the decision"),
}
```

**Handler returns:**
```typescript
{
  structuredContent: {
    decision: string,
    options: Array<{ name, tagline, tags, rarity }>,
    criteria: Array<{ name, description }>,
    totalOptions: number,
    totalCriteria: number,
  },
  content: [{ type: "text" as const, text: "Arena ready: {N} options across {M} criteria for '{decision}'" }],
  _meta: {
    scores: Record<string, Record<string, number>>,  // optionName → criterionName → 0-100
    explanations: Record<string, Record<string, string>>,
    context: string,
  }
}
```

### 3b. `recompute-rankings` (tool)

**Input Schema:**
```typescript
{
  decision: z.string(),
  options: z.array(z.object({ name: z.string(), tagline: z.string() })),
  criteria: z.array(z.object({ name: z.string() })),
  weights: z.record(z.string(), z.number().min(0).max(100))
    .describe("User-adjusted criterion weights. Key: criterionName, Value: 0-100"),
  previousWinner: z.string().optional()
    .describe("Name of the previous top-ranked option, for narration"),
}
```

**Handler returns:**
```typescript
{
  structuredContent: {
    rankings: Array<{ name: string, rank: number, score: number, delta: string }>,
    commentary: string,  // Battle narration (e.g., "PostgreSQL surges ahead as Scalability weight increases!")
    topCriterion: string,  // Most weighted criterion name
  },
  content: [{ type: "text" as const, text: "Rankings updated: {commentary}" }],
  _meta: {
    explanations: Record<string, string>,  // Per-option summary with new weights
  }
}
```

### 3c. `export-decision` (tool)

**Input Schema:**
```typescript
{
  decision: z.string(),
  options: z.array(z.object({
    name: z.string(),
    tagline: z.string(),
    score: z.number(),
    rank: z.number(),
  })),
  criteria: z.array(z.object({
    name: z.string(),
    weight: z.number(),
  })),
  winner: z.string().describe("Name of the winning option"),
  format: z.enum(["brief", "detailed", "executive"]).default("brief"),
}
```

**Handler returns:**
```typescript
{
  structuredContent: {
    format: string,
    document: string,  // Markdown formatted decision document
    summary: string,
    optionCount: number,
    criteriaCount: number,
    winnerName: string,
    winnerScore: number,
  },
  content: [{ type: "text" as const, text: "Decision exported: {winnerName} wins with score {winnerScore}" }],
}
```

## 4. Widget Implementation

### 4a. Step 1: Define Arena (Streaming)

```
┌─────────────────────────────────────────────┐
│  ⚔️ VENDOR VORTEX                          │
│  "Best database for e-commerce platform"    │
│                                             │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  │
│  │ ★★★★     │  │ ★★★      │  │ ★★       │  │
│  │ Postgres │  │  MySQL   │  │ MongoDB  │  │
│  │ ───────  │  │ ───────  │  │ ───────  │  │
│  │ The      │  │ The      │  │ The      │  │
│  │ enterprise│  │ reliable │  │ flexible │  │
│  │ workhorse│  │ classic  │  │ newcomer │  │
│  │          │  │          │  │          │  │
│  │ [SQL]    │  │ [SQL]    │  │ [NoSQL]  │  │
│  │ [OSS]    │  │ [OSS]    │  │ [Cloud]  │  │
│  │ [ACID]   │  │ [ACID]   │  │ [JSON]   │  │
│  └──────────┘  └──────────┘  └──────────┘  │
│                                             │
│  Criteria: Scalability, Query Power,        │
│  Developer Experience, Cost, Reliability     │
│                                             │
│  ○ Define  ● Weigh  ○ Decide               │
│                    [Enter the Arena →]       │
└─────────────────────────────────────────────┘
```

- Cards animate in with `dealCard` + stagger timing
- During streaming (`isPending`): skeleton cards with shimmer
- Each card shows: rarity stars, name, tagline, tags
- Criteria listed below cards
- "Enter the Arena" button advances to Step 2

### 4b. Step 2: Weigh & Battle (THE Demo Moment)

```
┌─────────────────────────────────────────────┐
│  ⚔️ BATTLE STATS                           │
│                                             │
│  Scalability    ━━━━━━━━━━━━━━━━━━━━ 75    │
│  Query Power    ━━━━━━━━━━━━━━━━━    60    │
│  Dev Experience ━━━━━━━━━━━━━━━━     50    │
│  Cost           ━━━━━━━━━━━━         40    │
│  Reliability    ━━━━━━━━━━━━━━━━━━   65    │
│                                             │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  │
│  │ #1 👑    │  │ #2       │  │ #3 ☠️    │  │
│  │ Postgres │  │ MongoDB  │  │  MySQL   │  │
│  │ Score:87 │  │ Score:72 │  │ Score:58 │  │
│  │          │  │          │  │          │  │
│  │ ████░ 85 │  │ ████░ 78 │  │ ███░░ 62 │  │
│  │ █████ 92 │  │ ███░░ 65 │  │ ████░ 80 │  │
│  │ ███░░ 70 │  │ ████░ 82 │  │ ███░░ 60 │  │
│  └──────────┘  └──────────┘  └──────────┘  │
│                                             │
│  "PostgreSQL dominates with high            │
│   Scalability weight — the enterprise       │
│   workhorse flexes its muscles!"            │
│                                             │
│  [← Back]    [⚡ What am I missing?]        │
│              [Declare Winner →]              │
└─────────────────────────────────────────────┘
```

- Sliders for each criterion (0-100 weight)
- **On drag**: client-side `calculateWeightedScore()` reorders cards instantly
- **On release**: `callTool("recompute-rankings")` for LLM narration
- Cards show rank badge (#1 gold, #2 silver, #3 bronze)
- Winner card: gold glow, crown, scale 1.03
- Bottom-ranked: KO state (grayscale, tilt, "KO" stamp)
- Commentary text below cards
- "What am I missing?" → `useSendFollowUpMessage`

### 4c. Step 3: Declare Winner

```
┌─────────────────────────────────────────────┐
│  🏆 WINNER: PostgreSQL                      │
│  Score: 87 / 100                            │
│                                             │
│  Decision Brief:                            │
│  ┌────────────────────────────────────────┐ │
│  │ # Database Decision: E-Commerce        │ │
│  │                                        │ │
│  │ ## Winner: PostgreSQL (87/100)         │ │
│  │ The enterprise workhorse wins on       │ │
│  │ Scalability (85) and Query Power (92)  │ │
│  │                                        │ │
│  │ ## Runners Up                          │ │
│  │ 2. MongoDB (72) — Flexible but...     │ │
│  │ 3. MySQL (58) — Reliable but...       │ │
│  └────────────────────────────────────────┘ │
│                                             │
│  Format: [Brief] [Detailed] [Executive]     │
│                                             │
│  [📋 Copy to Clipboard]                    │
│  [← Back to Arena]                          │
└─────────────────────────────────────────────┘
```

- Export format selector (brief/detailed/executive)
- Parent-owns-fetch: parent calls `export-decision`, passes data as props
- Rendered markdown document
- Copy-to-clipboard with iframe fallback
- "Back to Arena" returns to Step 2 with cached state

## 5. State Management

### Widget State (LLM-visible via `useWidgetState`)
```typescript
{
  step: 1 | 2 | 3,
  decision: string,
  options: Array<{ name, tagline, tags, rarity }>,
  criteria: Array<{ name, description }>,
  weights: Record<string, number>,  // criterionName → 0-100
  winner: string | null,
  exportFormat: "brief" | "detailed" | "executive",
}
```

### Ref State (Model-invisible via `useRef`)
```typescript
{
  scores: Record<string, Record<string, number>>,   // from _meta
  explanations: Record<string, Record<string, string>>,  // from _meta
  context: string,  // from _meta
  rankings: Array<{ name, rank, score, delta }>,  // latest rankings
  commentary: string,  // latest narration
}
```

### Ephemeral State (via `useState`)
```typescript
{
  localRankings: Array<{ name, rank, score, delta }>,
  localCommentary: string,
  localWeights: Record<string, number>,
  exportDoc: string,
  copied: boolean,
}
```

## 6. Client-Side Score Calculation

```typescript
function calculateWeightedScore(
  optionName: string,
  scores: Record<string, Record<string, number>>,
  weights: Record<string, number>,
): number {
  const optionScores = scores[optionName];
  if (!optionScores) return 0;

  let totalWeight = 0;
  let weightedSum = 0;

  for (const [criterion, weight] of Object.entries(weights)) {
    const score = optionScores[criterion] ?? 50;
    weightedSum += score * weight;
    totalWeight += weight;
  }

  return totalWeight > 0 ? Math.round(weightedSum / totalWeight) : 50;
}
```

Used on slider drag for instant feedback. Matches server-side calculation so rankings are consistent.

## 7. Streaming Implementation

```tsx
const { input, output, isPending, isSuccess } = useToolInfo<"decision-matrix">();

// Phase 0: Idle — no tool call yet
if (!isPending && !isSuccess) {
  return <EmptyArena />;
}

// Phase 1: Streaming — tool-input-partial events, input updates progressively
if (isPending && input?.options?.length) {
  return <StreamingArena options={input.options} criteria={input.criteria ?? []} />;
}

// Phase 1b: Streaming but no data yet — skeleton
if (isPending) {
  return <SkeletonArena />;
}

// Phase 2: Complete — isSuccess = true, output available
if (isSuccess && output) {
  return <FullArena data={output} meta={responseMetadata} />;
}
```

## 8. `data-llm` Annotations

```tsx
<div data-llm="step-1-define: showing {N} option cards for '{decision}'">
<div data-llm="step-2-battle: weights adjusted, {winner} leads with score {score}">
<div data-llm="step-3-export: {format} document ready for {winner}">
<div data-llm="card:{name} rarity:{rarity} rank:{rank} score:{score}">
<div data-llm="slider:{criterion} weight:{value}">
```

## 9. Design System — "Neon Colosseum"

**Aesthetic**: Fighting game character select + MTG Arena + cyberpunk HUD. Bold, intentional, memorable. NOT generic AI slop.

**Typography:**
- Display: Rajdhani (semi-condensed, HUD-like) — card names, scores, headings
- Body: Exo 2 (geometric sans-serif) — stat labels, descriptions, buttons

**Color Palette:**
- 6 criterion accents: electric blue, vivid purple, emerald, deep amber, signal red, cyan
- 4 rarity tiers: stone gray (common), sapphire blue (rare), amethyst purple (epic), molten gold (legendary)
- Winner: gold glow, triple box-shadow
- KO: grayscale, tilted, "KO" stamp

**Card States:**
- Base: subtle inner gradient, hover lift
- Winner: gold border, crown emoji via `::after`, scale 1.03
- KO: grayscale, 2deg tilt, "KO" stamp animation
- Skeleton: shimmer gradient sweep
- New: `dealCard` entrance animation

**Animations (10 keyframes):**
- `dealCard`, `crownPulse`, `slideInGlow`, `shimmer`, `legendaryPulse`
- `fillBar`, `scoreReveal`, `koStamp`, `stepPulse`, `arenaFadeIn`

**Background Textures (pure CSS):**
- Light: dot grid overlay + radial gradient
- Dark: scan-line overlay + radial gradient

**Theme detection:**
```tsx
const { theme } = useLayout();
// Set class="dark" on root element when theme === "dark"
```

## 10. Deployment

```bash
skybridge build         # Production build
bun run deploy          # alpic deploy
```

Connect: Claude Desktop → Settings → Connectors → Add Custom Connector → `{alpicUrl}/mcp`

## 11. Cut List — Final Status

| # | Feature | Status |
|---|---------|--------|
| 1 | Card rarity borders | **Implemented** — 4 rarity tiers with distinct border colors + glow |
| 2 | Battle narration | **Implemented** — `recompute-rankings` returns commentary on slider release |
| 3 | Export format toggle | **Implemented** — brief/detailed/executive with full document generation |
| 4 | Card editing in Step 1 | **Cut** — cards are LLM-generated, read-only |
| 5 | Inline preview | **Cut** — widget goes fullscreen after Step 1 |
| 6 | In-situ "deal more" | **Implemented** — `useSendFollowUpMessage` asks Claude for more options |
| 7 | KO state | **Implemented** — grayscale, tilt, "KO" stamp on bottom-ranked card |
