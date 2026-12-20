/*
 * PROTOTYPE switcher: floating bottom-centre bar that flips between variants on the same
 * route via ?variant=A|B|C (default A). Arrows and ←/→ keys cycle; the URL updates with
 * history.replaceState so a variant is shareable and survives reload.
 * Delete this file (and the losing variants) once a winner is picked.
 */
(function () {
  "use strict";
  const { h, variants } = window.SB;
  const KEYS = Object.keys(variants).sort();
  const root = document.getElementById("app");
  let current = null;

  function initialKey() {
    const raw = (new URLSearchParams(window.location.search).get("variant") || "A").toUpperCase();
    return KEYS.includes(raw) ? raw : KEYS[0];
  }

  const label = h("span", { class: "proto-switcher__label", "aria-live": "polite" });
  const bar = h(
    "nav",
    { class: "proto-switcher", "aria-label": "Prototype variant switcher" },
    h("span", { class: "proto-switcher__tag" }, "Prototype"),
    h("button", { type: "button", class: "proto-switcher__arrow", "aria-label": "Previous variant", onclick: () => step(-1) }, "←"),
    label,
    h("button", { type: "button", class: "proto-switcher__arrow", "aria-label": "Next variant", onclick: () => step(1) }, "→"),
  );

  function show(key) {
    current = key;
    window.SB.clearListeners();
    root.replaceChildren();
    root.className = "variant-" + key.toLowerCase();
    variants[key].mount(root);
    label.textContent = key + " (" + variants[key].name + ")";
    document.title = "Signal Buffer · " + variants[key].name + " (prototype " + key + ")";
    const url = new URL(window.location.href);
    url.searchParams.set("variant", key);
    window.history.replaceState(null, "", url);
  }

  function step(delta) {
    const index = KEYS.indexOf(current);
    show(KEYS[(index + delta + KEYS.length) % KEYS.length]);
  }

  function typingInField(target) {
    if (!(target instanceof Element)) return false;
    return Boolean(target.closest("input, textarea, select, [contenteditable]:not([contenteditable='false'])"));
  }

  document.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (typingInField(event.target) || document.querySelector("dialog[open]")) return;
    event.preventDefault();
    step(event.key === "ArrowLeft" ? -1 : 1);
  });

  document.body.append(bar);
  show(initialKey());
  window.SB.startPolling();
})();
