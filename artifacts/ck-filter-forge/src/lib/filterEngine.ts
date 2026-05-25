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
}

export const FILTER_MODES: FilterModeConfig[] = [
  {
    id: "codex_task_json",
    label: "Codex Task JSON",
    shortLabel: "CODEX",
    description: "Structure intent as a Codex-ready task definition",
    color: "#4ade80",
  },
  {
    id: "fw_lab_request",
    label: "FW_LAB Request",
    shortLabel: "FW_LAB",
    description: "Format as a FW_LAB workshop request",
    color: "#60a5fa",
  },
  {
    id: "ck_cut_handoff",
    label: "CK CUT Handoff",
    shortLabel: "CK CUT",
    description: "Prepare a CK CUT handoff document",
    color: "#f59e0b",
  },
  {
    id: "workshop_triage",
    label: "Workshop Triage",
    shortLabel: "TRIAGE",
    description: "Triage and prioritize workshop tasks",
    color: "#f87171",
  },
  {
    id: "dspapp_ui_idea",
    label: "DSPAPP UI Idea",
    shortLabel: "DSPAPP",
    description: "Shape as a DSPAPP UI design concept",
    color: "#c084fc",
  },
  {
    id: "generic_decision",
    label: "Generic Decision Filter",
    shortLabel: "DECIDE",
    description: "General-purpose decision framework",
    color: "#94a3b8",
  },
];

function splitSentences(text: string): string[] {
  return text
    .split(/(?<=[.!?])\s+|[\n]+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 5);
}

function looksLikeQuestion(s: string): boolean {
  return s.includes("?") || /^(what|who|when|where|why|how|is|are|can|should|do|does|will|would|could)\b/i.test(s);
}

function looksLikeMissing(s: string): boolean {
  return /\b(not sure|unclear|unknown|tbd|pending|need|missing|confirm|unconfirmed|no idea|haven't|haven't|don't know|unsure|maybe|perhaps|possibly|to be|need to check|need to find|not yet|still need)\b/i.test(s);
}

function looksLikeAction(s: string): boolean {
  return /^(build|create|make|write|add|update|fix|check|review|design|implement|set up|configure|deploy|test|run|send|schedule|define|draft|move|push|start|finish|complete|ship|launch|connect|integrate|verify|validate)\b/i.test(s);
}

function extractAvailableFacts(sentences: string[]): string[] {
  return sentences.filter(
    (s) =>
      !looksLikeQuestion(s) &&
      !looksLikeMissing(s) &&
      !looksLikeAction(s) &&
      s.length > 8
  );
}

function extractMissing(sentences: string[]): string[] {
  return sentences.filter((s) => looksLikeMissing(s) || looksLikeQuestion(s));
}

function extractActions(sentences: string[]): string[] {
  return sentences.filter((s) => looksLikeAction(s));
}

function bulletList(items: string[], fallback: string): string {
  if (!items.length) return fallback;
  return items.map((s) => `• ${s}`).join("\n");
}

function deriveDecision(sentences: string[], mode: FilterMode): string {
  const actionable = sentences.filter(looksLikeAction);
  const missing = sentences.filter((s) => looksLikeMissing(s) || looksLikeQuestion(s));
  const facts = extractAvailableFacts(sentences);

  if (missing.length > actionable.length + facts.length) {
    return "HOLD — Too many unresolved questions to proceed. Clarify missing evidence first.";
  }
  if (actionable.length > 0 && facts.length > 0) {
    return "PROCEED — Sufficient context available. Execute with noted actions.";
  }
  if (actionable.length > 0) {
    return "PROCEED WITH CAUTION — Clear actions exist but factual basis is thin.";
  }
  return "DEFER — Insufficient clarity to determine a firm next step.";
}

function deriveFit(sentences: string[], mode: FilterMode): string {
  const fitMap: Record<FilterMode, string> = {
    codex_task_json: "Codex / automated task runner",
    fw_lab_request: "FW_LAB workshop session",
    ck_cut_handoff: "CK CUT pipeline handoff",
    workshop_triage: "Workshop backlog triage",
    dspapp_ui_idea: "DSPAPP UI design queue",
    generic_decision: "General decision review",
  };

  const facts = extractAvailableFacts(sentences).length;
  const missing = extractMissing(sentences).length;
  const score = facts > 0 ? Math.min(10, Math.round((facts / (facts + missing + 1)) * 10)) : 3;

  return `Target: ${fitMap[mode]}\nConfidence score: ${score}/10 — ${
    score >= 7 ? "Strong fit, ready to hand off" :
    score >= 4 ? "Moderate fit, some gaps to address" :
    "Weak fit, requires significant clarification before handoff"
  }`;
}

function applyCodexTaskJSON(sentences: string[], raw: string): FilterOutput {
  const facts = extractAvailableFacts(sentences);
  const missing = extractMissing(sentences);
  const actions = extractActions(sentences);
  const primaryAction = actions[0] || sentences[0] || "Undefined task";

  const taskTitle = primaryAction.replace(/^(build|create|make|write|add)\s+/i, "").slice(0, 60);

  return {
    availableFacts: facts.length
      ? facts.map((f) => `"${f.slice(0, 80)}"${f.length > 80 ? "…" : ""}`).join("\n")
      : "No confirmed facts extracted.",
    missingEvidence: missing.length
      ? missing.map((m) => `? ${m}`).join("\n")
      : "None identified — all inputs appear confirmed.",
    decision: deriveDecision(sentences, "codex_task_json"),
    fit: `{\n  "task": "${taskTitle}",\n  "type": "codex_execution",\n  "priority": "${missing.length > 3 ? "low" : actions.length > 2 ? "high" : "medium"}",\n  "status": "${missing.length > facts.length ? "blocked" : "ready"}",\n  "inputs_confirmed": ${facts.length},\n  "inputs_missing": ${missing.length}\n}`,
    action: actions.length
      ? actions.slice(0, 5).map((a, i) => `${i + 1}. ${a}`).join("\n")
      : "No discrete actions identified. Review input and add explicit task verbs.",
    nextHandoff: `Route to: Codex task queue\nFormat: JSON task definition\nReady: ${missing.length === 0 ? "YES — all inputs confirmed" : `NO — resolve ${missing.length} open question(s) first`}`,
  };
}

function applyFWLabRequest(sentences: string[], raw: string): FilterOutput {
  const facts = extractAvailableFacts(sentences);
  const missing = extractMissing(sentences);
  const actions = extractActions(sentences);

  return {
    availableFacts: bulletList(facts, "No confirmed facts. Paste richer input to extract context."),
    missingEvidence: bulletList(missing, "No gaps detected — input appears complete."),
    decision: deriveDecision(sentences, "fw_lab_request"),
    fit: deriveFit(sentences, "fw_lab_request"),
    action: actions.length
      ? `Lab session focus:\n${actions.slice(0, 4).map((a, i) => `${i + 1}. ${a}`).join("\n")}`
      : "No explicit lab actions found. Define what the session should produce.",
    nextHandoff: `Destination: FW_LAB session queue\nRequest type: ${actions.length > 3 ? "Multi-task lab sprint" : "Focused lab task"}\nPre-work required: ${missing.length > 0 ? `Yes — resolve ${missing.length} open item(s)` : "None — proceed to lab"}`,
  };
}

function applyCKCutHandoff(sentences: string[], raw: string): FilterOutput {
  const facts = extractAvailableFacts(sentences);
  const missing = extractMissing(sentences);
  const actions = extractActions(sentences);

  return {
    availableFacts: facts.length
      ? `CONFIRMED INPUTS (${facts.length}):\n${facts.slice(0, 6).map((f) => `✓ ${f}`).join("\n")}`
      : "No confirmed inputs extracted.",
    missingEvidence: missing.length
      ? `OPEN ITEMS (${missing.length}):\n${missing.map((m) => `✗ ${m}`).join("\n")}`
      : "✓ No open items — handoff is clean.",
    decision: deriveDecision(sentences, "ck_cut_handoff"),
    fit: deriveFit(sentences, "ck_cut_handoff"),
    action: `CUT ACTIONS:\n${actions.length ? actions.slice(0, 5).map((a, i) => `[${i + 1}] ${a}`).join("\n") : "No explicit cut actions. Define the deliverable before handing off."}`,
    nextHandoff: `HANDOFF TARGET: CK CUT pipeline\nDATE: ${new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })}\nSTATUS: ${missing.length === 0 ? "CLEAN — ready to cut" : `CONDITIONAL — ${missing.length} item(s) must resolve before cut"}`}\nDELIVERABLE: ${actions[0] || "Undefined — specify before handoff"}`,
  };
}

function applyWorkshopTriage(sentences: string[], raw: string): FilterOutput {
  const facts = extractAvailableFacts(sentences);
  const missing = extractMissing(sentences);
  const actions = extractActions(sentences);
  const priority = missing.length > facts.length ? "LOW" : actions.length > 3 ? "HIGH" : "MEDIUM";

  return {
    availableFacts: bulletList(facts.slice(0, 5), "No scoped facts found. Add context before triaging."),
    missingEvidence: bulletList(missing.slice(0, 5), "No blockers identified."),
    decision: `TRIAGE VERDICT: ${priority} priority\n${deriveDecision(sentences, "workshop_triage")}`,
    fit: `Priority: ${priority}\nEffort estimate: ${actions.length > 4 ? "Large (>2 sessions)" : actions.length > 1 ? "Medium (1 session)" : "Small (partial session)"}\nReadiness: ${missing.length === 0 ? "Ready to schedule" : "Needs pre-work"}`,
    action: actions.length
      ? `WORKSHOP TASKS:\n${actions.slice(0, 6).map((a, i) => `[${priority}/${i + 1}] ${a}`).join("\n")}`
      : "No workshop tasks identified. Define tasks before scheduling.",
    nextHandoff: `Route to: Workshop backlog\nSlot size: ${actions.length > 4 ? "Full sprint" : "Half sprint"}\nOwner: TBD\nBlock: ${missing.length > 0 ? `Resolve ${missing.length} dependency/dependencies first` : "None — can schedule immediately"}`,
  };
}

function applyDSPAPPUIIdea(sentences: string[], raw: string): FilterOutput {
  const facts = extractAvailableFacts(sentences);
  const missing = extractMissing(sentences);
  const actions = extractActions(sentences);
  const uiActions = actions.filter((a) =>
    /\b(design|display|show|render|view|screen|page|component|button|form|list|card|layout|ui|interface|panel|modal|tab)\b/i.test(a)
  );

  return {
    availableFacts: bulletList(facts.slice(0, 5), "No concrete UI requirements extracted."),
    missingEvidence: bulletList(missing.slice(0, 5), "No missing UI specs identified."),
    decision: deriveDecision(sentences, "dspapp_ui_idea"),
    fit: `UI target: DSPAPP interface\nIdea clarity: ${facts.length > 2 ? "Sufficient — can sketch" : "Needs more detail"}\nUX scope: ${uiActions.length > 0 ? uiActions.slice(0, 3).join(", ") : "Undefined — describe screens/interactions"}`,
    action: uiActions.length
      ? `UI DESIGN ACTIONS:\n${uiActions.slice(0, 5).map((a, i) => `${i + 1}. ${a}`).join("\n")}`
      : `GENERAL ACTIONS:\n${actions.slice(0, 4).map((a, i) => `${i + 1}. ${a}`).join("\n") || "No actionable UI steps found. Add screen/interaction descriptions."}`,
    nextHandoff: `Route to: DSPAPP UI queue\nFormat: UI idea spec\nSketch needed: ${facts.length < 3 ? "YES — idea needs more detail" : "Optional — enough to start"}\nDependencies: ${missing.length > 0 ? missing.slice(0, 2).join("; ") : "None"}`,
  };
}

function applyGenericDecision(sentences: string[], raw: string): FilterOutput {
  const facts = extractAvailableFacts(sentences);
  const missing = extractMissing(sentences);
  const actions = extractActions(sentences);

  return {
    availableFacts: bulletList(facts, "No facts confirmed. Add context to generate output."),
    missingEvidence: bulletList(missing, "Nothing flagged as missing or uncertain."),
    decision: deriveDecision(sentences, "generic_decision"),
    fit: deriveFit(sentences, "generic_decision"),
    action: actions.length
      ? actions.slice(0, 6).map((a, i) => `${i + 1}. ${a}`).join("\n")
      : "No clear actions identified. Restate the intent with explicit action verbs.",
    nextHandoff: `Next owner: TBD\nFormat: Decision memo\nReady: ${missing.length === 0 ? "Yes" : `Conditional — ${missing.length} open item(s)`}\nEscalate if: Decision requires authority or resources not listed above`,
  };
}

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
