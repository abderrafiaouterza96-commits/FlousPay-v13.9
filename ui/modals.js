// FlousPay v12.0 — ui/modals.js
// Toast notifications, confetti celebration, image viewer, fallback copy dialog, Quick-Add editor, and New Category dialog.
import { addCustomCategory, saveQuickButtons, allCategories } from "../finance.js";
import { BUDGET_GROUPS } from "../constants.js";
import { t, catName, esc } from "./i18n.js";
import { icon } from "./icons.js";

const $ = (id) => document.getElementById(id);

export function hapticTap(ms = 12) {
  try {
    if (typeof window !== "undefined" && window.__fpHapticsEnabled === false) return;
    if (typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      navigator.vibrate(ms);
    }
  } catch { /* ignore */ }
}

let toastHandle = null;
let toastCloseWired = false;
function getToastHost() {
  const openDialogs = document.querySelectorAll("dialog[open]");
  return openDialogs.length ? openDialogs[openDialogs.length - 1] : document.body;
}
function ensureToastHostSync() {
  if (toastCloseWired || typeof document === "undefined") return;
  toastCloseWired = true;
  document.addEventListener("close", () => {
    const el = $("toast");
    if (!el || el.hidden) return;
    const host = getToastHost();
    if (el.parentElement !== host) host.appendChild(el);
  }, true);
}

export function toast(msg, { actionLabel, onAction, ms = 6000, iconName = null } = {}) {
  const el = $("toast");
  if (!el) return;
  ensureToastHostSync();
  const host = getToastHost();
  if (el.parentElement !== host) host.appendChild(el);
  let raw = String(msg ?? "");
  let resolvedIcon = iconName;
  if (!resolvedIcon && (raw === "✅" || raw.startsWith("✅ ") || raw.endsWith(" ✅"))) {
    resolvedIcon = "checkCircle";
    raw = raw === "✅" ? t("savedOk") : raw.replace(/^✅\s*/, "").replace(/\s*✅$/, "");
  }
  const iconHtml = resolvedIcon ? `<span class="toast-ic">${icon(resolvedIcon, "svg-ic", 17)}</span>` : "";
  el.innerHTML = `<span class="toast-msg">${iconHtml}<span>${esc(raw)}</span></span>`;
  if (actionLabel && typeof onAction === "function") {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = actionLabel;
    btn.onclick = async () => {
      el.hidden = true;
      if (el.parentElement !== document.body) document.body.appendChild(el);
      await onAction();
    };
    el.appendChild(btn);
  }
  el.hidden = false;
  clearTimeout(toastHandle);
  toastHandle = setTimeout(() => {
    el.hidden = true;
    if (el.parentElement !== document.body) document.body.appendChild(el);
  }, ms);
}

export function uiAlert(msg, { isError = true, ms = 5500 } = {}) {
  const txt = String(msg ?? "").trim() || t("errGeneric");
  toast(txt, { iconName: isError ? "alert" : "info", ms });
}

let confirmChain = Promise.resolve(false);
export function uiConfirm(msg, { okLabel, cancelLabel, danger = false } = {}) {
  const run = () => new Promise((resolve) => {
    const dlg = $("dConfirm");
    const msgEl = $("confirmMsg");
    const okBtn = $("confirmOk");
    const cancelBtn = $("confirmCancel");
    if (!dlg || !msgEl || !okBtn || !cancelBtn) {
      resolve(typeof window !== "undefined" && typeof window.confirm === "function" ? window.confirm(String(msg ?? "")) : false);
      return;
    }
    msgEl.textContent = String(msg ?? "");
    okBtn.textContent = okLabel || t("confirmBtn");
    cancelBtn.textContent = cancelLabel || t("cancel");
    okBtn.classList.toggle("rb", !!danger);
    okBtn.style.width = danger ? "auto" : "";
    okBtn.style.marginTop = danger ? "0" : "";

    let settled = false;
    const finish = (val) => {
      if (settled) return;
      settled = true;
      okBtn.removeEventListener("click", onOk);
      cancelBtn.removeEventListener("click", onCancel);
      dlg.removeEventListener("close", onClose);
      if (dlg.open) dlg.close();
      resolve(val);
    };
    const onOk = () => finish(true);
    const onCancel = () => finish(false);
    const onClose = () => finish(false);

    okBtn.addEventListener("click", onOk);
    cancelBtn.addEventListener("click", onCancel);
    dlg.addEventListener("close", onClose);
    try {
      dlg.showModal();
      cancelBtn.focus();
    } catch {
      finish(false);
    }
  });
  const p = confirmChain.then(run, run);
  confirmChain = p.catch(() => false);
  return p;
}

export function celebrate(msg) {
  hapticTap(18);
  toast(msg, { iconName: "award" });
  if (typeof window === "undefined" || window.matchMedia?.("(prefers-reduced-motion:reduce)").matches) return;
  const c = document.createElement("canvas");
  c.style.cssText = "position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:40";
  c.width = innerWidth;
  c.height = innerHeight;
  document.body.appendChild(c);
  const g = c.getContext("2d");
  const cols = ["#10b981", "#f5c542", "#d4a017", "#34d399", "#ef4444", "#3b82f6", "#a855f7"];
  const Q = Array.from({ length: 140 }, () => ({
    x: Math.random() * c.width,
    y: -20 - Math.random() * c.height * 0.4,
    vx: (Math.random() - 0.5) * 4,
    vy: 2 + Math.random() * 4,
    r: 4 + Math.random() * 5,
    a: Math.random() * 6,
    c: cols[(Math.random() * cols.length) | 0],
  }));
  let n = 0;
  (function frame() {
    g.clearRect(0, 0, c.width, c.height);
    for (const p of Q) {
      p.x += p.vx;
      p.y += p.vy;
      p.a += 0.15;
      g.save();
      g.translate(p.x, p.y);
      g.rotate(p.a);
      g.fillStyle = p.c;
      g.fillRect(-p.r / 2, -p.r / 2, p.r, p.r * 0.6);
      g.restore();
    }
    if (++n < 150) requestAnimationFrame(frame);
    else c.remove();
  })();
}

export function downloadOrCopy(filename, text, mime) {
  try {
    if (typeof window !== "undefined" && window.FlousPayAndroid && typeof window.FlousPayAndroid.saveFile === "function") {
      window.FlousPayAndroid.saveFile(filename, mime || "application/octet-stream", text);
      return true;
    }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type: mime }));
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    return true;
  } catch {
    if ($("dlgMsg")) $("dlgMsg").textContent = `${t("copy")} ${filename}`;
    if ($("ta")) $("ta").value = text;
    $("dlg")?.showModal();
    return false;
  }
}

export function showImagePreview(dataUrl) {
  if (!dataUrl || !$("dI") || !$("dIm")) return;
  $("dIm").src = dataUrl;
  $("dI").showModal();
}

export function fillCategorySelects(L, selectIds) {
  const cats = allCategories(L);
  const byKey = new Map(cats.map((c) => [c.key, c]));
  const ordered = [];
  for (const c of cats) {
    if (c.parentCat && byKey.has(c.parentCat)) continue;
    ordered.push(c);
    for (const ch of cats) {
      if (ch.parentCat === c.key) ordered.push(ch);
    }
  }
  for (const id of selectIds) {
    const s = $(id);
    if (!s) continue;
    const prev = s.value;
    s.innerHTML = ordered.map((c) => {
      const label = c.parentCat && byKey.has(c.parentCat)
        ? `↳ ${catName(c.key)} (${catName(c.parentCat)})`
        : catName(c.key);
      return `<option value="${esc(c.key)}">${esc(c.icon || "")} ${esc(label)}</option>`;
    }).join("");
    if (prev && cats.some((c) => c.key === prev)) s.value = prev;
  }
}

export function wireCommonDialogs({ getLedger, onRefresh }) {
  $("dIc")?.addEventListener("click", () => $("dI").close());
  $("dc")?.addEventListener("click", () => $("dlg").close());
  $("ncX")?.addEventListener("click", () => $("dNC").close());

  let targetSelectId = "eC";
  document.body.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-nc]");
    if (!btn) return;
    targetSelectId = btn.dataset.nc || "eC";
    $("fNC")?.reset();
    const sel = $("ncG");
    if (sel) {
      const L = getLedger();
      const sp = L.settings.split || [50, 20, 30];
      sel.innerHTML = BUDGET_GROUPS.map(
        (g, i) => `<option value="${g.id}">${esc(t("g_" + g.legacy))} ${sp[i]}%</option>`
      ).join("");
    }
    $("dNC")?.showModal();
  });

  $("fNC")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const ar = $("ncAr")?.value.trim() || "";
    const fr = $("ncFr")?.value.trim() || "";
    const group = $("ncG")?.value || "personal";
    try {
      const created = await addCustomCategory({ ar, fr, group });
      $("dNC").close();
      await onRefresh();
      const s = $(targetSelectId);
      if (s) {
        s.value = created.key;
        s.dispatchEvent(new Event("change"));
      }
    } catch (err) {
      if (err?.code === "DUPLICATE_CATEGORY") uiAlert(t("dup"));
      else uiAlert(err?.message || t("errGeneric"));
    }
  });

  // Quick-add button editor dialog
  let qw = [];
  const renderQuickRows = () => {
    const cats = allCategories(getLedger());
    const box = $("qL");
    if (!box) return;
    box.innerHTML = qw.map((q, i) => `
      <div class="qr">
        <input class="qn" value="${esc(q.name != null ? q.name : t(q.nk))}" aria-label="${esc(t("qName"))}">
        <input class="qa" type="number" min="0.01" step="0.01" inputmode="decimal" value="${q.amt || ""}" aria-label="${esc(t("amtS"))}">
        <select class="qc">${cats.map((c) => `<option value="${esc(c.key)}"${c.key === q.cat ? " selected" : ""}>${esc(catName(c.key))}</option>`).join("")}</select>
        <button type="button" class="btn d" data-qd="${i}" aria-label="${esc(t("del"))}">${icon("x", "svg-ic", 15)}</button>
      </div>
    `).join("");
  };
  const syncQuickInputs = () => {
    document.querySelectorAll("#qL .qr").forEach((r, i) => {
      if (!qw[i]) return;
      qw[i].name = r.querySelector(".qn")?.value.trim() || "";
      delete qw[i].nk;
      qw[i].amt = +(r.querySelector(".qa")?.value) || 0;
      qw[i].cat = r.querySelector(".qc")?.value || qw[i].cat;
    });
  };
  $("bQE")?.addEventListener("click", () => {
    const L = getLedger();
    // Read from current quick buttons loaded into ui cache or kv
    qw = (L._quick || []).map((q) => ({ ...q }));
    renderQuickRows();
    $("dQ")?.showModal();
  });
  $("qL")?.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-qd]");
    if (!btn) return;
    const idx = btn.dataset.qd;
    syncQuickInputs();
    qw.splice(+idx, 1);
    renderQuickRows();
  });
  $("qAdd")?.addEventListener("click", () => {
    syncQuickInputs();
    qw.push({ id: "q_" + Date.now(), name: t("qDef"), amt: 10, cat: "التقدية" });
    renderQuickRows();
  });
  $("qX")?.addEventListener("click", () => $("dQ").close());
  $("fQ")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    syncQuickInputs();
    await saveQuickButtons(qw);
    $("dQ").close();
    await onRefresh();
  });
}
