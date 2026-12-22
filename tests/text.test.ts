import assert from "node:assert/strict";
import test from "node:test";
import { xmlText } from "../src/capture.ts";
import { cssUrls, resolveMedia, withoutImports } from "../src/css.ts";
import { caption, fileName, timestamp } from "../src/labels.ts";

test("file names use local time and two digits", () => {
  assert.equal(fileName(new Date(2026, 0, 5, 9, 7)), "learnharness-2026-01-05-0907.png");
});
test("characters XML rejects are removed, emoji kept", () => {
  assert.equal(xmlText("a\u001b[32mb\ud800c 😀\n"), "a[32mbc 😀\n");
});
test("only real CSS URLs are found", () => {
  const css = `a{src:local("url(no.woff)"),url(a.woff2) format("woff2")}/* url(comment.png) */b{background:url( "b c.png" )}c{x:my-url(d)}`;
  assert.deepEqual(cssUrls(css).map(token => token.url), ["a.woff2", "b c.png"]);
  const [first] = cssUrls(css);
  assert.equal(css.slice(first?.start, first?.end), "url(a.woff2)");
});
test("pointer and color queries take the page's answer; others are untouched", () => {
  const css = "@media (hover:hover) and (min-width:40rem){a:not(:hover){}}@media (prefers-color-scheme: dark){}";
  assert.equal(resolveMedia(css, query => query.includes("hover")),
    "@media (min-width:0px) and (min-width:40rem){a:not(:hover){}}@media (max-width:0px){}");
});
test("timestamps show the date, a 24-hour time and the UTC offset", () => {
  const date = new Date(2026, 6, 2, 8, 13);
  assert.equal(timestamp(date, -240), "Jul 02, 2026 08:13 UTC-4");
  assert.equal(timestamp(date, 330), "Jul 02, 2026 08:13 UTC+5:30");
  assert.equal(timestamp(date, 0), "Jul 02, 2026 08:13 UTC+0");
});
const date = new Date(2026, 11, 21, 20, 26), ending = `reated with LearnHarness, ${timestamp(date)}`;
const title = (line: string) => /^\u2068(.*)\u2069 · c/u.exec(line)?.[1];
test("long titles are cut, the date never is", () => {
  assert.equal(caption(" Integrals\n ", date, () => true), `\u2068Integrals\u2069 · c${ending}`);
  assert.equal(caption("", date, () => true), `C${ending}`);
  assert.equal(caption("Integrals by parts", date, text => text.length <= ending.length + 16), `\u2068Integrals…\u2069 · c${ending}`);
  assert.equal(caption("Integrals", date, () => false), `C${ending}`);
});
test("cutting never splits an emoji, a flag or a combined letter", () => {
  for (const whole of ["👩‍🔬", "🇫🇮", "👍🏽", "e\u0301", "नि", "ที่", "각"]) for (let room = 0; room < 24; room++) {
    const cut = title(caption(whole.repeat(12), date, text => text.length <= ending.length + 5 + room));
    if (cut) assert.equal(cut.replace("…", "").replaceAll(whole, ""), "", `${whole} at ${room}`);
  }
});
test("titles cannot reorder or break the line", () => {
  assert.equal(title(caption("\u202eabc\u2069 d\u0000\ud800e", date, () => true)), "abc d e");
  assert.equal(caption("\u202e\u2069", date, () => true), `C${ending}`);
  const started = performance.now();
  caption("長い題名".repeat(20_000), date, text => text.length < 200);
  assert.ok(performance.now() - started < 1000);
});
test("import lines are dropped, even with semicolons in the address", () => {
  const css = `@import url("a.css");@import 'b.css' screen;@import url(https://x.test/css?family=A:wght@400;700&b) layer(c);.keep{color:red}`;
  assert.equal(withoutImports(css), ".keep{color:red}");
  assert.equal(withoutImports(".a{color:red}"), ".a{color:red}");
});
