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
      missingEvidence: "missing_not_confirmed",
      decision: "required_output + acceptance_checks",
      fit: "target_agent / project / goal",
      action: "constraints + stop_conditions",
      nextHandoff: "notes",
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

// ─── Shared text parsing helpers ─────────────────────────────────────────────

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
  return /\b(not sure|unclear|unknown|tbd|pending|missing|confirm|unconfirmed|no idea|haven't|don't know|unsure|maybe|perhaps|possibly|need to check|need to find|not yet|still need|open|waiting|depends|undecided)\b/i.test(s);
}

function looksLikeAction(s: string): boolean {
  return /^(build|create|make|write|add|update|fix|check|review|design|implement|set up|configure|deploy|test|run|send|schedule|define|draft|move|push|start|finish|complete|ship|launch|connect|integrate|verify|validate|convert|export|cut|trace|clean|prep|scale|generate)\b/i.test(s);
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

// ─── CODEX section-aware parser ───────────────────────────────────────────────

// Known section header patterns
const SECTION_HEADERS: Record<string, RegExp> = {
  available: /^available[\s_-]*(now)?[\s:：]/i,
  missing:   /^missing[\s/_-]*(not[\s-]*confirmed)?[\s:：]/i,
  constraints: /^constraints?[\s:：]/i,
  goal:      /^goal[\s:：]/i,
  required:  /^required[\s_-]*(output)?[\s:：]/i,
  notes:     /^notes?[\s:：]/i,
};

function isSectionHeader(line: string): boolean {
  return Object.values(SECTION_HEADERS).some((re) => re.test(line.trim()));
}

function cleanItem(raw: string): string {
  return raw
    .replace(/^[\s•\-–—*◦▸▹►→]+/, "")
    .replace(/\s+/g, " ")
    .trim();
}

function isGarbageItem(s: string): boolean {
  if (s.length < 3) return true;
  // Section-header-like strings that got included as items
  if (isSectionHeader(s)) return true;
  // Purely meta phrases
  if (/^(missing evidence remains|evidence remains separated|blockers? noted|no blockers?|all inputs confirmed)$/i.test(s)) return true;
  return false;
}

interface CodexSections {
  available: string[];
  missing: string[];
  constraints: string[];
  goal: string;
  requiredOutput: string;
  notes: string;
  allLines: string[];
}

function parseCodexSections(raw: string): CodexSections {
  const lines = raw.split(/\n/).map((l) => l.trim()).filter(Boolean);
  const result: CodexSections = {
    available: [],
    missing: [],
    constraints: [],
    goal: "",
    requiredOutput: "",
    notes: "",
    allLines: lines,
  };

  let currentSection: keyof typeof SECTION_HEADERS | null = null;

  for (const line of lines) {
    // Detect section change
    let matched: keyof typeof SECTION_HEADERS | null = null;
    for (const [key, re] of Object.entries(SECTION_HEADERS)) {
      if (re.test(line)) {
        matched = key as keyof typeof SECTION_HEADERS;
        break;
      }
    }

    if (matched) {
      currentSection = matched;
      // Inline content after the colon on the same line
      const afterColon = line.replace(SECTION_HEADERS[matched], "").trim();
      if (afterColon && !isGarbageItem(afterColon)) {
        pushToSection(result, matched, afterColon);
      }
      continue;
    }

    if (currentSection) {
      const item = cleanItem(line);
      // Inline comma-separated lists
      if (item.includes(",") && !item.includes(".") && item.split(",").length > 1 && item.length < 200) {
        for (const part of item.split(",")) {
          const p = cleanItem(part);
          if (p && !isGarbageItem(p)) pushToSection(result, currentSection, p);
        }
      } else {
        if (item && !isGarbageItem(item)) pushToSection(result, currentSection, item);
      }
    }
  }

  return result;
}

function pushToSection(result: CodexSections, section: string, item: string) {
  switch (section) {
    case "available":   result.available.push(item); break;
    case "missing":     result.missing.push(item); break;
    case "constraints": result.constraints.push(item); break;
    case "goal":        if (!result.goal) result.goal = item; break;
    case "required":    if (!result.requiredOutput) result.requiredOutput = item; break;
    case "notes":       result.notes += (result.notes ? " " : "") + item; break;
  }
}

// ─── CODEX project inference ──────────────────────────────────────────────────

// Ordered by specificity — more specific projects before generic keywords
const PROJECT_PATTERNS: [RegExp, string][] = [
  [/\bFYT[\s_-]?UIS\d+/i,          (m: string) => m.toUpperCase()] as unknown as [RegExp, string],
  [/\bDSPAPP\b/i,                  "DSPAPP"],
  [/\bFW_?LAB\b/i,                  "FW_LAB"],
  [/\bCK[\s_-]?CUT\b/i,            "CK CUT"],
  [/\bCAMEO\b/i,                    "CAMEO"],
  [/\bAIRBRUSH\b/i,                 "AIRBRUSH"],
  [/\bREPLIT\b/i,                   "REPLIT"],
  [/\bWORKSHOP\b/i,                 "WORKSHOP"],
  [/\bproject[\s:]+([A-Z0-9_-]+)/i, null],
  [/\bfor[\s]+([A-Z][A-Z0-9_]{2,})/i, null],
];

function inferProject(raw: string): string {
  for (const [re, val] of PROJECT_PATTERNS) {
    const m = raw.match(re);
    if (m) {
      if (typeof val === "string") return val;
      // Captured group fallback
      if (m[1]) return m[1].toUpperCase();
      return m[0].toUpperCase();
    }
  }
  return "UNNAMED PROJECT";
}

function inferGoal(sections: CodexSections, allSentences: string[]): string {
  if (sections.goal) return sections.goal;
  if (sections.requiredOutput) return sections.requiredOutput;
  const actions = extractActions(allSentences);
  if (actions[0]) return actions[0].charAt(0).toUpperCase() + actions[0].slice(1);
  const fact = allSentences.find((s) => !looksLikeMissing(s) && s.length > 10);
  return fact ? fact.slice(0, 100) : "Goal not stated — inferred from input";
}

// ─── CODEX: build the structured task object ──────────────────────────────────

interface CodexTaskObject {
  target_agent: "Codex";
  project: string;
  goal: string;
  available_now: string[];
  missing_not_confirmed: string[];
  constraints: string[];
  required_output: string;
  acceptance_checks: string[];
  stop_conditions: string[];
  notes: string;
}

function buildCodexTask(raw: string): CodexTaskObject {
  const sentences = splitSentences(raw);
  const sections = parseCodexSections(raw);

  // available_now: prefer labeled section, augment with fact sentences
  let available = sections.available.slice();
  if (available.length === 0) {
    available = extractFacts(sentences)
      .filter((s) => !isGarbageItem(s))
      .slice(0, 8);
  }

  // missing_not_confirmed: prefer labeled section, augment with missing sentences
  let missing = sections.missing.slice();
  if (missing.length === 0) {
    missing = extractMissing(sentences)
      .filter((s) => !isGarbageItem(s))
      .slice(0, 8);
  }

  // constraints: prefer labeled section, augment with constraint-like sentences
  let constraints = sections.constraints.slice();
  if (constraints.length === 0) {
    constraints = sentences
      .filter(
        (s) =>
          /\b(must|should not|cannot|no ADB|only|never|magisk.only|magisk-only|limit|constraint|rule)\b/i.test(s) &&
          !looksLikeAction(s) &&
          !isGarbageItem(s)
      )
      .slice(0, 6);
  }

  const project = inferProject(raw);
  const goal = inferGoal(sections, sentences);
  const requiredOutput = sections.requiredOutput || goal;

  // acceptance_checks: based on what the task should produce, not missing items
  const acceptanceChecks: string[] = [];
  if (available.length > 0) {
    acceptanceChecks.push("All available_now inputs are referenced or consumed in the output");
  }
  if (missing.length > 0) {
    acceptanceChecks.push("missing_not_confirmed items are listed as required evidence, not blockers");
  }
  acceptanceChecks.push("Output is usable by target_agent without further clarification");
  acceptanceChecks.push(`Deliverable matches: ${requiredOutput.slice(0, 80)}`);

  // stop_conditions: failure conditions only — not a copy of missing items
  const stopConditions: string[] = [
    "STOP if available_now inputs are insufficient to define the required_output",
    "STOP if task scope expands beyond what is defined in goal without explicit amendment",
  ];
  if (constraints.some((c) => /magisk/i.test(c))) {
    stopConditions.push("STOP if any step requires direct ADB access or root outside Magisk module");
  }

  const notes =
    `Processed by CK Filter Forge [CODEX]. ` +
    `${available.length} input(s) confirmed. ` +
    `${missing.length} item(s) in missing_not_confirmed — document as required evidence, not blockers. ` +
    (sections.notes ? sections.notes : "");

  return {
    target_agent: "Codex",
    project,
    goal,
    available_now: available,
    missing_not_confirmed: missing,
    constraints,
    required_output: requiredOutput,
    acceptance_checks: acceptanceChecks,
    stop_conditions: stopConditions,
    notes: notes.trim(),
  };
}

// ─── CODEX: FilterOutput display fields ───────────────────────────────────────

function formatJsonArray(items: string[], indent = "  "): string {
  if (!items.length) return `${indent}(none)`;
  return items.map((i) => `${indent}• ${i}`).join("\n");
}

function applyCodexTaskJSON(raw: string): FilterOutput {
  const task = buildCodexTask(raw);

  return {
    availableFacts: formatJsonArray(task.available_now),

    missingEvidence:
      task.missing_not_confirmed.length > 0
        ? formatJsonArray(task.missing_not_confirmed)
        : "  (none identified)",

    decision:
      `required_output:\n  ${task.required_output}\n\n` +
      `acceptance_checks:\n` +
      task.acceptance_checks.map((c) => `  • ${c}`).join("\n"),

    fit:
      `target_agent:  Codex\n` +
      `project:       ${task.project}\n` +
      `goal:          ${task.goal}`,

    action:
      (task.constraints.length > 0
        ? `constraints:\n${task.constraints.map((c) => `  • ${c}`).join("\n")}`
        : `constraints:\n  (none specified)`) +
      `\n\nstop_conditions:\n` +
      task.stop_conditions.map((s) => `  • ${s}`).join("\n"),

    nextHandoff:
      `notes:\n  ${task.notes}\n\n` +
      `route_to:  Codex task queue\n` +
      `ready:     true`,
  };
}

// ─── FW_LAB Request ───────────────────────────────────────────────────────────

function applyFWLabRequest(sentences: string[], raw: string): FilterOutput {
  const facts = extractFacts(sentences);
  const missing = extractMissing(sentences);
  const actions = extractActions(sentences);
  const project = inferProject(raw);
  const goal = sentences.find((s) => looksLikeAction(s)) || sentences[0] || "Goal not stated";
  const sessionType = actions.length > 3 ? "Multi-task lab sprint" : actions.length > 0 ? "Focused lab task" : "Exploratory session";

  return {
    availableFacts: facts.length
      ? facts.map((f) => `[IN]  ${f}`).join("\n")
      : "[IN]  No confirmed session inputs — add context about what you are bringing to the lab.",

    missingEvidence: missing.length
      ? `Pre-work items — schedule session regardless, assign owner per item:\n` +
        missing.map((m) => `[PRE] ${cleanItem(m)}`).join("\n")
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
      ? `LAB TASKS:\n` + actions.slice(0, 5).map((a, i) => `  ${i + 1}. ${a}`).join("\n")
      : `LAB TASKS:\n  No explicit tasks extracted.\n  Define what the session must produce before scheduling.`,

    nextHandoff: [
      `Route to:    FW_LAB session queue`,
      `Format:      Lab request ticket`,
      `Pre-work:    ${missing.length > 0 ? `Assign owner for ${missing.length} item(s)` : "None required"}`,
      `Schedule:    When pre-work is complete or accepted as in-session discovery`,
    ].join("\n"),
  };
}

// ─── CK CUT Handoff ───────────────────────────────────────────────────────────

function applyCKCutHandoff(sentences: string[], raw: string): FilterOutput {
  const facts = extractFacts(sentences);
  const missing = extractMissing(sentences);
  const actions = extractActions(sentences);
  const project = inferProject(raw);
  const today = new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });

  return {
    availableFacts: facts.length
      ? facts.map((f) => `✓  ${f}`).join("\n")
      : "✓  No confirmed inputs. Add factual statements to populate this section.",

    missingEvidence: missing.length
      ? `NOT blockers — document and proceed:\n` + missing.map((m) => `✗  ${cleanItem(m)}`).join("\n")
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
      ? `CUT ACTIONS:\n` + actions.slice(0, 5).map((a, i) => `  [${i + 1}] ${a}`).join("\n")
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

// ─── Workshop Triage ──────────────────────────────────────────────────────────

function applyWorkshopTriage(sentences: string[], raw: string): FilterOutput {
  const facts = extractFacts(sentences);
  const missing = extractMissing(sentences);
  const actions = extractActions(sentences);
  const priority = actions.length > 4 ? "HIGH" : actions.length > 1 ? "MEDIUM" : "LOW";
  const effort = actions.length > 4
    ? "Large — full sprint (2+ sessions)"
    : actions.length > 1
    ? "Medium — half sprint (1 session)"
    : "Small — slot in partial session";

  return {
    availableFacts: facts.length
      ? facts.slice(0, 5).map((f) => `  • ${f}`).join("\n")
      : "  • No scoped facts found. Add context before triaging.",

    missingEvidence: missing.length
      ? `Blockers noted — triage proceeds regardless:\n` +
        missing.slice(0, 5).map((m) => `  ? ${cleanItem(m)}`).join("\n")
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
      ? `WORKSHOP TASKS:\n` + actions.slice(0, 6).map((a, i) => `  [${priority}/${i + 1}] ${a}`).join("\n")
      : `WORKSHOP TASKS:\n  No tasks extracted. Add action verbs to input (build, design, test, etc.).`,

    nextHandoff: [
      `Route to:    Workshop backlog`,
      `Slot:        ${effort}`,
      `Owner:       TBD`,
      `Block:       ${missing.length > 0 ? `Assign pre-work owner for ${missing.length} item(s)` : "None — can schedule immediately"}`,
    ].join("\n"),
  };
}

// ─── DSPAPP UI Idea ───────────────────────────────────────────────────────────

function applyDSPAPPUIIdea(sentences: string[], raw: string): FilterOutput {
  const facts = extractFacts(sentences);
  const missing = extractMissing(sentences);
  const actions = extractActions(sentences);
  const uiActions = actions.filter((a) =>
    /\b(design|display|show|render|view|screen|page|component|button|form|list|card|layout|ui|interface|panel|modal|tab)\b/i.test(a)
  );
  const direction = facts.length > 3
    ? "Sufficient to sketch — proceed to wireframe"
    : facts.length > 0
    ? "Basic direction exists — explore while filling gaps"
    : "Idea is vague — explore via lo-fi sketches first";

  return {
    availableFacts: facts.length
      ? facts.slice(0, 5).map((f) => `[REQ] ${f}`).join("\n")
      : "[REQ] No concrete UI requirements found. Add screen/interaction descriptions.",

    missingEvidence: missing.length
      ? `Design gaps — explore, don't block:\n` + missing.slice(0, 5).map((m) => `[GAP] ${cleanItem(m)}`).join("\n")
      : "[GAP] None — requirements are complete.",

    decision: [
      `DESIGN DIRECTION:  ${direction.split(" — ")[0].toUpperCase()}`,
      ``,
      direction,
      ``,
      `Gaps become design decisions during exploration, not blockers.`,
    ].join("\n"),

    fit: [
      `UI target:    DSPAPP interface`,
      `Scope:        ${uiActions.length > 0 ? uiActions.slice(0, 3).join(", ") : "Undefined — add screen or interaction descriptions"}`,
      `Idea clarity: ${facts.length > 2 ? "High — can sketch" : facts.length > 0 ? "Medium — rough sketch first" : "Low — explore before speccing"}`,
    ].join("\n"),

    action: (uiActions.length || actions.length)
      ? `DESIGN ACTIONS:\n` + (uiActions.length ? uiActions : actions).slice(0, 5).map((a, i) => `  ${i + 1}. ${a}`).join("\n")
      : `DESIGN ACTIONS:\n  No UI actions extracted.\n  Add screen names, interaction descriptions, or component targets.`,

    nextHandoff: [
      `Route to:       DSPAPP UI design queue`,
      `Format:         UI idea spec`,
      `Sketch needed:  ${facts.length < 3 ? "YES — lo-fi first" : "Optional — enough to start hi-fi"}`,
      `Gaps:           ${missing.length > 0 ? `${missing.length} — treat as design decisions, not blockers` : "None"}`,
    ].join("\n"),
  };
}

// ─── Generic Decision Filter ──────────────────────────────────────────────────

function applyGenericDecision(sentences: string[], raw: string): FilterOutput {
  const facts = extractFacts(sentences);
  const missing = extractMissing(sentences);
  const actions = extractActions(sentences);
  const verdict = actions.length > 0 && facts.length > 0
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
      ? `Non-blocking — noted for awareness:\n` + missing.map((m) => `• ${cleanItem(m)}`).join("\n")
      : "• Nothing flagged as missing or uncertain.",

    decision: [
      `DECISION:  ${verdict}`,
      ``,
      `Missing evidence is non-blocking — documented here for awareness.`,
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

// ─── Public API ───────────────────────────────────────────────────────────────

export function runFilter(raw: string, mode: FilterMode): FilterOutput {
  const sentences = splitSentences(raw);

  switch (mode) {
    case "codex_task_json":
      return applyCodexTaskJSON(raw);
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

// Returns strict valid JSON for CODEX mode — no comments, no duplicate keys
export function getFullJSON(_output: FilterOutput, _mode: FilterModeConfig, raw: string): string {
  if (_mode.id !== "codex_task_json") return "";
  const task = buildCodexTask(raw);
  return JSON.stringify(task, null, 2);
}
