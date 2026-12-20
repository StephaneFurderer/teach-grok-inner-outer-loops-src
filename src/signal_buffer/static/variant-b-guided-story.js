/*
 * PROTOTYPE Variant B: "Guided Story".
 * Structure: a single narrow reading column showing ONE chapter at a time, with a numbered
 * progress rail on top and Back/Next at the bottom. The primary affordance is "Next": the
 * concepts are taught in order (map → playground → trust ladder), each as an inline
 * accordion/funnel/ladder rather than a dashboard.
 */
(function () {
  "use strict";
  const SB = window.SB;
  const { h } = SB;

  const CHAPTERS = [
    { id: "loops", title: "Two loops", lede: "Why there are two clocks, and what each step does." },
    { id: "playground", title: "Noise → batches", lede: "Feed the buffer and watch noise collapse into root causes." },
    { id: "ladder", title: "Trust ladder", lede: "What lets you trust an agent's change, rung by rung." },
  ];

  function mount(root) {
    let chapter = 0;
    let openStep = null;
    let openRung = "static";
    let jsonOpen = false;
    let lastPrint = "";
    let liveRender = null;

    const rail = h("ol", { class: "vb-rail" });
    const page = h("article", { class: "vb-page" });
    const back = h("button", { type: "button", class: "btn btn--ghost", onclick: () => go(chapter - 1) }, "← Back");
    const next = h("button", { type: "button", class: "btn btn--inner", onclick: () => go(chapter + 1) }, "Next →");
    const errorBar = h("p", { class: "vb-error", hidden: true });

    // ------------------------------------------------------------ chapter 1
    function stepRow(step, number) {
      const isOpen = openStep === step.id;
      const toggle = h(
        "button",
        { type: "button", class: "vb-step__head", "aria-expanded": String(isOpen), onclick: () => { openStep = isOpen ? null : step.id; render(); } },
        h("span", { class: `vb-step__num vb-step__num--${step.loop}` }, String(number)),
        h("span", { class: "vb-step__title" }, step.title),
        h("span", { class: "vb-step__short" }, step.short),
        h("span", { class: "vb-step__chev", "aria-hidden": "true" }, isOpen ? "−" : "+"),
      );
      return h(
        "li",
        { class: `vb-step vb-step--${step.loop}` + (isOpen ? " is-open" : "") },
        toggle,
        isOpen
          ? h(
              "div",
              { class: "vb-step__body" },
              h("p", null, h("strong", null, "What it does. "), step.what),
              h("p", null, h("strong", null, "Why @poteto wants it. "), step.why),
              h("p", { class: "vb-step__files" }, h("strong", null, "In the repo: "), step.files.map((f, i) => [i ? ", " : "", h("code", null, f.path)])),
            )
          : null,
      );
    }

    function chapterLoops() {
      const outer = SB.LOOP_STEPS.filter((s) => s.loop === "outer");
      const inner = SB.LOOP_STEPS.filter((s) => s.loop === "inner");
      return [
        h("p", { class: "vb-lede" }, "The ", h("em", { class: "outer-text" }, "outer loop"), " is everything that happens while you're away from the editor: live, noisy, sometimes wrong. The ", h("em", { class: "inner-text" }, "inner loop"), " is the fast edit-and-test cycle that trusts only what's on disk. This repo puts a buffer between the two."),
        h("p", { class: "vb-hint" }, "Tap a step to open it."),
        h("div", { class: "vb-loopbox vb-loopbox--outer" }, h("h3", null, "Outer loop"), h("ol", { class: "vb-steps" }, outer.map((s, i) => stepRow(s, i + 1)))),
        h("div", { class: "vb-handoff", "aria-hidden": "true" }, h("span", null, "↓ clean batch crosses over ↓")),
        h("div", { class: "vb-loopbox vb-loopbox--inner" }, h("h3", null, "Inner loop"), h("ol", { class: "vb-steps" }, inner.map((s, i) => stepRow(s, i + 1)))),
        h("p", { class: "vb-loopback" }, "↺ A red make verify sends the agent round the inner loop again. New signals keep arriving in the outer loop."),
      ];
    }

    // ------------------------------------------------------------ chapter 2
    function chapterPlayground() {
      const live = h("div", { class: "vb-funnel" });
      liveRender = (state) => {
        const groups = state.batch.groups;
        const counts = SB.kindCounts(state.signals);
        live.replaceChildren(
          h(
            "div",
            { class: "vb-bignums" },
            h("div", { class: "vb-bignum vb-bignum--outer" }, h("span", null, String(state.signals.length)), h("small", null, "noisy signals")),
            h("div", { class: "vb-bignum__arrow", "aria-hidden": "true" }, "→"),
            h("div", { class: "vb-bignum vb-bignum--inner" }, h("span", null, String(groups.length)), h("small", null, "inner-loop tasks")),
          ),
          h("p", { class: "vb-kinds" }, Object.entries(counts).map(([k, n]) => h("span", { class: `kind kind--${k}` }, SB.KINDS[k].label + " · " + n))),
          h(
            "div",
            { class: "vb-before-after" },
            h(
              "div",
              null,
              h("h4", null, "Before: the buffer"),
              state.signals.length
                ? h("ul", { class: "vb-notes" }, state.signals.map((s) => h("li", { class: `vb-note kind-edge--${s.kind}` }, h("span", null, s.message), h("code", { class: "tag" }, s.root_cause_tag))))
                : h("p", { class: "vb-empty" }, "Nothing buffered yet. Press “Seed the examples”."),
            ),
            h(
              "div",
              null,
              h("h4", null, "After: root-cause batches"),
              groups.length
                ? h(
                    "ul",
                    { class: "vb-batches" },
                    groups.map((g) =>
                      h(
                        "li",
                        { class: "vb-batch" },
                        h("div", { class: "vb-batch__head" }, h("code", { class: "tag" }, g.root_cause_tag), h("span", { class: "vb-batch__count" }, g.count + " → 1")),
                        h("p", null, g.summary),
                      ),
                    ),
                  )
                : h("p", { class: "vb-empty" }, "No batches until something is buffered."),
            ),
          ),
          h(
            "details",
            { class: "vb-json", open: jsonOpen, ontoggle: (e) => (jsonOpen = e.currentTarget.open) },
            h("summary", null, "Show the exact JSON the inner-loop agent receives"),
            h("pre", null, JSON.stringify(state.batch, null, 2)),
          ),
        );
      };
      return [
        h("p", { class: "vb-lede" }, "Three steps. Watch the left column get noisy and the right column stay calm."),
        h(
          "ol",
          { class: "vb-actions" },
          h("li", null, h("span", { class: "vb-actions__label" }, "1 · Feed the outer loop"), h("div", { class: "vb-row" }, h("button", { type: "button", class: "btn btn--outer", onclick: () => SB.actions.seed() }, "Seed the examples"), h("button", { type: "button", class: "btn btn--ghost", onclick: () => SB.actions.clear() }, "Clear"))),
          h(
            "li",
            null,
            h("span", { class: "vb-actions__label" }, "2 · Add your own signal"),
            h(
              "form",
              { class: "vb-form", onsubmit: SB.onSignalSubmit },
              h("select", { name: "kind", "aria-label": "Kind" }, SB.kindOptions()),
              h("input", { name: "message", "aria-label": "Message", maxlength: "200", placeholder: "What happened?", required: true }),
              h("input", { name: "root_cause_tag", "aria-label": "root_cause_tag", maxlength: "60", placeholder: "root_cause_tag", required: true }),
              h("button", { type: "submit", class: "btn btn--outer" }, "Buffer it"),
            ),
          ),
          h("li", null, h("span", { class: "vb-actions__label" }, "3 · Watch them collapse"), h("span", { class: "vb-muted" }, "The batches below come from the real grouper.py and update live.")),
        ),
        live,
      ];
    }

    // ------------------------------------------------------------ chapter 3
    function chapterLadder() {
      const ladder = h("ol", { class: "vb-ladder" });
      const results = h("div", { class: "vb-results" });
      const runBtn = h("button", { type: "button", class: "btn btn--inner btn--big", onclick: () => SB.actions.verify() }, "Run inner-loop checks");
      liveRender = (state) => {
        ladder.replaceChildren(
          ...SB.RUNGS.map((rung, i) => {
            const isOpen = openRung === rung.id;
            const rules = SB.rulesForRung(rung.id);
            const checks = SB.checksForRung(rung.id);
            const status = checks.length ? (checks.every((c) => c.status !== "fail" && c.status !== "error") ? "pass" : "fail") : null;
            return h(
              "li",
              { class: "vb-rung" + (isOpen ? " is-open" : "") },
              h(
                "button",
                { type: "button", class: "vb-rung__bar", "aria-expanded": String(isOpen), onclick: () => { openRung = isOpen ? null : rung.id; liveRender(SB.state); } },
                h("span", { class: "vb-rung__n" }, String(i + 1)),
                h("span", { class: "vb-rung__title" }, rung.title),
                h("span", { class: "vb-rung__short" }, rung.short),
                status ? h("span", { class: `pill status--${status}` }, status) : h("span", { class: "vb-rung__count" }, rules.length ? rules.length + " rule" + (rules.length === 1 ? "" : "s") : ""),
              ),
              isOpen
                ? h(
                    "div",
                    { class: "vb-rung__body" },
                    h("p", null, rung.what),
                    h("p", { class: "vb-step__files" }, h("strong", null, "File: "), h("code", null, rung.file)),
                    rules.length
                      ? h("ul", { class: "vb-rules" }, rules.map((r) => h("li", null, h("code", { class: "tag" }, r.id), " ", r.description, " ", h("span", { class: "vb-muted" }, r.check ? "→ " + r.check : "(prose: " + (r.prose_reason || "") + ")"))))
                      : h("p", { class: "vb-muted" }, rung.empty),
                  )
                : null,
            );
          }),
        );
        runBtn.disabled = state.verifying;
        runBtn.textContent = state.verifying ? "Running ruff, mypy, pytest…" : state.verify ? "Run the checks again" : "Run inner-loop checks";
        if (!state.verify) {
          results.replaceChildren(h("p", { class: "vb-muted" }, "This runs the real ruff, mypy --strict and pytest on this repo, the same commands make verify runs."));
          return;
        }
        results.replaceChildren(
          h("p", { class: `vb-verdict status--${state.verify.ok ? "pass" : "fail"}` }, state.verify.ok ? "Green. This change could go up as a verified PR." : "Red. The inner loop goes round again before anyone reviews it."),
          ...state.verify.checks.map((c) =>
            h(
              "details",
              { class: `vb-check status--${c.status}` },
              h("summary", null, h("span", { class: "status-dot" }), " ", c.label, h("span", { class: "vb-muted" }, " " + c.status + (c.seconds ? " · " + c.seconds + "s" : ""))),
              h("pre", null, c.output || "(no output)"),
            ),
          ),
        );
      };
      return [
        h("p", { class: "vb-lede" }, "Rung 1 is the cheapest to trust: the code can't even express the mistake. Rung 5 is a person's attention, the scarcest thing. Push every rule as high up the ladder as it'll go."),
        ladder,
        h("div", { class: "vb-runbox" }, runBtn, results),
      ];
    }

    // ------------------------------------------------------------ frame
    function render() {
      liveRender = null;
      rail.replaceChildren(
        ...CHAPTERS.map((c, i) =>
          h(
            "li",
            { class: "vb-rail__item" + (i === chapter ? " is-current" : "") + (i < chapter ? " is-done" : "") },
            h("button", { type: "button", onclick: () => go(i), "aria-current": i === chapter ? "step" : null }, h("span", { class: "vb-rail__n" }, String(i + 1)), h("span", null, c.title)),
          ),
        ),
      );
      const c = CHAPTERS[chapter];
      const body = chapter === 0 ? chapterLoops() : chapter === 1 ? chapterPlayground() : chapterLadder();
      page.replaceChildren(h("p", { class: "eyebrow" }, `Chapter ${chapter + 1} of ${CHAPTERS.length}`), h("h2", { class: "vb-title" }, c.title), h("p", { class: "vb-sub" }, c.lede), ...body);
      back.disabled = chapter === 0;
      next.hidden = chapter === CHAPTERS.length - 1;
      next.textContent = chapter < CHAPTERS.length - 1 ? "Next: " + CHAPTERS[chapter + 1].title + " →" : "";
      if (liveRender) liveRender(SB.state);
    }

    function go(index) {
      chapter = Math.max(0, Math.min(CHAPTERS.length - 1, index));
      render();
      window.scrollTo({ top: 0 });
    }

    root.append(
      h(
        "div",
        { class: "vb" },
        h("header", { class: "vb-head" }, h("p", { class: "vb-kicker" }, "Signal Buffer · a guided tour"), h("h1", null, "How an agent earns your trust"), rail),
        errorBar,
        page,
        h("footer", { class: "vb-nav" }, back, next),
      ),
    );
    render();

    SB.subscribe((state) => {
      errorBar.hidden = !state.error;
      errorBar.textContent = state.error || "";
      const print = SB.fingerprint();
      if (liveRender && print !== lastPrint) liveRender(state);
      lastPrint = print;
    });
  }

  SB.variants.B = { name: "Guided Story", mount };
})();
