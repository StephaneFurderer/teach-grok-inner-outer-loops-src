/*
 * PROTOTYPE shared layer for the Signal Buffer learning UI.
 * Holds the content (loop steps, trust rungs), the live store, the API calls and a tiny
 * DOM builder. It deliberately holds NO layout: each variant-*.js owns its own structure.
 *
 * Safety: every piece of buffer/user text reaches the DOM through text nodes created by
 * h()/svg(); nothing here (or in the variants) uses innerHTML.
 */
(function () {
  "use strict";

  const SVG_NS = "http://www.w3.org/2000/svg";

  function appendChildren(el, children) {
    for (const child of children.flat(Infinity)) {
      if (child === null || child === undefined || child === false) continue;
      el.append(child instanceof Node ? child : document.createTextNode(String(child)));
    }
  }

  function setAttrs(el, attrs) {
    for (const [key, value] of Object.entries(attrs || {})) {
      if (value === null || value === undefined || value === false) continue;
      if (key.startsWith("on") && typeof value === "function") {
        el.addEventListener(key.slice(2), value);
      } else {
        el.setAttribute(key, value === true ? "" : String(value));
      }
    }
  }

  /** Create an HTML element. Strings become text nodes, never markup. */
  function h(tag, attrs, ...children) {
    const el = document.createElement(tag);
    setAttrs(el, attrs);
    appendChildren(el, children);
    return el;
  }

  /** Create an SVG element. */
  function svg(tag, attrs, ...children) {
    const el = document.createElementNS(SVG_NS, tag);
    setAttrs(el, attrs);
    appendChildren(el, children);
    return el;
  }

  /** Make a non-button element behave like a button (click + Enter/Space). */
  function asButton(el, label, onActivate) {
    el.setAttribute("role", "button");
    el.setAttribute("tabindex", "0");
    el.setAttribute("aria-label", label);
    el.addEventListener("click", onActivate);
    el.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        onActivate();
      }
    });
    return el;
  }

  // ---------------------------------------------------------------- content

  const KINDS = {
    bug_report: { label: "Bug report", short: "bug" },
    ci_failure: { label: "CI failure", short: "CI" },
    feedback: { label: "Feedback", short: "feedback" },
  };

  const LOOP_STEPS = [
    {
      id: "signals",
      loop: "outer",
      title: "Live Signals",
      short: "CI reds, bug reports, feedback",
      what: "Things that happen while nobody is in the editor: a CI run goes red, someone files a bug, a reader leaves feedback. Here they are synthetic examples with a kind, a message and a root_cause_tag.",
      why: "The outer loop is live and noisy. Signals duplicate each other, contradict yesterday's snapshot, or turn out to be nothing. @poteto's point: don't let every twitch wake a coding agent.",
      files: [
        { path: "examples/synthetic_signals.jsonl", note: "the synthetic stand-ins" },
        { path: "src/signal_buffer/models.py", note: "Signal and its three allowed kinds" },
      ],
    },
    {
      id: "ingest",
      loop: "outer",
      title: "Ingest",
      short: "accept a signal, validate it",
      what: "Takes one raw signal (from a file, stdin or an HTTP POST), validates it into a Signal and appends it. Invalid kinds are rejected at the door.",
      why: "A single, boring entry point means every signal gets the same shape and the same checks, whoever sent it.",
      files: [
        { path: "src/signal_buffer/cli.py", note: "signal-buffer ingest" },
        { path: "src/signal_buffer/http_server.py", note: "POST /signals" },
      ],
    },
    {
      id: "buffer",
      loop: "outer",
      title: "JSONL Buffer",
      short: "append-only inbox on disk",
      what: "An append-only file, one JSON object per line (data/signals.jsonl). Nothing is acted on yet: signals simply wait here.",
      why: "Buffering is the core of the outer loop. Waiting lets duplicates pile up into a pattern instead of turning into six twitchy commits.",
      files: [{ path: "src/signal_buffer/buffer.py", note: "SignalBuffer.append / read_all" }],
    },
    {
      id: "grouper",
      loop: "outer",
      title: "Root-Cause Grouper",
      short: "many signals → one cause",
      what: "Reads the whole buffer and clusters signals that share a root_cause_tag, sorted by tag and then by time, with a one-line summary per group.",
      why: "The inner loop should fix causes, not symptoms. Three reports of the same crash are one task, not three.",
      files: [{ path: "src/signal_buffer/grouper.py", note: "group_by_root_cause" }],
    },
    {
      id: "batch",
      loop: "outer",
      title: "Clean Batch Handoff",
      short: "the JSON an agent receives",
      what: "Turns the groups into one versioned JSON payload: group_count plus each group's tag, summary and signals.",
      why: "This is the handoff between the two clocks. The agent gets a calm, structured mission instead of a live firehose.",
      files: [
        { path: "src/signal_buffer/grouper.py", note: "batch_payload" },
        { path: "src/signal_buffer/http_server.py", note: "GET /batch" },
      ],
    },
    {
      id: "agent",
      loop: "inner",
      title: "Coding Agent",
      short: "one batch group → one change",
      what: "A coding agent picks up one group from the batch and edits the repo snapshot on disk, reading AGENTS.md as its map and rules.yaml as its rules.",
      why: "The inner loop is fast and trusts the files, types and tests on disk, not chat. It works one root cause at a time.",
      files: [
        { path: "AGENTS.md", note: "the short map for agents" },
        { path: "rules.yaml", note: "the rules it has to follow" },
      ],
    },
    {
      id: "verify",
      loop: "inner",
      title: "make verify",
      short: "ruff · mypy --strict · pytest · rules",
      what: "One command runs everything: ruff lint and format, mypy in strict mode, and pytest, including the test that makes sure every rules.yaml entry maps to a real check.",
      why: "Verification beats prose. A failing make verify outranks any 'it works' in chat, which is why it sits at the top of this repo's trust hierarchy.",
      files: [
        { path: "Makefile", note: "lint, typecheck, test, verify" },
        { path: "tests/test_rules_enforced.py", note: "rules.yaml governance" },
      ],
    },
    {
      id: "pr",
      loop: "inner",
      title: "Verified PR",
      short: "proof attached, human reviews",
      what: "The change goes up as a pull request. CI runs make verify again and a human reviews a diff that already comes with proof.",
      why: "The person reviewing spends attention on judgement, not on catching typos the machine could catch.",
      files: [
        { path: ".github/workflows/ci.yml", note: "CI runs make verify" },
        { path: "AGENTS.md", note: "'make verify must pass' before a PR" },
      ],
    },
  ];

  const RUNGS = [
    {
      id: "architecture",
      title: "Codebase Architecture",
      short: "make the wrong thing impossible to write",
      what: "Frozen dataclasses and a Literal type for SignalKind mean an invalid signal can't even be built: Signal.from_mapping rejects an unknown kind.",
      file: "src/signal_buffer/models.py",
      empty: "No rules.yaml entry: the code structure itself is the rule.",
    },
    {
      id: "static",
      title: "Static Analysis",
      short: "catch it without running it",
      what: "ruff (lint and format) and mypy --strict read the code and flag mistakes before anything runs.",
      file: "Makefile",
      empty: "No static-analysis rules found.",
    },
    {
      id: "runtime",
      title: "Runtime Verification",
      short: "run it and check",
      what: "pytest actually runs the code. tests/test_rules_enforced.py also checks that every rule is either a real check or prose with a reason.",
      file: "tests/test_rules_enforced.py",
      empty: "No runtime rules found.",
    },
    {
      id: "prose",
      title: "Prose",
      short: "write it down when a machine can't check it",
      what: "Some norms can't be checked by a machine. They live in AGENTS.md, and rules.yaml makes each one give a reason.",
      file: "AGENTS.md",
      empty: "No prose rules found.",
    },
    {
      id: "human",
      title: "Human Review",
      short: "a person judges what's left",
      what: "A person reviews the PR, but only once make verify is green. This page, served by http_server.py, is the evidence board for that review.",
      file: "src/signal_buffer/http_server.py",
      empty: "No human-gate rules found.",
    },
  ];

  const CHECK_RUNG = {
    "ruff-check": "static",
    "ruff-format": "static",
    mypy: "static",
    pytest: "runtime",
  };

  // ---------------------------------------------------------------- store

  const state = {
    loaded: false,
    signals: [],
    batch: { version: 1, group_count: 0, groups: [] },
    rules: [],
    verify: null,
    verifying: false,
    busy: false,
    error: null,
  };
  const listeners = new Set();

  function emit() {
    for (const fn of Array.from(listeners)) fn(state);
  }

  async function api(method, path, body) {
    const options = { method, headers: { Accept: "application/json" } };
    if (body !== undefined) {
      options.headers["Content-Type"] = "application/json";
      options.body = JSON.stringify(body);
    }
    const response = await fetch(path, options);
    let data = null;
    try {
      data = await response.json();
    } catch (_err) {
      data = null;
    }
    if (!response.ok) {
      throw new Error((data && data.error) || "HTTP " + response.status);
    }
    return data;
  }

  async function refresh() {
    try {
      const [signals, batch] = await Promise.all([
        api("GET", "/api/signals"),
        api("GET", "/api/batches"),
      ]);
      state.signals = signals.signals;
      state.batch = batch;
      state.loaded = true;
      state.error = null;
    } catch (err) {
      state.error = "Can't reach the server: " + err.message;
    }
    emit();
  }

  async function loadRules() {
    try {
      const data = await api("GET", "/api/rules");
      state.rules = data.rules;
    } catch (err) {
      state.error = "Couldn't load rules.yaml: " + err.message;
    }
    emit();
  }

  async function mutate(run, message) {
    state.busy = true;
    emit();
    try {
      const result = await run();
      toast(typeof message === "function" ? message(result) : message);
    } catch (err) {
      toast("Failed: " + err.message, true);
    } finally {
      state.busy = false;
      await refresh();
    }
  }

  const actions = {
    seed: () =>
      mutate(
        () => api("POST", "/api/seed", {}),
        (r) => "Seeded " + r.ingested + " synthetic signals from " + r.source,
      ),
    clear: () => mutate(() => api("POST", "/api/clear", {}), "Buffer cleared"),
    inject: (signal) =>
      mutate(() => api("POST", "/signals", signal), "Signal buffered under '" + signal.root_cause_tag + "'"),
    verify: async () => {
      if (state.verifying) return;
      state.verifying = true;
      emit();
      try {
        state.verify = await api("POST", "/api/verify", {});
        toast(state.verify.ok ? "Inner-loop checks passed" : "Some checks failed", !state.verify.ok);
      } catch (err) {
        toast("Checks could not run: " + err.message, true);
      } finally {
        state.verifying = false;
        emit();
      }
    },
  };

  // ---------------------------------------------------------------- shared bits

  let toastEl = null;
  let toastTimer = 0;
  function toast(message, isError) {
    if (!toastEl) {
      toastEl = h("div", { class: "sb-toast", role: "status" });
      document.body.append(toastEl);
    }
    toastEl.textContent = message;
    toastEl.classList.toggle("is-error", Boolean(isError));
    toastEl.classList.add("is-visible");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toastEl.classList.remove("is-visible"), 3200);
  }

  /** Values for the custom-signal form; each variant lays the form out itself. */
  function readSignalForm(form) {
    const data = new FormData(form);
    return {
      kind: String(data.get("kind") || "bug_report"),
      message: String(data.get("message") || "").trim(),
      root_cause_tag: String(data.get("root_cause_tag") || "").trim(),
    };
  }

  function onSignalSubmit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const signal = readSignalForm(form);
    if (!signal.message || !signal.root_cause_tag) {
      toast("A message and a root_cause_tag are both needed", true);
      return;
    }
    actions.inject(signal);
    form.elements.namedItem("message").value = "";
  }

  function kindOptions() {
    return Object.entries(KINDS).map(([value, kind]) => h("option", { value }, kind.label));
  }

  function rulesForRung(rungId) {
    return state.rules.filter((rule) => rule.rung === rungId);
  }

  function checksForRung(rungId) {
    if (!state.verify) return [];
    return state.verify.checks.filter((check) => CHECK_RUNG[check.id] === rungId);
  }

  function stepById(id) {
    return LOOP_STEPS.find((step) => step.id === id);
  }

  /** One-line live status per step, so diagrams can show the real state. */
  function liveBadge(stepId) {
    const n = state.signals.length;
    const groups = state.batch.group_count;
    switch (stepId) {
      case "signals":
        return n ? n + " received" : "none yet";
      case "buffer":
        return n + (n === 1 ? " line" : " lines");
      case "grouper":
        return groups + (groups === 1 ? " root cause" : " root causes");
      case "batch":
        return groups ? "ready · " + groups + " task" + (groups === 1 ? "" : "s") : "empty";
      case "verify":
        if (state.verifying) return "running…";
        if (!state.verify) return "not run";
        return state.verify.ok ? "green" : "red";
      case "pr":
        return state.verify && state.verify.ok ? "ready for review" : "waiting on proof";
      default:
        return "";
    }
  }

  function kindCounts(signals) {
    const counts = { bug_report: 0, ci_failure: 0, feedback: 0 };
    for (const signal of signals) counts[signal.kind] = (counts[signal.kind] || 0) + 1;
    return counts;
  }

  /** Changes only when something a variant would re-draw has changed (skip no-op polls). */
  function fingerprint() {
    return JSON.stringify([
      state.signals.map((s) => s.id),
      state.batch.group_count,
      state.verify,
      state.verifying,
      state.busy,
      state.rules.length,
      state.error,
    ]);
  }

  function startPolling() {
    refresh();
    loadRules();
    window.setInterval(() => {
      if (document.visibilityState === "visible" && !state.busy) refresh();
    }, 4000);
  }

  window.SB = {
    h,
    svg,
    asButton,
    KINDS,
    LOOP_STEPS,
    RUNGS,
    CHECK_RUNG,
    state,
    actions,
    toast,
    onSignalSubmit,
    kindOptions,
    rulesForRung,
    checksForRung,
    stepById,
    liveBadge,
    kindCounts,
    fingerprint,
    startPolling,
    subscribe(fn) {
      listeners.add(fn);
      fn(state);
      return () => listeners.delete(fn);
    },
    clearListeners() {
      listeners.clear();
    },
    variants: {},
  };
})();
