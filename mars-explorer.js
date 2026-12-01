"use strict";

const MAP_WIDTH = 1440;
const MAP_HEIGHT = 720;
const STEEP_GROUND_GRADE = .22;
const MIN_GROUND_PACE = .2;
const DETAIL = { x: 273 * 4, y: (90 + 4) * 4, width: 1536, height: 1152, scale: 16 };
const state = { lon: 284.6, lat: -12.7, altitude: 0, flying: false, steepTerrain: false };
const canvas = document.getElementById("terrain");
const ctx = canvas.getContext("2d");
const sceneCanvas = document.getElementById("mars-3d");
const viewButton = document.getElementById("mars-view");
const mode = document.getElementById("mode");
const loading = document.getElementById("loading");
const coords = document.getElementById("coords");
const controls = document.getElementById("touch-controls");
const mapTools = document.getElementById("mars-map-tools");
const zoomIn = document.getElementById("mars-zoom-in");
const zoomOut = document.getElementById("mars-zoom-out");
const overviewButton = document.getElementById("mars-overview");
const objective = document.getElementById("mars-objective");
const objectiveTitle = document.getElementById("mars-objective-title");
const objectiveDetail = document.getElementById("mars-objective-detail");
const objectiveProgress = document.getElementById("mars-objective-progress");
const interactButton = document.getElementById("mars-interact");
const cancelButton = document.getElementById("mars-cancel");
const buttons = [...controls.querySelectorAll("button[data-key]")];
const keyboard = new Set();
const pointers = new Map();
const movementKeys = new Set(["KeyW", "KeyA", "KeyS", "KeyD", "ArrowUp", "ArrowLeft", "ArrowDown", "ArrowRight", "KeyQ", "KeyE", "ShiftLeft", "ShiftRight"]);
let elevation;
let relief;
let detailElevation;
let detailRelief;
let frameId = null;
let previous = null;
let lastPaint = -Infinity;
let renderer3d;
let view3d = false;
let overview = false;
let globeCenter = null;
let globeDrag = null;
let travel = null;
const zoomLevels = [.65, 1, 1.55, 2.4, 3.8, 6];
let zoomLevel = 1;

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const wrap = (value, period) => ((value % period) + period) % period;

async function loadMola(encoded, width, height) {
  const packed = Uint8Array.from(atob(encoded), (character) => character.charCodeAt(0));
  const stream = new Blob([packed]).stream().pipeThrough(new DecompressionStream("gzip"));
  const bytes = await new Response(stream).arrayBuffer();
  if (bytes.byteLength !== width * height * 2) throw new Error("Invalid MOLA raster length");
  const source = new DataView(bytes);
  const values = new Int16Array(width * height);
  for (let i = 0; i < values.length; i++) values[i] = source.getInt16(i * 2);
  return values;
}

function sample(values, width, height, wraps, x, y) {
  return values[clamp(y, 0, height - 1) * width + (wraps ? wrap(x, width) : clamp(x, 0, width - 1))];
}

function interpolate(values, width, height, wraps, x, y) {
  const left = Math.floor(x);
  const top = Math.floor(y);
  const fraction = x - left;
  const a = sample(values, width, height, wraps, left, top) * (1 - fraction) +
    sample(values, width, height, wraps, left + 1, top) * fraction;
  const b = sample(values, width, height, wraps, left, top + 1) * (1 - fraction) +
    sample(values, width, height, wraps, left + 1, top + 1) * fraction;
  return a + (b - a) * (y - top);
}

function detailWeight(x, y) {
  const distance = Math.min(x, y, DETAIL.width - x, DETAIL.height - y);
  const blend = clamp(distance / 42, 0, 1);
  return blend * blend * (3 - 2 * blend);
}

function heightAt(lon, lat) {
  const x = wrap(lon, 360) * 4;
  const y = (90 - lat) * 4;
  const coarse = interpolate(elevation, MAP_WIDTH, MAP_HEIGHT, true, x - .5, y - .5);
  if (!detailElevation) return coarse;
  const dx = (x - DETAIL.x) * DETAIL.scale;
  const dy = (y - DETAIL.y) * DETAIL.scale;
  const weight = detailWeight(dx, dy);
  return weight ? coarse + (interpolate(detailElevation, DETAIL.width, DETAIL.height, false, dx - .5, dy - .5) - coarse) * weight : coarse;
}

function buildRelief(values, width, height, detailed = false) {
  const surface = document.createElement("canvas");
  surface.width = width;
  surface.height = height;
  const paint = surface.getContext("2d");
  const pixels = paint.createImageData(width, height);
  const spacing = detailed ? 3 : 1;
  const contrast = detailed ? 2450 : 6500;
  function at(x, y) {
    return sample(values, width, height, !detailed, x, y);
  }
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const tone = clamp((values[y * width + x] + 7500) / 23500, 0, 1);
      const slopeX = at(x + spacing, y) - at(x - spacing, y);
      const slopeY = at(x, y + spacing) - at(x, y - spacing);
      const light = clamp(1 - (slopeX * .56 + slopeY * .83) / contrast, .55, 1.45);
      const index = (y * width + x) * 4;
      pixels.data[index] = (91 + 118 * tone) * light;
      pixels.data[index + 1] = (54 + 90 * tone) * light;
      pixels.data[index + 2] = (39 + 70 * tone) * light;
      pixels.data[index + 3] = detailed ? 255 * detailWeight(x, y) : 255;
    }
  }
  paint.putImageData(pixels, 0, 0);
  return surface;
}

function drawDetail(left, top, sourceWidth, sourceHeight, width, height) {
  if (!detailRelief) return;
  const y = Math.max(top, DETAIL.y);
  const bottom = Math.min(top + sourceHeight, DETAIL.y + DETAIL.height / DETAIL.scale);
  if (bottom <= y) return;
  for (const shift of [0, MAP_WIDTH]) {
    const origin = DETAIL.x + shift;
    const x = Math.max(left, origin);
    const right = Math.min(left + sourceWidth, origin + DETAIL.width / DETAIL.scale);
    if (right <= x) continue;
    ctx.drawImage(detailRelief, (x - origin) * DETAIL.scale, (y - DETAIL.y) * DETAIL.scale,
      (right - x) * DETAIL.scale, (bottom - y) * DETAIL.scale, (x - left) * width / sourceWidth,
      (y - top) * height / sourceHeight, (right - x) * width / sourceWidth, (bottom - y) * height / sourceHeight);
  }
}

function render(now = performance.now()) {
  const width = canvas.width;
  const height = canvas.height;
  if (!width || !height) return;
  const terrain = heightAt(state.lon, state.lat);
  const aboveGround = Math.max(0, state.altitude - terrain);
  const zoom = zoomLevels[zoomLevel];
  const sourceHeight = clamp((state.flying ? 57 + aboveGround / 650 : 37) * zoom, 24, 710);
  const sourceWidth = Math.min(MAP_WIDTH, sourceHeight * width / height);
  const centerX = wrap(state.lon, 360) * 4;
  const centerY = (90 - state.lat) * 4;
  const top = clamp(centerY - sourceHeight / 2, 0, MAP_HEIGHT - sourceHeight);
  const left = wrap(centerX - sourceWidth / 2, MAP_WIDTH);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  let project = (lon, lat) => ({
    x: width / 2 + (wrap(lon * 4 - centerX + MAP_WIDTH / 2, MAP_WIDTH) - MAP_WIDTH / 2) * width / sourceWidth,
    y: ((90 - lat) * 4 - top) * height / sourceHeight,
  });
  if (overview) {
    project = marsGlobe.draw(ctx, relief, globeCenter || state, width, height);
  } else if (view3d) {
    ctx.clearRect(0, 0, width, height);
    project = renderer3d.draw(state, width, height, terrain, aboveGround, heightAt, Boolean(detailElevation), zoom);
  } else {
    const first = Math.min(sourceWidth, MAP_WIDTH - left);
    const split = width * first / sourceWidth;
    ctx.drawImage(relief, left, top, first, sourceHeight, 0, 0, split, height);
    if (first < sourceWidth) ctx.drawImage(relief, 0, top, sourceWidth - first, sourceHeight, split, 0, width - split, height);
    drawDetail(left, top, sourceWidth, sourceHeight, width, height);
  }
  if (!overview) marsLife.draw(ctx, state, now / 1000, project, width, height, sourceHeight, heightAt, Boolean(detailElevation));
  marsWorld.draw(ctx, state, project, width, height, overview || sourceHeight > 155);
  const { x, y: groundY } = project(state.lon, state.lat);
  const y = view3d && state.flying ? Math.max(19, project(state.lon, state.lat, state.altitude).y) : groundY;
  if (y < groundY) {
    ctx.beginPath();
    ctx.moveTo(x, groundY);
    ctx.lineTo(x, y);
    ctx.strokeStyle = "#ffcc8390";
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  if (Number.isFinite(x) && Number.isFinite(y)) {
    ctx.beginPath();
    ctx.arc(x, y, 11, 0, Math.PI * 2);
    ctx.strokeStyle = state.flying ? "#f9c985" : "#b5f2ce";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = ctx.strokeStyle;
    ctx.beginPath();
    ctx.arc(x, y, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
  const readout = i18n.t("marsLatitude") + " " + state.lat.toFixed(2) + "°  ·  " +
    i18n.t("marsLongitude") + " " + state.lon.toFixed(2) + "°\n" +
    i18n.t("marsElevation") + " " + i18n.number(Math.round(terrain)) + " m" +
    (state.flying ? "\n" + i18n.t("marsAltitude") + " " + i18n.number(Math.round(aboveGround)) + " m" : "") +
    (state.steepTerrain ? "\n" + i18n.t("marsSteepSlope") : "");
  if (coords.textContent !== readout) coords.textContent = readout;
  updateObjective();
}

function pressed(...codes) {
  return codes.some((code) => keyboard.has(code) || [...pointers.values()].includes(code));
}

function update(dt) {
  const north = Number(pressed("KeyW", "ArrowUp")) - Number(pressed("KeyS", "ArrowDown"));
  const east = Number(pressed("KeyD", "ArrowRight")) - Number(pressed("KeyA", "ArrowLeft"));
  const speed = (state.flying ? 145 : 37) * (pressed("ShiftLeft", "ShiftRight") ? 2 : 1);
  const held = east !== 0 || north !== 0;
  const input = east + ":" + north;
  const direction = travel?.input === input && travel.lon === state.lon && travel.lat === state.lat ? travel.direction : null;
  const target = held ? marsRouting.advance(state, east, north, speed * dt, direction) : state;
  const { grade, peak } = marsRouting.probe(heightAt, state, target);
  state.steepTerrain = !state.flying && grade > STEEP_GROUND_GRADE;
  if (!held) travel = null;
  else {
    const pace = state.flying ? 1 : Math.max(MIN_GROUND_PACE, 1 / (1 + grade * 4));
    const position = pace === 1 ? target : marsRouting.advance(state, east, north, speed * dt * pace, direction);
    state.lon = position.lon;
    state.lat = position.lat;
    travel = { ...position, input };
  }
  const terrain = heightAt(state.lon, state.lat);
  if (state.flying) {
    const climb = Number(pressed("KeyQ")) - Number(pressed("KeyE"));
    state.altitude = clamp(state.altitude + climb * 6200 * dt, peak + 75, Math.max(peak, terrain) + 180000);
  } else {
    state.altitude = terrain;
  }
}

function handleMarsInteraction() {
  if (relief && marsWorld.interact(state) === "campaign") window.location.href = "index.html";
}

function updateObjective() {
  const { title, instruction, gap, available, canCancel, progress } = marsWorld.getStatus(state);
  const heading = i18n.t(title);
  const detail = i18n.t(instruction) + (gap === null ? "" : " · " + i18n.number(Math.round(gap)) + " km");
  if (objectiveTitle.textContent !== heading) objectiveTitle.textContent = heading;
  if (objectiveDetail.textContent !== detail) objectiveDetail.textContent = detail;
  objectiveProgress.hidden = progress === null;
  if (progress !== null) objectiveProgress.value = progress;
  interactButton.hidden = !available;
  if (available && interactButton.textContent !== i18n.t(available.key)) interactButton.textContent = i18n.t(available.key);
  cancelButton.hidden = !canCancel;
}

function requestFrame() {
  if (relief && frameId === null) frameId = requestAnimationFrame(frame);
}

function frame(now) {
  frameId = null;
  if (document.hidden) {
    previous = null;
    return;
  }
  const dt = previous === null ? 0 : Math.min(.05, (now - previous) / 1000);
  update(dt);
  marsWorld.tick(state, dt);
  if (now - lastPaint >= 32) {
    render(now);
    lastPaint = now;
  }
  previous = now;
  marsWorld.save(state);
  requestFrame();
}

function setMode() {
  state.flying = !state.flying;
  travel = null;
  state.steepTerrain = false;
  state.altitude = heightAt(state.lon, state.lat) + (state.flying ? 5000 : 0);
  refreshMode();
}

function refreshMode() {
  mode.dataset.i18n = state.flying ? "marsFlight" : "marsGround";
  mode.textContent = i18n.t(mode.dataset.i18n);
  mode.setAttribute("aria-pressed", String(state.flying));
  for (const button of buttons) {
    if (button.dataset.key === "KeyQ" || button.dataset.key === "KeyE") button.hidden = !state.flying;
  }
  requestFrame();
}

function resize() {
  const density = Math.min(window.devicePixelRatio || 1, 1.5);
  const width = Math.round(canvas.clientWidth * density);
  const height = Math.round(canvas.clientHeight * density);
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
  if (view3d && sceneCanvas.width !== width) sceneCanvas.width = width;
  if (view3d && sceneCanvas.height !== height) sceneCanvas.height = height;
  requestFrame();
}

function setView(active) {
  view3d = active && Boolean(renderer3d);
  if (view3d) overview = false;
  sceneCanvas.hidden = !view3d;
  viewButton.setAttribute("aria-pressed", String(view3d));
  updateMapTools();
  resize();
}

function updateMapTools() {
  overviewButton.setAttribute("aria-pressed", String(overview));
  canvas.classList.toggle("mars-globe-active", overview);
  zoomIn.disabled = overview || zoomLevel === 0;
  zoomOut.disabled = overview || zoomLevel === zoomLevels.length - 1;
}

function changeZoom(direction) {
  zoomLevel = clamp(zoomLevel + direction, 0, zoomLevels.length - 1);
  if (zoomLevels[zoomLevel] >= 3.8 && view3d) setView(false);
  updateMapTools();
  requestFrame();
}

zoomIn.addEventListener("click", () => changeZoom(-1));
zoomOut.addEventListener("click", () => changeZoom(1));
overviewButton.addEventListener("click", () => {
  overview = !overview;
  globeCenter = null;
  if (overview) setView(false);
  updateMapTools();
  requestFrame();
});
canvas.addEventListener("pointerdown", (event) => {
  if (!overview || event.button !== 0 || globeDrag) return;
  canvas.setPointerCapture(event.pointerId);
  globeDrag = { id: event.pointerId, x: event.clientX, y: event.clientY };
});
canvas.addEventListener("pointermove", (event) => {
  if (globeDrag?.id !== event.pointerId || !overview) return;
  const sensitivity = 155 / Math.min(canvas.clientWidth, canvas.clientHeight);
  const center = globeCenter || state;
  globeCenter = {
    lon: wrap(center.lon - (event.clientX - globeDrag.x) * sensitivity, 360),
    lat: clamp(center.lat + (event.clientY - globeDrag.y) * sensitivity, -90, 90),
  };
  globeDrag.x = event.clientX;
  globeDrag.y = event.clientY;
  requestFrame();
});
for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
  canvas.addEventListener(type, (event) => { if (globeDrag?.id === event.pointerId) globeDrag = null; });
}
interactButton.addEventListener("click", handleMarsInteraction);
cancelButton.addEventListener("click", () => marsWorld.cancel(state));
viewButton.addEventListener("click", () => setView(!view3d));
sceneCanvas.addEventListener("webglcontextlost", () => {
  renderer3d = null;
  viewButton.hidden = true;
  setView(false);
});
mode.addEventListener("click", setMode);
window.addEventListener("keydown", (event) => {
  if (!relief || event.target.closest?.("select") || event.altKey || event.ctrlKey || event.metaKey) return;
  if (event.code === "KeyF" && !event.repeat) setMode();
  if (event.code === "Space" && !event.target.closest?.("button,a")) {
    event.preventDefault();
    if (!event.repeat) handleMarsInteraction();
    return;
  }
  if (!movementKeys.has(event.code)) return;
  event.preventDefault();
  keyboard.add(event.code);
  requestFrame();
});
window.addEventListener("keyup", (event) => keyboard.delete(event.code));
window.addEventListener("blur", () => { keyboard.clear(); pointers.clear(); previous = null; });
document.addEventListener("visibilitychange", requestFrame);
window.addEventListener("pagehide", () => { if (relief) marsWorld.save(state, true); });
for (const button of buttons) {
  button.addEventListener("pointerdown", (event) => {
    if (!relief || event.button !== 0) return;
    button.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, button.dataset.key);
    update(.06);
    requestFrame();
  });
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
    button.addEventListener(type, (event) => pointers.delete(event.pointerId));
  }
  button.addEventListener("click", (event) => {
    if (event.detail !== 0 || !relief) return;
    keyboard.add(button.dataset.key);
    update(.2);
    keyboard.delete(button.dataset.key);
    requestFrame();
  });
}
i18n.onChange(requestFrame);
new ResizeObserver(resize).observe(canvas);

(async () => {
  try {
    elevation = await loadMola(globalThis.marsMola4ppdGzip, MAP_WIDTH, MAP_HEIGHT);
    relief = buildRelief(elevation, MAP_WIDTH, MAP_HEIGHT);
    delete globalThis.marsMola4ppdGzip;
    const pos = marsWorld.init(heightAt);
    state.lon = wrap(pos.lon, 360);
    state.lat = clamp(pos.lat, -90, 90);
    state.flying = pos.flying === true;
    const ground = heightAt(state.lon, state.lat);
    state.altitude = state.flying ? Math.max(ground + 75, Number.isFinite(pos.altitude) ? pos.altitude : ground + 5000) : ground;
    refreshMode();
    mode.disabled = false;
    loading.hidden = true;
    coords.hidden = false;
    controls.hidden = false;
    objective.hidden = false;
    mapTools.hidden = false;
    updateMapTools();
    try {
      renderer3d = marsRelief3d.create(sceneCanvas);
      if (renderer3d) {
        viewButton.hidden = false;
        setView(true);
      }
    } catch (error) {
      console.error("Could not initialize 3D terrain", error);
    }
    resize();
    if (globalThis.marsMolaVallesGzip) {
      try {
        const values = await loadMola(globalThis.marsMolaVallesGzip, DETAIL.width, DETAIL.height);
        detailRelief = buildRelief(values, DETAIL.width, DETAIL.height, true);
        detailElevation = values;
        marsWorld.setTerrain(heightAt);
      } catch (error) {
        console.error("Could not load detailed MOLA terrain", error);
      } finally {
        delete globalThis.marsMolaVallesGzip;
      }
    }
  } catch (error) {
    loading.dataset.i18n = "marsError";
    loading.textContent = i18n.t("marsError");
    console.error("Could not load MOLA terrain", error);
  }
})();
