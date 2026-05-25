import { useState, useCallback } from "react";
import {
  runFilter,
  getFullJSON,
  FILTER_MODES,
  FilterMode,
  FilterOutput,
} from "@/lib/filterEngine";

const SECTION_KEYS: {
  key: keyof FilterOutput;
  labelKey: keyof (typeof FILTER_MODES)[number]["sectionLabels"];
  color: string;
  fallback: string;
}[] = [
  { key: "availableFacts",  labelKey: "availableFacts",  color: "#4ade80", fallback: "No confirmed inputs extracted." },
  { key: "missingEvidence", labelKey: "missingEvidence", color: "#f87171", fallback: "No open items identified." },
  { key: "decision",        labelKey: "decision",        color: "#60a5fa", fallback: "No decision generated." },
  { key: "fit",             labelKey: "fit",             color: "#f59e0b", fallback: "No fit assessment generated." },
  { key: "action",          labelKey: "action",          color: "#c084fc", fallback: "No actions extracted." },
  { key: "nextHandoff",     labelKey: "nextHandoff",     color: "#94a3b8", fallback: "No handoff target defined." },
];

function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const el = document.createElement("textarea");
      el.value = text;
      document.body.appendChild(el);
      el.select();
      document.execCommand("copy");
      document.body.removeChild(el);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }, [text]);

  return (
    <button
      onClick={handleCopy}
      className={`copy-btn${copied ? " copied" : ""}`}
      aria-label={`Copy ${label}`}
    >
      {copied ? (
        <>
          <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
            <path d="M2 6l3 3 5-5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          Copied
        </>
      ) : (
        <>
          <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
            <rect x="4" y="4" width="7" height="7" rx="1" stroke="currentColor" strokeWidth="1.2" />
            <path d="M3 8H2a1 1 0 01-1-1V2a1 1 0 011-1h5a1 1 0 011 1v1" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
          </svg>
          {label}
        </>
      )}
    </button>
  );
}

function OutputSection({
  label,
  color,
  value,
  fallback,
}: {
  label: string;
  color: string;
  value: string;
  fallback: string;
}) {
  const isEmpty = !value || value.trim() === "";
  return (
    <div className="forge-section">
      <div className="flex items-center justify-between mb-2.5">
        <div className="flex items-center gap-2">
          <span className="section-indicator" style={{ backgroundColor: color }} />
          <span className="forge-label" style={{ color }}>{label}</span>
        </div>
        {!isEmpty && <CopyButton text={value} label={label} />}
      </div>
      <pre className={`output-text${isEmpty ? " output-empty" : ""}`} style={{ fontFamily: "var(--app-font-mono)" }}>
        {isEmpty ? fallback : value}
      </pre>
    </div>
  );
}

function CodexJSONBlock({ json }: { json: string }) {
  return (
    <div
      className="forge-section mb-1"
      style={{ borderColor: "#4ade8040", backgroundColor: "#0d1f0f" }}
    >
      <div className="flex items-center justify-between mb-2.5">
        <div className="flex items-center gap-2">
          <span className="section-indicator" style={{ backgroundColor: "#4ade80" }} />
          <span className="forge-label" style={{ color: "#4ade80" }}>
            assembled codex task json
          </span>
          <span
            className="text-xs px-1.5 py-0.5 rounded font-mono"
            style={{ backgroundColor: "#4ade8018", color: "#4ade8099", border: "1px solid #4ade8030" }}
          >
            full object
          </span>
        </div>
        <CopyButton text={json} label="Full JSON" />
      </div>
      <pre
        className="output-text text-xs leading-relaxed overflow-x-auto"
        style={{ color: "#7eeaaa", fontFamily: "var(--app-font-mono)" }}
      >
        {json}
      </pre>
    </div>
  );
}

const PLACEHOLDER = `Paste your messy project intent here...

Examples:
• I have a messy airbrush stencil image that needs to become Cameo-ready. Available now: reference image, tank size estimate, layer roles. Missing: final physical scale, test cut result, whether lettering should be paint mask or vinyl. Need output as JSON task for CK CUT, no extra brainstorming.

• Build the onboarding flow for DSPAPP. The screens need account setup and first-run wizard. No idea about the copy yet.

• CUT: the filter module is done, needs handoff to lab. Missing: final test results, sign-off from FW_LAB.`;

export default function FilterForge() {
  const [input, setInput] = useState("");
  const [ranInput, setRanInput] = useState("");
  const [selectedMode, setSelectedMode] = useState<FilterMode>("codex_task_json");
  const [output, setOutput] = useState<FilterOutput | null>(null);
  const [ranMode, setRanMode] = useState<FilterMode | null>(null);
  const [hasRun, setHasRun] = useState(false);

  const handleRun = useCallback(() => {
    if (!input.trim()) return;
    const result = runFilter(input, selectedMode);
    setOutput(result);
    setRanMode(selectedMode);
    setRanInput(input);
    setHasRun(true);
  }, [input, selectedMode]);

  const handleReset = useCallback(() => {
    setInput("");
    setRanInput("");
    setOutput(null);
    setRanMode(null);
    setHasRun(false);
  }, []);

  const activeMode = FILTER_MODES.find((m) => m.id === selectedMode)!;
  const outputMode = ranMode ? FILTER_MODES.find((m) => m.id === ranMode)! : activeMode;

  const getAllOutputText = useCallback(() => {
    if (!output || !ranMode) return "";
    const mode = FILTER_MODES.find((m) => m.id === ranMode)!;
    if (ranMode === "codex_task_json") {
      return getFullJSON(output, mode, ranInput);
    }
    return SECTION_KEYS.map(
      (s) => `=== ${mode.sectionLabels[s.labelKey].toUpperCase()} ===\n${output[s.key]}`
    ).join("\n\n") + `\n\n— Generated by CK Filter Forge [${mode.shortLabel}]`;
  }, [output, ranMode, ranInput]);

  const codexJSON =
    output && ranMode === "codex_task_json"
      ? getFullJSON(output, outputMode, ranInput)
      : null;

  return (
    <div className="min-h-screen bg-background flex flex-col">
      {/* Header */}
      <header className="border-b border-border px-5 py-3 flex items-center justify-between flex-shrink-0">
        <div className="flex items-center gap-3">
          <div
            className="w-7 h-7 rounded-md flex items-center justify-center"
            style={{ backgroundColor: "#1a2535", border: "1px solid #2d4060" }}
          >
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
              <path d="M2 3h10M2 7h6M2 11h8" stroke="#4ade80" strokeWidth="1.4" strokeLinecap="round" />
              <circle cx="11" cy="10" r="2" stroke="#60a5fa" strokeWidth="1.2" />
              <path d="M11 12.5v1M11 7.5v1M13.5 10h-1M8.5 10h1" stroke="#60a5fa" strokeWidth="1" strokeLinecap="round" />
            </svg>
          </div>
          <div>
            <h1 className="text-sm font-bold text-foreground tracking-tight leading-none">
              CK Filter Forge
            </h1>
            <p className="text-xs text-muted-foreground mt-0.5">
              pre-execution filter & decision tool
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {hasRun && output && (
            <CopyButton text={getAllOutputText()} label={ranMode === "codex_task_json" ? "Copy JSON" : "Copy All"} />
          )}
          <span
            className="text-xs px-2.5 py-1 rounded-full font-bold tracking-widest"
            style={{
              backgroundColor: activeMode.color + "20",
              color: activeMode.color,
              border: `1px solid ${activeMode.color}50`,
              fontFamily: "var(--app-font-mono)",
            }}
          >
            {activeMode.shortLabel}
          </span>
        </div>
      </header>

      {/* Two-panel layout */}
      <div className="flex-1 flex flex-col lg:flex-row gap-0 overflow-hidden">

        {/* Left — Input */}
        <div className="lg:w-[420px] xl:w-[480px] flex-shrink-0 flex flex-col border-b lg:border-b-0 lg:border-r border-border">
          <div className="flex-1 flex flex-col p-4 gap-4 overflow-y-auto">

            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="forge-label">Project Intent</span>
                {input.length > 0 && (
                  <span className="text-xs text-muted-foreground">{input.length} chars</span>
                )}
              </div>
              <textarea
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={PLACEHOLDER}
                className="w-full rounded-lg border border-border bg-muted/30 text-foreground text-sm leading-relaxed p-3.5 resize-none focus:outline-none focus:ring-1 focus:ring-ring/60 focus:border-ring/40 placeholder:text-muted-foreground/40 transition-colors"
                style={{ minHeight: "220px", fontFamily: "var(--app-font-sans)" }}
                rows={10}
                spellCheck={false}
                autoCapitalize="off"
                autoCorrect="off"
              />
            </div>

            {/* Mode selector */}
            <div>
              <div className="forge-label mb-2.5">Filter Mode</div>
              <div className="grid grid-cols-2 gap-2">
                {FILTER_MODES.map((mode) => {
                  const isActive = selectedMode === mode.id;
                  return (
                    <button
                      key={mode.id}
                      onClick={() => setSelectedMode(mode.id)}
                      className={`mode-btn text-left transition-all${isActive ? " active" : ""}`}
                      style={
                        isActive
                          ? {
                              color: mode.color,
                              borderColor: mode.color + "60",
                              backgroundColor: mode.color + "12",
                            }
                          : {}
                      }
                    >
                      <div className="flex items-center gap-1.5">
                        <span
                          className="w-1.5 h-1.5 rounded-full flex-shrink-0"
                          style={{ backgroundColor: isActive ? mode.color : "#3f4f63" }}
                        />
                        <span
                          className="font-bold text-xs tracking-widest"
                          style={{ fontFamily: "var(--app-font-mono)" }}
                        >
                          {mode.shortLabel}
                        </span>
                      </div>
                      <div className="text-xs text-muted-foreground mt-0.5 leading-snug">
                        {mode.label}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Active mode description */}
            <div
              className="rounded-md px-3 py-2.5 transition-colors"
              style={{
                border: `1px solid ${activeMode.color}30`,
                backgroundColor: activeMode.color + "08",
              }}
            >
              <p className="text-xs leading-relaxed" style={{ color: activeMode.color + "cc" }}>
                <span className="font-bold" style={{ fontFamily: "var(--app-font-mono)" }}>
                  [{activeMode.shortLabel}]
                </span>{" "}
                {activeMode.description}
              </p>
            </div>

            {/* Buttons */}
            <div className="flex flex-col gap-2 pb-2">
              <button
                onClick={handleRun}
                disabled={!input.trim()}
                className="run-btn"
                style={
                  input.trim()
                    ? {
                        backgroundColor: activeMode.color,
                        borderColor: activeMode.color,
                        color: "#0d1520",
                      }
                    : {}
                }
              >
                {hasRun ? `Re-run [${activeMode.shortLabel}]` : `Run [${activeMode.shortLabel}]`}
              </button>
              <button
                onClick={handleReset}
                className="reset-btn"
                disabled={!input && !hasRun}
              >
                Reset
              </button>
            </div>
          </div>
        </div>

        {/* Right — Output */}
        <div className="flex-1 flex flex-col overflow-hidden">
          <div className="flex-1 overflow-y-auto p-4">
            {!hasRun ? (
              <div className="h-full flex flex-col items-center justify-center text-center gap-4 py-12">
                <div
                  className="w-14 h-14 rounded-xl flex items-center justify-center"
                  style={{ backgroundColor: "#1a2535", border: "1px solid #2d4060" }}
                >
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
                    <path d="M3 6h18M3 12h12M3 18h15" stroke="#3f5a7a" strokeWidth="1.5" strokeLinecap="round" />
                    <circle cx="19" cy="17" r="3.5" stroke="#4ade80" strokeWidth="1.3" />
                    <path d="M19 19.5v1.5M19 13v1.5M21.5 17h1.5M15 17h1.5" stroke="#4ade80" strokeWidth="1" strokeLinecap="round" />
                  </svg>
                </div>
                <div>
                  <p className="text-sm font-medium text-muted-foreground">No output yet</p>
                  <p className="text-xs text-muted-foreground/60 mt-1">
                    Paste intent → choose mode → run filter
                  </p>
                </div>
                <div className="mt-2 grid grid-cols-1 gap-1.5 w-full max-w-sm">
                  {SECTION_KEYS.map((s) => (
                    <div
                      key={s.key}
                      className="flex items-center gap-2.5 px-3 py-2 rounded-md"
                      style={{ border: "1px solid #1e2d3d", backgroundColor: "#0f1923" }}
                    >
                      <span
                        className="w-2 h-2 rounded-full flex-shrink-0"
                        style={{ backgroundColor: s.color + "50" }}
                      />
                      <span className="text-xs text-muted-foreground/50 font-mono">
                        {activeMode.sectionLabels[s.labelKey]}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                {/* Output header — shows WHICH mode actually ran */}
                <div className="flex items-center justify-between mb-1">
                  <span className="forge-label">Filtered Output</span>
                  <span
                    className="text-xs px-2.5 py-1 rounded font-bold tracking-widest"
                    style={{
                      color: outputMode.color,
                      backgroundColor: outputMode.color + "15",
                      border: `1px solid ${outputMode.color}40`,
                      fontFamily: "var(--app-font-mono)",
                    }}
                  >
                    [{outputMode.shortLabel}]
                  </span>
                </div>

                {/* CODEX: full JSON block at top */}
                {codexJSON && <CodexJSONBlock json={codexJSON} />}

                {/* All 6 sections with mode-specific labels */}
                {output &&
                  SECTION_KEYS.map((s) => (
                    <OutputSection
                      key={s.key}
                      label={outputMode.sectionLabels[s.labelKey]}
                      color={s.color}
                      value={output[s.key]}
                      fallback={s.fallback}
                    />
                  ))}

                {/* Footer — always shows the mode that was actually run */}
                <div className="flex items-center justify-between pt-1 pb-3 border-t border-border/40 mt-1">
                  <span
                    className="text-xs font-mono"
                    style={{ color: outputMode.color + "80" }}
                  >
                    — Generated by CK Filter Forge [{outputMode.shortLabel}]
                  </span>
                  <CopyButton
                    text={getAllOutputText()}
                    label={ranMode === "codex_task_json" ? "Copy JSON" : "Copy All"}
                  />
                </div>
              </div>
            )}
          </div>
        </div>

      </div>
    </div>
  );
}
