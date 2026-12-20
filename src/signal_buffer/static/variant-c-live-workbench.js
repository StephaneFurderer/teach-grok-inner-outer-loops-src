/*
 * PROTOTYPE Variant C: "Live Workbench".
 * Structure: data first. Three full-height lanes (Noise → Grouped → Proof) show the live state
 * side by side; the two-loop map shrinks to a slim clickable strip across the top that opens
 * explanations in a modal and highlights the lane that implements that step. The trust ladder
 * is a compact table inside the Proof lane, next to the live check results.
 */
(function () {
  "use strict";
  const SB = window.SB;
  const { h } = SB;

  const LANE_OF = { signals: "noise", ingest: "noise", buffer: "grouped", grouper: "grouped", batch: "grouped", agent: "proof", verify: "proof", pr: "proof" };

  function mount(root) {
    let lastPrint = "";
    let selectedGroup = null;
    const lanes = {};

    // ------------------------------------------------------------ explainer modal
    const dialogBody = h("div", { class: "vc-dialog__body" });
    const dialog = h(
      "dialog",
      { class: "vc-dialog", "aria-labelledby": "vc-dialog-title" },
      dialogBody,
      h("form", { method: "dialog", class: "vc-dialog__foot" }, h("button", { class: "btn btn--ghost" }, "Close")),
    );
    dialog.addEventListener("click", (event) => {
      if (event.target === dialog) dialog.close();
    });
    dialog.addEventListener("close", () => {
      for (const lane of Object.values(lanes)) lane.classList.remove("is-highlight");
    });

    function explain(step) {
      const laneEl = lanes[LANE_OF[step.id]];
      for (const lane of Object.values(lanes)) lane.classList.toggle("is-highlight", lane === laneEl);
      dialogBody.replaceChildren(
        h("p", { class: `eyebrow eyebrow--${step.loop}` }, step.loop + " loop"),
        h("h2", { id: "vc-dialog-title" }, step.title),
        h("dl", { class: "vc-dl" }, h("dt", null, "What it does"), h("dd", null, step.what), h("dt", null, "Why it exists"), h("dd", null, step.why), h("dt", null, "Implemented in"), h("dd", null, h("ul", { class: "vc-files" }, step.files.map((f) => h("li", null, h("code", null, f.path), " ", h("span", { class: "vc-muted" }, f.note)))))),
        h("p", { class: "vc-muted" }, "Highlighted lane behind this dialog: " + laneEl.dataset.title + "."),
      );
      dialog.showModal();
    }

    // ------------------------------------------------------------ strip
    const chips = {};
    const strip = h(
      "nav",
      { class: "vc-strip", "aria-label": "Two-loop map" },
      h("span", { class: "vc-strip__label vc-strip__label--outer" }, "Outer loop"),
      SB.LOOP_STEPS.map((step, i) => {
        const badge = h("span", { class: "vc-chip__badge" });
        const chip = h("button", { type: "button", class: `vc-chip vc-chip--${step.loop}`, onclick: () => explain(step), title: "Explain: " + step.title }, h("span", { class: "vc-chip__title" }, step.title), badge);
        chips[step.id] = badge;
        const prev = SB.LOOP_STEPS[i - 1];
        const sep = !prev ? null : prev.loop !== step.loop ? [h("span", { class: "vc-strip__handoff", "aria-hidden": "true" }, "⇒"), h("span", { class: "vc-strip__label vc-strip__label--inner" }, "Inner loop")] : h("span", { class: "vc-strip__arrow", "aria-hidden": "true" }, "›");
        return [sep, chip];
      }),
    );

    // ------------------------------------------------------------ lane 1: noise
    const feed = h("tbody");
    const noiseCount = h("span", { class: "vc-count" });
    const seedBtn = h("button", { type: "button", class: "btn btn--outer", onclick: () => SB.actions.seed() }, "Seed examples");
    const clearBtn = h("button", { type: "button", class: "btn btn--ghost", onclick: () => SB.actions.clear() }, "Clear");
    lanes.noise = h(
      "section",
      { class: "vc-lane vc-lane--outer", "data-title": "1 · Noise" },
      h("header", { class: "vc-lane__head" }, h("h2", null, "1 · Noise"), noiseCount),
      h("p", { class: "vc-lane__sub" }, "Raw outer-loop signals, newest first. Nothing acts on them yet."),
      h("div", { class: "vc-row" }, seedBtn, clearBtn),
      h(
        "form",
        { class: "vc-form", onsubmit: SB.onSignalSubmit },
        h("select", { name: "kind", "aria-label": "Kind" }, SB.kindOptions()),
        h("input", { name: "root_cause_tag", "aria-label": "root_cause_tag", maxlength: "60", placeholder: "root_cause_tag", required: true }),
        h("input", { name: "message", "aria-label": "Message", maxlength: "200", placeholder: "message", required: true, class: "vc-form__wide" }),
        h("button", { type: "submit", class: "btn btn--outer vc-form__wide" }, "Inject signal  (POST /signals)"),
      ),
      h("div", { class: "vc-scroll" }, h("table", { class: "vc-table" }, h("thead", null, h("tr", null, h("th", null, "kind"), h("th", null, "message"), h("th", null, "tag"))), feed)),
    );

    // ------------------------------------------------------------ lane 2: grouped
    const collapse = h("div", { class: "vc-collapse" });
    const bars = h("ul", { class: "vc-bars" });
    const jsonTitle = h("span");
    const jsonPre = h("pre", { class: "vc-json" });
    lanes.grouped = h(
      "section",
      { class: "vc-lane vc-lane--mid", "data-title": "2 · Grouped" },
      h("header", { class: "vc-lane__head" }, h("h2", null, "2 · Grouped"), h("span", { class: "vc-count" }, "grouper.py")),
      h("p", { class: "vc-lane__sub" }, "Buffered signals clustered by root_cause_tag. Click a bar to see its slice of the batch."),
      collapse,
      bars,
      h("h3", { class: "vc-h3" }, jsonTitle),
      jsonPre,
    );

    // ------------------------------------------------------------ lane 3: proof
    const verifyBtn = h("button", { type: "button", class: "btn btn--inner btn--block", onclick: () => SB.actions.verify() }, "Run inner-loop checks");
    const checks = h("ul", { class: "vc-checks" });
    const ladder = h("tbody");
    lanes.proof = h(
      "section",
      { class: "vc-lane vc-lane--inner", "data-title": "3 · Proof" },
      h("header", { class: "vc-lane__head" }, h("h2", null, "3 · Proof"), h("span", { class: "vc-count" }, "make verify")),
      h("p", { class: "vc-lane__sub" }, "The inner loop trusts only what it can check. Run the real checks."),
      verifyBtn,
      checks,
      h("h3", { class: "vc-h3" }, "Trust ladder (rules.yaml)"),
      h("table", { class: "vc-ladder" }, h("thead", null, h("tr", null, h("th", null, "#"), h("th", null, "rung"), h("th", null, "rules · file"))), ladder),
    );

    const errorBar = h("p", { class: "vc-error", hidden: true });
    root.append(
      h(
        "div",
        { class: "vc" },
        h("header", { class: "vc-top" }, h("div", { class: "vc-brand" }, h("h1", null, "Signal Buffer workbench"), h("p", null, "Noise in on the left, proof out on the right. Click a step above for the why.")), strip),
        errorBar,
        h("div", { class: "vc-lanes" }, lanes.noise, lanes.grouped, lanes.proof),
        dialog,
      ),
    );

    // ------------------------------------------------------------ live render
    function renderLive(state) {
      noiseCount.textContent = state.signals.length + " signals";
      feed.replaceChildren(
        ...(state.signals.length
          ? state.signals
              .slice()
              .reverse()
              .map((s) => h("tr", null, h("td", null, h("span", { class: `kind kind--${s.kind}` }, SB.KINDS[s.kind] ? SB.KINDS[s.kind].short : s.kind)), h("td", null, s.message), h("td", null, h("code", { class: "tag" }, s.root_cause_tag))))
          : [h("tr", null, h("td", { colspan: "3", class: "vc-muted" }, "Empty buffer. Seed the examples."))]),
      );

      const groups = state.batch.groups;
      const max = Math.max(1, ...groups.map((g) => g.count));
      if (selectedGroup && !groups.some((g) => g.root_cause_tag === selectedGroup)) selectedGroup = null;
      collapse.replaceChildren(
        h("span", { class: "vc-collapse__n vc-collapse__n--outer" }, String(state.signals.length)),
        h("span", { class: "vc-collapse__label" }, "signals collapse into"),
        h("span", { class: "vc-collapse__n vc-collapse__n--inner" }, String(groups.length)),
        h("span", { class: "vc-collapse__label" }, "batch task" + (groups.length === 1 ? "" : "s")),
      );
      bars.replaceChildren(
        ...groups.map((g) => {
          const counts = SB.kindCounts(g.signals);
          const track = h("span", { class: "vc-bar__track" });
          for (const [kind, n] of Object.entries(counts)) {
            if (!n) continue;
            const seg = h("span", { class: `vc-bar__seg kind-bg--${kind}`, title: SB.KINDS[kind].label + ": " + n });
            seg.style.width = (n / max) * 100 + "%";
            track.append(seg);
          }
          return h(
            "li",
            null,
            h(
              "button",
              { type: "button", class: "vc-bar" + (selectedGroup === g.root_cause_tag ? " is-selected" : ""), "aria-pressed": String(selectedGroup === g.root_cause_tag), onclick: () => { selectedGroup = selectedGroup === g.root_cause_tag ? null : g.root_cause_tag; renderLive(SB.state); } },
              h("span", { class: "vc-bar__tag" }, g.root_cause_tag),
              track,
              h("span", { class: "vc-bar__n" }, String(g.count)),
            ),
          );
        }),
      );
      if (!groups.length) bars.append(h("li", { class: "vc-muted" }, "No groups yet."));
      const group = groups.find((g) => g.root_cause_tag === selectedGroup);
      jsonTitle.textContent = group ? "Batch slice: " + group.root_cause_tag : "Full batch JSON (GET /api/batches)";
      jsonPre.textContent = JSON.stringify(group || state.batch, null, 2);

      verifyBtn.disabled = state.verifying;
      verifyBtn.textContent = state.verifying ? "Running ruff · mypy · pytest…" : "Run inner-loop checks";
      checks.replaceChildren(
        ...(state.verify
          ? state.verify.checks.map((c) =>
              h(
                "li",
                { class: `vc-check status--${c.status}` },
                h("span", { class: "status-dot" }),
                h("span", { class: "vc-check__label" }, c.label),
                h("span", { class: "vc-check__meta" }, c.status + (c.seconds ? " · " + c.seconds + "s" : "")),
                c.output ? h("pre", { class: "vc-check__out" }, c.output) : null,
              ),
            )
          : [h("li", { class: "vc-muted" }, "Not run yet: ruff check, ruff format --check, mypy --strict, pytest.")]),
      );

      ladder.replaceChildren(
        ...SB.RUNGS.map((rung, i) => {
          const rules = SB.rulesForRung(rung.id);
          const rc = SB.checksForRung(rung.id);
          const status = rc.length ? (rc.every((c) => c.status === "pass" || c.status === "skipped") ? "pass" : "fail") : null;
          return h(
            "tr",
            null,
            h("td", { class: "vc-ladder__n" }, String(i + 1)),
            h("td", null, h("strong", null, rung.title), status ? h("span", { class: `pill status--${status}` }, status) : null, h("div", { class: "vc-muted" }, rung.short)),
            h("td", null, rules.length ? rules.map((r) => h("code", { class: "tag", title: r.description }, r.id)) : h("span", { class: "vc-muted" }, "by design"), h("div", null, h("code", { class: "vc-file" }, rung.file))),
          );
        }),
      );

      for (const step of SB.LOOP_STEPS) chips[step.id].textContent = SB.liveBadge(step.id);
      seedBtn.disabled = clearBtn.disabled = state.busy;
      errorBar.hidden = !state.error;
      errorBar.textContent = state.error || "";
    }

    SB.subscribe((state) => {
      const print = SB.fingerprint();
      if (print === lastPrint) return;
      lastPrint = print;
      renderLive(state);
    });
  }

  SB.variants.C = { name: "Live Workbench", mount };
})();
