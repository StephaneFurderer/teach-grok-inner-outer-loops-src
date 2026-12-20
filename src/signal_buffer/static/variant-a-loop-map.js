/*
 * PROTOTYPE Variant A: "Loop Map".
 * Structure: a big spatial canvas (two orbiting loops drawn in SVG, plus a rising trust-ladder
 * staircase) with a sticky inspector on the right. The diagram IS the navigation: clicking a
 * station or a stair opens its explanation AND its live tool (form, buffer, batches, checks)
 * inside the inspector.
 */
(function () {
  "use strict";
  const SB = window.SB;
  const { h, svg, asButton } = SB;

  const OUTER = { cx: 320, cy: 250, r: 175 };
  const INNER = { cx: 820, cy: 250, r: 135 };
  // Angles in degrees, SVG coordinates (0 = right, clockwise positive).
  const ANGLES = {
    signals: 150,
    ingest: 210,
    buffer: 270,
    grouper: 330,
    batch: 30,
    agent: 180,
    verify: 300,
    pr: 60,
  };
  const NODE_R = 30;

  function polar(ring, deg) {
    const rad = (deg * Math.PI) / 180;
    return { x: ring.cx + ring.r * Math.cos(rad), y: ring.cy + ring.r * Math.sin(rad) };
  }

  function arc(ring, fromDeg, toDeg, cls) {
    const pad = ((NODE_R + 8) / ring.r) * (180 / Math.PI);
    let end = toDeg;
    while (end <= fromDeg) end += 360;
    const a = polar(ring, fromDeg + pad);
    const b = polar(ring, end - pad);
    const large = end - fromDeg - 2 * pad > 180 ? 1 : 0;
    return svg("path", {
      d: `M ${a.x.toFixed(1)} ${a.y.toFixed(1)} A ${ring.r} ${ring.r} 0 ${large} 1 ${b.x.toFixed(1)} ${b.y.toFixed(1)}`,
      class: cls,
      "marker-end": "url(#va-arrow)",
    });
  }

  function mount(root) {
    let selection = { type: "welcome" };
    let liveRender = null;
    let lastPrint = "";
    let jsonOpen = false;
    const stationEls = {};
    const badgeEls = {};
    const stairEls = {};

    // ------------------------------------------------------------ map
    const map = svg(
      "svg",
      { viewBox: "0 0 1060 500", class: "va-map", role: "group", "aria-label": "Two-loop map" },
      svg(
        "defs",
        null,
        svg(
          "marker",
          { id: "va-arrow", viewBox: "0 0 10 10", refX: "8", refY: "5", markerWidth: "7", markerHeight: "7", orient: "auto-start-reverse" },
          svg("path", { d: "M0,0 L10,5 L0,10 z", class: "va-arrowhead" }),
        ),
      ),
      svg("circle", { cx: OUTER.cx, cy: OUTER.cy, r: OUTER.r, class: "va-ring va-ring--outer" }),
      svg("circle", { cx: INNER.cx, cy: INNER.cy, r: INNER.r, class: "va-ring va-ring--inner" }),
      svg("text", { x: OUTER.cx, y: OUTER.cy - 8, class: "va-ring-title va-ring-title--outer" }, "OUTER LOOP"),
      svg("text", { x: OUTER.cx, y: OUTER.cy + 16, class: "va-ring-sub" }, "live · noisy · buffered"),
      svg("text", { x: INNER.cx, y: INNER.cy - 8, class: "va-ring-title va-ring-title--inner" }, "INNER LOOP"),
      svg("text", { x: INNER.cx, y: INNER.cy + 16, class: "va-ring-sub" }, "fast · trusts the repo"),
    );
    const outerOrder = ["signals", "ingest", "buffer", "grouper", "batch"];
    outerOrder.forEach((id, i) => {
      const next = outerOrder[(i + 1) % outerOrder.length];
      const cls = next === "signals" ? "va-flow va-flow--outer va-flow--return" : "va-flow va-flow--outer";
      map.append(arc(OUTER, ANGLES[id], ANGLES[next], cls));
    });
    const innerOrder = ["agent", "verify", "pr"];
    innerOrder.forEach((id, i) => {
      const next = innerOrder[(i + 1) % innerOrder.length];
      const cls = next === "agent" ? "va-flow va-flow--inner va-flow--return" : "va-flow va-flow--inner";
      map.append(arc(INNER, ANGLES[id], ANGLES[next], cls));
    });
    const from = polar(OUTER, ANGLES.batch);
    const to = polar(INNER, ANGLES.agent);
    map.append(
      svg("path", {
        d: `M ${from.x + NODE_R + 6} ${from.y} C ${from.x + 120} ${from.y}, ${to.x - 120} ${to.y}, ${to.x - NODE_R - 8} ${to.y}`,
        class: "va-handoff",
        "marker-end": "url(#va-arrow)",
      }),
      svg("text", { x: (from.x + to.x) / 2 - 10, y: to.y - 46, class: "va-handoff-label" }, "batch handoff →"),
    );

    for (const step of SB.LOOP_STEPS) {
      const ring = step.loop === "outer" ? OUTER : INNER;
      const deg = ANGLES[step.id];
      const p = polar(ring, deg);
      const outward = Math.cos((deg * Math.PI) / 180);
      const vertical = Math.sin((deg * Math.PI) / 180);
      let lx = p.x + outward * (NODE_R + 14);
      let ly = p.y + vertical * (NODE_R + 18);
      let anchor = outward > 0.3 ? "start" : outward < -0.3 ? "end" : "middle";
      if (step.id === "batch") {
        lx = p.x - 18;
        ly = p.y + NODE_R + 22;
        anchor = "start";
      }
      if (step.id === "agent") {
        lx = p.x + 10;
        ly = p.y + NODE_R + 22;
        anchor = "end";
      }
      const badge = svg("text", { x: lx, y: ly + 17, "text-anchor": anchor, class: "va-badge" });
      badgeEls[step.id] = badge;
      const index = SB.LOOP_STEPS.filter((s) => s.loop === step.loop).indexOf(step) + 1;
      const g = svg(
        "g",
        { class: `va-station va-station--${step.loop}` },
        svg("circle", { cx: p.x, cy: p.y, r: NODE_R, class: "va-node" }),
        svg("text", { x: p.x, y: p.y + 6, class: "va-node-num" }, String(index)),
        svg("text", { x: lx, y: ly, "text-anchor": anchor, class: "va-label" }, step.title),
        badge,
      );
      asButton(g, step.title + ": explain this step", () => select({ type: "step", id: step.id }));
      stationEls[step.id] = g;
      map.append(g);
    }

    // ------------------------------------------------------------ staircase
    const stairs = h("div", { class: "va-stairs", role: "list" });
    SB.RUNGS.forEach((rung, i) => {
      const count = h("span", { class: "va-stair__count" });
      const el = h(
        "div",
        { class: `va-stair va-stair--${i + 1}`, role: "listitem" },
        h("span", { class: "va-stair__num" }, String(i + 1)),
        h("span", { class: "va-stair__title" }, rung.title),
        count,
      );
      asButton(el, rung.title + ": open this rung", () => select({ type: "rung", id: rung.id }));
      stairEls[rung.id] = { el, count };
      stairs.append(el);
    });

    // ------------------------------------------------------------ inspector
    const inspector = h("aside", { class: "va-inspector", "aria-label": "Inspector" });

    function section(title, ...children) {
      return h("section", { class: "va-sec" }, h("h3", { class: "va-sec__title" }, title), ...children);
    }

    function fileList(files) {
      return h(
        "ul",
        { class: "va-files" },
        files.map((f) => h("li", null, h("code", null, f.path), f.note ? h("span", null, " — " + f.note) : null)),
      );
    }

    function signalForm() {
      return h(
        "form",
        { class: "va-form", onsubmit: SB.onSignalSubmit },
        h("label", null, "Kind", h("select", { name: "kind" }, SB.kindOptions())),
        h("label", null, "Message", h("input", { name: "message", maxlength: "200", placeholder: "e.g. CLI crashes on empty buffer", required: true })),
        h("label", null, "root_cause_tag", h("input", { name: "root_cause_tag", maxlength: "60", placeholder: "e.g. cli-edge-cases", required: true })),
        h("button", { type: "submit", class: "btn btn--outer" }, "Inject signal"),
      );
    }

    function signalList(state) {
      if (!state.signals.length) return h("p", { class: "va-empty" }, "The buffer is empty. Seed the examples to fill it.");
      return h(
        "ol",
        { class: "va-signals" },
        state.signals
          .slice()
          .reverse()
          .map((s) =>
            h(
              "li",
              { class: "va-signal" },
              h("span", { class: `kind kind--${s.kind}` }, SB.KINDS[s.kind] ? SB.KINDS[s.kind].short : s.kind),
              h("span", { class: "va-signal__msg" }, s.message),
              h("code", { class: "tag" }, s.root_cause_tag),
            ),
          ),
      );
    }

    function batchView(state) {
      const groups = state.batch.groups;
      return h(
        "div",
        null,
        h(
          "p",
          { class: "va-collapse" },
          h("strong", null, String(state.signals.length)),
          " noisy signals → ",
          h("strong", null, String(groups.length)),
          " root-cause batch" + (groups.length === 1 ? "" : "es"),
        ),
        groups.length
          ? h(
              "ul",
              { class: "va-groups" },
              groups.map((g) =>
                h(
                  "li",
                  { class: "va-group" },
                  h("div", { class: "va-group__head" }, h("code", { class: "tag" }, g.root_cause_tag), h("span", { class: "va-group__count" }, "× " + g.count)),
                  h("p", { class: "va-group__summary" }, g.summary),
                ),
              ),
            )
          : null,
        h("details", { class: "va-json", open: jsonOpen, ontoggle: (e) => (jsonOpen = e.currentTarget.open) }, h("summary", null, "Inspect exact batch JSON"), h("pre", null, JSON.stringify(state.batch, null, 2))),
      );
    }

    function checkList(state, rungId) {
      const btn = h(
        "button",
        { type: "button", class: "btn btn--inner", onclick: () => SB.actions.verify(), disabled: state.verifying },
        state.verifying ? "Running checks…" : "Run inner-loop checks",
      );
      if (!state.verify) return h("div", null, btn, h("p", { class: "va-empty" }, "Runs real ruff, mypy --strict and pytest against this repo."));
      return h(
        "div",
        null,
        btn,
        h(
          "ul",
          { class: "va-checks" },
          state.verify.checks
            .filter((c) => !rungId || SB.CHECK_RUNG[c.id] === rungId)
            .map((c) =>
            h(
              "li",
              { class: `va-check status--${c.status}` },
              h("div", { class: "va-check__head" }, h("span", { class: "status-dot" }), h("strong", null, c.label), h("span", { class: "va-check__meta" }, c.status + (c.seconds ? " · " + c.seconds + "s" : ""))),
              c.output ? h("pre", { class: "va-check__out" }, c.output) : null,
            ),
          ),
        ),
      );
    }

    function rulesList(rung) {
      const rules = SB.rulesForRung(rung.id);
      if (!rules.length) return h("p", { class: "va-empty" }, rung.empty);
      return h(
        "ul",
        { class: "va-rules" },
        rules.map((r) =>
          h(
            "li",
            null,
            h("code", { class: "tag" }, r.id),
            h("p", null, r.description),
            h("p", { class: "va-rule__how" }, r.check ? "check: " : "prose: ", h("code", null, r.check ? String(r.check) : String(r.prose_reason || ""))),
          ),
        ),
      );
    }

    function renderInspector() {
      const live = h("div", { class: "va-live" });
      let body;
      liveRender = null;
      if (selection.type === "step") {
        const step = SB.stepById(selection.id);
        const loopSteps = SB.LOOP_STEPS.filter((s) => s.loop === step.loop);
        body = [
          h("p", { class: `eyebrow eyebrow--${step.loop}` }, `${step.loop} loop · step ${loopSteps.indexOf(step) + 1} of ${loopSteps.length}`),
          h("h2", { class: "va-inspector__title" }, step.title),
          section("What it does", h("p", null, step.what)),
          section("Why it exists in @poteto's workflow", h("p", null, step.why)),
          section("Where it lives in this repo", fileList(step.files)),
        ];
        if (step.id === "signals" || step.id === "ingest") {
          body.push(section("Try it", h("div", { class: "va-row" }, h("button", { type: "button", class: "btn", onclick: () => SB.actions.seed() }, "Seed examples")), signalForm()));
          liveRender = (state) => live.replaceChildren(h("h3", { class: "va-sec__title" }, "Live buffer"), signalList(state));
        } else if (step.id === "buffer") {
          liveRender = (state) => live.replaceChildren(h("h3", { class: "va-sec__title" }, "Live buffer · " + state.signals.length + " lines"), signalList(state));
        } else if (step.id === "grouper" || step.id === "batch" || step.id === "agent") {
          liveRender = (state) => live.replaceChildren(h("h3", { class: "va-sec__title" }, step.id === "agent" ? "What the agent receives" : "Live batches"), batchView(state));
        } else {
          liveRender = (state) => live.replaceChildren(h("h3", { class: "va-sec__title" }, "Live checks"), checkList(state));
        }
      } else if (selection.type === "rung") {
        const rung = SB.RUNGS.find((r) => r.id === selection.id);
        const index = SB.RUNGS.indexOf(rung) + 1;
        body = [
          h("p", { class: "eyebrow eyebrow--inner" }, `trust ladder · rung ${index} of 5`),
          h("h2", { class: "va-inspector__title" }, rung.title),
          h("p", { class: "va-lede" }, rung.short),
          section("In this repo", h("p", null, rung.what), fileList([{ path: rung.file }])),
        ];
        const hasChecks = rung.id === "static" || rung.id === "runtime" || rung.id === "human";
        liveRender = (state) =>
          live.replaceChildren(
            h("h3", { class: "va-sec__title" }, "Rules from rules.yaml"),
            rulesList(rung),
            hasChecks ? h("h3", { class: "va-sec__title" }, "Live checks") : null,
            hasChecks ? checkList(state, rung.id === "human" ? null : rung.id) : null,
          );
      } else {
        body = [
          h("p", { class: "eyebrow" }, "start here"),
          h("h2", { class: "va-inspector__title" }, "Two loops, two clocks"),
          h("p", { class: "va-lede" }, "The outer loop (amber) collects live, noisy signals and buffers them. Only a clean, grouped batch crosses over to the inner loop (indigo), where a coding agent works until make verify proves it."),
          h("ol", { class: "va-howto" }, h("li", null, "Click any station on the map to see what it does."), h("li", null, "Seed the examples and watch the counts on the map change."), h("li", null, "Click a stair to see the real rules guarding the repo.")),
          h("div", { class: "va-row" }, h("button", { type: "button", class: "btn btn--outer", onclick: () => SB.actions.seed() }, "Seed examples"), h("button", { type: "button", class: "btn btn--inner", onclick: () => select({ type: "step", id: "verify" }) }, "See make verify")),
        ];
        liveRender = (state) => live.replaceChildren(h("h3", { class: "va-sec__title" }, "Right now"), batchView(state));
      }
      inspector.replaceChildren(...body, live);
      if (liveRender) liveRender(SB.state);
    }

    function select(next) {
      selection = next;
      for (const [id, el] of Object.entries(stationEls)) el.classList.toggle("is-selected", next.type === "step" && next.id === id);
      for (const [id, s] of Object.entries(stairEls)) s.el.classList.toggle("is-selected", next.type === "rung" && next.id === id);
      renderInspector();
    }

    // ------------------------------------------------------------ page
    const errorBar = h("p", { class: "va-error", hidden: true });
    const seedBtn = h("button", { type: "button", class: "btn btn--outer", onclick: () => SB.actions.seed() }, "Seed examples");
    const clearBtn = h("button", { type: "button", class: "btn btn--ghost", onclick: () => SB.actions.clear() }, "Clear");
    const verifyBtn = h("button", { type: "button", class: "btn btn--inner", onclick: () => SB.actions.verify() }, "Run inner-loop checks");

    root.append(
      h(
        "div",
        { class: "va" },
        h(
          "header",
          { class: "va-head" },
          h("div", null, h("h1", null, "Signal Buffer"), h("p", null, "Lauren Tan's inner vs outer loop, running live in this repo.")),
          h("div", { class: "va-toolbar" }, seedBtn, clearBtn, verifyBtn),
        ),
        errorBar,
        h(
          "div",
          { class: "va-body" },
          h(
            "div",
            { class: "va-canvas" },
            h("div", { class: "va-card" }, map),
            h("div", { class: "va-card" }, h("div", { class: "va-card__head" }, h("h2", null, "Trust ladder"), h("p", null, "Higher stairs are cheaper to trust. Click one.")), stairs),
          ),
          inspector,
        ),
      ),
    );

    select({ type: "welcome" });

    SB.subscribe((state) => {
      for (const step of SB.LOOP_STEPS) badgeEls[step.id].textContent = SB.liveBadge(step.id);
      for (const rung of SB.RUNGS) {
        const n = SB.rulesForRung(rung.id).length;
        stairEls[rung.id].count.textContent = n ? n + " rule" + (n === 1 ? "" : "s") : "by design";
      }
      seedBtn.disabled = clearBtn.disabled = state.busy;
      verifyBtn.disabled = state.verifying;
      verifyBtn.textContent = state.verifying ? "Running checks…" : "Run inner-loop checks";
      errorBar.hidden = !state.error;
      errorBar.textContent = state.error || "";
      const print = SB.fingerprint();
      if (liveRender && print !== lastPrint) liveRender(state);
      lastPrint = print;
    });
  }

  SB.variants.A = { name: "Loop Map", mount };
})();
