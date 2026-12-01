"use strict";

const marsRouting = (() => {
  const KM_PER_DEGREE = Math.PI * 3396 / 180;
  const RADIANS = Math.PI / 180;
  const ROVER_GRADE = .16;
  const ROUTE_DETOURS = [[0, 0], [.35, 0], [-.35, 0], [0, .35], [0, -.35], [.62, -.3], [-.48, .5]];
  const longitudeDelta = (from, to) => ((to - from + 540) % 360 + 360) % 360 - 180;

  function distance(a, b) {
    const latitude = (b.lat - a.lat) * RADIANS / 2;
    const longitude = longitudeDelta(a.lon, b.lon) * RADIANS / 2;
    const haversine = Math.sin(latitude) ** 2 + Math.cos(a.lat * RADIANS) * Math.cos(b.lat * RADIANS) * Math.sin(longitude) ** 2;
    return 2 * 3396 * Math.asin(Math.sqrt(Math.max(0, Math.min(1, haversine))));
  }

  function basis({ lon, lat }) {
    const x = lon * RADIANS;
    const y = lat * RADIANS;
    const cosX = Math.cos(x);
    const sinX = Math.sin(x);
    const cosY = Math.cos(y);
    const sinY = Math.sin(y);
    return {
      forward: [cosY * cosX, cosY * sinX, sinY],
      east: [-sinX, cosX, 0],
      north: [-sinY * cosX, -sinY * sinX, cosY],
    };
  }

  function coordinates([x, y, z]) {
    return {
      lon: (Math.atan2(y, x) / RADIANS + 360) % 360,
      lat: Math.atan2(z, Math.hypot(x, y)) / RADIANS,
    };
  }

  function surfacePoint(axes, east, north) {
    const length = Math.hypot(east, north);
    const radians = length / 3396;
    const along = Math.sin(radians) / (length || 1);
    const forward = Math.cos(radians);
    return coordinates(axes.forward.map((component, index) =>
      component * forward + (axes.east[index] * east + axes.north[index] * north) * along));
  }

  function tangentOffset(axes, position) {
    const { forward } = basis(position);
    const dot = (axis) => axis[0] * forward[0] + axis[1] * forward[1] + axis[2] * forward[2];
    const east = dot(axes.east);
    const north = dot(axes.north);
    const length = Math.hypot(east, north);
    const scale = 3396 * Math.atan2(length, dot(axes.forward)) / (length || 1);
    return { east: east * scale, north: north * scale };
  }

  function advance(from, east, north, kilometres, direction) {
    const axes = basis(from);
    const magnitude = Math.hypot(east, north);
    if (!magnitude || !kilometres) return { lon: from.lon, lat: from.lat, direction };
    const tangent = direction || axes.east.map((component, index) =>
      (component * east + axes.north[index] * north) / magnitude);
    const angle = kilometres / 3396;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const point = axes.forward.map((component, index) => cos * component + sin * tangent[index]);
    return {
      ...coordinates(point),
      direction: tangent.map((component, index) => cos * component - sin * axes.forward[index]),
    };
  }

  function probe(heightAt, from, to) {
    const length = distance(from, to);
    const steps = Math.max(1, Math.ceil(length / .7));
    const arc = length / 3396;
    const start = steps > 1 ? basis(from).forward : null;
    const end = steps > 1 ? basis(to).forward : null;
    let previous = heightAt(from.lon, from.lat);
    let peak = previous;
    let grade = 0;
    for (let index = 1; index <= steps; index++) {
      let point = to;
      if (index < steps) {
        const t = index / steps;
        const a = Math.sin((1 - t) * arc);
        const b = Math.sin(t * arc);
        point = coordinates(start.map((value, axis) => value * a + end[axis] * b));
      }
      const height = heightAt(point.lon, point.lat);
      peak = Math.max(peak, height);
      if (length) grade = Math.max(grade, Math.abs(height - previous) / (1000 * length / steps));
      previous = height;
    }
    return { grade, peak };
  }

  function curve([from, bend, to], t) {
    const inverse = 1 - t;
    return {
      lon: inverse * inverse * from.lon + 2 * inverse * t * bend.lon + t * t * to.lon,
      lat: inverse * inverse * from.lat + 2 * inverse * t * bend.lat + t * t * to.lat,
    };
  }

  function flatSite(heightAt, site) {
    let best = site;
    let lowest = Infinity;
    for (const latOffset of [0, -.04, .04, -.08, .08]) {
      for (const lonOffset of [0, -.04, .04, -.08, .08]) {
        const point = { ...site, lat: site.lat + latOffset, lon: site.lon + lonOffset };
        const grade = Math.max(...[[0, .02], [0, -.02], [.02, 0], [-.02, 0]].map(([east, north]) =>
          probe(heightAt, point, { lon: point.lon + east, lat: point.lat + north }).grade));
        const score = grade + Math.hypot(latOffset, lonOffset) * .28;
        if (score >= lowest) continue;
        lowest = score;
        best = point;
      }
    }
    return best;
  }

  function groundRoute(heightAt, [from, bend, to]) {
    let best = null;
    for (const [east, north] of ROUTE_DETOURS) {
      const control = { lon: bend.lon + east, lat: bend.lat + north };
      const count = Math.max(2, Math.ceil((distance(from, control) + distance(control, to)) / .6));
      const points = [{ ...from, cost: 0 }];
      for (let i = 1; i <= count; i++) {
        const next = curve([from, control, to], i / count);
        const previous = points.at(-1);
        const grade = probe(heightAt, previous, next).grade;
        if (grade > ROVER_GRADE) break;
        next.cost = previous.cost + distance(previous, next) * (1 + grade * 5);
        points.push(next);
      }
      if (points.length !== count + 1) continue;
      if (!best || points.at(-1).cost < best.at(-1).cost) best = points;
    }
    return best;
  }

  function alongRoad(road, t) {
    const end = road.length - 1;
    const cost = road[end].cost * t;
    let low = 0;
    let high = end;
    while (high - low > 1) {
      const middle = (low + high) >> 1;
      if (road[middle].cost <= cost) low = middle;
      else high = middle;
    }
    const a = road[low];
    const b = road[high];
    const step = b.cost === a.cost ? 0 : (cost - a.cost) / (b.cost - a.cost);
    return { lon: a.lon + (b.lon - a.lon) * step, lat: a.lat + (b.lat - a.lat) * step };
  }

  return { KM_PER_DEGREE, ROVER_GRADE, basis, advance, surfacePoint, tangentOffset, distance, probe, curve, flatSite, groundRoute, alongRoad };
})();
