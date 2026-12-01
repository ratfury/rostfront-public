"use strict";

const marsLife = (() => {
  function art(file) {
    const image = new Image();
    image.src = "assets/" + file;
    return image;
  }

  const images = {
    outpost: art("bauhof.webp"),
    solar: art("solarfeld.webp"),
    depot: art("rohstofflager.webp"),
    rover: art("truppentransporter.webp"),
    shuttle: art("frachter.webp"),
  };
  const labels = { outpost: "marsOutpost", solar: "marsSolar", depot: "marsDepot" };
  const starterSites = [
    { lon: 283.60, lat: -12.56, type: "outpost" },
    { lon: 286.42, lat: -13.27, type: "solar" },
    { lon: 287.27, lat: -10.73, type: "depot" },
  ];
  const starter = {
    sites: starterSites,
    roads: [
      [starterSites[0], { lon: 284.63, lat: -13.15 }, starterSites[1]],
      [starterSites[1], { lon: 287.62, lat: -12.40 }, starterSites[2]],
    ],
    air: [starterSites[2], { lon: 285.48, lat: -10.55 }, starterSites[0]],
    seed: 812,
  };
  const terrainGroups = new Map();
  let detailedTerrain;

  function fraction(seed) {
    return (seed >>> 0) / 4294967296;
  }

  function cellSeed(column, row) {
    let seed = Math.imul(column + 41, 0x9e3779b1) ^ Math.imul(row + 67, 0x85ebca77);
    seed = Math.imul(seed ^ (seed >>> 16), 0x7feb352d);
    return seed ^ (seed >>> 15);
  }

  function nearbyRelays(state, sourceHeight) {
    const groups = [starter];
    const column = Math.floor(state.lon / 6);
    const row = Math.floor((state.lat + 90) / 6);
    const radius = sourceHeight > 90 ? 2 : 1;
    for (let dy = -radius; dy <= radius; dy++) {
      const cy = row + dy;
      if (cy < 0 || cy >= 30) continue;
      for (let dx = -radius; dx <= radius; dx++) {
        const cx = (column + dx + 60) % 60;
        const seed = cellSeed(cx, cy);
        if (fraction(seed) < .33 || (cx >= 46 && cx <= 48 && cy >= 12 && cy <= 13)) continue;
        const lon = cx * 6 + 1.15 + fraction(cellSeed(cx + 13, cy)) * 2.4;
        const lat = cy * 6 - 90 + 1.2 + fraction(cellSeed(cx, cy + 14)) * 2.7;
        const outpost = { lon, lat, type: "outpost" };
        const station = { lon: lon + .9, lat: lat + .52, type: seed & 1 ? "solar" : "depot" };
        const route = [outpost, { lon: lon + .29, lat: lat + .61 }, station];
        groups.push({ sites: [outpost, station], roads: [route], air: seed & 2 ? route : null, seed });
      }
    }
    return groups;
  }

  function planGroup(group, heightAt) {
    const saved = terrainGroups.get(group.seed);
    if (saved) return saved;
    const relocated = new Map(group.sites.map((site) => [site, marsRouting.flatSite(heightAt, site)]));
    const relocate = (route) => route.map((waypoint) => relocated.get(waypoint) || waypoint);
    const roads = group.roads.map((route) => marsRouting.groundRoute(heightAt, relocate(route))).filter(Boolean);
    const flight = group.air || (!roads.length && group.roads[0]);
    const result = {
      sites: [...relocated.values()],
      roads,
      air: flight ? relocate(flight) : null,
      seed: group.seed,
    };
    if (terrainGroups.size >= 70) terrainGroups.delete(terrainGroups.keys().next().value);
    terrainGroups.set(group.seed, result);
    return result;
  }

  function draw(ctx, state, time, project, width, height, sourceHeight, heightAt, detailed) {
    if (detailedTerrain !== detailed) {
      terrainGroups.clear();
      detailedTerrain = detailed;
    }
    const density = width / Math.max(1, ctx.canvas.clientWidth);
    const iconScale = Math.min(1, 49 / sourceHeight) * density;
    const showVehicles = sourceHeight < 155;
    const showLabels = sourceHeight < 88;
    const inView = ({ x, y }, margin = 45 * density) => x >= -margin && x <= width + margin && y >= -margin && y <= height + margin;

    function sprite(image, x, y, size, angle = 0) {
      if (!image.naturalWidth) return;
      const height = size * image.naturalHeight / image.naturalWidth;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.drawImage(image, -size / 2, -height / 2, size, height);
      ctx.restore();
    }

    function position(route, progress, airborne) {
      const t = (1 - Math.cos(progress * Math.PI * 2)) / 2;
      return airborne ? marsRouting.curve(route, t) : marsRouting.alongRoad(route, t);
    }

    function moving(route, cycle, seed, airborne) {
      const phase = time / cycle + fraction(seed);
      const current = position(route, phase, airborne);
      const point = project(current.lon, current.lat);
      if (!inView(point)) return;
      const previous = position(route, phase - .003, airborne);
      const behind = project(previous.lon, previous.lat);
      const heading = Math.atan2(point.y - behind.y, point.x - behind.x);
      if (!airborne) {
        for (let index = 5; index > 0; index--) {
          const positionBehind = position(route, phase - index * .008, false);
          const dust = project(positionBehind.lon, positionBehind.lat);
          ctx.beginPath();
          ctx.ellipse(dust.x, dust.y + 2 * iconScale, (2 + index * .62) * iconScale,
            (1 + index * .33) * iconScale, heading, 0, Math.PI * 2);
          ctx.fillStyle = "rgba(227,177,116," + (.24 / index) + ")";
          ctx.fill();
        }
      }
      let lift = 0;
      if (airborne) {
        const future = position(route, phase + .034, true);
        const local = heightAt(current.lon, current.lat);
        const { peak } = marsRouting.probe(heightAt, current, future);
        lift = (9 + Math.min(9, (peak - local) / 650)) * iconScale;
      }
      ctx.fillStyle = "#1c141590";
      ctx.beginPath();
      ctx.ellipse(point.x + 3 * iconScale, point.y + 4 * iconScale, 7 * iconScale, 3 * iconScale, heading, 0, Math.PI * 2);
      ctx.fill();
      sprite(airborne ? images.shuttle : images.rover, point.x, point.y - lift,
        (airborne ? 12 : 18) * iconScale, heading + (airborne ? Math.PI / 2 : 0));
      if (airborne) {
        ctx.fillStyle = "#f4ce98";
        ctx.fillRect(point.x - iconScale, point.y - lift - iconScale, 2 * iconScale, 2 * iconScale);
      }
    }

    const groups = nearbyRelays(state, sourceHeight)
      .filter(({ sites }) => sites.some(({ lon, lat }) => inView(project(lon, lat), 130 * density)))
      .map((group) => planGroup(group, heightAt));
    ctx.save();
    for (const { roads } of groups) {
      if (!showVehicles) continue;
      for (const route of roads) {
        const from = project(route[0].lon, route[0].lat);
        const to = project(route.at(-1).lon, route.at(-1).lat);
        if (Math.abs(to.x - from.x) > width * 2) continue;
        ctx.beginPath();
        ctx.moveTo(from.x, from.y);
        const stride = Math.max(1, Math.floor(route.length / 45));
        for (let index = stride; index < route.length - 1; index += stride) {
          const point = project(route[index].lon, route[index].lat);
          ctx.lineTo(point.x, point.y);
        }
        ctx.lineTo(to.x, to.y);
        ctx.strokeStyle = "#e7bb8b51";
        ctx.lineWidth = Math.max(1, iconScale);
        ctx.stroke();
      }
    }

    for (const { sites, roads, air, seed } of groups) {
      for (const site of sites) {
        const point = project(site.lon, site.lat);
        if (!inView(point)) continue;
        ctx.beginPath();
        ctx.ellipse(point.x, point.y + 4 * iconScale, 19 * iconScale, 9 * iconScale, 0, 0, Math.PI * 2);
        ctx.fillStyle = "#38281dcc";
        ctx.fill();
        sprite(images[site.type], point.x, point.y, 30 * iconScale);
        const intensity = .75 + .2 * Math.sin(time * 2.8 + site.lon);
        ctx.beginPath();
        ctx.arc(point.x + 10 * iconScale, point.y + 4 * iconScale, 2 * iconScale, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(255,215,146," + intensity + ")";
        ctx.fill();
        if (showLabels) {
          ctx.font = "600 " + Math.round(10 * density) + "px system-ui, sans-serif";
          const title = i18n.t(labels[site.type]);
          const labelWidth = ctx.measureText(title).width + 9 * density;
          const y = point.y + 17 * iconScale;
          ctx.fillStyle = "#171b17e8";
          ctx.fillRect(point.x - labelWidth / 2, y, labelWidth, 16 * density);
          ctx.fillStyle = "#ffe4ba";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(title, point.x, y + 8 * density);
        }
      }
      if (!showVehicles) continue;
      roads.forEach((route, index) => moving(route, 28 + index * 6, seed + index * 70117123, false));
      if (air) moving(air, 34, seed + 1926625931, true);
    }
    ctx.restore();
  }

  return { draw };
})();
