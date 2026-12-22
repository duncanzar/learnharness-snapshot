/** A stand-in for a LearnHarness session page: the real compiled CSS and fonts,
 * the layouts that are hard to copy, and a fake plugin host. */
import fs from "node:fs";

const math = JSON.parse(fs.readFileSync(new URL("./math.json", import.meta.url), "utf8"));

/** Each marker has its own color, so its position can be found in a picture. */
export const MARKS = {
  sidebar: [255, 0, 80], transcript: [0, 200, 255], transcriptLow: [255, 0, 255], dock: [255, 120, 0], panel: [0, 255, 120],
  panelSticky: [120, 0, 255], margins: [200, 255, 0], codeX: [0, 90, 255], floating: [255, 200, 0], anchored: [160, 60, 20],
};
const mark = name => `<i data-mark="${name}" style="display:inline-block;width:10px;height:10px;background:rgb(${MARKS[name]})"></i>`;

const words = "The derivative measures how fast a function changes at one point, and the integral adds those changes back together".split(" ");
const sentence = (seed, length) => Array.from({ length }, (_, index) => words[(seed * 7 + index * 3) % words.length]).join(" ");

function row(index, last) {
  const older = index < last - 1 ? ' data-older-transcript-row=""' : "";
  const body = index % 9 === 4 ? `<div>${math.display[index % 3]}</div>`
    : index % 11 === 6 ? `<pre class="overflow-x-auto rounded-lg border p-4 text-sm"><code>const row${index} = values.map(value =&gt; value * ${index});\n\u001b[32mdone\u001b[0m</code></pre>`
    : `<p>${index}. ${sentence(index, 24 + (index * 13) % 60)} ${index % 3 ? "" : math.inline}</p>`;
  return `<div data-transcript-row=""${older} class="lh-transcript-flow" style="margin-top:${8 + index % 5}px">${body}
    <p style="margin:6px 0"><strong>Note ${index}</strong> <em>${sentence(index + 3, 8)}</em></p></div>`;
}

/** The app writes its theme colors on the root element. */
const LIGHT = "color-scheme:light;--background:#fbfaf7;--foreground:#22201c;--card:#f1efe9;--popover:#ffffff;--popover-foreground:#22201c;--muted-foreground:#77736a;--accent:#e6e2d8;--border:#cfcabd";

export function page({ css, rootClass, theme, rows = 320 }) {
  return `<!doctype html><html lang="en" class="${theme} ${rootClass}"${theme === "light" ? ` style="${LIGHT}"` : ""}><head><meta charset="utf-8"><title>Fixture</title><link rel="icon" href="data:,">
${css.map(href => `<link rel="stylesheet" href="${href}">`).join("")}<link rel="stylesheet" href="/dist/styles.css">
<link rel="stylesheet" href="/importing.css"><link rel="stylesheet" href="/unclosed.css"><link rel="stylesheet" href="/late.css">
<style>
  @keyframes appear { from { opacity: 0 } to { opacity: 1 } }
  .fades-in { animation: appear 120ms ease-out }
  .slow-appear { animation: appear 100s linear -50s both paused }
</style></head>
<body class="min-h-dvh antialiased"><div data-page-frame="" data-session-surface="" class="flex h-dvh min-w-0">
<aside id="sidebar" class="overflow-y-auto border-r" style="width:240px;flex:none;padding:12px">
  ${Array.from({ length: 80 }, (_, i) => `<div style="padding:6px 8px;margin:4px 0;border-radius:6px;${i === 22 ? "background:var(--accent)" : ""}">Session ${i} ${i === 22 ? mark("sidebar") : ""}</div>`).join("")}
</aside>
<main class="flex min-w-0 flex-1 flex-col">
  <header class="flex items-center" style="height:52px;flex:none;gap:8px;padding:0 16px;border-bottom:1px solid var(--border)">
    <h1 style="font-family:var(--font-title);font-size:20px;flex:1">Integrals</h1><span id="top-bar"></span></header>
  <div class="lh-chat-session-layout flex min-h-0 flex-1 flex-col">
  <div id="transcript" class="relative flex min-h-0 flex-1 flex-col overflow-y-auto">
    <div class="lh-transcript-column lh-prose lh-transcript-flow mx-auto flex w-full flex-1 flex-col" style="padding-top:16px;flex:none">
      ${Array.from({ length: rows }, (_, index) => row(index, rows)).join("\n")}
      <div data-transcript-row="" id="target">${mark("transcript")} <span class="slow-appear">Half faded in.</span> ${math.inline}
        <div>${math.display[0]}</div>
        <iframe title="Riemann sums demo" sandbox="allow-scripts" srcdoc="<body style='background:#fff'>demo</body>" class="mt-2 w-full rounded-lg border bg-white" style="height:150px"></iframe>
        <p style="margin:16px 0">After the demo ${mark("transcriptLow")}</p></div>
      ${Array.from({ length: 12 }, (_, index) => row(rows + index, rows + 12)).join("\n")}
    </div>
    <div style="position:absolute;top:0;left:4px" id="anchored">${mark("anchored")}</div>
    <div class="sticky bottom-0" style="margin-top:auto;flex:none;padding:12px 40px;background:var(--background)"><div class="fades-in late" style="border:1px solid var(--border);border-radius:12px;background:var(--card)">
      <textarea id="draft" style="width:100%;height:58px;resize:none;background:transparent">${Array.from({ length: 12 }, (_, i) => `Draft line ${i}`).join("\n")}</textarea>${mark("dock")} Reply</div></div>
  </div></div>
</main>
<aside class="flex flex-col" style="width:320px;flex:none;border-left:1px solid var(--border)">
  <div id="panel" class="min-h-0 flex-1 overflow-y-auto" style="padding:0 16px">
    <div style="position:sticky;top:0;z-index:1;background:var(--card);padding:8px">Notes ${mark("panelSticky")}</div>
    ${Array.from({ length: 60 }, (_, i) => `<section><h3 style="margin:18px 0 9px">Heading ${i}</h3><p style="margin:12px 0">${sentence(i, 14)} ${i === 25 ? mark("panel") : ""}</p></section>`).join("")}
  </div>
  <div id="margins" style="height:120px;overflow:auto;border-top:1px solid var(--border)"><div><div>${Array.from({ length: 50 }, (_, i) => `<div><p style="margin:${10 + i % 7}px 8px">Line ${i} ${i === 20 ? mark("margins") : ""}</p></div>`).join("")}</div></div></div>
  <pre id="code" style="margin:8px;height:60px;overflow:auto;font-size:12px">${"0123456789 ".repeat(20)}${mark("codeX")}${" 0123456789".repeat(20)}\nsecond line</pre>
  <canvas id="canvas" width="600" height="160" style="width:300px;height:80px;margin:8px"></canvas>
  <img id="picture" alt="" src="/picture.svg" style="width:120px;height:40px;margin:8px">
</aside></div>
<div style="position:fixed;left:300px;top:90px;width:230px;padding:12px;border:1px solid var(--border);border-radius:12px;background:var(--popover);box-shadow:0 8px 30px rgb(0 0 0 / .5);z-index:50">Floating window ${mark("floating")}</div>
<div role="tooltip" id="tooltip" style="position:fixed;right:340px;top:56px;padding:4px 8px;background:rgb(1,254,1);color:#000;z-index:60">Snapshot (⌘⇧S)</div>
<script type="module">
  const canvas = document.getElementById("canvas"), paint = canvas.getContext("2d");
  paint.fillStyle = "#7c3aed"; paint.fillRect(0, 0, 600, 160); paint.fillStyle = "#fde047"; paint.beginPath(); paint.arc(300, 80, 60, 0, 7); paint.fill();
  await document.fonts.ready;
  const center = (id, inner) => { const box = document.getElementById(id), item = box.querySelector(inner); box.scrollTop += item.getBoundingClientRect().top - box.getBoundingClientRect().top - box.clientHeight / 3; };
  for (let pass = 0; pass < 12; pass++) { center("transcript", '[data-mark="transcript"]'); await new Promise(requestAnimationFrame); }
  center("sidebar", '[data-mark="sidebar"]'); center("panel", '[data-mark="panel"]'); center("margins", '[data-mark="margins"]');
  await new Promise(resolve => setTimeout(resolve, 200));
  document.getElementById("anchored").style.top = document.getElementById("transcript").scrollTop + 300 + "px";
  document.getElementById("code").scrollLeft = 1450; document.getElementById("draft").scrollTop = 90;

  // The host's admission, busy and rendering order (components/plugin-manager.ts, plugin-chrome.tsx).
  const { activate } = await import("/dist/main.js");
  const life = new AbortController(), cleanups = [], actions = new Map(), busy = new Set();
  const button = document.createElement("button");
  const render = () => { button.disabled = busy.has("take"); if (button.disabled) button.setAttribute("aria-busy", "true"); else button.removeAttribute("aria-busy"); };
  const publish = () => queueMicrotask(render);
  window.host = { settings: { revision: 0 }, rows: [], placements: [], actions, busy, button, errors: [], timers: 0 };
  function run(id, context) {
    const action = actions.get(id); if (!action || busy.has(id)) return;
    busy.add(id);
    void (async () => { try { publish(); await action.run(context); } catch (error) { host.errors.push(String(error)); } finally { busy.delete(id); publish(); } })();
  }
  activate({
    signal: life.signal, manifest: { id: "snapshot" }, cleanup: dispose => cleanups.push(dispose),
    registerAction: action => { actions.set(action.id, action); return () => actions.delete(action.id); },
    placeAction: placement => { host.placements.push(placement); return () => {}; },
    // Stands in for the backend, which has its own tests.
    call: async (name, change) => { if (name === "change-setting") host.settings = { ...host.settings, [change.key]: change.value, revision: host.settings.revision + 1 }; return host.settings; },
    onNotification: () => () => {}, onResync: () => () => {},
    registerSettings: ({ rows }) => { host.rows = rows; return { update: next => { host.rows = next.rows; }, dispose() {} }; },
    ui: { mountButton(container, props, { signal }) {
      const element = document.createElement("button"); element.textContent = props.label; element.onclick = props.onClick;
      element.style.cssText = "border:1px solid var(--border);border-radius:6px;padding:3px 10px"; container.append(element);
      signal.addEventListener("abort", () => element.remove()); return { update() {}, dispose: () => element.remove() };
    } },
  });
  button.setAttribute("aria-label", actions.get("take").name); button.textContent = "◉"; button.className = "disabled:pointer-events-none disabled:opacity-40";
  button.style.cssText = "width:36px;height:36px;border:1px solid var(--border);border-radius:8px"; button.onclick = () => run("take", { placement: "top-bar", surface: "session", view: { title: "Integrals" } });
  document.getElementById("top-bar").append(button);
  window.addEventListener("keydown", event => { if (event.metaKey && event.shiftKey && event.key.toLowerCase() === "s") { event.preventDefault(); run("take", { placement: "keyboard", surface: "app" }); } });
  host.disable = () => { life.abort(); for (const dispose of cleanups) dispose(); };
  window.ready = true;
</script></body></html>`;
}

export const TITLES = { Chinese: "分部积分法与微积分基本定理", Japanese: "部分積分の考え方", Korean: "부분적분 이해하기", Russian: "Интегрирование по частям", Greek: "Ολοκλήρωση κατά παράγοντες",
  Polish: "Całkowanie przez części: ćwiczenia", Vietnamese: "Tích phân từng phần", Arabic: "التكامل بالتجزئة (2)", Hebrew: "אינטגרציה בחלקים 3!", Persian: "انتگرال‌گیری جزء به جزء", Hindi: "खंडशः समाकलन की विधि", Thai: "การหาปริพันธ์ทีละส่วน",
  Emoji: "🧪 Chemistry 👩‍🔬🇫🇮", Mixed: "Limits, المشتقة, 極限 & π²", Markup: "<b>x & y</b> \"quoted\"" };

/** The same scripts as page content, with a right-to-left area scrolled sideways. */
export const languages = ({ css, rootClass }) => `<!doctype html><html lang="en" class="dark ${rootClass}"><head><meta charset="utf-8"><link rel="icon" href="data:,">${css.map(href => `<link rel="stylesheet" href="${href}">`).join("")}</head>
<body class="min-h-dvh antialiased lh-prose" style="padding:24px"><div style="columns:2">${Object.entries(TITLES).filter(([name]) => name !== "Markup").map(([name, text]) => `<p dir="auto" style="margin:0 0 12px"><strong>${text}</strong> ${`${text} `.repeat(6)}</p>`).join("")}</div>
<div id="rtl" dir="rtl" style="width:420px;overflow-x:auto;white-space:nowrap;border:1px solid var(--border);padding:8px"><p>${`${TITLES.Arabic} `.repeat(14)}</p></div>
<input dir="auto" value="${TITLES.Hebrew}" style="margin-top:16px;border:1px solid var(--border);padding:6px"><script>document.getElementById("rtl").scrollLeft = -310; document.fonts.ready.then(() => { window.ready = true; });</script></body></html>`;

/** Stylesheets like the ones plugins add. */
export const STYLES = { "/importing.css": `@import url("imported.css");\n.importing { color: inherit }`, "/imported.css": `@font-face { font-family: never-used; src: url('missing.ttf'); }\n.imported { color: inherit }`,
  "/unclosed.css": ".unclosed { color: red", "/late.css": ".late { padding: 10px }" };
