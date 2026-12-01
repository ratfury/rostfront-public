"use strict";

const marsWorld = (() => {
  const SAVE = "rostfront.mars.expedition.v1";
  const RANGE = 6;
  const MAX_INTERACTION_ALTITUDE = 450;
  const outpost = { id: "outpost-07", lon: 284.6, lat: -12.7, type: "outpost" };
  const names = { outpost: "title", survey: "worldSurvey", depot: "worldDepot", delivery: "worldDelivery" };
  const sectors = new Map();
  let active;
  let completed = new Set();
  let heightAt;
  let cachedFocus;
  let visibleSites = [];
  let message = null;
  let lastSaved = "";
  let lastSaveAt = -Infinity;

  function read(key) {
    try {
      return JSON.parse(localStorage.getItem(key));
    } catch {
      return null;
    }
  }

  function save(state, force = false) {
    const now = performance.now();
    if (!force && now - lastSaveAt < 1000) return;
    lastSaveAt = now;
    const value = JSON.stringify({
      position: { lon: state.lon, lat: state.lat, altitude: state.altitude, flying: state.flying },
      active, completed: [...completed],
    });
    if (value === lastSaved) return;
    try {
      localStorage.setItem(SAVE, value);
      lastSaved = value;
    } catch {
      // The expedition remains available for the current page.
    }
  }

  function setTerrain(elevation) {
    heightAt = elevation;
    sectors.clear();
    cachedFocus = null;
  }

  function init(elevation) {
    setTerrain(elevation);
    const saved = read(SAVE);
    const mission = saved?.active;
    if (mission?.type === "survey" && typeof mission.site === "string" && Number.isFinite(mission.seconds)) {
      active = { ...mission, seconds: Math.max(0, Math.min(3, mission.seconds)) };
    } else if (mission?.type === "cargo" && typeof mission.from === "string" && typeof mission.site === "string") {
      active = { ...mission };
    }
    completed = new Set(Array.isArray(saved?.completed) ? saved.completed.filter((id) => typeof id === "string") : []);
    const position = saved?.position || read("rostfront.mars.position");
    return Number.isFinite(position?.lon) && Number.isFinite(position?.lat) ? position : outpost;
  }

  function point(id, type, lon, lat) {
    return marsRouting.flatSite(heightAt, { id, type, lon, lat });
  }

  function sector(column, row) {
    const id = column + ":" + row;
    if (sectors.has(id)) return sectors.get(id);
    let result;
    if (id === "47:12") {
      result = [
        outpost,
        point("47:12:survey", "survey", 284.96, -12.39),
        point("47:12:depot", "depot", 283.60, -12.56),
        point("47:12:delivery", "delivery", 286.42, -13.27),
      ];
    } else {
      const seed = Math.imul(column + 13, 73856093) ^ Math.imul(row + 29, 19349663);
      const west = column * 6 + 1.2 + ((seed >>> 0) % 103) / 100;
      const south = row * 6 - 90 + 1.45 + ((seed >>> 8) % 111) / 100;
      result = [
        point(id + ":survey", "survey", west + 1.1, south + .94),
        point(id + ":depot", "depot", west, south + .2),
        point(id + ":delivery", "delivery", west + 1.6, south),
      ];
    }
    if (sectors.size >= 45) sectors.delete(sectors.keys().next().value);
    sectors.set(id, result);
    return result;
  }

  function siteById(id) {
    if (id === outpost.id) return outpost;
    const found = /^(\d+):(\d+):(survey|depot|delivery)$/.exec(id || "");
    if (!found || +found[1] >= 60 || +found[2] >= 30) return null;
    return sector(+found[1], +found[2]).find((site) => site.id === id) || null;
  }

  function nearby(state) {
    const column = Math.floor(state.lon / 6);
    const row = Math.min(29, Math.floor((state.lat + 90) / 6));
    const focus = column + ":" + row;
    if (focus === cachedFocus) return visibleSites;
    cachedFocus = focus;
    visibleSites = [];
    for (let dy = -1; dy <= 1; dy++) {
      if (row + dy < 0 || row + dy >= 30) continue;
      for (let dx = -1; dx <= 1; dx++) visibleSites.push(...sector((column + dx + 60) % 60, row + dy));
    }
    return visibleSites;
  }

  function usable(site) {
    if (site.type === "survey") return !completed.has(site.id);
    if (site.type === "depot") return !completed.has(site.id + ":cargo");
    return site.type === "outpost";
  }

  function closest(state) {
    let candidate = null;
    let distance = RANGE;
    for (const site of nearby(state)) {
      if (!usable(site) && site.id !== active?.site) continue;
      const gap = marsRouting.distance(state, site);
      if (gap > distance) continue;
      distance = gap;
      candidate = site;
    }
    return candidate;
  }

  function canInteract(state) {
    return !state.flying || state.altitude - heightAt(state.lon, state.lat) <= MAX_INTERACTION_ALTITUDE;
  }

  function action(state) {
    const site = closest(state);
    if (!site || !canInteract(state)) return null;
    if (site.type === "outpost") return { key: "worldEnter", site };
    if (active) {
      return active.type === "cargo" && active.site === site.id ? { key: "worldUnload", site } : null;
    }
    return { key: site.type === "survey" ? "worldScan" : "worldLoad", site };
  }

  function interact(state) {
    const available = action(state);
    if (!available) return null;
    const { key, site } = available;
    if (key === "worldEnter") {
      save(state, true);
      return "campaign";
    }
    message = null;
    if (key === "worldScan") active = { type: "survey", site: site.id, seconds: 0 };
    if (key === "worldLoad") {
      const target = siteById(site.id.replace(/:depot$/, ":delivery"));
      if (!target) return null;
      active = { type: "cargo", from: site.id, site: target.id };
    }
    if (key === "worldUnload") complete(active.from + ":cargo");
    save(state, true);
    return key;
  }

  function complete(id) {
    completed.add(id);
    message = active.type === "survey" ? "worldScanDone" : "worldCargoDone";
    active = null;
  }

  function tick(state, dt) {
    if (active?.type !== "survey") return;
    const site = siteById(active.site);
    if (!site || !canInteract(state) || marsRouting.distance(state, site) > RANGE) return;
    active.seconds += dt;
    if (active.seconds >= 3) {
      complete(site.id);
      save(state, true);
    }
  }

  function cancel(state) {
    active = null;
    message = null;
    save(state, true);
  }

  function getStatus(state) {
    const available = action(state);
    const target = active && siteById(active.site);
    if (target) {
      const gap = marsRouting.distance(state, target);
      let instruction = active.type === "survey" ? (gap <= RANGE ? "worldScanning" : "worldReturnScan") : "worldTransport";
      if (gap <= RANGE && !canInteract(state)) instruction = "worldGoLower";
      return { title: names[target.type], instruction, gap, available, canCancel: true,
        progress: active.type === "survey" ? Math.min(1, active.seconds / 3) : null };
    }
    const local = closest(state);
    return {
      title: local ? names[local.type] : "worldExplore",
      instruction: message || (local && !canInteract(state) ? "worldGoLower" : local ? "worldNearby" : "worldSeek"),
      available, canCancel: false, gap: null, progress: null,
    };
  }

  function draw(ctx, state, project, width, height, overview) {
    const target = active && siteById(active.site);
    const missionSites = overview ? [outpost] : nearby(state).filter((site) => usable(site) || site.type === "delivery");
    const markers = target && !missionSites.includes(target) ? [...missionSites, target] : missionSites;
    const scale = width / Math.max(1, ctx.canvas.clientWidth);
    ctx.save();
    ctx.textBaseline = "middle";
    ctx.font = "700 " + 10 * scale + "px system-ui, sans-serif";
    for (const site of markers) {
      const { x, y } = project(site.lon, site.lat);
      if (!Number.isFinite(x) || !Number.isFinite(y) || x < -30 || x > width + 30 || y < -30 || y > height + 30) continue;
      const activeSite = target?.id === site.id;
      const radius = (activeSite ? 7 : 4) * scale;
      const color = activeSite ? "#ffd078" : site.type === "outpost" ? "#ffb87b" : site.type === "survey" ? "#a4dbef" : "#b5f2ce";
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fillStyle = "#141b1be8";
      ctx.fill();
      ctx.strokeStyle = color;
      ctx.lineWidth = 2 * scale;
      ctx.stroke();
      if (overview && !activeSite) continue;
      const title = i18n.t(names[site.type]);
      const labelWidth = ctx.measureText(title).width + 8 * scale;
      const left = Math.min(width - labelWidth - 4 * scale, x + radius + 4 * scale);
      ctx.fillStyle = "#101817e8";
      ctx.fillRect(left, y - 16 * scale, labelWidth, 14 * scale);
      ctx.fillStyle = color;
      ctx.fillText(title, left + 4 * scale, y - 9 * scale);
    }
    ctx.restore();
  }

  return { init, setTerrain, save, tick, interact, cancel, getStatus, draw };
})();
