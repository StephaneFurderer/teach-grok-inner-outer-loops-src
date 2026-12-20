/*
 * PROTOTYPE Variant D: "Loop Workbench" = A's loop map + C's live workbench, on one screen.
 * Structure: the two-loop map (A) sits on top next to a narration panel; C's three live lanes
 * (Noise → Grouped → Proof) run underneath. When signals arrive (seed, inject, CLI or any
 * POST /signals) little tokens travel the outer loop, collapse at the grouper, cross the
 * handoff as batch tasks and wait at the coding agent; running the checks carries them through
 * make verify to a PR (green) or back to the agent (red). The narration panel explains each
 * step as it happens and the lane that implements it lights up. Self-contained on purpose, so
 * it survives deleting the other variants.
 */
(function () {
  "use strict";
  const SB = window.SB;
  const { h, svg, asButton } = SB;

  // ---------------------------------------------------------------- geometry (as in A)
  const OUTER = { cx: 320, cy: 235, r: 170 };
  const INNER = { cx: 820, cy: 235, r: 130 };
  const ANGLES = { signals: 150, ingest: 210, buffer: 270, grouper: 330, batch: 30, agent: 180, verify: 300, pr: 60 };
  const NODE_R = 28;
  const OUTER_ORDER = ["signals", "ingest", "buffer", "grouper", "batch"];
  const INNER_ORDER = ["agent", "verify", "pr"];
  const LANE_OF = { signals: "noise", ingest: "noise", buffer: "noise", grouper: "grouped", batch: "grouped", agent: "proof", verify: "proof", pr: "proof" };
  const MAX_TOKENS = 24;
  const REDUCED = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function polar(ring, deg) {
    const rad = (deg * Math.PI) / 180;
    return { x: ring.cx + ring.r * Math.cos(rad), y: ring.cy + ring.r * Math.sin(rad) };
  }
  function ringOf(id) {
    return SB.stepById(id).loop === "outer" ? OUTER : INNER;
  }
  function nodePoint(id) {
    return polar(ringOf(id), ANGLES[id]);
  }
  function arcPath(ring, fromDeg, toDeg) {
    const pad = ((NODE_R + 8) / ring.r) * (180 / Math.PI);
    let end = toDeg;
    while (end <= fromDeg) end += 360;
    const a = polar(ring, fromDeg + pad);
    const b = polar(ring, end - pad);
    const large = end - fromDeg - 2 * pad > 180 ? 1 : 0;
    return `M ${a.x.toFixed(1)} ${a.y.toFixed(1)} A ${ring.r} ${ring.r} 0 ${large} 1 ${b.x.toFixed(1)} ${b.y.toFixed(1)}`;
  }
  const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
  const plural = (n, word) => n + " " + word + (n === 1 ? "" : "s");

  function kindSummary(signals) {
    const counts = SB.kindCounts(signals);
    return Object.entries(counts)
      .filter(([, n]) => n)
      .map(([kind, n]) => n + " " + (SB.KINDS[kind] ? SB.KINDS[kind].short : kind))
      .join(", ");
  }

  function mount(root) {
    let lastPrint = "";
    let selectedGroup = null;
    let seen = null; // Set of signal ids already shown; null until the first load
    let newIds = new Set();
    let wasVerifying = false;
    let queue = Promise.resolve();
    let playing = 0;
    let parked = []; // batch tokens waiting at the coding agent
    const stationEls = {};
    const badgeEls = {};
    const paths = {};
    const lanes = {};

    // ------------------------------------------------------------ map
    const tokenLayer = svg("g", { class: "vd-tokens", "aria-hidden": "true" });
    const map = svg(
      "svg",
      { viewBox: "0 0 1060 470", class: "vd-map", role: "group", "aria-label": "Two-loop map, animated as signals move" },
      svg(
        "defs",
        null,
        svg(
          "marker",
          { id: "vd-arrow", viewBox: "0 0 10 10", refX: "8", refY: "5", markerWidth: "7", markerHeight: "7", orient: "auto-start-reverse" },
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
    function addArc(order, ring, loop) {
      order.forEach((id, i) => {
        const next = order[(i + 1) % order.length];
        const isReturn = i === order.length - 1;
        const p = svg("path", {
          d: arcPath(ring, ANGLES[id], ANGLES[next]),
          class: `va-flow va-flow--${loop}` + (isReturn ? " va-flow--return" : ""),
          "marker-end": "url(#vd-arrow)",
        });
        paths[id + ">" + next] = p;
        map.append(p);
      });
    }
    addArc(OUTER_ORDER, OUTER, "outer");
    addArc(INNER_ORDER, INNER, "inner");
    const from = nodePoint("batch");
    const to = nodePoint("agent");
    paths["batch>agent"] = svg("path", {
      d: `M ${from.x + NODE_R + 6} ${from.y} C ${from.x + 120} ${from.y}, ${to.x - 120} ${to.y}, ${to.x - NODE_R - 8} ${to.y}`,
      class: "va-handoff",
      "marker-end": "url(#vd-arrow)",
    });
    map.append(paths["batch>agent"], svg("text", { x: (from.x + to.x) / 2 - 10, y: to.y - 46, class: "va-handoff-label" }, "batch handoff →"));

    for (const step of SB.LOOP_STEPS) {
      const p = nodePoint(step.id);
      const deg = ANGLES[step.id];
      const outward = Math.cos((deg * Math.PI) / 180);
      const vertical = Math.sin((deg * Math.PI) / 180);
      let lx = p.x + outward * (NODE_R + 14);
      let ly = p.y + vertical * (NODE_R + 18);
      let anchor = outward > 0.3 ? "start" : outward < -0.3 ? "end" : "middle";
      if (step.id === "batch") [lx, ly, anchor] = [p.x - 18, p.y + NODE_R + 22, "start"];
      if (step.id === "agent") [lx, ly, anchor] = [p.x + 10, p.y + NODE_R + 22, "end"];
      const badge = svg("text", { x: lx, y: ly + 17, "text-anchor": anchor, class: "va-badge" });
      badgeEls[step.id] = badge;
      const index = SB.LOOP_STEPS.filter((s) => s.loop === step.loop).indexOf(step) + 1;
      const g = svg(
        "g",
        { class: `va-station va-station--${step.loop} vd-station` },
        svg("circle", { cx: p.x, cy: p.y, r: NODE_R + 9, class: "vd-halo" }),
        svg("circle", { cx: p.x, cy: p.y, r: NODE_R, class: "va-node" }),
        svg("text", { x: p.x, y: p.y + 6, class: "va-node-num" }, String(index)),
        svg("text", { x: lx, y: ly, "text-anchor": anchor, class: "va-label" }, step.title),
        badge,
      );
      asButton(g, step.title + ": explain this step", () => {
        narrate(step.id, liveLine(step.id));
        setActive(step.id, { pinned: true });
      });
      g.addEventListener("mouseenter", () => highlightLane(LANE_OF[step.id], true));
      g.addEventListener("mouseleave", () => highlightLane(null, true));
      stationEls[step.id] = g;
      map.append(g);
    }
    map.append(tokenLayer);

    // ------------------------------------------------------------ narration panel
    const narr = {
      eyebrow: h("p", { class: "eyebrow" }),
      title: h("h2", { class: "vd-narr__title" }),
      now: h("p", { class: "vd-narr__now" }),
      what: h("p"),
      why: h("p"),
      files: h("ul", { class: "va-files" }),
      next: h("p", { class: "vd-narr__next" }),
    };
    const progress = h(
      "ol",
      { class: "vd-progress", "aria-label": "Steps" },
      SB.LOOP_STEPS.map((step) =>
        h("li", null, h("button", { type: "button", class: `vd-progress__dot vd-progress__dot--${step.loop}`, "data-step": step.id, title: step.title, "aria-label": step.title, onclick: () => { narrate(step.id, liveLine(step.id)); setActive(step.id, { pinned: true }); } })),
      ),
    );
    const replayBtn = h("button", { type: "button", class: "btn btn--ghost vd-replay", onclick: () => replay() }, "▶ Replay flow");
    const narration = h(
      "aside",
      { class: "vd-narr", "aria-live": "polite", "aria-label": "What is happening" },
      h("div", { class: "vd-narr__top" }, progress, replayBtn),
      narr.eyebrow,
      narr.title,
      narr.now,
      h("div", { class: "vd-narr__detail" }, h("h3", { class: "va-sec__title" }, "What it does"), narr.what, h("h3", { class: "va-sec__title" }, "Why it exists"), narr.why, h("h3", { class: "va-sec__title" }, "Where it lives"), narr.files),
      narr.next,
    );

    function narrateIntro() {
      setActive(null);
      narr.eyebrow.className = "eyebrow";
      narr.eyebrow.textContent = "start here";
      narr.title.textContent = "Two loops, two clocks";
      narr.now.textContent = "The outer loop (amber) collects live, noisy signals and buffers them. Only a clean, grouped batch crosses to the inner loop (indigo), where a coding agent works until make verify proves it.";
      narr.what.textContent = "Seed the examples or inject a signal in lane 1 and watch each one travel the map. This panel explains every step as it happens, and the lane below that implements it lights up.";
      narr.why.textContent = "Click any station on the map, or any dot above, to read about that step at your own pace.";
      narr.files.replaceChildren();
      narr.next.textContent = "";
    }

    function narrate(stepId, nowText, nextText) {
      const step = SB.stepById(stepId);
      const loopSteps = SB.LOOP_STEPS.filter((s) => s.loop === step.loop);
      narr.eyebrow.className = `eyebrow eyebrow--${step.loop}`;
      narr.eyebrow.textContent = `${step.loop} loop · step ${loopSteps.indexOf(step) + 1} of ${loopSteps.length}`;
      narr.title.textContent = step.title;
      narr.now.textContent = nowText || "";
      narr.what.textContent = step.what;
      narr.why.textContent = step.why;
      narr.files.replaceChildren(...step.files.map((f) => h("li", null, h("code", null, f.path), f.note ? h("span", null, " — " + f.note) : null)));
      narr.next.textContent = nextText || "";
    }

    function liveLine(stepId) {
      const s = SB.state;
      const n = s.signals.length;
      const g = s.batch.group_count;
      switch (stepId) {
        case "signals":
        case "ingest":
          return n ? plural(n, "signal") + " received so far (" + kindSummary(s.signals) + ")." : "Nothing received yet. Seed the examples in lane 1.";
        case "buffer":
          return "data/signals.jsonl holds " + plural(n, "line") + " right now.";
        case "grouper":
          return n + " noisy signals collapse into " + plural(g, "root cause") + ".";
        case "batch":
          return g ? "The batch carries " + plural(g, "task") + ", one per root cause. Its JSON is in lane 2." : "The batch is empty.";
        case "agent":
          return g ? plural(g, "batch task") + " waiting for the agent, one root cause at a time." : "No work handed over yet.";
        case "verify":
          if (s.verifying) return "Running ruff, mypy --strict and pytest right now…";
          if (!s.verify) return "Not run yet. Press Run inner-loop checks.";
          return s.verify.ok ? "Last run: green." : "Last run: red. " + failedLabels() + " failed.";
        case "pr":
          return s.verify && s.verify.ok ? "Proof attached: ready for human review." : "Waiting on a green make verify.";
        default:
          return "";
      }
    }

    function failedLabels() {
      const v = SB.state.verify;
      if (!v) return "";
      return v.checks.filter((c) => c.status === "fail" || c.status === "error").map((c) => c.label).join(", ") || "Something";
    }

    // ------------------------------------------------------------ highlight plumbing
    let pinnedLane = null;
    function highlightLane(laneId, hover) {
      const target = laneId || (hover ? pinnedLane : null);
      for (const [id, el] of Object.entries(lanes)) el.classList.toggle("is-highlight", id === target);
    }
    function setActive(stepId, opts) {
      for (const [id, el] of Object.entries(stationEls)) el.classList.toggle("is-active", id === stepId);
      for (const dot of progress.querySelectorAll("[data-step]")) dot.classList.toggle("is-active", dot.dataset.step === stepId);
      pinnedLane = stepId ? LANE_OF[stepId] : null;
      highlightLane(pinnedLane);
      if (opts && opts.pinned && lanes[pinnedLane] && !inView(lanes[pinnedLane])) lanes[pinnedLane].scrollIntoView({ behavior: REDUCED ? "auto" : "smooth", block: "nearest" });
    }
    function inView(el) {
      const r = el.getBoundingClientRect();
      return r.top < window.innerHeight && r.bottom > 0;
    }

    // ------------------------------------------------------------ token animation
    const alive = () => map.isConnected;
    const sleep = (ms) => new Promise((resolve) => window.setTimeout(resolve, REDUCED ? Math.min(ms, 150) : ms));

    function makeToken(cls, at, r) {
      const t = svg("circle", { r: String(r || 7), cx: at.x, cy: at.y, class: "vd-token " + cls });
      tokenLayer.append(t);
      return t;
    }

    function frames(duration, onFrame) {
      return new Promise((resolve) => {
        const ms = REDUCED ? 1 : duration;
        const start = performance.now();
        function frame(now) {
          if (!alive()) return resolve();
          const done = onFrame(now - start, ms);
          if (done) resolve();
          else window.requestAnimationFrame(frame);
        }
        window.requestAnimationFrame(frame);
      });
    }

    function travel(tokens, key, duration) {
      const path = paths[key];
      const len = path.getTotalLength();
      const stagger = Math.min(110, 700 / Math.max(1, tokens.length));
      return frames(duration + stagger * tokens.length, (elapsed, ms) => {
        let done = true;
        tokens.forEach((t, i) => {
          const p = Math.min(1, Math.max(0, (elapsed - i * stagger) / (ms === 1 ? 1 : duration)));
          if (p < 1 && ms !== 1) done = false;
          const pt = path.getPointAtLength(ease(ms === 1 ? 1 : p) * len);
          t.setAttribute("cx", pt.x.toFixed(1));
          t.setAttribute("cy", pt.y.toFixed(1));
        });
        return done;
      });
    }

    function moveTo(tokens, targets, duration) {
      const starts = tokens.map((t) => ({ x: Number(t.getAttribute("cx")), y: Number(t.getAttribute("cy")) }));
      return frames(duration, (elapsed, ms) => {
        const p = ease(Math.min(1, elapsed / ms));
        tokens.forEach((t, i) => {
          t.setAttribute("cx", (starts[i].x + (targets[i].x - starts[i].x) * p).toFixed(1));
          t.setAttribute("cy", (starts[i].y + (targets[i].y - starts[i].y) * p).toFixed(1));
        });
        return p >= 1;
      });
    }

    function pile(stationId, count, spread) {
      const c = nodePoint(stationId);
      return Array.from({ length: count }, (_, i) => {
        const a = (i / Math.max(1, count)) * Math.PI * 2;
        const d = spread || NODE_R + 7; // orbit just outside the node so its number stays readable
        const a2 = count === 1 ? -Math.PI / 2 : a;
        return { x: c.x + Math.cos(a2) * d, y: c.y + Math.sin(a2) * d };
      });
    }

    function clearTokens() {
      tokenLayer.replaceChildren();
      parked = [];
    }

    function enqueue(fn) {
      queue = queue.then(async () => {
        if (!alive()) return;
        playing += 1;
        replayBtn.disabled = true;
        try {
          await fn();
        } finally {
          playing -= 1;
          replayBtn.disabled = playing > 0;
        }
      });
      return queue;
    }

    /** The outer-loop journey for a set of signals, ending with batch tasks parked at the agent. */
    function playOuter(arrived, label) {
      return enqueue(async () => {
        const total = SB.state.signals.length;
        const groups = SB.state.batch.groups;
        const visible = arrived.slice(-MAX_TOKENS);
        const start = paths["signals>ingest"].getPointAtLength(0);

        narrate("signals", label + " " + plural(arrived.length, "signal") + " (" + kindSummary(arrived) + "). Each dot on the map is one of them; they show up at the top of lane 1.", "Watch: next they get validated at Ingest.");
        setActive("signals");
        const tokens = visible.map((s) => makeToken("vd-token--" + s.kind, start, 6));
        await sleep(500);
        await travel(tokens, "signals>ingest", 900);

        narrate("ingest", "Every signal passes the same door: validated into a Signal (unknown kinds are rejected) and appended to the buffer.", "Next: they wait in the buffer.");
        setActive("ingest");
        await travel(tokens, "ingest>buffer", 900);

        narrate("buffer", "They pile up in data/signals.jsonl, which now holds " + plural(total, "line") + ". Nothing acts on them yet: waiting is the point.", "Next: the grouper looks for shared root causes.");
        setActive("buffer");
        await moveTo(tokens, pile("buffer", tokens.length), 500);
        await sleep(1300);

        narrate("grouper", total + " signals collapse into " + plural(groups.length, "root cause") + " by root_cause_tag. Lane 2 shows the bars: one per cause.", "Next: the groups become one clean batch.");
        setActive("grouper");
        await travel(tokens, "buffer>grouper", 800);
        await moveTo(tokens, tokens.map(() => nodePoint("grouper")), 450);
        tokens.forEach((t) => t.remove());
        for (const t of parked) t.remove();
        parked = [];

        const tasks = groups.slice(0, MAX_TOKENS).map(() => makeToken("vd-token--task", paths["grouper>batch"].getPointAtLength(0), 9));
        narrate("batch", "One versioned JSON payload with " + plural(groups.length, "task") + ". That is the whole handoff: calm and structured, not a firehose.", "Next: the batch crosses to the inner loop.");
        setActive("batch");
        await travel(tasks, "grouper>batch", 800);
        await sleep(700);
        await travel(tasks, "batch>agent", 1200);

        narrate("agent", "The coding agent picks up one task at a time and edits the repo on disk, guided by AGENTS.md and rules.yaml. " + plural(groups.length, "task") + " now waiting.", "Next: press “Run inner-loop checks” to see make verify judge the change.");
        setActive("agent");
        parked = tasks;
        await moveTo(tasks, pile("agent", tasks.length), 400);
      });
    }

    function playVerifyStart() {
      return enqueue(async () => {
        if (!parked.length) parked = [makeToken("vd-token--task", nodePoint("agent"), 9)];
        narrate("verify", "Running ruff check, ruff format --check, mypy --strict and pytest against this repo right now…", "Green goes on to a PR. Red goes back to the agent.");
        setActive("verify");
        stationEls.verify.classList.add("is-running");
        await travel(parked, "agent>verify", 900);
        await moveTo(parked, pile("verify", parked.length), 300);
      });
    }

    function playVerifyResult() {
      return enqueue(async () => {
        stationEls.verify.classList.remove("is-running");
        const v = SB.state.verify;
        if (!v) return;
        if (v.ok) {
          parked.forEach((t) => t.classList.add("is-pass"));
          narrate("pr", "make verify is green, so the change goes up as a pull request with its proof attached. The trust ladder in lane 3 shows which rungs just passed.", "A human now reviews judgement, not typos.");
          setActive("pr");
          await travel(parked, "verify>pr", 1000);
          await moveTo(parked, pile("pr", parked.length), 300);
        } else {
          parked.forEach((t) => t.classList.add("is-fail"));
          narrate("verify", "Red: " + failedLabels() + " failed. The change goes back to the agent; nothing reaches a human until this is green. Lane 3 has the output.", "The inner loop repeats until the checks pass.");
          setActive("verify");
          await sleep(900);
          await moveTo(parked, pile("agent", parked.length), 900);
          parked.forEach((t) => t.classList.remove("is-fail"));
          setActive("agent");
        }
      });
    }

    function replay() {
      if (!SB.state.signals.length) {
        SB.toast("The buffer is empty: seed the examples first", true);
        return;
      }
      clearTokens();
      playOuter(SB.state.signals.slice(), "Replaying all");
    }

    // ------------------------------------------------------------ lanes (as in C)
    const feed = h("tbody");
    const noiseCount = h("span", { class: "vc-count" });
    lanes.noise = h(
      "section",
      { class: "vc-lane vc-lane--outer" },
      h("header", { class: "vc-lane__head" }, h("h2", null, "1 · Noise"), noiseCount),
      h("p", { class: "vc-lane__sub" }, "Live Signals → Ingest → JSONL Buffer. Raw outer-loop signals, newest first. Nothing acts on them yet."),
      h(
        "form",
        { class: "vc-form", onsubmit: SB.onSignalSubmit },
        h("select", { name: "kind", "aria-label": "Kind" }, SB.kindOptions()),
        h("input", { name: "root_cause_tag", "aria-label": "root_cause_tag", maxlength: "60", placeholder: "root_cause_tag", required: true }),
        h("input", { name: "message", "aria-label": "Message", maxlength: "200", placeholder: "message", required: true, class: "vc-form__wide" }),
        h("button", { type: "submit", class: "btn btn--outer vc-form__wide" }, "Inject signal  (POST /signals)"),
      ),
      h("div", { class: "vc-scroll vd-scroll" }, h("table", { class: "vc-table" }, h("thead", null, h("tr", null, h("th", null, "kind"), h("th", null, "message"), h("th", null, "tag"))), feed)),
    );

    const collapse = h("div", { class: "vc-collapse" });
    const bars = h("ul", { class: "vc-bars" });
    const jsonTitle = h("span");
    const jsonPre = h("pre", { class: "vc-json vd-json" });
    lanes.grouped = h(
      "section",
      { class: "vc-lane vc-lane--mid" },
      h("header", { class: "vc-lane__head" }, h("h2", null, "2 · Grouped"), h("span", { class: "vc-count" }, "grouper.py")),
      h("p", { class: "vc-lane__sub" }, "Root-Cause Grouper → Clean Batch. Click a bar to see its slice of the batch."),
      collapse,
      bars,
      h("h3", { class: "vc-h3" }, jsonTitle),
      jsonPre,
    );

    const verifyBtn = h("button", { type: "button", class: "btn btn--inner btn--block", onclick: () => SB.actions.verify() }, "Run inner-loop checks");
    const checks = h("ul", { class: "vc-checks" });
    const ladder = h("tbody");
    lanes.proof = h(
      "section",
      { class: "vc-lane vc-lane--inner" },
      h("header", { class: "vc-lane__head" }, h("h2", null, "3 · Proof"), h("span", { class: "vc-count" }, "make verify")),
      h("p", { class: "vc-lane__sub" }, "Coding Agent → make verify → Verified PR. The inner loop trusts only what it can check."),
      verifyBtn,
      checks,
      h("h3", { class: "vc-h3" }, "Trust ladder (rules.yaml)"),
      h("table", { class: "vc-ladder" }, h("thead", null, h("tr", null, h("th", null, "#"), h("th", null, "rung"), h("th", null, "rules · file"))), ladder),
    );
    for (const [id, lane] of Object.entries(lanes)) {
      lane.addEventListener("mouseenter", () => {
        for (const [sid, el] of Object.entries(stationEls)) el.classList.toggle("is-related", LANE_OF[sid] === id);
      });
      lane.addEventListener("mouseleave", () => {
        for (const el of Object.values(stationEls)) el.classList.remove("is-related");
      });
    }

    // ------------------------------------------------------------ page
    const errorBar = h("p", { class: "vc-error", hidden: true });
    const seedBtn = h("button", { type: "button", class: "btn btn--outer", onclick: () => SB.actions.seed() }, "Seed examples");
    const clearBtn = h("button", { type: "button", class: "btn btn--ghost", onclick: () => SB.actions.clear() }, "Clear");
    const topVerifyBtn = h("button", { type: "button", class: "btn btn--inner", onclick: () => SB.actions.verify() }, "Run inner-loop checks");
    root.append(
      h(
        "div",
        { class: "vd" },
        h(
          "header",
          { class: "va-head vd-head" },
          h("div", null, h("h1", null, "Signal Buffer · loop workbench"), h("p", null, "The live workbench, with the loop map explaining every step as the signals move.")),
          h("div", { class: "va-toolbar" }, seedBtn, clearBtn, topVerifyBtn),
        ),
        errorBar,
        h("div", { class: "vd-top" }, h("div", { class: "va-card vd-mapcard" }, map), narration),
        h("div", { class: "vc-lanes" }, lanes.noise, lanes.grouped, lanes.proof),
      ),
    );
    narrateIntro();

    // ------------------------------------------------------------ live render
    function renderLive(state) {
      noiseCount.textContent = plural(state.signals.length, "signal");
      feed.replaceChildren(
        ...(state.signals.length
          ? state.signals
              .slice()
              .reverse()
              .map((s) => h("tr", { class: newIds.has(s.id) ? "vd-new" : null }, h("td", null, h("span", { class: `kind kind--${s.kind}` }, SB.KINDS[s.kind] ? SB.KINDS[s.kind].short : s.kind)), h("td", null, s.message), h("td", null, h("code", { class: "tag" }, s.root_cause_tag))))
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

      for (const btn of [verifyBtn, topVerifyBtn]) {
        btn.disabled = state.verifying;
        btn.textContent = state.verifying ? "Running ruff · mypy · pytest…" : "Run inner-loop checks";
      }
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
      for (const step of SB.LOOP_STEPS) badgeEls[step.id].textContent = SB.liveBadge(step.id);
      seedBtn.disabled = clearBtn.disabled = state.busy;
      errorBar.hidden = !state.error;
      errorBar.textContent = state.error || "";
    }

    SB.subscribe((state) => {
      // Motion first: work out what changed since the last state we saw.
      if (state.loaded) {
        const ids = state.signals.map((s) => s.id);
        if (seen === null) {
          seen = new Set(ids);
          if (ids.length) {
            // Park the existing batch at the agent so the map reflects the buffer on load.
            parked = state.batch.groups.slice(0, MAX_TOKENS).map(() => makeToken("vd-token--task", nodePoint("agent"), 9));
            moveTo(parked, pile("agent", parked.length), 1);
            narr.next.textContent = plural(ids.length, "signal") + " already in the buffer. Press ▶ Replay flow to watch them travel, or seed more.";
          }
        } else if (!ids.length && seen.size) {
          seen = new Set();
          newIds = new Set();
          queue = queue.then(() => {
            clearTokens();
            narrateIntro();
            narr.next.textContent = "Buffer cleared. Seed the examples to start again.";
          });
        } else {
          const arrived = state.signals.filter((s) => !seen.has(s.id));
          if (arrived.length) {
            for (const s of arrived) seen.add(s.id);
            newIds = new Set(arrived.map((s) => s.id));
            playOuter(arrived, "Arrived:");
            window.setTimeout(() => (newIds = new Set()), 5000);
          }
        }
      }
      if (state.verifying && !wasVerifying) playVerifyStart();
      if (!state.verifying && wasVerifying) playVerifyResult();
      wasVerifying = state.verifying;

      const print = SB.fingerprint();
      if (print === lastPrint) return;
      lastPrint = print;
      renderLive(state);
    });
  }

  SB.variants.D = { name: "Loop Workbench", mount };
})();
