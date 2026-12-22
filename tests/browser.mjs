/** Compares snapshots with Chrome's own screenshots of the same page. */
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";
import { languages, MARKS, page as fixture, STYLES, TITLES } from "./fixture.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const app = path.join(root, ".reference/app-static"), output = path.join(root, "tests/output");
fs.rmSync(output, { recursive: true, force: true }); fs.mkdirSync(output, { recursive: true });
const chunks = fs.readdirSync(path.join(app, "chunks"));
const allCss = chunks.map(name => fs.readFileSync(path.join(app, "chunks", name), "utf8")).join("\n");
const rootClass = [...allCss.matchAll(/\.([\w-]+)\{--font-(?:jetbrains|sans3):/g)].map(match => match[1]).join(" ");
const css = chunks.sort().reverse().map(name => `/chunks/${name}`);
const types = { ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".ttf": "font/ttf" };
const server = http.createServer((request, response) => {
  const url = new URL(request.url, "http://localhost").pathname;
  if (url === "/dark" || url === "/light") { response.setHeader("content-type", "text/html"); response.end(fixture({ css, rootClass, theme: url.slice(1) })); return; }
  if (STYLES[url]) { response.setHeader("content-type", "text/css"); response.end(STYLES[url]); return; }
  if (url === "/languages") { response.setHeader("content-type", "text/html"); response.end(languages({ css, rootClass })); return; }
  if (url === "/blank") { response.setHeader("content-type", "text/html"); response.end("<!doctype html>"); return; }
  if (url === "/picture.svg") { response.setHeader("content-type", "image/svg+xml"); response.end('<svg xmlns="http://www.w3.org/2000/svg" width="120" height="40"><rect width="120" height="40" rx="8" fill="#0ea5e9"/></svg>'); return; }
  const file = path.join(url.startsWith("/dist/") ? root : app, url);
  if (!fs.existsSync(file)) { response.statusCode = 404; response.end(); return; }
  response.setHeader("content-type", types[path.extname(file)] ?? "application/octet-stream"); response.end(fs.readFileSync(file));
});
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const origin = `http://localhost:${server.address().port}`;

const results = [];
const check = (name, passed, detail = "") => { results.push(passed); console.log(`${passed ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`); };

async function open(browser, scale, setup, theme = "dark") {
  const page = await browser.newPage();
  page.on("pageerror", error => console.log("page error:", error.message));
  page.on("console", message => { if (message.type() === "error" || message.type() === "warn") console.log("console:", message.text()); });
  await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: scale });
  await page.evaluateOnNewDocument(() => { window.written = new Set(); const write = CanvasRenderingContext2D.prototype.fillText; CanvasRenderingContext2D.prototype.fillText = function (text, ...rest) { written.add(`${text} [${this.font}]`); return write.call(this, text, ...rest); }; });
  if (setup) await page.evaluateOnNewDocument(setup);
  await page.goto(`${origin}/${theme}`); await page.waitForFunction("window.ready === true"); await page.bringToFront();
  return page;
}
const messageText = page => page.waitForSelector(".lh-snapshot-message", { timeout: 20_000 }).then(element => element.evaluate(node => node.firstChild.textContent));

/** Marker centers in CSS pixels, plus the share of clearly different pixels. */
const analyze = (page, truth, snapshot, scale, marks, demo, bars) => page.evaluate(async (truth, snapshot, scale, marks, demo, bars) => {
  const read = async source => { const image = new Image(); image.src = source; await image.decode(); const canvas = document.createElement("canvas");
    canvas.width = image.naturalWidth; canvas.height = image.naturalHeight; const context = canvas.getContext("2d"); context.drawImage(image, 0, 0); return context.getImageData(0, 0, canvas.width, canvas.height); };
  const a = await read(truth), whole = await read(snapshot);
  // The window sits in a card (12 px at the sides, 34 above, 44 below), and the card in its shadow (34, 26 and 41).
  const cut = document.createElement("canvas"); cut.width = whole.width; cut.height = whole.height; cut.getContext("2d").putImageData(whole, 0, 0);
  const b = cut.getContext("2d").getImageData(46 * scale, 60 * scale, whole.width - 92 * scale, whole.height - 145 * scale);
  const centers = data => Object.fromEntries(Object.entries(marks).map(([name, [r, g, blue]]) => { let x = 0, y = 0, count = 0;
    for (let i = 0; i < data.data.length; i += 4) if (Math.abs(data.data[i] - r) + Math.abs(data.data[i + 1] - g) + Math.abs(data.data[i + 2] - blue) < 6) { x += (i / 4) % data.width; y += Math.floor(i / 4 / data.width); count++; }
    return [name, count > 20 ? [x / count / scale, y / count / scale, count] : null]; }));
  const onFrame = i => { const x = (i / 4) % a.width / scale, y = Math.floor(i / 4 / a.width) / scale, w = a.width / scale, h = a.height / scale;
    return x < 1 || y < 1 || x >= w - 1 || y >= h - 1 || ((x < 16 || x >= w - 16) && (y < 16 || y >= h - 16)); };
  const diff = new ImageData(a.width, a.height); let different = 0, titled = 0; const LIMIT = 24, corner = (Math.round((demo.y + 20) * scale) * a.width + Math.round((demo.x + 20) * scale)) * 4;
  const inside = (i, box) => { const x = (i / 4) % a.width / scale, y = Math.floor(i / 4 / a.width) / scale; return x >= box.x - 1 && x <= box.x + box.width + 1 && y >= box.y - 1 && y <= box.y + box.height + 1; };
  if (a.width === b.width && a.height === b.height) for (let i = 0; i < a.data.length; i += 4) {
    const delta = Math.max(Math.abs(a.data[i] - b.data[i]), Math.abs(a.data[i + 1] - b.data[i + 1]), Math.abs(a.data[i + 2] - b.data[i + 2]));
    if (inside(i, demo)) { if (Math.abs(b.data[i] - b.data[corner]) > 60) titled++; } else if (delta > LIMIT && !onFrame(i) && !bars.some(bar => inside(i, bar))) different++;
    diff.data[i] = delta > LIMIT ? 255 : a.data[i] / 4; diff.data[i + 1] = a.data[i + 1] / 4; diff.data[i + 2] = a.data[i + 2] / 4; diff.data[i + 3] = 255;
  }
  const at = (x, y) => [...whole.data.slice((y * whole.width + x) * 4, (y * whole.width + x) * 4 + 4)], right = whole.width - 1, bottom = whole.height - 1, cardLeft = 34 * scale, cardTop = 26 * scale, cardRight = whole.width - 34 * scale - 1, cardBottom = whole.height - 41 * scale - 1;
  const inset = row => { let n = 0; while (at(cardLeft + n, cardTop + row)[3] < 128) n++; return n / scale; };
  const frame = { corners: [at(0, 0), at(right, 0), at(0, bottom), at(right, bottom)].map(pixel => pixel[3]), insets: [2, 4, 8, 12].map(y => inset(Math.round(y * scale))),
    shadow: [at(cardLeft - 8 * scale, whole.height >> 1), at(whole.width >> 1, cardTop - 4 * scale), at(whole.width >> 1, cardBottom + 8 * scale), at(0, whole.height >> 1), at(whole.width >> 1, bottom)].map(pixel => pixel[3]),
    edges: [at(cardLeft, whole.height >> 1), at(cardRight, whole.height >> 1), at(whole.width >> 1, cardTop), at(whole.width >> 1, cardBottom), at(46 * scale, whole.height >> 1), at(whole.width >> 1, 60 * scale)].map(pixel => pixel.join()) };
  const canvas = document.createElement("canvas"); canvas.width = a.width; canvas.height = a.height; canvas.getContext("2d").putImageData(diff, 0, 0);
  let tooltip = 0; for (let i = 0; i < b.data.length; i += 4) if (b.data[i] < 6 && b.data[i + 1] > 250 && b.data[i + 2] < 6) tooltip++;
  return { size: [whole.width, whole.height], truthSize: [a.width, a.height], truth: centers(a), snapshot: centers(b), different: different / (a.width * a.height), diff: canvas.toDataURL(), tooltip, titled, frame };
}, truth, snapshot, scale, marks, demo, bars);

const executablePath = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const browsers = [];
const launch = async options => { const browser = await puppeteer.launch({ executablePath, headless: true, ...options }); browsers.push(browser);
  await browser.defaultBrowserContext().overridePermissions(origin, ["clipboard-read", "clipboard-write", "clipboard-sanitized-write"]); return browser; };

try {
  const plain = await launch({}), classic = await launch({ ignoreDefaultArgs: ["--hide-scrollbars"], args: ["--disable-features=OverlayScrollbar"] });
  for (const [label, browser, scale] of [["2x", plain, 2], ["1x", plain, 1], ["3x screen", plain, 3], ["light theme", plain, 2], ["visible scrollbars", classic, 2]]) {
    console.log(`\n== ${label}`);
    const page = await open(browser, scale, undefined, label === "light theme" ? "light" : "dark"), ratio = Math.min(scale, 2);
    const demo = await page.$eval("iframe", frame => { const { x, y, width, height } = frame.getBoundingClientRect(); return { x, y, width, height }; });
    // Scrollbar handles are the one thing a snapshot leaves out; skip only the strips that hold them.
    const bars = await page.evaluate(() => ["sidebar", "transcript", "panel", "margins", "code", "draft"].flatMap(id => { const e = document.getElementById(id), r = e.getBoundingClientRect(), w = e.offsetWidth - e.clientWidth, h = e.offsetHeight - e.clientHeight;
      return [...(w > 4 ? [{ x: r.right - w, y: r.y, width: w, height: r.height }] : []), ...(h > 4 ? [{ x: r.x, y: r.bottom - h, width: r.width, height: h }] : [])]; }));
    const areas = await page.evaluate(() => Object.fromEntries(["sidebar", "transcript", "panel", "margins", "code", "draft"].map(id => { const e = document.getElementById(id); return [id, [Math.round(e.scrollLeft), Math.round(e.scrollTop), e.offsetWidth - e.clientWidth]]; })));
    console.log("scroll x, y, scrollbar:", JSON.stringify(areas), "rows:", await page.$$eval("[data-transcript-row]", rows => rows.length));
    await page.hover('[aria-label="Snapshot"]');
    await page.evaluate(() => { document.getElementById("tooltip").style.visibility = "hidden"; });
    const truth = `data:image/png;base64,${await page.screenshot({ encoding: "base64", ...(scale > 2 ? { clip: { x: 0, y: 0, width: 1440, height: 900, scale: 2 / scale } } : {}) })}`;
    await page.evaluate(() => { document.getElementById("tooltip").style.visibility = ""; });
    await new Promise(resolve => setTimeout(resolve, 300));

    const client = await page.createCDPSession(), frames = [];
    client.on("Page.screencastFrame", ({ data, sessionId, metadata }) => { frames.push({ data, time: metadata.timestamp * 1000 }); void client.send("Page.screencastFrameAck", { sessionId }); });
    await client.send("Page.startScreencast", { format: "png", everyNthFrame: 1 });
    await new Promise(resolve => setTimeout(resolve, 300));
    await page.evaluate(() => {
      window.watch = { dimmed: 0, frames: 0, mutations: [], shown: 0 };
      document.querySelector('[aria-label="Snapshot"]').addEventListener("click", () => { watch.clicked = performance.now(); watch.clickedAt = Date.now(); }, { capture: true });
      const sample = () => { if (watch.shown) return; watch.frames++; if (getComputedStyle(host.button).opacity !== "1") watch.dimmed++; requestAnimationFrame(sample); }; requestAnimationFrame(sample);
      new MutationObserver(records => { for (const record of records) { if ([...record.addedNodes].some(node => node.className === "lh-snapshot-message")) { watch.shown = performance.now(); watch.shownAt = Date.now(); } else if (!watch.shown) watch.mutations.push(`${record.type} ${record.attributeName ?? record.target.nodeName}`); } })
        .observe(document, { subtree: true, childList: true, attributes: true, characterData: true });
    });
    await page.click('[aria-label="Snapshot"]');
    const text = await messageText(page);
    await new Promise(resolve => setTimeout(resolve, 200));
    await client.send("Page.stopScreencast");
    await page.screenshot({ path: path.join(output, `${label.replace(/\W+/g, "-")}-message.png`), clip: { x: 1040, y: 780, width: 400, height: 120 } });
    const watch = await page.evaluate("watch");
    const during = frames.filter(frame => frame.time > watch.clickedAt && frame.time < watch.shownAt), before = frames.filter(frame => frame.time <= watch.clickedAt).at(-1);
    check("message says Copied", text === "Copied", text);
    check("under 2 seconds", watch.shown - watch.clicked < 2000, `${Math.round(watch.shown - watch.clicked)} ms, first click`);
    check("nothing visibly changes before the message", !watch.dimmed && during.every(frame => frame.data === before?.data), `${watch.frames} frames sampled, ${watch.dimmed} dimmed, ${during.length} repainted; DOM: ${[...new Set(watch.mutations)].join(", ") || "none"}`);
    const copied = await page.evaluate(async () => { const [item] = await navigator.clipboard.read(); const blob = await item.getType("image/png");
      return { types: item.types, url: await new Promise(resolve => { const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.readAsDataURL(blob); }) }; });
    const lab = await browser.newPage(); await lab.goto(`${origin}/blank`);
    const result = await analyze(lab, truth, copied.url, ratio, MARKS, demo, bars); await lab.close();
    const save = (name, url) => fs.writeFileSync(path.join(output, `${label.replace(/\W+/g, "-")}-${name}.png`), Buffer.from(url.split(",")[1], "base64"));
    save("chrome", truth); save("snapshot", copied.url); save("diff", result.diff);
    check("clipboard has a PNG of the exact size", copied.types.includes("image/png") && result.size.join() === [1532 * ratio, 1045 * ratio].join(), result.size.join(" x "));
    let worst = 0; const missing = [];
    for (const name of Object.keys(MARKS)) { const a = result.truth[name], b = result.snapshot[name]; if (!a || !b) { missing.push(`${name}${a ? "" : " (not in Chrome's either)"}`); continue; }
      const offset = Math.hypot(a[0] - b[0], a[1] - b[1]); worst = Math.max(worst, offset); if (offset > 0.5) console.log(`   ${name}: moved ${(b[0] - a[0]).toFixed(2)}, ${(b[1] - a[1]).toFixed(2)}`); }
    check("markers in every scrolled area within 2 px", worst <= 2 && !missing.length, `worst ${worst.toFixed(2)} px${missing.length ? `; missing ${missing.join(", ")}` : ""}`);
    const border = await page.evaluate(() => { const c = document.createElement("canvas").getContext("2d"); c.fillStyle = getComputedStyle(document.documentElement).getPropertyValue("--border").trim(); c.fillRect(0, 0, 1, 1); return [...c.getImageData(0, 0, 1, 1).data].join(); });
    // The README window's corner in CSS pixels at the same four heights, measured from a 2x image. Allow half a pixel plus one output pixel.
    const readme = [8.5, 5.5, 2.5, 1], offBy = Math.max(...result.frame.insets.map((value, index) => Math.abs(value - readme[index])));
    check("corners are transparent and shaped like the README's", result.frame.corners.every(alpha => alpha < 8) && offBy <= 0.5 + 1 / ratio, `at most ${offBy.toFixed(1)} px apart`);
    // The same five points in the README's picture: left, above, below, and the outer edges.
    const soft = [31, 19, 59, 0, 0], shadowOff = Math.max(...result.frame.shadow.map((value, index) => Math.abs(value - soft[index])));
    check("soft shadow like the README's", shadowOff <= 8, `strength ${result.frame.shadow.join(", ")} next to ${soft.join(", ")}, out of 255`);
    check("thin outline in the theme's border color", result.frame.edges.every(edge => edge === border), border);
    const written = await page.evaluate(() => [...window.written]);
    check("caption and logo text", written.length === 2 && /^\u2068Integrals\u2069 · created with LearnHarness, [A-Z][a-z]{2} \d\d, \d{4} \d\d:\d\d UTC[+-]\d/.test(written[0]) && /^LearnHarness \[.*lh-cmu/.test(written[1]), written.join(" | "));
    check("tooltip is left out", result.tooltip === 0);
    check(bars.length ? "everything but the demo and scrollbars matches Chrome" : "everything outside the demo matches Chrome", result.different < 0.001, `${(result.different * 100).toFixed(3)}% of pixels clearly differ`);
    check("demo is a plain box with a title", result.titled > 100 && result.titled < 20_000, `${result.titled} title pixels`);
    if (label === "2x") {
      await page.evaluate(() => { watch.clicked = 0; document.querySelector(".lh-snapshot-message").remove(); });
      const again = await page.evaluate(() => new Promise(resolve => { const start = performance.now(); new MutationObserver((_, observer) => { if (document.querySelector(".lh-snapshot-message")) { observer.disconnect(); resolve(performance.now() - start); } }).observe(document.body, { childList: true }); host.button.click(); }));
      console.log(`      second click: ${Math.round(again)} ms`);
    }
    await page.close();
  }

  console.log("\n== other languages");
  const world = await open(plain, 2), strips = [];
  for (const [name, title] of [...Object.entries(TITLES), ["Very long", Object.values(TITLES).join(" ")]]) {
    const result = await world.evaluate(async title => {
      written.clear(); document.querySelector(".lh-snapshot-message")?.remove();
      host.actions.get("take").run({ surface: "session", view: { title } });
      while (!document.querySelector(".lh-snapshot-message")) await new Promise(resolve => setTimeout(resolve, 20));
      const [item] = await navigator.clipboard.read(), image = await createImageBitmap(await item.getType("image/png")), canvas = document.createElement("canvas");
      canvas.width = image.width - 136; canvas.height = 68; const context = canvas.getContext("2d"); context.drawImage(image, -68, -52);
      const line = [...written].find(text => text.includes("reated with LearnHarness, ")), font = line.slice(line.lastIndexOf(" [") + 2, -1), text = line.slice(0, line.lastIndexOf(" ["));
      context.font = font; const drawn = context.measureText(text).width;
      // The page lays the same text out itself; a wrong or missing font would give another width.
      const span = document.createElement("span"); span.style.cssText = `position:fixed;left:0;top:0;white-space:pre;font:${font}`; span.textContent = text; document.body.append(span); const expected = span.getBoundingClientRect().width; span.remove();
      return { message: document.querySelector(".lh-snapshot-message").firstChild.textContent, text, drawn, expected, room: image.width - 136 - 56, fonts: document.fonts.check(font, title), strip: canvas.toDataURL() };
    }, title);
    strips.push(result.strip);
    check(name, result.message === "Copied" && result.fonts && result.drawn <= result.room && Math.abs(result.drawn - result.expected) < 2 && /, [A-Z][a-z]{2} \d\d, \d{4} \d\d:\d\d UTC[+-]\d/.test(result.text) && (name === "Very long" ? result.text.includes("…") : result.text.includes(title)), `${Math.round(result.drawn)} px wide, page says ${Math.round(result.expected)}`);
  }
  await world.setContent(`<body style="margin:0;background:#000">${strips.map(strip => `<img src="${strip}" style="display:block;width:1440px;margin-bottom:4px">`).join("")}`);
  await world.screenshot({ path: path.join(output, "titles.png"), clip: { x: 0, y: 0, width: 1000, height: strips.length * 38 } });
  await world.goto(`${origin}/languages`); await world.waitForFunction("window.ready === true"); await world.bringToFront();
  const spoken = `data:image/png;base64,${await world.screenshot({ encoding: "base64" })}`;
  const copy = await world.evaluate(async () => {
    const { activate } = await import("/dist/main.js"); let action;
    activate({ signal: new AbortController().signal, cleanup() {}, call: async () => ({}), onNotification: () => () => {}, onResync: () => () => {}, registerSettings: () => ({ update() {} }), placeAction() {}, registerAction(value) { action = value; }, ui: { mountButton() {} } });
    action.run({ surface: "app" }); while (!document.querySelector(".lh-snapshot-message")) await new Promise(resolve => setTimeout(resolve, 20));
    const [item] = await navigator.clipboard.read(), blob = await item.getType("image/png"); return new Promise(resolve => { const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.readAsDataURL(blob); });
  });
  await world.goto(`${origin}/blank`);
  const nowhere = { x: -9, y: -9, width: 0, height: 0 }, page2 = await analyze(world, spoken, copy, 2, {}, nowhere, []);
  for (const [name, url] of [["chrome", spoken], ["snapshot", copy], ["diff", page2.diff]]) fs.writeFileSync(path.join(output, `languages-${name}.png`), Buffer.from(url.split(",")[1], "base64"));
  check("a page of all these languages matches Chrome", page2.different < 0.001, `${(page2.different * 100).toFixed(3)}% of pixels clearly differ`);
  await world.close();

  console.log("\n== settings");
  const chooser = await open(plain, 2);
  check("the page lists six settings with today's look as the default", await chooser.evaluate(() => host.rows.map(row => `${row.key}=${row.value}`).join()) === "title=true,date=time,clock=24,logo=true,shadow=true,sound=true");
  // Window 1440 x 900. Extra width and height that each choice should leave around it.
  const shadow = [68, 67];
  for (const [name, change, extra, says] of [
    ["everything on", {}, [24 + 68, 78 + 67], /^\u2068Integrals\u2069 · created with LearnHarness, .* \d\d:\d\d UTC/],
    ["12-hour clock", { clock: "12" }, [24 + 68, 78 + 67], / \d{1,2}:\d\d [AP]M UTC/],
    ["date only", { date: "date" }, [24 + 68, 78 + 67], /, \d{4}$/],
    ["no date", { date: "off" }, [24 + 68, 78 + 67], /^\u2068Integrals\u2069 · created with LearnHarness$/],
    ["no title", { title: false }, [24 + 68, 78 + 67], /^Created with LearnHarness, /],
    ["no title or date", { title: false, date: "off" }, [24 + 68, 12 + 44 + 67], null],
    ["no logo", { logo: false }, [24 + 68, 34 + 12 + 67], /^\u2068Integrals/],
    ["no shadow", { shadow: false }, [24, 78], /^\u2068Integrals/],
    ["only the window", { title: false, date: "off", logo: false }, shadow, null],
    ["only the window, no shadow", { title: false, date: "off", logo: false, shadow: false }, [0, 0], null],
  ]) {
    const result = await chooser.evaluate(async change => {
      const wanted = { title: true, date: "time", clock: "24", logo: true, shadow: true, sound: true, ...change };
      for (const key in wanted) { const row = host.rows.find(row => row.key === key); if (row.value !== wanted[key]) await row.onChange(wanted[key]); }
      written.clear(); document.querySelector(".lh-snapshot-message")?.remove(); host.button.click();
      while (!document.querySelector(".lh-snapshot-message")) await new Promise(resolve => setTimeout(resolve, 20));
      const [item] = await navigator.clipboard.read(), blob = await item.getType("image/png"), image = await createImageBitmap(blob), canvas = document.createElement("canvas");
      canvas.width = image.width; canvas.height = image.height; const context = canvas.getContext("2d"); context.drawImage(image, 0, 0);
      const texts = [...written].map(text => text.slice(0, text.lastIndexOf(" [")));
      return { size: [image.width / 2 - 1440, image.height / 2 - 900], line: texts.find(text => /reated with/.test(text)) ?? null, logo: texts.includes("LearnHarness"), corner: context.getImageData(0, 0, 1, 1).data[3], clockOff: host.rows.find(row => row.key === "clock").disabled, url: canvas.toDataURL() };
    }, change);
    fs.writeFileSync(path.join(output, `settings-${name.replace(/\W+/g, "-")}.png`), Buffer.from(result.url.split(",")[1], "base64"));
    check(name, result.size.join() === extra.join() && (says ? says.test(result.line ?? "") : result.line === null) && result.logo === (change.logo ?? true) && result.corner < 8 && result.clockOff === (change.date !== undefined && change.date !== "time"),
      `adds ${result.size.join(" x ")} px${result.line ? `, says "${result.line.replace(/[\u2068\u2069]/g, "")}"` : ""}`);
  }
  await chooser.close();
  const quiet = await open(plain, 2, () => { window.sounds = 0; window.AudioContext = class { constructor() { sounds++; throw new Error("test"); } }; });
  await quiet.evaluate(() => host.rows.find(row => row.key === "sound").onChange(false)); await quiet.click('[aria-label="Snapshot"]');
  check("sound off is silent", await messageText(quiet) === "Copied" && await quiet.evaluate(() => sounds) === 0);
  await quiet.close();

  console.log("\n== shortcut, messages and cleanup");
  let page = await open(plain, 2);
  await page.keyboard.down("Meta"); await page.keyboard.down("Shift"); await page.keyboard.press("s"); await page.keyboard.up("Shift"); await page.keyboard.up("Meta");
  check("shortcut takes a snapshot", await messageText(page) === "Copied");
  const untitled = await page.evaluate(() => [...window.written][0]);
  check("no session, no title", untitled.startsWith("Created with LearnHarness, "), untitled.split(" [")[0]);
  check("registration matches the brief", await page.evaluate(() => { const a = host.actions.get("take"), p = host.placements; return a.shortcut.scope === "app" && a.shortcut.defaultBinding === "mod+shift+s" && p.length === 1 && p[0].iconOnly && p[0].location === "top-bar" && p[0].sessions.join() === "teaching,practice"; }));
  await page.mouse.move(5, 5);
  const downloaded = await page.evaluate(() => new Promise(resolve => { const original = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = async function () { HTMLAnchorElement.prototype.click = original; const blob = await (await fetch(this.href)).blob(); resolve([this.download, blob.type, blob.size]); }; document.querySelector(".lh-snapshot-message button").click(); }));
  check("Download saves the PNG", /^learnharness-\d{4}-\d\d-\d\d-\d{4}\.png$/.test(downloaded[0]) && downloaded[1] === "image/png" && downloaded[2] > 10_000, downloaded.join(", "));
  const started = Date.now(); await page.waitForFunction(() => !document.querySelector(".lh-snapshot-message"), { timeout: 8000 });
  check("message goes away by itself", true, `${((Date.now() - started) / 1000).toFixed(1)} s after the download`);
  await page.close();

  page = await open(plain, 2, () => {
    window.sounds = [];
    window.AudioContext = class extends OfflineAudioContext { constructor() { super(1, 22050, 44100); sounds.push(this); } close() { this.closed = true; return Promise.resolve(); } };
  });
  await page.click('[aria-label="Snapshot"]'); await messageText(page);
  await page.evaluate(() => { document.querySelector(".lh-snapshot-message").remove(); host.button.click(); }); await messageText(page);
  const sound = await page.evaluate(async () => { const [context, second] = sounds, data = (await context.startRendering()).getChannelData(0), again = (await second.startRendering()).getChannelData(0); await new Promise(resolve => setTimeout(resolve, 200));
    let peak = 0, last = 0; data.forEach((value, index) => { peak = Math.max(peak, Math.abs(value)); if (Math.abs(value) > 0.002) last = index; }); return { count: sounds.length, peak, ms: last / 44.1, closed: context.closed === true && second.closed === true, same: data.every((value, index) => value === again[index]) }; });
  check("one short, quiet tick, then audio is released", sound.count === 2 && sound.same && sound.peak > 0.02 && sound.peak < 0.4 && sound.ms < 200 && sound.closed, `two clicks identical: ${sound.same}, peak ${sound.peak.toFixed(2)} of 1, ${Math.round(sound.ms)} ms`);
  await page.close();
  page = await open(plain, 2, () => { window.AudioContext = class { constructor() { throw new Error("No audio device"); } }; });
  await page.click('[aria-label="Snapshot"]');
  check("snapshot still works without sound", await messageText(page) === "Copied");
  await page.close();

  page = await open(plain, 2, () => { navigator.clipboard.write = () => Promise.reject(new DOMException("Denied", "NotAllowedError")); });
  await page.click('[aria-label="Snapshot"]');
  check("rejected copy keeps Download", await messageText(page) === "Couldn't copy" && await page.$(".lh-snapshot-message button") !== null);
  await page.close();
  page = await open(plain, 2, () => { HTMLCanvasElement.prototype.toBlob = callback => callback(null); });
  await page.click('[aria-label="Snapshot"]');
  check("failed capture says so", await messageText(page) === "Couldn't take the snapshot" && await page.$(".lh-snapshot-message button") === null);
  await page.close();
  page = await open(plain, 2, () => {
    window.pending = new Set(); const set = window.setTimeout, clear = window.clearTimeout;
    window.setTimeout = (task, ms, ...rest) => { const id = set(() => { pending.delete(id); task(...rest); }, ms); pending.add(id); return id; }; window.clearTimeout = id => { pending.delete(id); clear(id); };
  });
  await page.click('[aria-label="Snapshot"]'); await messageText(page);
  const leftovers = await page.evaluate(() => { host.disable(); return [document.querySelectorAll("[data-lh-snapshot]").length, pending.size]; });
  check("disabling removes the message and timers", leftovers.join() === "0,0", `messages, timers: ${leftovers}`);
  await page.close();
  page = await open(plain, 2);
  await page.evaluate(() => { host.button.click(); host.disable(); }); await new Promise(resolve => setTimeout(resolve, 1500));
  check("disabling mid-capture shows nothing", await page.$(".lh-snapshot-message") === null && await page.evaluate(() => host.errors.length === 0));
} finally { for (const browser of browsers) await browser.close(); server.close(); }
console.log(`\n${results.filter(Boolean).length} of ${results.length} checks passed`);
process.exit(results.every(Boolean) ? 0 : 1);
