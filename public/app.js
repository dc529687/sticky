// Ephemeral, tab-isolated state: lives solely in memory for the lifetime of this tab.
// No localStorage, sessionStorage, cookies, IndexedDB, or server persistence.

const BG_COLOR = "#FAF9F6";
const INK_COLOR = "#2D2A26";
const STROKE_COLOR = "rgba(58, 54, 49, 0.24)";
const SVG_NS = "http://www.w3.org/2000/svg";

// Equilateral 3-circle Venn layout in normalized coordinates (circle radius = 1.0)
// 1 circle on top, 2 on bottom — leaves top-right clear for the two icons.
const OFFSET = 0.6;
const COS30 = Math.sqrt(3) / 2;
const SIN30 = 0.5;
const VERTICAL_OPTICAL_SHIFT = 0.15; // Centers the bounding box vertically: (-1.60 + 1.30)/2 = -0.15

const CIRCLES = [
  {
    id: 0,
    bit: 1,
    nx: 0,
    ny: -OFFSET,
    fillHex: "#FCE8A6",
    fillOpacity: 0.22,
    hoverOpacity: 0.34,
  },
  {
    id: 1,
    bit: 2,
    nx: -OFFSET * COS30,
    ny: OFFSET * SIN30,
    fillHex: "#F7C6CC",
    fillOpacity: 0.22,
    hoverOpacity: 0.34,
  },
  {
    id: 2,
    bit: 4,
    nx: OFFSET * COS30,
    ny: OFFSET * SIN30,
    fillHex: "#BADAF5",
    fillOpacity: 0.22,
    hoverOpacity: 0.34,
  },
];

// Harmonious pastel sticky pad themes keyed by region bitmask (1..7)
const PASTEL_PALETTE = {
  1: { bg: "#FFF3B0", strip: "#F7E68D", border: "rgba(182, 154, 48, 0.24)" }, // Butter yellow (top)
  2: { bg: "#FFDCE0", strip: "#F7C3CA", border: "rgba(192, 102, 118, 0.22)" }, // Blush rose (bottom-left)
  4: { bg: "#D7ECFA", strip: "#BFE0F5", border: "rgba(86, 144, 190, 0.22)" }, // Baby sky (bottom-right)
  3: { bg: "#FFE3C4", strip: "#F8CEA0", border: "rgba(194, 132, 68, 0.22)" }, // Warm apricot (top ∩ left)
  5: { bg: "#D9F2DC", strip: "#BEE6C3", border: "rgba(82, 152, 96, 0.22)" }, // Soft mint (top ∩ right)
  6: { bg: "#E7DEFA", strip: "#D4C4F5", border: "rgba(130, 102, 184, 0.22)" }, // Soft lavender (left ∩ right)
  7: { bg: "#F7DDF4", strip: "#EBC4E7", border: "rgba(168, 104, 162, 0.22)" }, // Pastel orchid (all 3 center)
};

const stageEl = document.getElementById("stage");
const vennSvgEl = document.getElementById("venn-svg");
const vennFillsEl = document.getElementById("venn-fills");
const vennStrokesEl = document.getElementById("venn-strokes");
const notesLayerEl = document.getElementById("notes-layer");
const clearBtn = document.getElementById("clear-btn");
const screenshotBtn = document.getElementById("screenshot-btn");
const composerBackdropEl = document.getElementById("composer-backdrop");
const stickyPadEl = document.getElementById("sticky-pad");
const stickyInputEl = document.getElementById("sticky-input");
const sendBtn = document.getElementById("send-btn");
const shutterFlashEl = document.getElementById("shutter-flash");

const fillNodes = [];
const strokeNodes = [];

// Pure in-memory notes list for this tab only
let notes = [];
let nextNoteId = 1;
let topZIndex = 10;

// Composer state
let activeDraft = null; // { mode: 'create' | 'edit', nx, ny, mask, noteId?, originX, originY }
let hoveredMask = 0;
let lastDragEndAt = 0;

// Layout cache
let layout = {
  width: window.innerWidth,
  height: window.innerHeight,
  centerX: window.innerWidth / 2,
  centerY: window.innerHeight / 2,
  scale: 240,
};

function prefersReducedMotion() {
  return window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function computeLayout() {
  const width = stageEl.clientWidth || window.innerWidth;
  const height = stageEl.clientHeight || window.innerHeight;

  // Bounding extents of the 3 circles in normalized units:
  // Width = 2 * (OFFSET * COS30 + 1) ≈ 3.0392
  // Height = (OFFSET + 1) + (OFFSET * SIN30 + 1) = 2.90
  const boundW = 2 * (OFFSET * COS30 + 1);
  const boundH = OFFSET + 1 + (OFFSET * SIN30 + 1);

  const padX = Math.max(24, Math.min(56, width * 0.05));
  const padY = Math.max(28, Math.min(56, height * 0.055));

  const scale = Math.max(84, Math.min((width - padX * 2) / boundW, (height - padY * 2) / boundH));
  const centerX = width / 2;
  const centerY = height / 2 + VERTICAL_OPTICAL_SHIFT * scale;

  layout = { width, height, centerX, centerY, scale };
}

function normalizedToScreen(nx, ny) {
  return {
    x: layout.centerX + nx * layout.scale,
    y: layout.centerY + ny * layout.scale,
  };
}

function screenToNormalized(x, y) {
  return {
    nx: (x - layout.centerX) / layout.scale,
    ny: (y - layout.centerY) / layout.scale,
  };
}

function getCircleMaskAtScreen(x, y) {
  const { nx, ny } = screenToNormalized(x, y);
  let mask = 0;
  for (const c of CIRCLES) {
    const dx = nx - c.nx;
    const dy = ny - c.ny;
    if (dx * dx + dy * dy <= 1.0) {
      mask |= c.bit;
    }
  }
  return mask;
}

function initVennSvg() {
  vennFillsEl.innerHTML = "";
  vennStrokesEl.innerHTML = "";
  fillNodes.length = 0;
  strokeNodes.length = 0;

  for (const c of CIRCLES) {
    const fillCircle = document.createElementNS(SVG_NS, "circle");
    fillCircle.setAttribute("class", "venn-fill");
    fillCircle.setAttribute("fill", c.fillHex);
    fillCircle.setAttribute("fill-opacity", String(c.fillOpacity));
    vennFillsEl.appendChild(fillCircle);
    fillNodes.push(fillCircle);

    const strokeCircle = document.createElementNS(SVG_NS, "circle");
    strokeCircle.setAttribute("class", "venn-stroke");
    vennStrokesEl.appendChild(strokeCircle);
    strokeNodes.push(strokeCircle);
  }
}

function renderVennGeometry() {
  vennSvgEl.setAttribute("viewBox", `0 0 ${layout.width} ${layout.height}`);

  for (let i = 0; i < CIRCLES.length; i++) {
    const c = CIRCLES[i];
    const pos = normalizedToScreen(c.nx, c.ny);
    const r = layout.scale;

    fillNodes[i].setAttribute("cx", pos.x.toFixed(2));
    fillNodes[i].setAttribute("cy", pos.y.toFixed(2));
    fillNodes[i].setAttribute("r", r.toFixed(2));

    strokeNodes[i].setAttribute("cx", pos.x.toFixed(2));
    strokeNodes[i].setAttribute("cy", pos.y.toFixed(2));
    strokeNodes[i].setAttribute("r", r.toFixed(2));
  }
}

function updateHoverVisuals(mask) {
  if (mask === hoveredMask) return;
  hoveredMask = mask;
  stageEl.classList.toggle("in-circle", mask !== 0);

  for (let i = 0; i < CIRCLES.length; i++) {
    const c = CIRCLES[i];
    const isHit = (mask & c.bit) !== 0;
    fillNodes[i].setAttribute("fill-opacity", String(isHit ? c.hoverOpacity : c.fillOpacity));
    strokeNodes[i].classList.toggle("is-hovered", isHit);
  }
}

function getPlacedNoteMetrics(text) {
  const baseSize = Math.round(Math.max(92, Math.min(122, layout.scale * 0.43)));
  const len = text.length;
  const lineBreaks = (text.match(/\n/g) || []).length;

  let fontSize = 13;
  let lineHeight = 1.32;
  let width = baseSize;
  let minHeight = baseSize;

  if (len > 130 || lineBreaks >= 5) {
    fontSize = 10;
    lineHeight = 1.24;
    width = Math.round(baseSize * 1.12);
    minHeight = Math.round(baseSize * 1.12);
  } else if (len > 70 || lineBreaks >= 3) {
    fontSize = 10.75;
    lineHeight = 1.27;
    width = Math.round(baseSize * 1.06);
    minHeight = Math.round(baseSize * 1.06);
  } else if (len > 28 || lineBreaks >= 2) {
    fontSize = 11.75;
    lineHeight = 1.3;
  }

  return { width, minHeight, maxHeight: Math.round(baseSize * 1.32), fontSize, lineHeight };
}

function clampNotePosition(x, y, width, height) {
  const margin = 12;
  const halfW = width / 2;
  const halfH = height / 2;
  return {
    x: Math.max(margin + halfW, Math.min(layout.width - margin - halfW, x)),
    y: Math.max(margin + halfH, Math.min(layout.height - margin - halfH, y)),
  };
}

function applyNoteElementLayout(el, note) {
  const metrics = getPlacedNoteMetrics(note.text);
  const pos = normalizedToScreen(note.nx, note.ny);
  const clamped = clampNotePosition(pos.x, pos.y, metrics.width, metrics.minHeight);

  el.style.width = `${metrics.width}px`;
  el.style.minHeight = `${metrics.minHeight}px`;
  el.style.maxHeight = `${metrics.maxHeight}px`;
  el.style.zIndex = String(note.zIndex);
  el.style.transform = `translate3d(${(clamped.x - metrics.width / 2).toFixed(1)}px, ${(
    clamped.y -
    metrics.minHeight / 2
  ).toFixed(1)}px, 0) rotate(${note.tilt.toFixed(2)}deg)`;

  const textEl = el.querySelector(".placed-sticky-text");
  if (textEl) {
    textEl.style.fontSize = `${metrics.fontSize}px`;
    textEl.style.lineHeight = String(metrics.lineHeight);
  }
}

function createPlacedStickyElement(note) {
  const theme = PASTEL_PALETTE[note.mask] || PASTEL_PALETTE[1];
  const el = document.createElement("div");
  el.className = "placed-sticky";
  el.dataset.noteId = String(note.id);
  el.style.setProperty("--note-bg", theme.bg);
  el.style.setProperty("--note-strip", theme.strip);
  el.style.setProperty("--note-border", theme.border);
  el.setAttribute("role", "button");
  el.setAttribute("tabindex", "0");
  el.setAttribute("aria-label", `Sticky note: ${note.text}`);

  const stripEl = document.createElement("div");
  stripEl.className = "placed-sticky-strip";
  el.appendChild(stripEl);

  const textEl = document.createElement("div");
  textEl.className = "placed-sticky-text";
  textEl.textContent = note.text;
  el.appendChild(textEl);

  applyNoteElementLayout(el, note);
  attachStickyInteractions(el, note);

  return el;
}

function attachStickyInteractions(el, note) {
  let pointerId = null;
  let startClientX = 0;
  let startClientY = 0;
  let startCenterX = 0;
  let startCenterY = 0;
  let dragging = false;

  el.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || activeDraft) return;
    e.stopPropagation();

    pointerId = e.pointerId;
    el.setPointerCapture(pointerId);

    topZIndex += 1;
    note.zIndex = topZIndex;
    el.style.zIndex = String(note.zIndex);

    startClientX = e.clientX;
    startClientY = e.clientY;
    const pos = normalizedToScreen(note.nx, note.ny);
    const metrics = getPlacedNoteMetrics(note.text);
    const clamped = clampNotePosition(pos.x, pos.y, metrics.width, metrics.minHeight);
    startCenterX = clamped.x;
    startCenterY = clamped.y;
    dragging = false;
  });

  el.addEventListener("pointermove", (e) => {
    if (pointerId !== e.pointerId) return;
    const dx = e.clientX - startClientX;
    const dy = e.clientY - startClientY;

    if (!dragging && Math.hypot(dx, dy) > 5) {
      dragging = true;
      el.classList.add("is-dragging");
      updateHoverVisuals(0);
    }

    if (dragging) {
      const metrics = getPlacedNoteMetrics(note.text);
      const next = clampNotePosition(startCenterX + dx, startCenterY + dy, metrics.width, metrics.minHeight);
      const norm = screenToNormalized(next.x, next.y);
      note.nx = norm.nx;
      note.ny = norm.ny;

      el.style.transform = `translate3d(${(next.x - metrics.width / 2).toFixed(1)}px, ${(
        next.y -
        metrics.minHeight / 2
      ).toFixed(1)}px, 0) rotate(${(note.tilt * 0.5).toFixed(2)}deg) scale(1.06)`;
    }
  });

  const finishPointer = (e, cancelled) => {
    if (pointerId !== e.pointerId) return;
    if (el.hasPointerCapture(pointerId)) {
      el.releasePointerCapture(pointerId);
    }
    pointerId = null;

    if (dragging) {
      dragging = false;
      lastDragEndAt = performance.now();
      el.classList.remove("is-dragging");
      applyNoteElementLayout(el, note);
    } else if (!cancelled) {
      const rect = el.getBoundingClientRect();
      openComposerForEdit(note, rect.left + rect.width / 2, rect.top + rect.height / 2);
    }
  };

  el.addEventListener("pointerup", (e) => finishPointer(e, false));
  el.addEventListener("pointercancel", (e) => finishPointer(e, true));

  el.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      openComposerForEdit(note, rect.left + rect.width / 2, rect.top + rect.height / 2);
    }
  });
}

function renderAllNotes() {
  for (const note of notes) {
    const el = notesLayerEl.querySelector(`[data-note-id="${note.id}"]`);
    if (el) {
      applyNoteElementLayout(el, note);
    }
  }
}

function setComposerTheme(mask) {
  const theme = PASTEL_PALETTE[mask] || PASTEL_PALETTE[1];
  stickyPadEl.style.setProperty("--pad-bg", theme.bg);
  stickyPadEl.style.setProperty("--pad-strip", theme.strip);
  stickyPadEl.style.setProperty("--pad-border", theme.border);
}

function updateSendButtonState() {
  const hasText = stickyInputEl.value.trim().length > 0;
  sendBtn.classList.toggle("has-text", hasText);
}

function openComposer({ mode, nx, ny, mask, noteId = null, initialText = "", originX, originY }) {
  activeDraft = { mode, nx, ny, mask, noteId, originX, originY };
  updateHoverVisuals(0);
  setComposerTheme(mask);

  stickyInputEl.value = initialText;
  updateSendButtonState();

  if (mode === "edit" && noteId !== null) {
    const existingEl = notesLayerEl.querySelector(`[data-note-id="${noteId}"]`);
    if (existingEl) existingEl.style.visibility = "hidden";
  }

  composerBackdropEl.hidden = false;
  composerBackdropEl.classList.remove("is-open");

  // Compute offset from viewport center to click origin for tactile pop-up animation
  const cx = window.innerWidth / 2;
  const cy = window.innerHeight / 2;
  const dx = originX - cx;
  const dy = originY - cy;

  if (!prefersReducedMotion()) {
    stickyPadEl.animate(
      [
        {
          transform: `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0) scale(0.28) rotate(-3deg)`,
          opacity: 0.35,
        },
        {
          transform: "translate3d(0, 0, 0) scale(1) rotate(-0.6deg)",
          opacity: 1,
        },
      ],
      {
        duration: 240,
        easing: "cubic-bezier(0.22, 1, 0.36, 1)",
        fill: "forwards",
      }
    );
  } else {
    stickyPadEl.style.transform = "rotate(-0.6deg)";
  }

  requestAnimationFrame(() => {
    composerBackdropEl.classList.add("is-open");
    stickyInputEl.focus();
    stickyInputEl.setSelectionRange(stickyInputEl.value.length, stickyInputEl.value.length);
  });
}

function openComposerForCreate(clientX, clientY, mask) {
  const { nx, ny } = screenToNormalized(clientX, clientY);
  openComposer({
    mode: "create",
    nx,
    ny,
    mask,
    originX: clientX,
    originY: clientY,
  });
}

function openComposerForEdit(note, originX, originY) {
  openComposer({
    mode: "edit",
    nx: note.nx,
    ny: note.ny,
    mask: note.mask,
    noteId: note.id,
    initialText: note.text,
    originX,
    originY,
  });
}

function closeComposerWithoutSaving() {
  if (!activeDraft) return;
  const draft = activeDraft;
  activeDraft = null;

  if (draft.mode === "edit" && draft.noteId !== null) {
    const existingEl = notesLayerEl.querySelector(`[data-note-id="${draft.noteId}"]`);
    if (existingEl) existingEl.style.visibility = "";
  }

  composerBackdropEl.classList.remove("is-open");
  composerBackdropEl.hidden = true;
}

function randomTilt() {
  return (Math.random() - 0.5) * 6.4; // -3.2deg to +3.2deg
}

function sendStickyOff() {
  if (!activeDraft) return;

  const draft = activeDraft;
  const text = stickyInputEl.value.trim();

  // If editing an existing note and cleared all text, delete the note
  if (draft.mode === "edit" && !text) {
    notes = notes.filter((n) => n.id !== draft.noteId);
    const existingEl = notesLayerEl.querySelector(`[data-note-id="${draft.noteId}"]`);
    if (existingEl) existingEl.remove();
    activeDraft = null;
    composerBackdropEl.classList.remove("is-open");
    composerBackdropEl.hidden = true;
    return;
  }

  // If creating a new note with empty text, simply cancel
  if (!text) {
    closeComposerWithoutSaving();
    return;
  }

  const padRect = stickyPadEl.getBoundingClientRect();
  activeDraft = null;
  composerBackdropEl.classList.remove("is-open");
  composerBackdropEl.hidden = true;

  let note;
  let existingEl = null;

  if (draft.mode === "edit" && draft.noteId !== null) {
    note = notes.find((n) => n.id === draft.noteId);
    if (note) {
      note.text = text;
      topZIndex += 1;
      note.zIndex = topZIndex;
      existingEl = notesLayerEl.querySelector(`[data-note-id="${note.id}"]`);
      if (existingEl) {
        const textEl = existingEl.querySelector(".placed-sticky-text");
        if (textEl) textEl.textContent = text;
        existingEl.setAttribute("aria-label", `Sticky note: ${text}`);
        applyNoteElementLayout(existingEl, note);
      }
    }
  }

  if (!note) {
    topZIndex += 1;
    note = {
      id: nextNoteId++,
      text,
      nx: draft.nx,
      ny: draft.ny,
      mask: draft.mask,
      tilt: randomTilt(),
      zIndex: topZIndex,
    };
    notes.push(note);
  }

  const metrics = getPlacedNoteMetrics(note.text);
  const targetPos = normalizedToScreen(note.nx, note.ny);
  const clamped = clampNotePosition(targetPos.x, targetPos.y, metrics.width, metrics.minHeight);

  const commitFinalElement = () => {
    if (existingEl) {
      existingEl.style.visibility = "";
      applyNoteElementLayout(existingEl, note);
    } else {
      const placedEl = createPlacedStickyElement(note);
      notesLayerEl.appendChild(placedEl);
    }
  };

  if (prefersReducedMotion() || padRect.width === 0) {
    commitFinalElement();
    return;
  }

  // Create tactile flying sticky clone that shrinks smoothly from the popped-up pad onto the circle
  const theme = PASTEL_PALETTE[note.mask] || PASTEL_PALETTE[1];
  const flyer = document.createElement("div");
  flyer.className = "flying-sticky";
  flyer.style.setProperty("--note-bg", theme.bg);
  flyer.style.setProperty("--note-strip", theme.strip);
  flyer.style.setProperty("--note-border", theme.border);
  flyer.style.width = `${padRect.width}px`;
  flyer.style.height = `${padRect.height}px`;
  flyer.style.left = `${padRect.left}px`;
  flyer.style.top = `${padRect.top}px`;

  const flyerStrip = document.createElement("div");
  flyerStrip.className = "flying-sticky-strip";
  flyer.appendChild(flyerStrip);

  const flyerText = document.createElement("div");
  flyerText.className = "flying-sticky-text";
  flyerText.textContent = note.text;
  flyer.appendChild(flyerText);

  document.body.appendChild(flyer);

  const startCx = padRect.left + padRect.width / 2;
  const startCy = padRect.top + padRect.height / 2;
  const dx = clamped.x - startCx;
  const dy = clamped.y - startCy;
  const scaleX = metrics.width / padRect.width;
  const scaleY = metrics.minHeight / padRect.height;

  const anim = flyer.animate(
    [
      {
        transform: "translate3d(0px, 0px, 0px) scale(1, 1) rotate(-0.6deg)",
        boxShadow: "0 14px 36px rgba(45, 40, 35, 0.12), 0 4px 12px rgba(45, 40, 35, 0.08)",
      },
      {
        transform: `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0px) scale(${scaleX.toFixed(
          4
        )}, ${scaleY.toFixed(4)}) rotate(${note.tilt.toFixed(2)}deg)`,
        boxShadow: "0 2px 5px rgba(45, 40, 35, 0.07), 0 7px 14px -5px rgba(45, 40, 35, 0.11)",
      },
    ],
    {
      duration: 320,
      easing: "cubic-bezier(0.22, 1, 0.36, 1)",
      fill: "forwards",
    }
  );

  anim.onfinish = () => {
    flyer.remove();
    commitFinalElement();
  };
}

function clearBoard() {
  if (activeDraft) {
    closeComposerWithoutSaving();
  }

  clearBtn.classList.add("is-pulsing");
  setTimeout(() => clearBtn.classList.remove("is-pulsing"), 150);

  if (notes.length === 0) return;

  const elements = Array.from(notesLayerEl.querySelectorAll(".placed-sticky"));
  notes = [];

  if (prefersReducedMotion() || elements.length === 0) {
    notesLayerEl.innerHTML = "";
    return;
  }

  for (const el of elements) {
    el.style.pointerEvents = "none";
    const currentTransform = el.style.transform || "";
    const anim = el.animate(
      [
        { transform: currentTransform, opacity: 1 },
        {
          transform: `${currentTransform} translate3d(28px, 18px, 0) scale(0.75) rotate(8deg)`,
          opacity: 0,
        },
      ],
      {
        duration: 210,
        easing: "cubic-bezier(0.4, 0, 1, 1)",
        fill: "forwards",
      }
    );
    anim.onfinish = () => el.remove();
  }
}

// High-DPI (2x retina) Canvas screenshot generator — excludes UI controls, captures exact Venn & stickies
function drawRoundedRectPath(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function wrapCanvasText(ctx, text, maxWidth) {
  const lines = [];
  const paragraphs = text.split("\n");

  for (const para of paragraphs) {
    if (para === "") {
      lines.push("");
      continue;
    }

    const words = para.split(" ");
    let currentLine = "";

    for (const word of words) {
      const candidate = currentLine ? `${currentLine} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxWidth) {
        currentLine = candidate;
      } else {
        if (currentLine) {
          lines.push(currentLine);
          currentLine = "";
        }
        // Break very long unspaced words cleanly
        if (ctx.measureText(word).width > maxWidth) {
          let chunk = "";
          for (const ch of word) {
            if (ctx.measureText(chunk + ch).width > maxWidth && chunk) {
              lines.push(chunk);
              chunk = ch;
            } else {
              chunk += ch;
            }
          }
          currentLine = chunk;
        } else {
          currentLine = word;
        }
      }
    }
    if (currentLine) {
      lines.push(currentLine);
    }
  }

  return lines;
}

function hexToRgba(hex, alpha) {
  const clean = hex.replace("#", "");
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function captureScreenshot() {
  if (activeDraft) {
    closeComposerWithoutSaving();
  }

  // Trigger camera shutter flash feedback
  shutterFlashEl.classList.remove("is-flashing");
  void shutterFlashEl.offsetWidth;
  shutterFlashEl.classList.add("is-flashing");

  screenshotBtn.classList.add("is-pulsing");
  setTimeout(() => screenshotBtn.classList.remove("is-pulsing"), 150);

  const dpr = Math.max(window.devicePixelRatio || 1, 2);
  const width = layout.width;
  const height = layout.height;

  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);

  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  ctx.scale(dpr, dpr);

  // 1. Soft white page background
  ctx.fillStyle = BG_COLOR;
  ctx.fillRect(0, 0, width, height);

  // 2. Three Venn circles — translucent multiply washes
  ctx.save();
  ctx.globalCompositeOperation = "multiply";
  for (const c of CIRCLES) {
    const pos = normalizedToScreen(c.nx, c.ny);
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, layout.scale, 0, Math.PI * 2);
    ctx.fillStyle = hexToRgba(c.fillHex, c.fillOpacity);
    ctx.fill();
  }
  ctx.restore();

  // 3. Three Venn circle strokes
  ctx.save();
  ctx.strokeStyle = STROKE_COLOR;
  ctx.lineWidth = 1.5;
  for (const c of CIRCLES) {
    const pos = normalizedToScreen(c.nx, c.ny);
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, layout.scale, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();

  // 4. Placed sticky notes in exact z-index order
  const sortedNotes = [...notes].sort((a, b) => a.zIndex - b.zIndex);
  const fontFamily = getComputedStyle(document.body).fontFamily;

  for (const note of sortedNotes) {
    const theme = PASTEL_PALETTE[note.mask] || PASTEL_PALETTE[1];
    const el = notesLayerEl.querySelector(`[data-note-id="${note.id}"]`);
    const metrics = getPlacedNoteMetrics(note.text);
    const noteW = el ? el.offsetWidth : metrics.width;
    const noteH = el ? el.offsetHeight : metrics.minHeight;
    const pos = normalizedToScreen(note.nx, note.ny);
    const clamped = clampNotePosition(pos.x, pos.y, noteW, metrics.minHeight);

    const centerX = clamped.x;
    const centerY = clamped.y - metrics.minHeight / 2 + noteH / 2;

    ctx.save();
    ctx.translate(centerX, centerY);
    ctx.rotate((note.tilt * Math.PI) / 180);

    const left = -noteW / 2;
    const top = -noteH / 2;

    // Soft layered paper shadow
    ctx.save();
    ctx.shadowColor = "rgba(45, 40, 35, 0.13)";
    ctx.shadowBlur = 14;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 5;
    drawRoundedRectPath(ctx, left, top, noteW, noteH, 3);
    ctx.fillStyle = theme.bg;
    ctx.fill();
    ctx.restore();

    // Clip to sticky bounds for adhesive strip and text
    ctx.save();
    drawRoundedRectPath(ctx, left, top, noteW, noteH, 3);
    ctx.clip();

    // Top adhesive strip
    ctx.fillStyle = theme.strip;
    ctx.fillRect(left, top, noteW, 10);

    // Note text
    ctx.fillStyle = INK_COLOR;
    ctx.font = `450 ${metrics.fontSize}px ${fontFamily}`;
    ctx.textBaseline = "top";
    const padX = 9;
    const padTop = 17;
    const lineStep = metrics.fontSize * metrics.lineHeight;
    const lines = wrapCanvasText(ctx, note.text, noteW - padX * 2);

    let yCursor = top + padTop;
    const maxY = top + noteH - 8;
    for (const line of lines) {
      if (yCursor + metrics.fontSize > maxY) break;
      ctx.fillText(line, left + padX, yCursor);
      yCursor += lineStep;
    }

    ctx.restore();

    // Hairline pastel border
    drawRoundedRectPath(ctx, left, top, noteW, noteH, 3);
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.restore();
  }

  // Trigger instant PNG download
  const now = new Date();
  const stamp = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0"),
    "-",
    String(now.getHours()).padStart(2, "0"),
    String(now.getMinutes()).padStart(2, "0"),
    String(now.getSeconds()).padStart(2, "0"),
  ].join("");
  const filename = `sticky-${stamp}.png`;

  const triggerDownload = (url, revoke) => {
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    if (revoke) {
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
  };

  if (canvas.toBlob) {
    canvas.toBlob((blob) => {
      if (!blob) {
        triggerDownload(canvas.toDataURL("image/png"), false);
        return;
      }
      triggerDownload(URL.createObjectURL(blob), true);
    }, "image/png");
  } else {
    triggerDownload(canvas.toDataURL("image/png"), false);
  }
}

// Pointer events on the Venn stage
stageEl.addEventListener("pointermove", (e) => {
  if (activeDraft || e.target.closest(".placed-sticky")) {
    updateHoverVisuals(0);
    return;
  }
  const mask = getCircleMaskAtScreen(e.clientX, e.clientY);
  updateHoverVisuals(mask);
});

stageEl.addEventListener("pointerleave", () => {
  updateHoverVisuals(0);
});

stageEl.addEventListener("click", (e) => {
  if (activeDraft || performance.now() - lastDragEndAt < 100) return;
  if (e.target.closest(".placed-sticky") || e.target.closest(".top-controls")) return;

  const mask = getCircleMaskAtScreen(e.clientX, e.clientY);
  if (mask === 0) return;

  openComposerForCreate(e.clientX, e.clientY, mask);
});

// Composer events
stickyInputEl.addEventListener("input", updateSendButtonState);

stickyInputEl.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    e.preventDefault();
    closeComposerWithoutSaving();
    return;
  }
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    sendStickyOff();
  }
});

sendBtn.addEventListener("click", (e) => {
  e.stopPropagation();
  sendStickyOff();
});

composerBackdropEl.addEventListener("pointerdown", (e) => {
  if (e.target !== composerBackdropEl) return;
  e.preventDefault();
  if (stickyInputEl.value.trim().length > 0 || activeDraft?.mode === "edit") {
    sendStickyOff();
  } else {
    closeComposerWithoutSaving();
  }
});

// Top-right button events
clearBtn.addEventListener("click", (e) => {
  e.stopPropagation();
  clearBoard();
});

screenshotBtn.addEventListener("click", (e) => {
  e.stopPropagation();
  captureScreenshot();
});

// Responsive resize handling
let resizeRaf = 0;
window.addEventListener("resize", () => {
  if (resizeRaf) cancelAnimationFrame(resizeRaf);
  resizeRaf = requestAnimationFrame(() => {
    computeLayout();
    renderVennGeometry();
    renderAllNotes();
  });
});

// Initialize
initVennSvg();
computeLayout();
renderVennGeometry();
