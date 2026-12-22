import type { PluginFrontendContext } from "learnharness-plugin-api";
import { capture } from "./capture.ts";
import { clearResources } from "./css.ts";
import { fileName } from "./labels.ts";
import { mountSettings } from "./settings-page.ts";
import { playTick } from "./sound.ts";

const NAME = "Snapshot";
const MESSAGE_MS = 4000;

export function activate(ctx: PluginFrontendContext): void {
  let dismiss: (() => void) | undefined;
  let busy = false;
  const currentSettings = mountSettings(ctx);

  function show(text: string, picture?: { image: Blob; taken: Date }): void {
    dismiss?.();
    if (ctx.signal.aborted) return;
    const mounted = new AbortController();
    const message = document.createElement("div");
    message.className = "lh-snapshot-message"; message.dataset.lhSnapshot = ""; message.setAttribute("role", "status");
    const label = document.createElement("span"); label.textContent = text;
    message.append(label);
    if (picture) {
      const slot = document.createElement("span"); message.append(slot);
      ctx.ui.mountButton(slot, { label: "Download", variant: "outline", size: "sm", onClick: () => download(picture.image, picture.taken) }, { signal: mounted.signal });
    }
    document.body.append(message);
    let timer = setTimeout(expire, MESSAGE_MS);
    // Do not take the button away from under the pointer.
    function expire(): void { if (message.matches(":hover")) timer = setTimeout(expire, 1000); else dismiss?.(); }
    dismiss = () => { clearTimeout(timer); mounted.abort(); message.remove(); dismiss = undefined; };
  }

  async function take(title: string): Promise<void> {
    busy = true;
    const taken = new Date(), settings = currentSettings();
    if (settings.sound) playTick();
    try {
      // Both start inside the click: the page is copied as it looks now, and
      // the browser accepts the clipboard write before the image is ready.
      const image = capture(NAME, { title, taken, settings }, ctx.signal);
      const copied = copy(image);
      let blob: Blob;
      try { blob = await image; }
      catch (error) {
        if (ctx.signal.aborted) return;
        console.error("Snapshot could not capture the page.", error);
        show("Couldn't take the snapshot"); return;
      }
      show(await copied ? "Copied" : "Couldn't copy", { image: blob, taken });
    } finally { busy = false; }
  }

  ctx.registerAction({
    id: "take", name: NAME, shortcut: { scope: "app", defaultBinding: "mod+shift+s" },
    // Not returning the promise keeps the host from dimming the button meanwhile.
    run(context) { if (!busy) void take(context.surface === "session" ? context.view.title : ""); },
  });
  ctx.placeAction({ id: "take-top-bar", actionId: "take", location: "top-bar", sessions: ["teaching", "practice"], iconOnly: true });
  ctx.cleanup(() => { dismiss?.(); clearResources(); });
}

async function copy(image: Promise<Blob>): Promise<boolean> {
  try { await navigator.clipboard.write([new ClipboardItem({ "image/png": image })]); return true; }
  catch (error) { console.error("Snapshot could not copy to the clipboard.", error); return false; }
}

function download(image: Blob, taken: Date): void {
  const link = document.createElement("a"), url = URL.createObjectURL(image);
  link.href = url; link.download = fileName(taken);
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
