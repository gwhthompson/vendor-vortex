import "@/index.css";
import { mountWidget } from "skybridge/web";
import { memo, useCallback, useMemo, useRef, useState } from "react";
import {
  useToolInfo,
  useCallTool,
  useWidgetState,
  useDisplayMode,
  useSendFollowUpMessage,
  useLayout,
} from "../helpers.js";

// --- Score Calculations ---

function calculateWeightedScore(
  optionName: string,
  scores: Record<string, Record<string, number>>,
  weights: Record<string, number>,
): number {
  const optionScores = scores[optionName];
  if (!optionScores) return 50;
  let totalWeight = 0;
  let weightedSum = 0;
  for (const [criterion, weight] of Object.entries(weights)) {
    const score = optionScores[criterion] ?? 50;
    weightedSum += score * weight;
    totalWeight += weight;
  }
  return totalWeight > 0 ? Math.round(weightedSum / totalWeight) : 50;
}

function calculateRankings(
  options: Array<{ name: string }>,
  weights: Record<string, number>,
  scores: Record<string, Record<string, number>>,
) {
  return options
    .map((o) => ({
      name: o.name,
      score: calculateWeightedScore(o.name, scores, weights),
      rank: 0,
      delta: "holding" as string,
    }))
    .sort((a, b) => b.score - a.score)
    .map((o, i) => ({ ...o, rank: i + 1 }));
}

const DEFAULT_STATE = {
  step: 1 as 1 | 2 | 3,
  decision: "",
  options: [] as Array<{
    name: string;
    tagline: string;
    tags: string[];
    rarity: string;
  }>,
  criteria: [] as Array<{ name: string; description: string }>,
  weights: {} as Record<string, number>,
  winner: null as string | null,
  exportFormat: "brief" as "brief" | "detailed" | "executive",
};

function copyToClipboard(text: string) {
  if (navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(text).catch(() => {});
    return;
  }
  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.style.position = "fixed";
  textarea.style.opacity = "0";
  document.body.appendChild(textarea);
  textarea.select();
  document.execCommand("copy");
  document.body.removeChild(textarea);
}

// --- Sub-Components ---

function EmptyArena({ theme }: { theme: string }) {
  return (
    <div className={`arena ${theme === "dark" ? "dark" : ""}`}>
      <div
        className="flex flex-col items-center justify-center gap-4"
        style={{ minHeight: 300 }}
      >
        <h1 className="arena-title">VENDOR VORTEX</h1>
        <p className="arena-subtitle">
          Waiting for the arena to be summoned...
        </p>
      </div>
    </div>
  );
}

function SkeletonArena({ theme }: { theme: string }) {
  return (
    <div className={`arena ${theme === "dark" ? "dark" : ""}`}>
      <h1 className="arena-title">VENDOR VORTEX</h1>
      <div className="card-grid">
        {[1, 2, 3].map((i) => (
          <div key={i} className="card card--skeleton">
            <div className="card-name">&nbsp;</div>
            <div className="card-tagline">&nbsp;</div>
          </div>
        ))}
      </div>
    </div>
  );
}

function StreamingArena({
  options,
  criteria,
  decision,
  theme,
}: {
  options: Array<{
    name: string;
    tagline: string;
    tags: string[];
    rarity: string;
  }>;
  criteria: Array<{ name: string; description: string }>;
  decision: string;
  theme: string;
}) {
  return (
    <div className={`arena ${theme === "dark" ? "dark" : ""}`}>
      <h1 className="arena-title">VENDOR VORTEX</h1>
      {decision && <p className="arena-subtitle">{decision}</p>}
      <div className="card-grid">
        {options.map((opt, i) => (
          <div
            key={opt.name}
            className={`card card--new card--${opt.rarity} animate-stagger-${i + 1}`}
          >
            <div className="card-name">{opt.name}</div>
            <div className="card-tagline">{opt.tagline}</div>
            <div className="card-tags">
              {opt.tags.map((tag) => (
                <span key={tag} className="badge">
                  {tag}
                </span>
              ))}
            </div>
          </div>
        ))}
      </div>
      {criteria.length > 0 && (
        <p className="arena-subtitle mt-4">
          Criteria: {criteria.map((c) => c.name).join(", ")}
        </p>
      )}
    </div>
  );
}

function StepIndicator({ step }: { step: number }) {
  const steps = ["Define", "Weigh", "Decide"];
  return (
    <div className="step-indicator">
      {steps.map((label, i) => {
        const num = i + 1;
        const isActive = step === num;
        const isCompleted = step > num;
        return (
          <div key={label} className="flex items-center">
            {i > 0 && (
              <div
                className={`step-indicator__connector ${isCompleted ? "step-indicator__connector--completed" : ""}`}
              />
            )}
            <div
              className={`step-indicator__step ${isActive ? "step-indicator__step--active" : ""} ${isCompleted ? "step-indicator__step--completed" : ""}`}
            >
              <span className="step-indicator__number">{num}</span>
              <span>{label}</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function StepDefine({
  decision,
  options,
  criteria,
  onEnterArena,
}: {
  decision: string;
  options: Array<{
    name: string;
    tagline: string;
    tags: string[];
    rarity: string;
  }>;
  criteria: Array<{ name: string; description: string }>;
  onEnterArena: () => void;
}) {
  return (
    <div
      data-llm={`step-1-define: showing ${options.length} option cards for '${decision}'`}
    >
      <h2 className="arena-title">{decision}</h2>

      <div className="card-grid mt-4">
        {options.map((opt, i) => (
          <div
            key={opt.name}
            className={`card card--${opt.rarity} animate-stagger-${i + 1}`}
            data-llm={`card:${opt.name} rarity:${opt.rarity}`}
          >
            <div className="card-name">{opt.name}</div>
            <div className="card-tagline">{opt.tagline}</div>
            <div className="card-tags">
              {opt.tags.map((tag) => (
                <span key={tag} className="badge">
                  {tag}
                </span>
              ))}
            </div>
          </div>
        ))}
      </div>

      <div className="mt-4">
        <h3 className="arena-subtitle">Criteria</h3>
        <div className="flex flex-wrap gap-2 mt-2">
          {criteria.map((c) => (
            <span key={c.name} className="badge" title={c.description}>
              {c.name}
            </span>
          ))}
        </div>
      </div>

      <div className="flex justify-center mt-4">
        <button
          type="button"
          className="btn btn--primary"
          onClick={onEnterArena}
        >
          Enter the Arena
        </button>
      </div>
    </div>
  );
}

const StepBattle = memo(function StepBattle({
  options,
  criteria,
  weights,
  scores,
  rankings,
  commentary,
  explanations,
  recomputePending,
  onWeightChange,
  onWeightCommit,
  onAskMore,
  onDeclareWinner,
  onBack,
}: {
  options: Array<{
    name: string;
    tagline: string;
    tags: string[];
    rarity: string;
  }>;
  criteria: Array<{ name: string; description: string }>;
  weights: Record<string, number>;
  scores: Record<string, Record<string, number>>;
  rankings: Array<{
    name: string;
    rank: number;
    score: number;
    delta: string;
  }>;
  commentary: string;
  explanations: Record<string, Record<string, string>>;
  recomputePending: boolean;
  onWeightChange: (criterion: string, value: number) => void;
  onWeightCommit: () => void;
  onAskMore: () => void;
  onDeclareWinner: () => void;
  onBack: () => void;
}) {
  const optionsMap = useMemo(
    () => new Map(options.map((o) => [o.name, o])),
    [options],
  );
  const leader = rankings[0];
  return (
    <div
      data-llm={`step-2-battle: weights adjusted, ${leader?.name ?? "none"} leads with score ${leader?.score ?? 0}`}
    >
      <div className="slider-panel">
        <h3 className="slider-panel__title">Battle Stats</h3>
        {criteria.map((c) => (
          <div
            key={c.name}
            className="slider-row"
            data-llm={`slider:${c.name} weight:${weights[c.name] ?? 50}`}
          >
            <label className="slider-row__label">{c.name}</label>
            <input
              type="range"
              min={0}
              max={100}
              value={weights[c.name] ?? 50}
              aria-label={`${c.name} weight`}
              onChange={(e) => onWeightChange(c.name, Number(e.target.value))}
              onMouseUp={onWeightCommit}
              onTouchEnd={onWeightCommit}
            />
            <span className="slider-row__value">{weights[c.name] ?? 50}</span>
          </div>
        ))}
      </div>

      <div className="card-grid mt-4">
        {rankings.map((r, idx) => {
          const opt = optionsMap.get(r.name);
          if (!opt) return null;
          const isWinner = r.rank === 1;
          const isKo = r.rank === rankings.length && rankings.length > 2;
          const optScores = scores[r.name] ?? {};
          return (
            <div
              key={r.name}
              className={`card card--${opt.rarity} ${isWinner ? "card--winner" : ""} ${isKo ? "card--ko" : ""} animate-stagger-${idx + 1}`}
              data-llm={`card:${r.name} rarity:${opt.rarity} rank:${r.rank} score:${r.score}`}
            >
              <div className="card-header">
                <div
                  className={`rank rank--${r.rank <= 3 ? r.rank : "other"}`}
                >
                  #{r.rank}
                </div>
                <div className="flex-1">
                  <div className="card-name">{r.name}</div>
                  <div className="card-tagline">{opt.tagline}</div>
                </div>
                <div className="score-display score-display--sm">
                  {r.score}
                </div>
              </div>

              <div className="mt-2">
                {criteria.map((c, ci) => (
                  <div
                    key={c.name}
                    className="stat-row"
                    title={explanations[r.name]?.[c.name] ?? ""}
                  >
                    <span className="stat-row__label">{c.name}</span>
                    <div className="stat-bar">
                      <div
                        className={`stat-bar__fill stat-bar__fill--c${(ci % 6) + 1}`}
                        style={
                          {
                            "--bar-width": `${optScores[c.name] ?? 50}%`,
                          } as React.CSSProperties
                        }
                      />
                    </div>
                    <span className="stat-row__value">
                      {optScores[c.name] ?? 50}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      {(commentary || recomputePending) && (
        <div className="commentary mt-4">
          {recomputePending ? "Recomputing rankings..." : commentary}
        </div>
      )}

      <div className="flex flex-wrap justify-between gap-2 mt-4">
        <button type="button" className="btn btn--ghost" onClick={onBack}>
          Back
        </button>
        <div className="flex gap-2">
          <button
            type="button"
            className="btn btn--secondary"
            onClick={onAskMore}
          >
            What am I missing?
          </button>
          <button
            type="button"
            className="btn btn--primary"
            onClick={onDeclareWinner}
          >
            Declare Winner
          </button>
        </div>
      </div>
    </div>
  );
});

const StepDeclare = memo(function StepDeclare({
  winner,
  winnerScore,
  exportDoc,
  exportPending,
  selectedFormat,
  onFormatSelect,
  onCopy,
  onBack,
  copied,
}: {
  winner: string;
  winnerScore: number;
  exportDoc: string;
  exportPending: boolean;
  selectedFormat: string;
  onFormatSelect: (format: "brief" | "detailed" | "executive") => void;
  onCopy: () => void;
  onBack: () => void;
  copied: boolean;
}) {
  return (
    <div
      data-llm={`step-3-export: ${selectedFormat} document ready for ${winner}`}
    >
      <div className="text-center mb-4">
        <h2 className="arena-title">WINNER: {winner}</h2>
        <div className="score-display score-display--animated">
          {winnerScore} / 100
        </div>
      </div>

      <div className="flex justify-center gap-2 mb-4">
        {(["brief", "detailed", "executive"] as const).map((fmt) => (
          <button
            key={fmt}
            type="button"
            className={`btn ${selectedFormat === fmt ? "btn--primary" : "btn--secondary"}`}
            onClick={() => onFormatSelect(fmt)}
          >
            {fmt.charAt(0).toUpperCase() + fmt.slice(1)}
          </button>
        ))}
      </div>

      <div className="export-preview">
        {exportPending ? (
          <p>Generating {selectedFormat} document...</p>
        ) : exportDoc ? (
          <pre style={{ whiteSpace: "pre-wrap", fontFamily: "inherit" }}>
            {exportDoc}
          </pre>
        ) : (
          <p>Select a format to generate the decision document.</p>
        )}
      </div>

      <div className="flex flex-wrap justify-between gap-2 mt-4">
        <button type="button" className="btn btn--ghost" onClick={onBack}>
          Back to Arena
        </button>
        {exportDoc && (
          <button type="button" className="btn btn--primary" onClick={onCopy}>
            {copied ? "Copied!" : "Copy to Clipboard"}
          </button>
        )}
      </div>
    </div>
  );
});

// --- Main Widget ---

function DecisionMatrix() {
  // Widget state (LLM-visible)
  const [state, setState] = useWidgetState({
    step: 1 as 1 | 2 | 3,
    decision: "",
    options: [] as Array<{
      name: string;
      tagline: string;
      tags: string[];
      rarity: string;
    }>,
    criteria: [] as Array<{ name: string; description: string }>,
    weights: {} as Record<string, number>,
    winner: null as string | null,
    exportFormat: "brief" as "brief" | "detailed" | "executive",
  });

  // Ref state (model-invisible — _meta data)
  const scoresRef = useRef<Record<string, Record<string, number>>>({});
  const explanationsRef = useRef<Record<string, Record<string, string>>>({});
  const contextRef = useRef("");
  const rankingsRef = useRef<
    Array<{ name: string; rank: number; score: number; delta: string }>
  >([]);
  const commentaryRef = useRef("");
  const prevOutputRef = useRef<typeof output>(null);
  const recomputeSeqRef = useRef(0);
  const exportSeqRef = useRef(0);

  // Local display state
  const [localRankings, setLocalRankings] = useState<
    Array<{ name: string; rank: number; score: number; delta: string }>
  >([]);
  const [localCommentary, setLocalCommentary] = useState("");
  const [exportDoc, setExportDoc] = useState("");
  const [copied, setCopied] = useState(false);
  const [localWeights, setLocalWeights] = useState<Record<string, number>>({});
  const weightsRef = useRef<Record<string, number>>({});

  // Hooks
  const { input, output, isPending, isSuccess, responseMetadata } =
    useToolInfo<"decision-matrix">();
  const recompute = useCallTool("recompute-rankings");
  const exportTool = useCallTool("export-decision");
  const [mode, setMode] = useDisplayMode();
  const sendMessage = useSendFollowUpMessage();
  const { theme, safeArea } = useLayout();

  // Stable callTool refs (callTool is NOT stable across renders)
  const recomputeCallRef = useRef(recompute.callTool);
  recomputeCallRef.current = recompute.callTool;
  const exportCallRef = useRef(exportTool.callTool);
  exportCallRef.current = exportTool.callTool;

  // Load _meta into refs when tool completes (once)
  if (isSuccess && output && output !== prevOutputRef.current) {
    prevOutputRef.current = output;
    const meta = responseMetadata as
      | {
          scores?: Record<string, Record<string, number>>;
          explanations?: Record<string, Record<string, string>>;
          context?: string;
        }
      | undefined;
    if (meta?.scores) scoresRef.current = meta.scores;
    if (meta?.explanations) explanationsRef.current = meta.explanations;
    if (meta?.context) contextRef.current = meta.context;

    const defaultWeights = Object.fromEntries(
      output.criteria.map((c: { name: string }) => [c.name, 50]),
    );
    const ranked = calculateRankings(
      output.options,
      defaultWeights,
      scoresRef.current,
    );
    rankingsRef.current = ranked;
    setLocalWeights(defaultWeights);
    weightsRef.current = defaultWeights;

    setState({
      ...(state ?? DEFAULT_STATE),
      step: 1 as 1 | 2 | 3,
      decision: output.decision,
      options: output.options,
      criteria: output.criteria,
      weights: defaultWeights,
    });

    setLocalRankings(ranked);
  }

  // Current state with safe defaults
  const step = (state?.step ?? 1) as 1 | 2 | 3;
  const decision = state?.decision ?? "";
  const options = state?.options ?? [];
  const criteria = state?.criteria ?? [];
  const weights = state?.weights ?? {};
  const winner = state?.winner ?? null;
  const exportFormat = (state?.exportFormat ?? "brief") as
    | "brief"
    | "detailed"
    | "executive";

  // --- Event Handlers ---

  const handleEnterArena = useCallback(() => {
    setLocalRankings(rankingsRef.current);
    setLocalCommentary("");
    const safeState = state ?? DEFAULT_STATE;
    setState({ ...safeState, step: 2 as 1 | 2 | 3 });
    setMode("fullscreen");
  }, [state, setState, setMode]);

  const handleWeightChange = useCallback(
    (criterion: string, value: number) => {
      const newWeights = { ...weightsRef.current, [criterion]: value };
      weightsRef.current = newWeights;
      setLocalWeights(newWeights);
      const ranked = calculateRankings(options, newWeights, scoresRef.current);
      rankingsRef.current = ranked;
      setLocalRankings(ranked);
    },
    [options],
  );

  const handleWeightCommit = useCallback(() => {
    const safeState = state ?? DEFAULT_STATE;
    setState({ ...safeState, weights: weightsRef.current });
    const currentLeader = rankingsRef.current[0]?.name;
    const seq = ++recomputeSeqRef.current;
    recomputeCallRef.current(
      {
        decision,
        options: options.map((o) => ({ name: o.name, tagline: o.tagline })),
        criteria: criteria.map((c) => ({ name: c.name })),
        weights: weightsRef.current,
        previousWinner: currentLeader,
      },
      {
        onSuccess: (data) => {
          if (seq !== recomputeSeqRef.current) return;
          const sc = data.structuredContent;
          if (sc?.rankings) {
            rankingsRef.current = sc.rankings;
            setLocalRankings(sc.rankings);
          }
          if (sc?.commentary) {
            commentaryRef.current = sc.commentary;
            setLocalCommentary(sc.commentary);
          }
        },
        onError: () => {
          setLocalCommentary(
            "Recompute failed — adjust sliders to retry.",
          );
        },
      },
    );
  }, [decision, options, criteria, state, setState]);

  const handleAskMore = useCallback(() => {
    const optionNames = options.map((o) => o.name).join(", ");
    sendMessage(
      `Given the current decision about ${decision} comparing ${optionNames}, what am I missing? Are there other options or criteria I should consider?`,
    );
  }, [decision, options, sendMessage]);

  const handleDeclareWinner = useCallback(() => {
    const winnerName = localRankings[0]?.name ?? options[0]?.name ?? "";
    const safeState = state ?? DEFAULT_STATE;
    setState({
      ...safeState,
      step: 3 as 1 | 2 | 3,
      winner: winnerName,
      exportFormat: "brief" as "brief" | "detailed" | "executive",
    });
    setExportDoc("");
    setCopied(false);

    const rankedOptions = localRankings.map((r) => {
      const opt = options.find((o) => o.name === r.name);
      return {
        name: r.name,
        tagline: opt?.tagline ?? "",
        score: r.score,
        rank: r.rank,
      };
    });
    const criteriaWithWeights = criteria.map((c) => ({
      name: c.name,
      weight: weights[c.name] ?? 50,
    }));
    const seq = ++exportSeqRef.current;
    exportCallRef.current(
      {
        decision,
        options: rankedOptions,
        criteria: criteriaWithWeights,
        winner: winnerName,
        format: "brief",
      },
      {
        onSuccess: (data) => {
          if (seq !== exportSeqRef.current) return;
          if (data.structuredContent?.document) {
            setExportDoc(data.structuredContent.document);
          }
        },
        onError: () => {
          setExportDoc("Export failed. Try selecting a format again.");
        },
      },
    );
  }, [localRankings, options, criteria, weights, decision, state, setState]);

  const handleFormatSelect = useCallback(
    (format: "brief" | "detailed" | "executive") => {
      const safeState = state ?? DEFAULT_STATE;
      setState({ ...safeState, exportFormat: format });
      setExportDoc("");
      setCopied(false);

      const rankedOptions = localRankings.map((r) => {
        const opt = options.find((o) => o.name === r.name);
        return {
          name: r.name,
          tagline: opt?.tagline ?? "",
          score: r.score,
          rank: r.rank,
        };
      });
      const criteriaWithWeights = criteria.map((c) => ({
        name: c.name,
        weight: weights[c.name] ?? 50,
      }));
      const seq = ++exportSeqRef.current;
      exportCallRef.current(
        {
          decision,
          options: rankedOptions,
          criteria: criteriaWithWeights,
          winner: winner ?? localRankings[0]?.name ?? "",
          format,
        },
        {
          onSuccess: (data) => {
            if (seq !== exportSeqRef.current) return;
            if (data.structuredContent?.document) {
              setExportDoc(data.structuredContent.document);
            }
          },
          onError: () => {
            setExportDoc("Export failed. Try selecting a format again.");
          },
        },
      );
    },
    [localRankings, options, criteria, weights, decision, winner, state, setState],
  );

  const handleCopy = useCallback(() => {
    copyToClipboard(exportDoc);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }, [exportDoc]);

  const handleBackToDefine = useCallback(() => {
    const safeState = state ?? DEFAULT_STATE;
    setState({ ...safeState, step: 1 as 1 | 2 | 3 });
  }, [state, setState]);

  const handleBackToArena = useCallback(() => {
    const safeState = state ?? DEFAULT_STATE;
    setState({ ...safeState, step: 2 as 1 | 2 | 3 });
    setLocalRankings(rankingsRef.current);
    setLocalCommentary(commentaryRef.current);
  }, [state, setState]);

  // --- Render ---

  // Phase 0: Idle
  if (!isPending && !isSuccess) {
    return <EmptyArena theme={theme} />;
  }

  // Phase 1b: Streaming but no data yet
  if (isPending && !input?.options?.length) {
    return <SkeletonArena theme={theme} />;
  }

  // Phase 1: Streaming — cards dealing in
  if (isPending && input?.options?.length) {
    return (
      <StreamingArena
        options={input.options}
        criteria={input.criteria ?? []}
        decision={input.decision ?? ""}
        theme={theme}
      />
    );
  }

  // Phase 2: Complete — 3-step wizard
  const winnerScore =
    localRankings.find((r) => r.name === winner)?.score ?? 0;

  return (
    <div
      className={`arena ${mode === "fullscreen" ? "arena--fullscreen" : ""} ${theme === "dark" ? "dark" : ""}`}
      style={{ paddingTop: safeArea?.insets?.top ?? 0 }}
    >
      <StepIndicator step={step} />

      {step === 1 && (
        <StepDefine
          decision={decision}
          options={options}
          criteria={criteria}
          onEnterArena={handleEnterArena}
        />
      )}

      {step === 2 && (
        <StepBattle
          options={options}
          criteria={criteria}
          weights={localWeights}
          scores={scoresRef.current}
          rankings={localRankings}
          commentary={localCommentary}
          explanations={explanationsRef.current}
          recomputePending={recompute.isPending}
          onWeightChange={handleWeightChange}
          onWeightCommit={handleWeightCommit}
          onAskMore={handleAskMore}
          onDeclareWinner={handleDeclareWinner}
          onBack={handleBackToDefine}
        />
      )}

      {step === 3 && (
        <StepDeclare
          winner={winner ?? ""}
          winnerScore={winnerScore}
          exportDoc={exportDoc}
          exportPending={exportTool.isPending}
          selectedFormat={exportFormat}
          onFormatSelect={handleFormatSelect}
          onCopy={handleCopy}
          onBack={handleBackToArena}
          copied={copied}
        />
      )}
    </div>
  );
}

export default DecisionMatrix;
mountWidget(<DecisionMatrix />);
