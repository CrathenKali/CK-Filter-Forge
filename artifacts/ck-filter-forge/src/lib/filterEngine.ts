export type FilterMode =
  | "codex_task_json"
  | "fw_lab_request"
  | "ck_cut_handoff"
  | "workshop_triage"
  | "dspapp_ui_idea"
  | "generic_decision";

export interface FilterOutput {
  availableFacts: string;
  missingEvidence: string;
  decision: string;
  fit: string;
  action: string;
  nextHandoff: string;
}

export interface FilterModeConfig {
  id: FilterMode;
  label: string;
  shortLabel: string;
  description: string;
  color: string;
  sectionLabels: {
    availableFacts: string;
    missingEvidence: string;
    decision: string;
    fit: string;
    action: string;
    nextHandoff: string;
  };
}

export const FILTER_MODES: FilterModeConfig[] = [
  {
    id: "codex_task_json",
    label: "Codex Task JSON",
    shortLabel: "CODEX",
    description: "Structure intent as a Codex-ready JSON task definition",
    color: "#4ade80",
    sectionLabels: {
      availableFacts: "available_now",
      missingEvidence: "missing_not_confirmed (blockers)",
      decision: "required_output + acceptance_checks",
      fit: "target_agent / project / goal",
      action: "constraints + stop_conditions",
      nextHandoff: "notes + route_to",
    },
  },
  {
    id: "fw_lab_request",
    label: "FW_LAB Request",
    shortLabel: "FW_LAB",
    description: "Format as a FW_LAB workshop session request",
    color: "#60a5fa",
    sectionLabels: {
      availableFacts: "Session Inputs (Confirmed)",
      missingEvidence: "Pre-work Required",
      decision: "Lab Verdict",
      fit: "Session Type + Scope",
      action: "Lab Tasks",
      nextHandoff: "Lab Handoff Target",
    },
  },
  {
    id: "ck_cut_handoff",
    label: "CK CUT Handoff",
    shortLabel: "CK CUT",
    description: "Prepare a CK CUT pipeline handoff document",
    color: "#f59e0b",
    sectionLabels: {
      availableFacts: "Confirmed Inputs ✓",
      missingEvidence: "Open Items ✗",
      decision: "Cut Decision",
      fit: "Cut Fit + Readiness",
      action: "Cut Actions",
      nextHandoff: "Handoff Target + Date",
    },
  },
  {
    id: "workshop_triage",
    label: "Workshop Triage",
    shortLabel: "TRIAGE",
    description: "Triage and prioritize for the workshop backlog",
    color: "#f87171",
    sectionLabels: {
      availableFacts: "Scoped Facts",
      missingEvidence: "Blockers (do not block triage)",
      decision: "Triage Verdict + Priority",
      fit: "Effort Estimate + Readiness",
      action: "Workshop Tasks",
      nextHandoff: "Backlog Slot + Owner",
    },
  },
  {
    id: "dspapp_ui_idea",
    label: "DSPAPP UI Idea",
    shortLabel: "DSPAPP",
    description: "Shape into a DSPAPP UI design concept spec",
    color: "#c084fc",
    sectionLabels: {
      availableFacts: "UI Requirements (Known)",
      missingEvidence: "Design Gaps (non-blocking)",
      decision: "Design Direction",
      fit: "UI Scope + Component Targets",
      action: "Design Actions",
      nextHandoff: "Design Queue + Sketch Needs",
    },
  },
  {
    id: "generic_decision",
    label: "Generic Decision Filter",
    shortLabel: "DECIDE",
    description: "General-purpose decision framework — always outputs a decision",
    color: "#94a3b8",
    sectionLabels: {
      availableFacts: "Available-Now Facts",
      missingEvidence: "Missing Evidence (non-blocking)",
      decision: "Decision",
      fit: "Fit Assessment",
      action: "Action",
      nextHandoff: "Next Handoff",
    },
  },
];

// ─── Text parsing helpers ────────────────────────────────────────────────────

function splitSentences(text: string): string[] {
  return text
    .split(/(?<=[.!?])\s+|[\n]+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 4);
}

function looksLikeQuestion(s: string): boolean {
  return (
    s.includes("?") ||
    /^(what|who|when|where|why|how|is|are|can|should|do|does|will|would|could)\b/i.test(s)
  );
}

function looksLikeMissing(s: string): boolean {
  return /\b(not sure|unclear|unknown|tbd|pending|need|missing|confirm|unconfirmed|no idea|haven't|don't know|unsure|maybe|perhaps|possibly|to be|need to check|need to find|not yet|still need|open|waiting|depends|undecided)\b/i.test(
    s
  );
}

function looksLikeAction(s: string): boolean {
  return /^(build|create|make|write|add|update|fix|check|review|design|implement|set up|configure|deploy|test|run|send|schedule|define|draft|move|push|start|finish|complete|ship|launch|connect|integrate|verify|validate|convert|export|cut|trace|clean|prep|scale|generate)\b/i.test(
    s
  );
}

function extractFacts(sentences: string[]): string[] {
  return sentences.filter(
    (s) => !looksLikeQuestion(s) && !looksLikeMissing(s) && !looksLikeAction(s) && s.length > 6
  );
}

function extractMissing(sentences: string[]): string[] {
  return sentences.filter((s) => looksLikeMissing(s) || looksLikeQuestion(s));
}

function extractActions(sentences: string[]): string[] {
  return sentences.filter((s) => looksLikeAction(s));
}

function inferProject(raw: string): string {
  const m =
    raw.match(/\b(ck cut|fw_lab|fw lab|dspapp|codex|workshop|replit|cameo|airbrush|stencil|tank|project\s+\w+)\b/i);
  return m ? m[0].toUpperCase() : "UNNAMED PROJECT";
}

function inferGoal(sentences: string[], actions: string[]): string {
  if (actions[0]) {
    return actions[0].charAt(0).toUpperCase() + actions[0].slice(1);
  }
  const factSentence = sentences.find((s) => !looksLikeMissing(s) && s.length > 10);
  return factSentence ? factSentence.slice(0, 80) : "Goal not explicitly stated — inferred from input";
}

function toJsonArray(items: string[], fallback: string): string {
  if (!items.length) return `  [] // ${fallback}`;
  return items
    .slice(0, 6)
    .map((item) => {
      const clean = item.replace(/^[•\-–—*]\s*/, "").replace(/"/g, "'");
      return `  "${clean.slice(0, 100)}"`;
    })
    .join(",\n");
}

// ─── CODEX Task JSON ─────────────────────────────────────────────────────────

function applyCodexTaskJSON(sentences: string[], raw: string): FilterOutput {
  const facts = extractFacts(sentences);
  const missing = extractMissing(sentences);
  const actions = extractActions(sentences);
  const project = inferProject(raw);
  const goal = inferGoal(sentences, actions);

  const constraints = sentences.filter(
    (s) =>
      /\b(must|should not|cannot|no |only|always|never|limit|constraint|rule|require|physical|size|scale|format|layer|type)\b/i.test(
        s
      ) && !looksLikeAction(s)
  );

  const acceptanceChecks =
    actions.length > 0
      ? actions.slice(0, 3).map((a) => `Output matches: ${a.slice(0, 60)}`)
      : ["Output is usable by downstream agent without further clarification"];

  const stopConditions = missing.length > 0
    ? missing
        .slice(0, 3)
        .map((m) => `STOP if: ${m.replace(/^[•\-?]\s*/, "").slice(0, 70)}`)
    : ["STOP if: required_output format is not achievable with available_now inputs"];

  return {
    availableFacts: toJsonArray(
      facts,
      "No confirmed inputs detected — add factual statements to input"
    ),

    missingEvidence:
      missing.length > 0
        ? `// These are OPEN QUESTIONS — included as blockers, not HOLD conditions\n` +
          toJsonArray(missing, "No open questions detected")
        : `  // No blockers identified — proceed without constraints`,

    decision: [
      `"required_output": "${goal.slice(0, 80)}",`,
      `"acceptance_checks": [`,
      acceptanceChecks.map((c) => `  "${c}"`).join(",\n"),
      `]`,
    ].join("\n"),

    fit: [
      `"target_agent": "Codex",`,
      `"project": "${project}",`,
      `"goal": "${goal.slice(0, 100)}",`,
      `"status": "${missing.length > facts.length ? "conditional — resolve blockers" : "ready"}",`,
      `"priority": "${actions.length > 3 ? "high" : missing.length > 3 ? "low" : "medium"}"`,
    ].join("\n"),

    action: [
      `"constraints": [`,
      toJsonArray(
        constraints,
        "No explicit constraints found — operate with best judgment"
      ),
      `],`,
      `"stop_conditions": [`,
      stopConditions.map((c) => `  "${c}"`).join(",\n"),
      `]`,
    ].join("\n"),

    nextHandoff: [
      `"notes": "Input processed by CK Filter Forge — ${missing.length} blocker(s) noted, ${facts.length} input(s) confirmed.",`,
      `"route_to": "Codex task queue",`,
      `"format": "JSON task definition",`,
      `"ready": ${missing.length === 0 ? "true" : `false // resolve ${missing.length} blocker(s) first`}`,
    ].join("\n"),
  };
}

// ─── FW_LAB Request ──────────────────────────────────────────────────────────

function applyFWLabRequest(sentences: string[], raw: string): FilterOutput {
  const facts = extractFacts(sentences);
  const missing = extractMissing(sentences);
  const actions = extractActions(sentences);
  const project = inferProject(raw);
  const goal = inferGoal(sentences, actions);

  const sessionType = actions.length > 3 ? "Multi-task lab sprint" : actions.length > 0 ? "Focused lab task" : "Exploratory session";

  return {
    availableFacts: facts.length
      ? facts.map((f) => `[IN]  ${f}`).join("\n")
      : "[IN]  No confirmed session inputs — add context about what you are bringing to the lab.",

    missingEvidence: missing.length
      ? `// Pre-work items — schedule session regardless, assign owner per item\n` +
        missing.map((m) => `[PRE] ${m.replace(/^[•\-?]\s*/, "")}`).join("\n")
      : "[PRE] None — all inputs confirmed, session can proceed immediately.",

    decision: [
      `LAB VERDICT: SCHEDULE`,
      ``,
      `Project:   ${project}`,
      `Goal:      ${goal}`,
      `Blockers:  ${missing.length === 0 ? "None" : `${missing.length} item(s) — assign pre-work owner`}`,
      ``,
      `A session with ${missing.length} open item(s) is still schedulable.`,
      `Blockers become pre-work tasks, not cancellation reasons.`,
    ].join("\n"),

    fit: [
      `Session type:  ${sessionType}`,
      `Effort:        ${actions.length > 4 ? "Large (full sprint)" : actions.length > 1 ? "Medium (half sprint)" : "Small (<1hr)"}`,
      `Inputs ready:  ${facts.length} confirmed / ${missing.length} as pre-work`,
      `Schedulable:   YES`,
    ].join("\n"),

    action: actions.length
      ? `LAB TASKS:\n` +
        actions.slice(0, 5).map((a, i) => `  ${i + 1}. ${a}`).join("\n")
      : `LAB TASKS:\n  No explicit tasks extracted.\n  Define what the session must produce before scheduling.`,

    nextHandoff: [
      `Route to:    FW_LAB session queue`,
      `Format:      Lab request ticket`,
      `Pre-work:    ${missing.length > 0 ? `Assign owner for ${missing.length} item(s)` : "None required"}`,
      `Schedule:    When pre-work is complete or accepted as in-session discovery`,
    ].join("\n"),
  };
}

// ─── CK CUT Handoff ──────────────────────────────────────────────────────────

function applyCKCutHandoff(sentences: string[], raw: string): FilterOutput {
  const facts = extractFacts(sentences);
  const missing = extractMissing(sentences);
  const actions = extractActions(sentences);
  const project = inferProject(raw);
  const today = new Date().toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

  return {
    availableFacts: facts.length
      ? facts.map((f) => `✓  ${f}`).join("\n")
      : "✓  No confirmed inputs. Add factual statements to populate this section.",

    missingEvidence: missing.length
      ? `// NOT blockers — document and proceed\n` +
        missing.map((m) => `✗  ${m.replace(/^[•\-?]\s*/, "")}`).join("\n")
      : "✓  No open items — handoff is clean.",

    decision: [
      `CUT DECISION:  ${missing.length === 0 ? "CLEAN CUT" : "CONDITIONAL CUT"}`,
      ``,
      `Project:  ${project}`,
      `Date:     ${today}`,
      ``,
      missing.length > 0
        ? `Conditional on ${missing.length} open item(s) listed above.\nDocument them in the handoff note — do not hold the cut.`
        : `All inputs confirmed. Proceed to cut.`,
    ].join("\n"),

    fit: [
      `CUT FIT ASSESSMENT`,
      `──────────────────`,
      `Confirmed inputs:  ${facts.length}`,
      `Open items:        ${missing.length} (documented, not blocking)`,
      `Cut readiness:     ${facts.length > 0 ? "READY" : "NEEDS MORE CONFIRMED INPUT"}`,
      `Deliverable:       ${actions[0] || "Not explicitly stated — define before cut"}`,
    ].join("\n"),

    action: actions.length
      ? `CUT ACTIONS:\n` +
        actions.slice(0, 5).map((a, i) => `  [${i + 1}] ${a}`).join("\n")
      : `CUT ACTIONS:\n  No explicit cut actions found.\n  Define the deliverable and cut steps before handing off.`,

    nextHandoff: [
      `HANDOFF TARGET:  CK CUT pipeline`,
      `DATE:            ${today}`,
      `STATUS:          ${missing.length === 0 ? "CLEAN — ready to cut" : `CONDITIONAL — ${missing.length} open item(s) noted in handoff`}`,
      `DELIVERABLE:     ${actions[0] || "Undefined — specify before cut"}`,
      `OWNER:           TBD`,
    ].join("\n"),
  };
}

// ─── Workshop Triage ─────────────────────────────────────────────────────────

function applyWorkshopTriage(sentences: string[], raw: string): FilterOutput {
  const facts = extractFacts(sentences);
  const missing = extractMissing(sentences);
  const actions = extractActions(sentences);

  const priority =
    actions.length > 4 ? "HIGH" : actions.length > 1 ? "MEDIUM" : "LOW";
  const effort =
    actions.length > 4
      ? "Large — full sprint (2+ sessions)"
      : actions.length > 1
      ? "Medium — half sprint (1 session)"
      : "Small — slot in partial session";

  return {
    availableFacts: facts.length
      ? facts.slice(0, 5).map((f) => `  • ${f}`).join("\n")
      : "  • No scoped facts found. Add context before triaging.",

    missingEvidence: missing.length
      ? `// Blockers noted — triage proceeds regardless\n` +
        missing.slice(0, 5).map((m) => `  ? ${m.replace(/^[•\-?]\s*/, "")}`).join("\n")
      : "  ✓ No blockers identified.",

    decision: [
      `TRIAGE VERDICT:  ${priority} PRIORITY`,
      ``,
      `Blockers do not prevent triage.`,
      `They become pre-work items or in-sprint discovery tasks.`,
      ``,
      `Confidence: ${facts.length > 2 ? "High" : facts.length > 0 ? "Medium" : "Low"} — based on ${facts.length} confirmed input(s).`,
    ].join("\n"),

    fit: [
      `Priority:   ${priority}`,
      `Effort:     ${effort}`,
      `Readiness:  ${missing.length === 0 ? "Ready to schedule" : "Schedule with pre-work assigned"}`,
      `Inputs:     ${facts.length} confirmed, ${missing.length} open`,
    ].join("\n"),

    action: actions.length
      ? `WORKSHOP TASKS:\n` +
        actions
          .slice(0, 6)
          .map((a, i) => `  [${priority}/${i + 1}] ${a}`)
          .join("\n")
      : `WORKSHOP TASKS:\n  No tasks extracted. Add action verbs to input (build, design, test, etc.).`,

    nextHandoff: [
      `Route to:    Workshop backlog`,
      `Slot:        ${effort}`,
      `Owner:       TBD`,
      `Block:       ${missing.length > 0 ? `Assign pre-work owner for ${missing.length} item(s)` : "None — can schedule immediately"}`,
    ].join("\n"),
  };
}

// ─── DSPAPP UI Idea ──────────────────────────────────────────────────────────

function applyDSPAPPUIIdea(sentences: string[], raw: string): FilterOutput {
  const facts = extractFacts(sentences);
  const missing = extractMissing(sentences);
  const actions = extractActions(sentences);

  const uiActions = actions.filter((a) =>
    /\b(design|display|show|render|view|screen|page|component|button|form|list|card|layout|ui|interface|panel|modal|tab|input|drag|drop|upload|preview|canvas|toolbar|sidebar|menu)\b/i.test(
      a
    )
  );

  const direction =
    facts.length > 3
      ? "Sufficient to sketch — proceed to wireframe"
      : facts.length > 0
      ? "Basic direction exists — explore while filling gaps"
      : "Idea is vague — explore via lo-fi sketches first";

  return {
    availableFacts: facts.length
      ? facts.slice(0, 5).map((f) => `[REQ] ${f}`).join("\n")
      : "[REQ] No concrete UI requirements found. Add screen/interaction descriptions.",

    missingEvidence: missing.length
      ? `// Design gaps — explore, don't block\n` +
        missing.slice(0, 5).map((m) => `[GAP] ${m.replace(/^[•\-?]\s*/, "")}`).join("\n")
      : "[GAP] None — requirements are complete.",

    decision: [
      `DESIGN DIRECTION:  ${direction.split(" — ")[0].toUpperCase()}`,
      ``,
      direction,
      ``,
      `Gaps become design decisions during exploration, not blockers.`,
    ].join("\n"),

    fit: [
      `UI target:   DSPAPP interface`,
      `Scope:       ${uiActions.length > 0 ? uiActions.slice(0, 3).join(", ") : "Undefined — add screen or interaction descriptions"}`,
      `Idea clarity: ${facts.length > 2 ? "High — can sketch" : facts.length > 0 ? "Medium — rough sketch first" : "Low — explore before speccing"}`,
    ].join("\n"),

    action:
      uiActions.length || actions.length
        ? `DESIGN ACTIONS:\n` +
          (uiActions.length ? uiActions : actions)
            .slice(0, 5)
            .map((a, i) => `  ${i + 1}. ${a}`)
            .join("\n")
        : `DESIGN ACTIONS:\n  No UI actions extracted.\n  Add screen names, interaction descriptions, or component targets.`,

    nextHandoff: [
      `Route to:       DSPAPP UI design queue`,
      `Format:         UI idea spec`,
      `Sketch needed:  ${facts.length < 3 ? "YES — lo-fi first" : "Optional — enough to start hi-fi"}`,
      `Gaps:           ${missing.length > 0 ? `${missing.length} — treat as design decisions, not blockers` : "None"}`,
    ].join("\n"),
  };
}

// ─── Generic Decision Filter ─────────────────────────────────────────────────

function applyGenericDecision(sentences: string[], raw: string): FilterOutput {
  const facts = extractFacts(sentences);
  const missing = extractMissing(sentences);
  const actions = extractActions(sentences);

  const verdict =
    actions.length > 0 && facts.length > 0
      ? "PROCEED"
      : actions.length > 0
      ? "PROCEED WITH CAUTION"
      : facts.length > 0
      ? "PROCEED — define actions"
      : "DEFER — add more context";

  return {
    availableFacts: facts.length
      ? facts.map((f) => `• ${f}`).join("\n")
      : "• No confirmed facts found. Add factual statements to your input.",

    missingEvidence: missing.length
      ? `// Non-blocking — noted for awareness, not HOLD\n` +
        missing.map((m) => `• ${m.replace(/^[•\-?]\s*/, "")}`).join("\n")
      : "• Nothing flagged as missing or uncertain.",

    decision: [
      `DECISION:  ${verdict}`,
      ``,
      `Missing evidence is non-blocking — it is documented here for awareness.`,
      actions.length > 0
        ? `\n${actions.length} actionable step(s) identified — proceed.`
        : `\nNo explicit actions found — define next steps before proceeding.`,
    ].join("\n"),

    fit: [
      `Facts confirmed:   ${facts.length}`,
      `Open questions:    ${missing.length} (non-blocking)`,
      `Actions found:     ${actions.length}`,
      `Overall readiness: ${facts.length > 0 || actions.length > 0 ? "Sufficient to decide" : "Needs more input"}`,
    ].join("\n"),

    action: actions.length
      ? actions.slice(0, 6).map((a, i) => `${i + 1}. ${a}`).join("\n")
      : "No clear actions identified.\nRestate the intent using explicit action verbs\n(build, create, define, send, schedule, etc.).",

    nextHandoff: [
      `Next owner:   TBD`,
      `Format:       Decision memo`,
      `Ready:        ${missing.length === 0 ? "Yes — clean" : `Conditional — ${missing.length} open item(s) documented`}`,
      `Escalate if:  Decision requires authority or resources not listed above`,
    ].join("\n"),
  };
}

// ─── Public API ──────────────────────────────────────────────────────────────

export function runFilter(raw: string, mode: FilterMode): FilterOutput {
  const sentences = splitSentences(raw);

  switch (mode) {
    case "codex_task_json":
      return applyCodexTaskJSON(sentences, raw);
    case "fw_lab_request":
      return applyFWLabRequest(sentences, raw);
    case "ck_cut_handoff":
      return applyCKCutHandoff(sentences, raw);
    case "workshop_triage":
      return applyWorkshopTriage(sentences, raw);
    case "dspapp_ui_idea":
      return applyDSPAPPUIIdea(sentences, raw);
    case "generic_decision":
    default:
      return applyGenericDecision(sentences, raw);
  }
}

export function getFullJSON(output: FilterOutput, mode: FilterModeConfig): string {
  if (mode.id !== "codex_task_json") return "";
  return [
    `{`,
    `  // CK Filter Forge — Codex Task JSON`,
    `  "target_agent": "Codex",`,
    ``,
    `  // HEADER`,
    output.fit
      .split("\n")
      .map((l) => `  ${l}`)
      .join("\n") + ",",
    ``,
    `  // AVAILABLE NOW`,
    `  "available_now": [`,
    output.availableFacts
      .split("\n")
      .filter((l) => !l.startsWith("//"))
      .join("\n"),
    `  ],`,
    ``,
    `  // BLOCKERS`,
    `  "missing_not_confirmed": [`,
    output.missingEvidence
      .split("\n")
      .filter((l) => !l.startsWith("//"))
      .join("\n"),
    `  ],`,
    ``,
    `  // OUTPUT + CHECKS`,
    output.decision
      .split("\n")
      .map((l) => `  ${l}`)
      .join("\n") + ",",
    ``,
    `  // CONSTRAINTS + STOPS`,
    output.action
      .split("\n")
      .map((l) => `  ${l}`)
      .join("\n") + ",",
    ``,
    `  // HANDOFF`,
    output.nextHandoff
      .split("\n")
      .map((l) => `  ${l}`)
      .join("\n"),
    `}`,
  ].join("\n");
}
