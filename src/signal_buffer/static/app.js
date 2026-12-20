/** Signal Buffer interactive UI — vanilla JS, no build step. */

const FLOW_NODES = {
  "outer-signals": {
    loop: "outer",
    title: "Live signals",
    explain:
      "Noisy outer-loop events: CI failures, bug reports, and feedback. " +
      "They arrive over time and are synthetic in this demo.",
    file: "examples/synthetic_signals.jsonl",
  },
  "outer-ingest": {
    loop: "outer",
    title: "Ingest",
    explain:
      "Append each signal as one JSON line. CLI or HTTP POST adds to the buffer without " +
      "blocking the inner loop.",
    file: "src/signal_buffer/cli.py, POST /signals",
  },
  "outer-jsonl": {
    loop: "outer",
    title: "JSONL buffer",
    explain:
      "Append-only file under data/. Durable handoff surface between outer routine and " +
      "inner-loop agent.",
    file: "src/signal_buffer/buffer.py",
  },
  "outer-group": {
    loop: "outer",
    title: "Group by root_cause_tag",
    explain:
      "Collapse many signals into batches keyed by root cause — one inner-loop task per tag.",
    file: "src/signal_buffer/grouper.py",
  },
  "outer-handoff": {
    loop: "outer",
    title: "Clean batch handoff",
    explain:
      "Structured JSON batch for an inner-loop agent: grouped summaries plus underlying signals.",
    file: "signal-buffer batch, GET /api/batches",
  },
  "inner-verify": {
    loop: "inner",
    title: "make verify",
    explain:
      "Single contract before a PR: lint, strict types, and tests. Verification beats prose.",
    file: "Makefile (verify target)",
  },
  "inner-ruff": {
    loop: "inner",
    title: "ruff + format",
    explain: "Style and common bug patterns — fast static feedback.",
    file: "Makefile (lint), pyproject.toml [tool.ruff]",
  },
  "inner-mypy": {
    loop: "inner",
    title: "mypy --strict",
    explain: "Strict static typing on src/ and tests/.",
    file: "Makefile (typecheck), pyproject.toml [tool.mypy]",
  },
  "inner-pytest": {
    loop: "inner",
    title: "pytest + rules.yaml",
    explain:
      "Automated tests including governance: every rules.yaml entry maps to a check or prose reason.",
    file: "tests/test_rules_enforced.py, rules.yaml",
  },
  "inner-pr": {
    loop: "inner",
    title: "Verified PR",
    explain: "Small typed diff with proof — the inner loop ships when verify is green.",
    file: "AGENTS.md workflow",
  },
};

const TRUST_LADDER = [
  {
    title: "Codebase architecture",
    body: "Layout, modules, and AGENTS.md map — how the repo is meant to work.",
    maps: "AGENTS.md, src/signal_buffer/*",
  },
  {
    title: "Static analysis",
    body: "Ruff and mypy catch issues before runtime.",
    maps: "make lint, make typecheck, rules: ruff-lint, mypy-strict",
  },
  {
    title: "Runtime verification",
    body: "pytest proves behavior and rules governance.",
    maps: "make test, tests/test_rules_enforced.py",
  },
  {
    title: "Prose guardrails",
    body: "Human norms documented where machines cannot enforce yet.",
    maps: "rules.yaml (prose entries), AGENTS.md",
  },
  {
    title: "Human review",
    body: "Final trust for judgment calls and lean diffs.",
    maps: "PR review, rules: lean-diff",
  },
];

function $(sel) {
  return document.querySelector(sel);
}

function toast(msg) {
  const el = $("#toast");
  el.textContent = msg;
  el.classList.add("show");
  setTimeout(() => el.classList.remove("show"), 2800);
}

async function api(path, options = {}) {
  const res = await fetch(path, {
    headers: { "Content-Type": "application/json", ...options.headers },
    ...options,
  });
  const text = await res.text();
  let data;
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { raw: text };
  }
  if (!res.ok) {
    throw new Error(data.error || res.statusText || "request failed");
  }
  return data;
}

function renderFlowDiagram() {
  const outer = $("#flow-outer");
  const inner = $("#flow-inner");
  const outerIds = [
    "outer-signals",
    "outer-ingest",
    "outer-jsonl",
    "outer-group",
    "outer-handoff",
  ];
  const innerIds = [
    "inner-verify",
    "inner-ruff",
    "inner-mypy",
    "inner-pytest",
    "inner-pr",
  ];

  function makeBtn(id) {
    const meta = FLOW_NODES[id];
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `flow-node ${meta.loop}`;
    btn.dataset.nodeId = id;
    btn.textContent = meta.title;
    btn.addEventListener("click", () => selectNode(id, btn));
    return btn;
  }

  outerIds.forEach((id) => outer.appendChild(makeBtn(id)));
  innerIds.forEach((id) => inner.appendChild(makeBtn(id)));

  selectNode("outer-jsonl", outer.querySelector('[data-node-id="outer-jsonl"]'));
}

function selectNode(id, btnEl) {
  document.querySelectorAll(".flow-node").forEach((n) => n.classList.remove("selected"));
  if (btnEl) btnEl.classList.add("selected");
  const meta = FLOW_NODES[id];
  const detail = $("#node-detail");
  const loopLabel = meta.loop === "outer" ? "Outer loop" : "Inner loop";
  detail.innerHTML = `
    <h4>${loopLabel}: ${meta.title}</h4>
    <p>${meta.explain}</p>
    <p>Implemented in: <code>${meta.file}</code></p>
  `;
}

async function refreshSignals() {
  const data = await api("/api/signals");
  const tbody = $("#signals-body");
  tbody.innerHTML = "";
  if (!data.signals || data.signals.length === 0) {
    tbody.innerHTML =
      '<tr><td colspan="4" class="empty">Buffer empty — seed synthetic data or add a signal.</td></tr>';
    return;
  }
  for (const s of data.signals) {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${escapeHtml(s.kind)}</td>
      <td><span class="tag">${escapeHtml(s.root_cause_tag)}</span></td>
      <td>${escapeHtml(s.message)}</td>
      <td style="color:var(--muted);font-size:0.75rem">${escapeHtml(s.id.slice(0, 8))}…</td>
    `;
    tbody.appendChild(tr);
  }
}

async function refreshBatches() {
  const data = await api("/api/batches");
  const wrap = $("#batches-list");
  wrap.innerHTML = "";
  const groups = data.groups || [];
  if (groups.length === 0) {
    wrap.innerHTML = '<p class="empty">No batches yet — ingest signals first.</p>';
    return;
  }
  for (const g of groups) {
    const card = document.createElement("div");
    card.className = "batch-card";
    card.innerHTML = `
      <h4><span class="tag">${escapeHtml(g.root_cause_tag)}</span> · ${g.count} signal(s)</h4>
      <p>${escapeHtml(g.summary)}</p>
    `;
    wrap.appendChild(card);
  }
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

async function loadRules() {
  const data = await api("/api/rules");
  const ladderEl = $("#trust-ladder");
  ladderEl.innerHTML = "";
  TRUST_LADDER.forEach((rung, i) => {
    const div = document.createElement("div");
    div.className = "ladder-rung";
    div.innerHTML = `
      <div class="num">${i + 1}</div>
      <div>
        <h4>${escapeHtml(rung.title)}</h4>
        <p>${escapeHtml(rung.body)}</p>
        <p><code>${escapeHtml(rung.maps)}</code></p>
      </div>
    `;
    ladderEl.appendChild(div);
  });

  const list = $("#rules-entries");
  list.innerHTML = "";
  for (const rule of data.rules || []) {
    const li = document.createElement("li");
    const kind = rule.prose ? "prose" : (rule.check || "check");
    li.innerHTML = `<strong>${escapeHtml(rule.id)}</strong> — ${escapeHtml(rule.description || "")} <span class="tag">${escapeHtml(String(kind))}</span>`;
    list.appendChild(li);
  }
}

async function runVerify() {
  const out = $("#verify-output");
  out.textContent = "Running inner-loop checks…";
  const data = await api("/api/verify", { method: "POST", body: "{}" });
  const lines = [];
  lines.push(data.ok ? "✓ All checks passed" : "✗ Some checks failed");
  lines.push("");
  for (const c of data.checks || []) {
    let pill;
    if (c.skipped) pill = "SKIP";
    else pill = c.ok ? "PASS" : "FAIL";
    lines.push(`[${pill}] ${c.name}`);
    if (c.stdout) lines.push(c.stdout.trim());
    if (c.stderr) lines.push(c.stderr.trim());
    lines.push("");
  }
  out.textContent = lines.join("\n");
}

function wireActions() {
  $("#btn-seed").addEventListener("click", async () => {
    const data = await api("/api/seed", { method: "POST", body: "{}" });
    toast(`Seeded ${data.ingested} synthetic signal(s)`);
    await refreshSignals();
    await refreshBatches();
  });

  $("#btn-clear").addEventListener("click", async () => {
    await api("/api/clear", { method: "POST", body: "{}" });
    toast("Buffer cleared");
    await refreshSignals();
    await refreshBatches();
  });

  $("#btn-add").addEventListener("click", async (e) => {
    e.preventDefault();
    const payload = {
      kind: $("#sig-kind").value,
      message: $("#sig-message").value.trim(),
      root_cause_tag: $("#sig-tag").value.trim(),
    };
    if (!payload.message || !payload.root_cause_tag) {
      toast("Message and root_cause_tag required");
      return;
    }
    await api("/signals", { method: "POST", body: JSON.stringify(payload) });
    toast("Signal ingested");
    $("#sig-message").value = "";
    await refreshSignals();
    await refreshBatches();
  });

  $("#btn-refresh").addEventListener("click", async () => {
    await refreshSignals();
    await refreshBatches();
    toast("Refreshed");
  });

  $("#btn-verify").addEventListener("click", () => runVerify());
}

document.addEventListener("DOMContentLoaded", async () => {
  renderFlowDiagram();
  wireActions();
  try {
    await loadRules();
    await refreshSignals();
    await refreshBatches();
  } catch (err) {
    toast(String(err.message || err));
  }
});