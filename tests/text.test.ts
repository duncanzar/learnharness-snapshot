import assert from "node:assert/strict";
import test from "node:test";
import { xmlText } from "../src/capture.ts";
import { cssUrls, resolveMedia } from "../src/css.ts";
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
test("long titles are cut, the date never is", () => {
  const date = new Date(2026, 11, 21, 20, 26), ending = `reated with LearnHarness, ${timestamp(date)}`;
  assert.equal(caption(" Integrals ", date, () => true), `Integrals · c${ending}`);
  assert.equal(caption("", date, () => true), `C${ending}`);
  assert.equal(caption("Integrals by parts", date, text => text.length <= ending.length + 14), `Integrals… · c${ending}`);
  assert.equal(caption("Integrals", date, () => false), `C${ending}`);
});
