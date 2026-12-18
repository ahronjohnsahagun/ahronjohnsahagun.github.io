// Image Studio: only the options the configured provider really supports are offered; no fake progress.
import { h, icon, mount, toast, confirmDialog, modal, relTime } from "./util.js";
import { get, post, del, errMsg } from "./api.js";
import { Uploader, attachChip, loadLimits } from "./uploads.js";

const OP_LABEL = { generate: "Create", edit: "Edit with a reference", variation: "Variation", style_transfer: "Style transfer", remove_background: "Remove background", erase: "Erase", outpaint: "Outpaint", search_replace: "Search & replace", upscale: "Upscale" };
const NEEDS_PROMPT = new Set(["generate", "variation", "style_transfer", "edit", "search_replace", "outpaint"]);
const NEEDS_IMAGE = new Set(["edit", "variation", "style_transfer", "remove_background", "erase", "outpaint", "search_replace", "upscale"]);

export async function render(container, params, ctx) {
  ctx.setTitle("Image Studio");
  const [caps, list] = await Promise.all([get("/images/capabilities"), get("/images").catch(() => ({ images: [] }))]);
  await loadLimits().catch(() => {});
  let images = list.images, source = null, abort = null;
  const grid = h("div", { class: "img-grid", "aria-live": "polite" });
  const refBox = h("div", { class: "attach-list" }), srcBox = h("div");
  const uploader = new Uploader({ getConversationId: async () => null, onChange: (items) => mount(refBox, items.map((i) => attachChip(uploader, i))) });

  const drawGrid = () => mount(grid, images.length ? images.map((im) => card(im)) : h("div", { class: "empty", style: { gridColumn: "1/-1" } }, h("h3", null, "No images yet"), h("p", null, caps.configured ? "Describe something above and RY will create it." : "Image creation isn't available on this server.")));
  const card = (im) => h("figure", { class: "img-card", style: { margin: 0 } },
    im.status === "done" ? h("img", { src: im.url, alt: im.prompt || "Generated image", loading: "lazy" }) : h("div", { class: "empty", style: { padding: "20px" } }, h("p", null, im.status === "failed" ? `Failed: ${im.error || "unknown error"}` : "Not finished")),
    h("figcaption", { class: "ov" },
      h("span", { class: "tiny grow", style: { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }, title: im.prompt }, im.prompt ? im.prompt.slice(0, 60) : OP_LABEL[im.op] || im.op),
      im.status === "done" && h("a", { class: "btn sm icon", href: im.url, download: `ry-image-${im.id.slice(0, 8)}.png`, "aria-label": "Download image" }, icon("download")),
      im.status === "done" && caps.configured && h("button", { class: "btn sm icon", "aria-label": "Use as source for an edit", onclick: () => { source = im; drawSource(); window.scrollTo({ top: 0, behavior: "smooth" }); } }, icon("edit")),
      h("button", { class: "btn sm icon", "aria-label": "Delete image", onclick: async () => { if (!(await confirmDialog({ title: "Delete this image?", message: "It will be permanently removed.", confirmLabel: "Delete", danger: true }))) return; try { await del(`/images/${im.id}`, { confirm: true }); images = images.filter((x) => x.id !== im.id); if (source?.id === im.id) { source = null; drawSource(); } drawGrid(); } catch (e) { toast(errMsg(e), { error: true }); } } }, icon("trash"))));
  const drawSource = () => mount(srcBox, source && h("div", { class: "notice info" }, h("img", { src: source.url, alt: "", style: { width: "56px", height: "56px", objectFit: "cover", borderRadius: "8px" } }), h("div", { class: "grow" }, "Editing from a previous image."), h("button", { class: "btn sm", type: "button", onclick: () => { source = null; drawSource(); } }, "Clear")));

  let formEl;
  if (caps.configured) {
    const ops = caps.operations, opSel = h("select", { class: "input", id: "img-op" }, ops.map((o) => h("option", { value: o }, OP_LABEL[o] || o)));
    const prompt = h("textarea", { class: "input", id: "img-prompt", rows: 3, maxlength: 4000, placeholder: "Describe the image you want…" });
    const style = h("select", { class: "input", id: "img-style" }, h("option", { value: "" }, "No style"), (caps.styles || []).map((s) => h("option", { value: s }, s)));
    const asp = h("select", { class: "input", id: "img-aspect" }, caps.aspectRatios.map((a) => h("option", { value: a.id }, a.label || a.id)));
    const qual = h("select", { class: "input", id: "img-quality" }, caps.qualities.map((q) => h("option", { value: q, selected: q === caps.defaultQuality }, q)));
    const n = h("input", { class: "input", id: "img-n", type: "number", min: 1, max: caps.maxVariations, value: 1 });
    const fileIn = h("input", { type: "file", accept: "image/png,image/jpeg,image/webp", class: "sr-only", id: "img-ref", multiple: caps.maxReferences > 1, onchange: async (e) => { await uploader.add([...e.target.files].slice(0, caps.maxReferences)); e.target.value = ""; } });
    const go = h("button", { class: "btn primary", type: "submit" }, icon("sparkle"), "Create");
    const cancel = h("button", { class: "btn hidden", type: "button", onclick: () => abort?.abort() }, "Cancel");
    const refRow = h("div", { class: "field" }, h("label", { for: "img-ref" }, `Reference image${caps.maxReferences > 1 ? "s" : ""} (optional, up to ${caps.maxReferences})`), h("label", { class: "btn", for: "img-ref" }, icon("image"), "Add reference"), refBox);
    const sync = () => { const o = opSel.value; refRow.classList.toggle("hidden", !(caps.referenceImages && NEEDS_IMAGE.has(o))); prompt.closest(".field").classList.toggle("hidden", !NEEDS_PROMPT.has(o) && o !== "erase"); go.lastChild.textContent = OP_LABEL[o] || "Create"; };
    opSel.onchange = sync;
    formEl = h("form", { class: "card", style: { marginBottom: "24px" }, onsubmit: async (e) => {
      e.preventDefault();
      const op = opSel.value, ids = uploader.fileIds;
      if (NEEDS_PROMPT.has(op) && !prompt.value.trim()) return toast("Describe the image first.", { error: true });
      if (NEEDS_IMAGE.has(op) && !source && !ids.length) return toast("This option needs a source: add a reference or pick a previous image.", { error: true });
      if (uploader.busy) return toast("Wait for the reference image to finish uploading.", { error: true });
      go.disabled = true; cancel.classList.remove("hidden"); abort = new AbortController();
      const status = h("div", { class: "notice info", role: "status" }, h("span", { class: "spinner" }), "Working on it… this can take up to a minute. I’ll show the result as soon as the provider returns it.");
      formEl.append(status);
      try {
        const r = await post("/images", { op, prompt: prompt.value, style: style.value || undefined, aspect: asp.value, quality: qual.value, n: +n.value || 1, fileIds: ids, sourceImageId: source?.id }, { signal: abort.signal });
        images = [...r.images, ...images]; drawGrid(); toast(r.images.length > 1 ? `${r.images.length} images ready` : "Image ready");
      } catch (er) { if (er.name !== "AbortError") toast(errMsg(er), { error: true }); else toast("Cancelled."); }
      finally { status.remove(); go.disabled = false; cancel.classList.add("hidden"); abort = null; }
    } },
      h("div", { class: "field" }, h("label", { for: "img-op" }, "What would you like to do?"), opSel),
      h("div", { class: "field" }, h("label", { for: "img-prompt" }, "Prompt"), prompt),
      srcBox, refRow,
      h("div", { class: "grid cols-3" }, h("div", { class: "field" }, h("label", { for: "img-style" }, "Style"), style), h("div", { class: "field" }, h("label", { for: "img-aspect" }, "Shape"), asp), h("div", { class: "field" }, h("label", { for: "img-quality" }, "Quality"), qual), h("div", { class: "field" }, h("label", { for: "img-n" }, `Variations (max ${caps.maxVariations})`), n)),
      caps.note && h("p", { class: "hint" }, caps.note),
      h("div", { class: "row" }, go, cancel, fileIn), h("p", { class: "hint", style: { marginTop: "10px" } }, `Provider: ${caps.provider} (${caps.model}). Prompts are checked by a safety filter before they are sent.`));
    queueMicrotask(sync);
  } else formEl = h("div", { class: "notice" }, icon("info"), h("div", null, h("strong", null, "Image creation isn't set up. "), caps.message || "", " Your earlier images, if any, are still below."));

  mount(container, h("div", { class: "page" }, h("div", { class: "page-head" }, h("div", null, h("h1", null, "Image Studio"), h("p", { class: "muted" }, "Create and edit images. Only options your provider supports are shown."))), formEl, h("h2", { style: { marginBottom: "12px" } }, "Your images"), grid));
  drawGrid();
  return () => abort?.abort();
}
