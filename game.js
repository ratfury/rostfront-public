"use strict";

const canvas = document.getElementById("battlefield");
const ctx = canvas.getContext("2d");
const minimap = document.getElementById("minimap");
const mapCtx = minimap.getContext("2d");
const mapFog = document.createElement("canvas");
mapFog.width = minimap.width;
mapFog.height = minimap.height;
const fogCtx = mapFog.getContext("2d");
const ui = Object.fromEntries([
  "language", "restart", "retry", "relay-button", "result", "result-label", "result-title", "result-detail",
  "health", "health-value", "shield", "shield-value", "hostiles", "capture", "capture-label", "capture-value", "status",
  "objective-title", "objective-detail", "deploy-yard", "pack-yard", "manual-fire", "base-controls", "base-resources", "iron-value", "minerals-value", "power-value",
  "relay-health-row", "relay-health-value", "build-solar", "build-ironMine", "build-mineralMine", "build-workshop",
  "build-storage", "build-outpost", "outpost-status", "storage-status", "power-status", "repair-solar", "demolish-buildings", "confirm-demolition",
  "cancel-placement", "confirm-placement",
  "patrol", "patrol-hint", "banter-caption", "build-tower", "tower-upgrades", "tower-flak", "tower-autogun", "tower-rocket",
  "produce-mech", "produce-infantry", "produce-engineer", "produce-transport", "produce-harvester", "produce-weapons", "unit-hint", "harvest-hint", "unload", "clear-selection",
].map((id) => [id, document.getElementById(id)]));

const WORLD = { w: 2500, h: 1400 };
const CAMP = { x: 1370, y: 240 };
const ROAD_START = [-20, 560];
const ROAD_CURVES = [
  [95, 501, 171, 463, 290, 449],
  [460, 428, 546, 371, 660, 359],
  [824, 342, 837, 386, 853, 213],
];
const ROAD_WIDTH = 49;
const TRANSPORT_ROAD_SPEED = 1.3;
const RELAY = { x: CAMP.x + 857, y: CAMP.y + 198, radius: 61 };
const RELAY_APPROACH = { x: RELAY.x, y: RELAY.y + 49 };
// Physical launch pad near the relay, clear of walls and the mission-02 platforms.
const LAUNCH_PAD = { x: RELAY.x + 150, y: RELAY.y - 155, radius: 46 };
const LAUNCH_VIEW_RADIUS = 212;
const LIFTOFF_TIME = 3;
// The human freighter evacuates on its own once Relay 07 is captured; the player
// never has to fund or trigger the launch.
const EVAC_TIME = 16;
const START = { x: 260, y: 1060 };
const CHECKPOINT_KEY = "rostfront.checkpoint";
const CHECKPOINT_VERSION = 1;
// Session-local fallback when localStorage is unavailable or quota-exceeded.
let memoryCheckpoint = null;
const MISSION_ZONES = [
  { x: RELAY.x - 192, y: RELAY.y - 9, radius: 85 },
  { x: RELAY.x + 125, y: RELAY.y + 118, radius: 85 },
];
const RAIL_START = [-230, 868];
const RAIL_CURVES = [
  [-60, 868, 90, 854, 256, 830], [470, 799, 520, 780, 632, 780],
  [760, 780, 885, 794, 955, 741], [1038, 680, 1026, 642, 1138, 651],
  [1252, 660, 1232, 580, 1294, 516], [1350, 456, 1400, 433, 1505, 430],
  [1650, 426, 1730, 390, 1854, 411], [1910, 421, 1940, 429, 1988, 429],
  [2007, 429, 2024, 429, 2041, 429], [2060, 429, 2072, 437, 2072, 463],
  [2072, 484, 2072, 496, 2072, 511], [2072, 538, 2088, 556, 2136, 556],
  [2280, 556, 2480, 556, WORLD.w + 230, 556],
];
const TRAIN_INTERVAL = 34;
const TRAIN_DWELL = 6;
const TRAIN_HULL = 230;
const TRAIN_CLEARANCE = 206;
const TRAIN_BRAKING = 14;
const TRAIN_SERVICE_BRAKING = 100;
const TRAIN_INFANTRY_CLEARANCE = 17;
// Distance from the locomotive centre to its front buffer; trains stop this far
// short of a damaged rail section so the engine nose never enters the gap.
const TRAIN_NOSE = 50;
const TRAIN_CONTACT_SPEED = 28;
const RAIL_VEHICLE_HALF_LENGTH = 16;
const TRAIN_CRUISE_SPEED = 86;
const TRAIN_ACCELERATION = TRAIN_CRUISE_SPEED / 2.4;
const STATION_WAVES = [
  [{ x: 1911, y: 325, platform: 0 }, { x: 2405, y: 689, platform: 1 }],
  [{ x: 2015, y: 221, platform: 0 }, { x: 2483, y: 429, platform: 1 }, { x: 2249, y: 715, platform: 1 }],
];
const STATION_WAVE_WARNING = 6;
const SUBSTATIONS = [
  { x: 1840, y: 812, radius: 85 },
  { x: 2110, y: 905, radius: 85 },
  { x: 2360, y: 1005, radius: 85 },
];
const substationSites = SUBSTATIONS.map(substationSpriteBounds);
const STRONG_HULL = 95;
const REINFORCE_INTERVAL = 40;
const MAX_ACTIVE_RAIDS = 12;
const CELL = 26;
const COLS = Math.ceil(WORLD.w / CELL);
const ROWS = Math.ceil(WORLD.h / CELL);
const STEP_LENGTH = 21;
const MAX_PARTICLES = 260;
const PLAYER_SCALE = 1.32;
const PLAYER_BARREL = { forward: 24, sideways: 10 };
const PLAYER_HULL = 100;
const PLAYER_SHIELD = 65;
const GUARD_HULL = 45;
const RAID_HULL = 75;
const FORMATION_SPACING = 52;
const RELAY_HULL = 130;
const RELAY_POWER = 3;
const SUBSTATION_POWER = 3;
const TRANSPORT_CAPACITY = 4;
const BOARDING_RANGE = 33;
const WORKSHOP_DOOR = { startY: -18, openingY: -6, apronY: 46 };
// Half-width clearance each produced unit needs in front of the workshop door.
const WORKSHOP_EXIT_RADIUS = { infantry: 14, mech: 20, transport: 30, harvester: 32 };
const UNIT_TYPES = {
  mech: { hp: PLAYER_HULL, shield: PLAYER_SHIELD, speed: 145, range: 167, damage: 15, interval: .36, iron: 25, minerals: 30, power: 1, time: 4, label: "produceMech" },
  infantry: { hp: 24, shield: 0, speed: 116, range: 125, damage: 5, interval: .51, iron: 5, minerals: 3, power: .25, time: 1.8, limit: 12, label: "produceInfantry" },
  engineer: { hp: 28, shield: 0, speed: 110, range: 0, damage: 0, iron: 12, minerals: 6, power: .25, time: 2.4, label: "produceEngineer" },
  transport: { hp: 85, shield: 25, speed: 192, range: 0, damage: 0, iron: 30, minerals: 12, power: .5, time: 3, limit: 3, label: "produceTransport" },
  harvester: { hp: 100, shield: 0, speed: 151, range: 0, damage: 0, iron: 25, minerals: 12, power: .5, time: 3.4, label: "produceHarvester" },
};
const WEAPON_KIT = { iron: 40, minerals: 20, power: 0, time: 4, label: "produceWeapons" };
const WORKSHOP_PRODUCTS = { ...UNIT_TYPES, weapons: WEAPON_KIT };
const RESOURCE_RADIUS = 42;
const PIPELINE_LIMIT = 620;
const OUTPOST_STORAGE = { iron: 120, minerals: 90 };
// Railway clearance: rail bed half-width (20) plus the drawn line/shadow (8).
const RAIL_CLEARANCE = 30;
// The railway is split into short contiguous sections that can be damaged and
// repaired independently. Lengths are measured along the track (railPoint).
const RAIL_SECTION_LENGTH = 64;
const RAIL_SECTION_HP = 60;
const RAIL_REPAIR_TIME = 4;
const RAIL_REPAIR_RANGE = 40;
const HARVEST_CAPACITY = 36;
const SOLAR_REPAIR_TIME = 6;
const SURVEY_RADIUS = 95;
const BASE_STORAGE = { iron: 120, minerals: 90 };
const WAREHOUSE_STORAGE = { iron: 240, minerals: 180 };
const VISION_RADIUS = 278;
// Ground dimensions exclude the roof overhangs drawn by the sprites.
const BUILDING_FOOTPRINTS = {
  yard: [84, 66], solar: [86, 38], ironMine: [62, 52],
  mineralMine: [63, 53], workshop: [86, 62], storage: [82, 58], tower: [50, 42], relay: [63, 51],
  outpost: [70, 56],
};
const STRUCTURE_HULL = { yard: 220, solar: 68, ironMine: 100, mineralMine: 100, workshop: 150, storage: 145, tower: 125, relay: RELAY_HULL, ruin: 65, outpost: 120 };
const FACILITIES = {
  solar: { x: -82, y: -70, cost: 20, power: 6, color: "#7bcde4" },
  ironMine: { resource: "iron", cost: 15, power: -1, color: "#ffba78" },
  mineralMine: { resource: "minerals", cost: 20, power: -1, color: "#c5a6eb" },
  workshop: { x: 82, y: 70, cost: 30, power: -2, color: "#aaf2c9" },
  storage: { x: -84, y: 56, cost: 55, power: -1, color: "#c5d6a5" },
  outpost: { cost: 45, power: 0, color: "#ffd87a" },
  tower: { cost: 35, power: -1, color: "#e9c889" },
};
const TOWER_MODES = {
  sentry: { label: "tower", range: 167, damage: 8, interval: .75, radius: 0, color: "#ffe0a2", power: 0 },
  flak: { label: "towerFlak", range: 194, damage: 16, interval: 1.15, radius: 48, color: "#ffd288", power: 1, iron: 30, minerals: 15 },
  autogun: { label: "towerAutogun", range: 200, damage: 9, interval: .24, radius: 0, color: "#ffc27d", power: 1, iron: 35, minerals: 10 },
  rocket: { label: "towerRocket", range: 264, damage: 38, interval: 2.2, radius: 35, color: "#ff906d", power: 2, iron: 45, minerals: 24 },
};
const choiceLabels = Object.fromEntries([
  ...Object.keys(FACILITIES).map((type) => "build-" + type),
  ...Object.keys(WORKSHOP_PRODUCTS).map((type) => "produce-" + type),
].map((id) => [id, {
  name: document.getElementById(id + "-name"),
  detail: document.getElementById(id + "-detail"),
}]));
const campWalls = [
  { x: 312, y: 380, w: 87, h: 49, kind: "rock" },
  { x: 505, y: 235, w: 108, h: 60, kind: "rock" },
  { x: 635, y: 446, w: 111, h: 51, kind: "rock" },
  { x: 724, y: 109, w: 250, h: 18, kind: "wall" },
  { x: 724, y: 128, w: 17, h: 138, kind: "wall" },
  { x: 957, y: 128, w: 17, h: 138, kind: "wall" },
  { x: 741, y: 249, w: 51, h: 17, kind: "wall" },
  { x: 907, y: 249, w: 50, h: 17, kind: "wall" },
  { x: 746, y: 145, w: 40, h: 40, kind: "crate" },
  { x: 907, y: 150, w: 41, h: 34, kind: "crate" },
].map((wall) => ({ ...wall, x: wall.x + CAMP.x, y: wall.y + CAMP.y }));
const abandonedCamps = [
  { x: 505, y: 920, angle: -.16, name: "surveyCamp" },
  { x: 1140, y: 456, angle: .23, name: "relayCamp", art: "radioStation" },
  { x: 2015, y: 1063, angle: -.31, name: "haulCamp" },
];
const dryChannels = [
  { width: 79, start: [-40, 350], bends: [
    [153, 295, 308, 344, 431, 437],
    [535, 518, 437, 640, 622, 703],
    [826, 773, 910, 618, 1114, 701],
    [1312, 782, 1400, 946, 1588, 934],
    [1794, 919, 1775, 1072, 1954, 1135],
    [2180, 1212, 2260, 1365, 2410, 1441],
  ] },
  { width: 36, start: [65, 1440], bends: [
    [155, 1341, 84, 1253, 112, 1143],
    [143, 1026, 124, 968, 223, 898],
    [320, 828, 506, 900, 622, 703],
  ] },
  { width: 29, start: [1250, -20], bends: [
    [1296, 122, 1146, 203, 1213, 328],
    [1302, 493, 1170, 587, 1114, 701],
  ] },
];
const walls = [
  ...campWalls,
  { x: 100, y: 650, w: 176, h: 62, kind: "rock" },
  { x: 409, y: 1109, w: 118, h: 70, kind: "rock" },
  { x: 490, y: 449, w: 130, h: 118, kind: "rock" },
  { x: 710, y: 881, w: 192, h: 91, kind: "rock" },
  { x: 911, y: 303, w: 215, h: 81, kind: "rock" },
  { x: 1055, y: 727, w: 140, h: 170, kind: "rock" },
  { x: 1120, y: 1110, w: 223, h: 70, kind: "rock" },
  { x: 1340, y: 555, w: 142, h: 87, kind: "rock" },
  { x: 1427, y: 820, w: 194, h: 81, kind: "rock" },
  { x: 1675, y: 163, w: 190, h: 76, kind: "rock" },
  { x: 1797, y: 914, w: 163, h: 90, kind: "rock" },
  { x: 2096, y: 1110, w: 190, h: 88, kind: "rock" },
  { x: 2324, y: 722, w: 118, h: 115, kind: "rock" },
];
const keys = new Set();
const BANTER_CHEAT = "mechwitz";
let banterCheatProgress = 0;
const movement = {
  w: [0, -1], arrowup: [0, -1], s: [0, 1], arrowdown: [0, 1],
  a: [-1, 0], arrowleft: [-1, 0], d: [1, 0], arrowright: [1, 0],
};
const camera = { width: 0, height: 0, dpr: 1, scale: 1, x: 0, y: 0 };
let state;
let previous = 0;
let hudFrame = 0;
let selectionGesture = null;
let minimapPointer = null;
const surveyed = { viewport: null, position: null, terrain: null, result: null, fogRevision: -1, railRevision: -1 };
const clamp = (n, low, high) => Math.min(high, Math.max(low, n));
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const angle = (a, b) => Math.atan2(b.y - a.y, b.x - a.x);
const onField = (unit) => unit.hp > 0 && !unit.carrier;
const isInfantry = (unit) => unit.type === "infantry" || unit.type === "engineer";

function cubicPoint([x, y], [ax, ay, bx, by, endX, endY], t) {
  const rest = 1 - t;
  return [
    rest ** 3 * x + 3 * rest ** 2 * t * ax + 3 * rest * t ** 2 * bx + t ** 3 * endX,
    rest ** 3 * y + 3 * rest ** 2 * t * ay + 3 * rest * t ** 2 * by + t ** 3 * endY,
  ];
}

const STATION_TRACK = [RAIL_START];
const railDistances = [0];
for (const curve of RAIL_CURVES) {
  const origin = STATION_TRACK.at(-1);
  const [a, b, c, d, x, y] = curve;
  const steps = Math.max(4, Math.ceil((Math.hypot(a - origin[0], b - origin[1]) +
    Math.hypot(c - a, d - b) + Math.hypot(x - c, y - d)) / 9));
  for (let step = 1; step <= steps; step++) {
    const point = cubicPoint(origin, curve, step / steps);
    const previous = STATION_TRACK.at(-1);
    railDistances.push(railDistances.at(-1) + Math.hypot(point[0] - previous[0], point[1] - previous[1]));
    STATION_TRACK.push(point);
  }
}
const railLength = railDistances.at(-1);
const trainStops = [RAIL_START[0], 2000, 2320, WORLD.w + 230].map((x) => {
  let index = 0;
  while (index < STATION_TRACK.length - 1 && STATION_TRACK[index][0] < x) index++;
  return railDistances[index];
});
const trainLegs = trainStops.slice(1).map((end, index) => {
  const start = trainStops[index];
  return { start, end, duration: (end - start) / 86 + 2.4 };
});

function railPoint(offset) {
  const along = clamp(offset, 0, railLength);
  let low = 0;
  let high = railDistances.length - 1;
  while (high - low > 1) {
    const middle = (low + high) >> 1;
    if (railDistances[middle] <= along) low = middle;
    else high = middle;
  }
  const [x, y] = STATION_TRACK[low];
  const [nextX, nextY] = STATION_TRACK[high];
  const fraction = (along - railDistances[low]) / (railDistances[high] - railDistances[low]);
  return { x: x + (nextX - x) * fraction, y: y + (nextY - y) * fraction, angle: Math.atan2(nextY - y, nextX - x) };
}

// Measure distance along the rail at the nearest point within clearance.
function railOffsetNear({ x, y }, clearance) {
  let offset = null;
  let nearest = clearance;
  const start = Math.max(0, railIndexAtX(x - clearance) - 1);
  for (let i = start; i < STATION_TRACK.length - 1; i++) {
    const [ax, ay] = STATION_TRACK[i];
    if (ax > x + clearance) break;
    const [bx, by] = STATION_TRACK[i + 1];
    const dx = bx - ax;
    const dy = by - ay;
    const length2 = dx * dx + dy * dy || 1;
    const t = clamp(((x - ax) * dx + (y - ay) * dy) / length2, 0, 1);
    const px = ax + dx * t;
    const py = ay + dy * t;
    const gap = Math.hypot(x - px, y - py);
    if (gap < nearest) {
      nearest = gap;
      offset = railDistances[i] + (railDistances[i + 1] - railDistances[i]) * t;
    }
  }
  return offset;
}

function makeRailSections() {
  const sections = [];
  for (let start = 0; start < railLength; start += RAIL_SECTION_LENGTH) {
    const end = Math.min(railLength, start + RAIL_SECTION_LENGTH);
    const centre = railPoint((start + end) / 2);
    sections.push({
      rail: true, start, end, hp: RAIL_SECTION_HP, maxHp: RAIL_SECTION_HP,
      flash: 0, broken: false, x: centre.x, y: centre.y,
    });
  }
  return sections;
}

function trainDistanceAt(elapsed) {
  for (const [index, { start, end, duration }] of trainLegs.entries()) {
    if (elapsed < duration) {
      const ramp = Math.min(2.4, duration / 2);
      const remaining = duration - elapsed;
      const travel = duration - ramp;
      const covered = elapsed < ramp ? elapsed ** 2 / (2 * ramp) :
        remaining < ramp ? travel - remaining ** 2 / (2 * ramp) : elapsed - ramp / 2;
      return start + (end - start) * covered / travel;
    }
    elapsed -= duration;
    if (index < trainLegs.length - 1) {
      if (elapsed < TRAIN_DWELL) return end;
      elapsed -= TRAIN_DWELL;
    }
  }
  return null;
}

function makeTrain(id, position, hp = TRAIN_HULL, speed = 0) {
  const train = { id, position, hp, speed, nextEmission: 0 };
  train.parts = trainCars.map(({ offset, width }) => ({ train, offset, width, hp, flash: 0 }));
  positionTrain(train);
  return train;
}

function positionTrain(train) {
  for (const part of train.parts) Object.assign(part, railPoint(train.position - part.offset));
}

function tickRailTraffic(dt) {
  const trains = state.railTrains;
  const sections = state.railSections || [];
  for (const section of sections) section.flash = Math.max(0, section.flash - dt);
  // Offsets where a damaged (gapped) section begins, sorted front to back.
  const damaged = sections.filter((section) => section.hp <= 0);
  const engineNose = trainCars[0].width / 2;
  const lastCar = trainCars.at(-1);
  const tail = lastCar.offset + lastCar.width / 2;
  const trackLimit = (position) => {
    const gap = damaged.find((section) => section.end > position - tail);
    return gap ? Math.max(position, gap.start - TRAIN_NOSE) : railLength;
  };
  const latest = Math.floor(state.time / TRAIN_INTERVAL);
  if (!state.railClosed) {
    for (const id of [latest - 1, latest]) {
      if (id < 0 || trains.some((train) => train.id === id)) continue;
      const position = trainDistanceAt(state.time - id * TRAIN_INTERVAL);
      if (position === null) continue;
      const previousTrain = trains.at(-1);
      const entryLimit = previousTrain ? previousTrain.position - TRAIN_CLEARANCE : railLength;
      if (entryLimit < 0) continue;
      trains.push(makeTrain(id, Math.min(position, entryLimit, trackLimit(0))));
    }
  }
  const blockers = [];
  const infantry = [];
  if (dt && trains.length && !state.result) {
    for (const unit of [...state.units, ...state.guards]) {
      if (!onField(unit)) continue;
      const onFoot = isInfantry(unit);
      const offset = railOffsetNear(unit, onFoot ? TRAIN_INFANTRY_CLEARANCE : RAIL_CLEARANCE);
      if (offset === null) continue;
      if (onFoot) infantry.push({ unit, offset });
      else blockers.push({ unit, offset });
    }
  }
  let limit = railLength;
  for (const train of trains) {
    const position = train.position;
    let blockLimit = Infinity;
    let blockerUnit = null;
    for (const { unit, offset } of blockers) {
      const contact = offset - engineNose - RAIL_VEHICLE_HALF_LENGTH;
      if (!onField(unit) || offset <= position - tail || contact >= blockLimit) continue;
      blockLimit = contact;
      blockerUnit = unit;
    }
    const trafficLimit = Math.min(limit, trackLimit(position));
    const trainLimit = Math.min(trafficLimit, blockLimit);
    let impactSpeed = train.speed;
    if (train.hp) {
      const scheduled = trainDistanceAt(state.time - train.id * TRAIN_INTERVAL) ?? railLength;
      let speed = Math.min(TRAIN_CRUISE_SPEED, train.speed + TRAIN_ACCELERATION * dt);
      if (blockLimit < trafficLimit) {
        const room = Math.max(0, blockLimit - position);
        speed = Math.min(speed, Math.sqrt(TRAIN_CONTACT_SPEED ** 2 + 2 * TRAIN_SERVICE_BRAKING * room));
      }
      train.position = Math.max(position, Math.min(scheduled, trainLimit, position + speed * dt));
      if (train.position > position) impactSpeed = speed;
      if (dt) train.speed = Math.max(0, (train.position - position) / dt);
    } else {
      const speed = Math.max(0, train.speed - TRAIN_BRAKING * dt);
      train.position = Math.max(position, Math.min(trainLimit, position + (train.speed + speed) * .5 * dt));
      train.speed = train.position >= trainLimit ? 0 : speed;
    }
    positionTrain(train);
    if (blockerUnit && blockLimit < trafficLimit && train.position >= blockLimit && impactSpeed > 0) {
      const engine = train.parts[0];
      if (train.hp) damageTrain(engine, Math.round(12 + impactSpeed * .4), engine.angle);
      damageTarget(blockerUnit, Math.round(30 + impactSpeed * .55), engine.angle, { bypassShield: true });
      train.speed = 0;
    }
    if (train.position > position) {
      const nose = train.position + engineNose;
      // Include the area vacated by the rear during this step.
      const rear = position - tail;
      for (const { unit, offset } of infantry) {
        if (offset < rear || offset > nose || !onField(unit)) continue;
        damageTarget(unit, unit.hp + (unit.shield ?? 0), railPoint(offset).angle);
      }
    }
    if (!train.hp || train.position < railLength) limit = Math.max(0, train.position - TRAIN_CLEARANCE);
    for (const part of train.parts) part.flash = Math.max(0, part.flash - dt);
    if (dt) emitTrainDamage(train);
  }
  state.railTrains = trains.filter((train) => !train.hp || train.position < railLength);
}

function damageTrain(part, damage, heading) {
  const { train } = part;
  train.hp = Math.max(0, train.hp - damage);
  for (const car of train.parts) car.hp = train.hp;
  part.flash = .16;
  scatter("spark", part, 7, 23, 86, .16, .43, 1, 2.4, heading + Math.PI, 1.25);
  if (train.hp) return;
  state.railClosed = true;
  train.speed = Math.max(train.speed, 42);
  gameAudio.play("explosion", part, cameraFocus());
  scatter("fire", part, 14, 14, 57, .25, .92, 8, 24);
  scatter("smoke", part, 12, 8, 29, 1.1, 2.5, 10, 22);
}

function emitTrainDamage(train) {
  if (train.hp > TRAIN_HULL * .6 || state.time < train.nextEmission) return;
  train.nextEmission = state.time + (train.hp ? .32 : .18);
  const burning = train.hp <= TRAIN_HULL * .24;
  for (const part of train.hp ? train.parts.slice(0, 1) : train.parts) {
    const origin = { x: part.x, y: part.y - 7 };
    scatter("smoke", origin, burning ? 2 : 1, 3, 15, .95, 2.1, 7, burning ? 19 : 12, Math.PI, .8);
    if (burning) scatter("fire", origin, 1, 4, 17, .27, .7, 7, 14);
  }
}

function trainFiringTarget(unit, range) {
  for (const train of state.railTrains) {
    const parts = train.parts.filter((part) => part.x >= 0 && part.x <= WORLD.w && isExplored(part));
    const target = firingTarget(unit, parts, range);
    if (target) return target;
  }
  return null;
}

function trainTargetAt(point) {
  for (const { hp, parts } of state.railTrains) {
    if (!hp) continue;
    const target = parts.find((part) => {
      if (part.x < 0 || part.x > WORLD.w || !isExplored(part)) return false;
      const x = point.x - part.x;
      const y = point.y - part.y + 4;
      const cos = Math.cos(part.angle);
      const sin = Math.sin(part.angle);
      return Math.abs(x * cos + y * sin) <= part.width / 2 + 5 && Math.abs(y * cos - x * sin) <= 19;
    });
    if (target) return target;
  }
  return null;
}

const roadSegments = [];
{
  let start = ROAD_START;
  for (const curve of ROAD_CURVES) {
    let [x, y] = start;
    for (let i = 1; i <= 24; i++) {
      const [nextX, nextY] = cubicPoint(start, curve, i / 24);
      roadSegments.push({ x, y, dx: nextX - x, dy: nextY - y });
      x = nextX;
      y = nextY;
    }
    start = curve.slice(4);
  }
}

function isOnRoad(point) {
  const x = point.x - CAMP.x;
  const y = point.y - CAMP.y;
  const radius = ROAD_WIDTH / 2;
  return roadSegments.some((segment) => {
    const wx = x - segment.x;
    const wy = y - segment.y;
    const { dx, dy } = segment;
    const t = clamp((wx * dx + wy * dy) / (dx * dx + dy * dy), 0, 1);
    return (wx - t * dx) ** 2 + (wy - t * dy) ** 2 <= radius ** 2;
  });
}

function makeDeposits() {
  const positions = grid.filter(({ x, y }) =>
    x > 64 && x < WORLD.w - 64 && y > 64 && y < WORLD.h - 64 &&
    !blocked(x, y, RESOURCE_RADIUS) &&
    !STATION_TRACK.some(([trackX, trackY]) => Math.abs(x - trackX) < 38 && Math.abs(y - trackY) < 38) &&
    !campWalls.some((wall) => x > wall.x - 72 && x < wall.x + wall.w + 72 &&
      y > wall.y - 72 && y < wall.y + wall.h + 72));
  const deposits = [];
  const reserved = ["solar", "workshop", "storage"].map((type) =>
    buildingFootprint(type, suggestedFacilityPosition(START, type)));
  for (const resource of ["iron", "minerals"]) {
    for (let i = 0; i < 9; i++) {
      const candidates = positions.filter((point) => {
        const fromStart = distance(point, START);
        const inZone = i < 2
          ? fromStart >= 166 && fromStart <= 260 && railSide(point) === railSide(START)
          : fromStart >= 300;
        const mine = buildingFootprint(resource === "iron" ? "ironMine" : "mineralMine", point);
        return inZone && !reserved.some((site) => footprintsOverlap(mine, site)) &&
          deposits.every((deposit) => distance(point, deposit) >= 92);
      });
      if (!candidates.length) continue;
      const point = candidates[Math.floor(Math.random() * candidates.length)];
      const stones = Array.from({ length: 10 }, (_, j) => {
        const heading = j * 2.4 + Math.random() * .6;
        const spread = Math.sqrt(j / 10) * RESOURCE_RADIUS * .83;
        return { x: Math.cos(heading) * spread, y: Math.sin(heading) * spread, size: 4 + Math.random() * 6 };
      });
      const reserve = resource === "iron" ? 560 + Math.floor(Math.random() * 201) : 350 + Math.floor(Math.random() * 151);
      deposits.push({ ...point, resource, stones, remaining: reserve, reserve });
    }
  }
  return deposits;
}

function unitAt(point, type = "mech") {
  const { hp, shield } = UNIT_TYPES[type];
  return {
    step: 0, lastMotion: -1, lastStomp: -1, heading: 0, flash: 0, recoil: 0,
    ...point, type, hp, shield, angle: -0.5, visualAngle: -0.5, shot: 0, quiet: 5, barrelSide: 1,
    route: [], target: null, carrier: null, boarding: null, passengers: type === "transport" ? [] : null,
    harvest: null, mineralCargo: 0, cargoResource: null, repair: null,
  };
}

function guardAt(x, y, i, raid = false, strong = false) {
  if (state && blocked(x, y)) {
    const position = grid[nearestCell({ x, y })];
    if (position) { x = position.x; y = position.y; }
  }
  return {
    x, y, home: { x, y }, hp: strong ? STRONG_HULL : raid ? RAID_HULL : GUARD_HULL, angle: 2, shot: .3 + i * .24, phase: i * 2, raid, strong,
    step: 0, lastMotion: -1, lastStomp: -1, heading: 0, flash: 0, recoil: 0, route: [], target: null,
  };
}

function reset() {
  gameAudio.stop();
  cancelSelectionGesture();
  const player = { ...unitAt(START), builder: true };
  const relay = makeStructure("relay", RELAY);
  const ruins = abandonedCamps.map((camp) => makeStructure("ruin", camp, camp.name));
  state = {
    player, selected: new Set([player]), selectionFocus: null, cameraTarget: null, units: [player],
    guards: [],
    time: 0, mission: 1, capture: 0, shots: [], particles: [], debris: [], result: null, base: null, placement: null, yardPreview: false, yardPlan: null, demolition: null,
    evacuation: null, sabotageCue: null, selectedBuilding: null, powerNotice: null,
    aiming: false, patrolDraft: null, banter: null, banterEnabled: false, nextBanter: 12, relay, ruins, destroyedBuildings: [],
    railTrains: [], railClosed: false, railSections: makeRailSections(), railRevision: 0,
    buildings: [relay.footprint, ...ruins.map((ruin) => ruin.footprint)],
    explored: new Uint8Array(grid.length), visionPositions: new WeakMap(), surveyedDeposits: new Set(), fogRevision: 0,
  };
  state.deposits = makeDeposits();
  tickRailTraffic(0);
  rebuildNavigation();
  state.guards = [[850, 370], [816, 305], [849, 249]].map(([x, y], i) => guardAt(x + CAMP.x, y + CAMP.y, i));
  keys.clear();
  banterCheatProgress = 0;
  ui.result.hidden = true;
  fogCtx.fillStyle = "#141a1a";
  fogCtx.fillRect(0, 0, mapFog.width, mapFog.height);
  surveyed.viewport = null;
  surveyed.position = null;
  surveyed.railRevision = -1;
  updateExploration();
  updateCamera();
  updateHud();
  gameAudio.ready("builder");
  setMissionHeader();
}

function clampPosX(value) {
  return clamp(value, 15, WORLD.w - 15);
}

function clampPosY(value) {
  return clamp(value, 15, WORLD.h - 15);
}

function clampResource(value) {
  return Math.max(0, typeof value === "number" && isFinite(value) ? value : 0);
}

function clampHull(value, max) {
  return Math.max(0, Math.min(max, typeof value === "number" && isFinite(value) ? value : 0));
}

function inObstacle({ x, y }, obstacle, padding = 0) {
  return x > obstacle.x - padding && x < obstacle.x + obstacle.w + padding &&
    y > obstacle.y - padding && y < obstacle.y + obstacle.h + padding;
}

function buildingFootprint(type, position) {
  const [w, h] = BUILDING_FOOTPRINTS[type];
  return { type, x: position.x - w / 2, y: position.y - h / 2, w, h };
}

function makeStructure(type, position, name = type) {
  const footprint = type === "ruin"
    ? { type, x: position.x - 43, y: position.y - 25, w: 86, h: 50 }
    : buildingFootprint(type, position);
  const structure = { x: position.x, y: position.y, hp: STRUCTURE_HULL[type], type, name, footprint };
  footprint.structure = structure;
  return structure;
}

function blocked(x, y, padding = 12, ignore = null) {
  if (x < 15 || y < 15 || x > WORLD.w - 15 || y > WORLD.h - 15) return true;
  const point = { x, y };
  return walls.some((wall) => inObstacle(point, wall, padding)) ||
    substationSites.some((site) => inObstacle(point, site, padding)) ||
    (state?.buildings.some((building) => building !== ignore && inObstacle(point, building, padding)) ?? false);
}

function clearLine(a, b, padding = 0, ignore = null) {
  const count = Math.ceil(distance(a, b) / 7);
  for (let i = 1; i <= count; i++) {
    const t = i / count;
    if (blocked(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, padding, ignore)) return false;
  }
  return true;
}

// The railway runs west to east, with some track sections sharing the same x.
function railIndexAtX(x) {
  let low = 0;
  let high = STATION_TRACK.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (STATION_TRACK[middle][0] < x) low = middle + 1;
    else high = middle;
  }
  return low;
}

function railSide({ x, y }) {
  const index = clamp(railIndexAtX(x), 1, STATION_TRACK.length - 1);
  const [ax, ay] = STATION_TRACK[index - 1];
  const [bx, by] = STATION_TRACK[index];
  const trackY = ay + (by - ay) * (x - ax) / (bx - ax);
  return Math.sign(y - trackY);
}

function nearRail(point, clearance = RAIL_CLEARANCE) {
  const limit = clearance * clearance;
  for (let i = railIndexAtX(point.x - clearance); i < STATION_TRACK.length; i++) {
    const [trackX, trackY] = STATION_TRACK[i];
    const dx = point.x - trackX;
    if (dx <= -clearance) break;
    const dy = point.y - trackY;
    if (dx * dx + dy * dy < limit) return true;
  }
  return false;
}

function segmentCrossesRail(a, b, clearance = RAIL_CLEARANCE, spacing = 7) {
  const count = Math.max(1, Math.ceil(distance(a, b) / spacing));
  for (let i = 0; i <= count; i++) {
    const t = i / count;
    if (nearRail({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }, clearance)) return true;
  }
  return false;
}

function polylineCrossesRail(points, clearance = RAIL_CLEARANCE, spacing = 7) {
  for (let i = 1; i < points.length; i++) {
    if (segmentCrossesRail(points[i - 1], points[i], clearance, spacing)) return true;
  }
  return false;
}

// Shared segment test that layers the optional rail check on top of clearLine.
function routeClear(a, b, padding = 0, ignore = null, avoidRail = false) {
  if (!clearLine(a, b, padding, ignore)) return false;
  return !avoidRail || !segmentCrossesRail(a, b, RAIL_CLEARANCE);
}

function advance(unit, dx, dy, ignore = null) {
  const x = unit.x;
  const y = unit.y;
  if (!blocked(x + dx, y + dy, 12, ignore)) {
    unit.x += dx;
    unit.y += dy;
  } else {
    if (!blocked(x + dx, y, 12, ignore)) unit.x += dx;
    if (!blocked(unit.x, y + dy, 12, ignore)) unit.y += dy;
  }
  const moved = Math.hypot(unit.x - x, unit.y - y);
  if (!moved) return;
  const previousStep = unit.step;
  const lastFootfall = Math.floor(unit.step);
  unit.step += moved / STEP_LENGTH;
  unit.lastMotion = state.time;
  unit.heading = Math.atan2(unit.y - y, unit.x - x);
  if (unit.type === "transport" || unit.type === "harvester") {
    if (Math.floor(previousStep * STEP_LENGTH / 12) !== Math.floor(unit.step * STEP_LENGTH / 12)) {
      const paved = isOnRoad(unit);
      for (const side of [-1, 1]) {
        const track = unitPoint(unit, unit.heading, -21, side * 11);
        scatter("dust", track, paved ? 1 : 3, 10, paved ? 24 : 43, .28, paved ? .40 : .77,
          paved ? 3 : 6, paved ? 6 : 13, unit.heading + Math.PI, 1.45);
      }
    }
    return;
  }
  const footfall = Math.floor(unit.step);
  if (footfall !== lastFootfall) {
    unit.lastStomp = state.time;
    if (unit.injury?.legs.length === 2) {
      scatter("dust", unitPoint(unit, unit.heading, -7, 0), 3, 5, 15, .16, .37, 2, 4, unit.heading + Math.PI, 1.1);
      return;
    }
    const side = unit.injury?.legs.length === 1 ? -unit.injury.legs[0] : footfall % 2 ? 1 : -1;
    const friendly = state.units.includes(unit);
    const size = isInfantry(unit) ? .34 : friendly ? PLAYER_SCALE : 1;
    const foot = unitPoint(unit, unit.heading, 12 * size, side * (friendly ? 19 : 14) * size);
    scatter("dust", foot, 5, 6, 25 * size, .28, .67, 5 * size, 10 * size, unit.heading + Math.PI, 1.8);
    if (!isInfantry(unit)) gameAudio.play("step", foot, cameraFocus());
  }
}

function unitPoint(unit, heading, forward, sideways) {
  const cos = Math.cos(heading);
  const sin = Math.sin(heading);
  return { x: unit.x + forward * cos - sideways * sin, y: unit.y + forward * sin + sideways * cos };
}

function scatter(kind, origin, count, slow, fast, short, long, small, large, heading = 0, spread = Math.PI) {
  const randomBetween = (a, b) => a + Math.random() * (b - a);
  const overflow = state.particles.length + count - MAX_PARTICLES;
  if (overflow > 0) state.particles.splice(0, overflow);
  for (let i = 0; i < count; i++) {
    const direction = randomBetween(heading - spread, heading + spread);
    const speed = randomBetween(slow, fast);
    state.particles.push({
      kind, x: origin.x, y: origin.y,
      dx: Math.cos(direction) * speed, dy: Math.sin(direction) * speed,
      age: 0, life: randomBetween(short, long), size: randomBetween(small, large),
    });
  }
}

function shedInfantryArmor(unit, limb, side, heading) {
  const origin = unitPoint(unit, unit.visualAngle, limb === "arm" ? 1 : -8, side * 6);
  state.debris.push({
    ...origin, z: limb === "arm" ? 10 : 4,
    dx: Math.cos(heading) * 55 - Math.sin(heading) * side * 26,
    dy: Math.sin(heading) * 55 + Math.cos(heading) * side * 26,
    dz: limb === "arm" ? 90 : 64, angle: heading, spin: side * 13, size: 5.2, limb,
  });
  scatter("spark", origin, 3, 10, 28, .12, .23, .6, 1.5, heading);
}

function injureInfantry(unit, damage, heading) {
  if (damage < 4 || Math.random() >= .38) return;
  const injury = unit.injury ?? { arm: 0, legs: [] };
  const legs = [-1, 1].filter((side) => !injury.legs.includes(side));
  const outcomes = [];
  if (!injury.arm) outcomes.push("arm");
  if (legs.length) outcomes.push("leg");
  if (legs.length === 2 && damage >= 10) outcomes.push("both");
  if (!outcomes.length) return;
  const outcome = outcomes[Math.floor(Math.random() * outcomes.length)];
  unit.injury = injury;
  if (outcome === "arm") {
    injury.arm = Math.random() < .5 ? -1 : 1;
    shedInfantryArmor(unit, "arm", injury.arm, heading);
  } else {
    const lost = outcome === "both" ? legs : [legs[Math.floor(Math.random() * legs.length)]];
    for (const side of lost) {
      injury.legs.push(side);
      shedInfantryArmor(unit, "leg", side, heading);
    }
  }
}

function explode(unit) {
  unit.wreckAt = state.time;
  if (isInfantry(unit)) {
    unit.wreckAngle = unit.visualAngle + (Math.random() - .5) * 1.15;
    scatter("dust", unit, 6, 5, 22, .2, .5, 3, 5);
    return;
  }
  if (unit.passengers) {
    for (const passenger of unit.passengers) {
      passenger.hp = 0;
      passenger.carrier = null;
      passenger.x = unit.x;
      passenger.y = unit.y;
    }
    unit.passengers.length = 0;
  }
  gameAudio.play("explosion", unit, cameraFocus());
  const friendly = state.units.includes(unit);
  const scale = friendly ? 1.3 : 1;
  scatter("smoke", unit, 13, 9, 33 * scale, 1.1, 2.4, 9, 18 * scale);
  scatter("fire", unit, 19, 17, 77 * scale, .26, .83, 8, 21 * scale);
  scatter("spark", unit, 23, 45, 154 * scale, .28, 1.07, 1, 2.3);

  const count = friendly ? 14 : 11;
  const firstHeading = Math.random() * Math.PI * 2;
  for (let i = 0; i < count; i++) {
    const heading = firstHeading + (i + Math.random() * .7) / count * Math.PI * 2;
    const speed = (37 + Math.random() * 65) * scale;
    const origin = unitPoint(unit, heading, 4 + Math.random() * 5, 0);
    state.debris.push({
      ...origin, z: 8, dx: Math.cos(heading) * speed, dy: Math.sin(heading) * speed,
      dz: 68 + Math.random() * 98, angle: heading, spin: (i % 2 ? 1 : -1) * (5 + Math.random() * 12),
      size: (3 + Math.random() * 5) * scale, panel: i % 3 !== 0,
      armor: friendly ? "#6e7679" : "#b18350",
    });
  }
}

function updateDebris(dt) {
  for (const piece of state.debris) {
    if (piece.settled) continue;
    piece.x = clamp(piece.x + piece.dx * dt, 3, WORLD.w - 3);
    piece.y = clamp(piece.y + piece.dy * dt, 3, WORLD.h - 3);
    piece.z += (piece.dz - 160 * dt) * dt;
    piece.dz -= 320 * dt;
    piece.angle += piece.spin * dt;
    if (piece.z > 0) continue;

    piece.z = 0;
    if (piece.dz < -43) {
      piece.dz *= -.38;
      piece.dx *= .48;
      piece.dy *= .48;
      piece.spin *= .62;
      scatter("dust", piece, 2, 4, 18, .16, .32, 3, 5);
      gameAudio.play("debris", piece, cameraFocus());
    } else {
      piece.settled = true;
    }
  }
}

function updateEffects(dt) {
  const particles = state.particles;
  const drag = Math.pow(.2, dt);
  let living = 0;
  for (const particle of particles) {
    particle.age += dt;
    if (particle.age >= particle.life) continue;
    particle.x += particle.dx * dt;
    particle.y += particle.dy * dt;
    particle.dx *= drag;
    particle.dy *= drag;
    if (particle.kind === "smoke") particle.dy -= 12 * dt;
    particles[living++] = particle;
  }
  particles.length = living;
  updateDebris(dt);
}

const grid = Array.from({ length: COLS * ROWS }, (_, i) => ({
  x: (i % COLS + .5) * CELL, y: (Math.floor(i / COLS) + .5) * CELL,
}));
let open = grid.map((p) => !blocked(p.x, p.y));

function rebuildNavigation(replan = true) {
  for (const [i, point] of grid.entries()) open[i] = !blocked(point.x, point.y);
  if (!replan) return;
  // Orders in progress may cross a building placed since the last path search.
  for (const unit of [...state.units, ...state.guards]) {
    if (onField(unit) && unit.target) routeTo(unit.target, unit);
  }
}

function isExplored(point) {
  const col = Math.floor(point.x / CELL);
  const row = Math.floor(point.y / CELL);
  return Boolean(state.explored[row * COLS + col]);
}

function updateExploration() {
  let changed = false;
  for (const unit of state.units) {
    if (!onField(unit)) continue;
    for (const deposit of state.deposits) {
      if (state.surveyedDeposits.has(deposit) || distance(unit, deposit) > SURVEY_RADIUS) continue;
      state.surveyedDeposits.add(deposit);
      changed = true;
    }
    const previousPosition = state.visionPositions.get(unit);
    if (previousPosition && distance(unit, previousPosition) < CELL / 2) continue;
    state.visionPositions.set(unit, { x: unit.x, y: unit.y });
    revealArea(unit, VISION_RADIUS);
  }
  if (changed) state.fogRevision++;
}

function revealArea(point, radius) {
  const { x, y } = point;
  const left = Math.max(0, Math.floor((x - radius) / CELL));
  const right = Math.min(COLS - 1, Math.floor((x + radius) / CELL));
  const top = Math.max(0, Math.floor((y - radius) / CELL));
  const bottom = Math.min(ROWS - 1, Math.floor((y + radius) / CELL));
  let changed = false;
  for (let row = top; row <= bottom; row++) {
    for (let col = left; col <= right; col++) {
      const index = row * COLS + col;
      if (state.explored[index] || distance(grid[index], point) > radius) continue;
      state.explored[index] = 1;
      changed = true;
    }
  }
  const sx = mapFog.width / WORLD.w;
  const sy = mapFog.height / WORLD.h;
  fogCtx.save();
  fogCtx.globalCompositeOperation = "destination-out";
  fogCtx.beginPath();
  fogCtx.ellipse(x * sx, y * sy, radius * sx, radius * sy, 0, 0, Math.PI * 2);
  fogCtx.fill();
  fogCtx.restore();
  if (changed) state.fogRevision++;
}

function nearestCell(point, reachableFrom, occupied = [], avoidRail = false) {
  let nearest = -1;
  let best = Infinity;
  for (let i = 0; i < grid.length; i++) {
    if (!open[i]) continue;
    const d = distance(point, grid[i]);
    if (d >= best || (reachableFrom && !routeClear(reachableFrom, grid[i], 12, null, avoidRail)) ||
        occupied.some((slot) => distance(slot, grid[i]) < FORMATION_SPACING * .75)) continue;
    nearest = i;
    best = d;
  }
  return nearest;
}

function routeTo(point, player, avoidRail = false) {
  if (!player.hp) return;
  const start = nearestCell(player, player, [], avoidRail);
  const end = nearestCell(point, blocked(point.x, point.y) ? null : point, [], avoidRail);
  if (start < 0 || end < 0) return;
  const target = blocked(point.x, point.y) ? grid[end] : point;
  player.target = target;

  if (routeClear(player, target, 12, null, avoidRail)) {
    player.route = [target];
    return;
  }

  const parent = new Int16Array(grid.length).fill(-1);
  const queue = [start];
  parent[start] = start;
  for (let i = 0; i < queue.length && parent[end] < 0; i++) {
    const here = queue[i];
    const row = Math.floor(here / COLS);
    const col = here % COLS;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (col + dx < 0 || col + dx >= COLS || row + dy < 0 || row + dy >= ROWS) continue;
      const next = here + dx + dy * COLS;
      if (!open[next] || parent[next] >= 0 || !routeClear(grid[here], grid[next], 12, null, avoidRail)) continue;
      parent[next] = here;
      queue.push(next);
    }
  }
  if (parent[end] < 0) {
    player.route = [];
    player.target = null;
    return;
  }

  const route = [target];
  for (let i = end; i !== start; i = parent[i]) route.push(grid[i]);
  route.push(grid[start]);
  route.reverse();
  player.route = [];
  let previousPoint = player;
  for (let i = 0; i < route.length; i++) {
    while (i + 1 < route.length && routeClear(previousPoint, route[i + 1], 12, null, avoidRail)) i++;
    player.route.push(route[i]);
    previousPoint = route[i];
  }
}

function moveSelection(point) {
  const units = [...state.selected].filter(onField);
  for (const unit of units) {
    clearUnitOrders(unit);
  }
  if (units.length <= 1) {
    if (units.length) routeTo(point, units[0]);
    return;
  }
  const heading = angle(cameraFocus(), point);
  const spacing = units.every((unit) => isInfantry(unit)) ? 31 : FORMATION_SPACING;
  const acrossX = -Math.sin(heading);
  const acrossY = Math.cos(heading);
  units.sort((a, b) => (a.x - b.x) * acrossX + (a.y - b.y) * acrossY);
  const columns = Math.ceil(Math.sqrt(units.length));
  const occupied = [];
  for (const [i, mech] of units.entries()) {
    const row = Math.floor(i / columns);
    const rowSize = Math.min(columns, units.length - row * columns);
    const across = (i % columns - (rowSize - 1) / 2) * spacing;
    const back = row * spacing;
    const preferred = {
      x: point.x + across * acrossX - back * Math.cos(heading),
      y: point.y + across * acrossY - back * Math.sin(heading),
    };
    let target = preferred;
    if (blocked(preferred.x, preferred.y) || occupied.some((slot) => distance(slot, preferred) < spacing * .75)) {
      target = grid[nearestCell(preferred, null, occupied)] || point;
    }
    routeTo(target, mech);
    if (mech.target) occupied.push(mech.target);
  }
}

function clearUnitOrders(unit) {
  unit.boarding = null;
  unit.harvest = null;
  unit.outpostHaul = null;
  unit.attack = null;
  unit.patrol = null;
  unit.repair = null;
  unit.target = null;
  unit.route = [];
}

function issuePatrol(a, b) {
  const units = [...state.selected].filter(onField);
  const heading = angle(a, b);
  const acrossX = -Math.sin(heading);
  const acrossY = Math.cos(heading);
  for (const [index, unit] of units.entries()) {
    const offset = (index - (units.length - 1) / 2) * 22;
    const points = [a, b].map((point) => ({
      x: clampPosX(point.x + acrossX * offset),
      y: clampPosY(point.y + acrossY * offset),
    }));
    clearUnitOrders(unit);
    unit.patrol = { points, leg: 0, retryAt: 0 };
    tickPatrol(unit);
  }
}

function tickPatrol(unit) {
  const patrol = unit.patrol;
  if (!patrol || state.time < patrol.retryAt) return;
  if (unit.route.length && state.time - unit.lastMotion < 1.6) return;
  unit.route = [];
  unit.target = null;
  const point = patrol.points[patrol.leg];
  if (distance(unit, point) > 3) routeTo(point, unit);
  patrol.leg = 1 - patrol.leg;
  patrol.retryAt = state.time + (unit.route.length ? .35 : 1);
}

function boardSelection(transport) {
  const reserved = state.units.filter((unit) => onField(unit) && unit.boarding === transport).length;
  const openSeats = TRANSPORT_CAPACITY - transport.passengers.length - reserved;
  const infantry = [...state.selected].filter((unit) =>
    isInfantry(unit) && onField(unit) && unit.boarding !== transport);
  const boarding = infantry.slice(0, Math.max(0, openSeats));
  for (const unit of boarding) {
    clearUnitOrders(unit);
    unit.boarding = transport;
    routeTo(transport, unit);
    unit.boardingGoal = { x: transport.x, y: transport.y };
    unit.nextBoardingRoute = state.time + .4;
  }
  return boarding.length > 0;
}

function tickBoarding(unit) {
  const transport = unit.boarding;
  if (!onField(transport) || transport.passengers.length >= TRANSPORT_CAPACITY) {
    unit.boarding = null;
    unit.route = [];
    unit.target = null;
    return false;
  }
  if (distance(unit, transport) <= BOARDING_RANGE && clearLine(unit, transport, 12)) {
    transport.passengers.push(unit);
    unit.carrier = transport;
    unit.boarding = null;
    unit.route = [];
    unit.target = null;
    if (state.selected.delete(unit) && !state.selected.size) selectUnits([transport]);
    return true;
  }
  if (state.time >= unit.nextBoardingRoute &&
      (!unit.route.length || distance(unit.boardingGoal, transport) >= 20)) {
    routeTo(transport, unit);
    unit.boardingGoal = { x: transport.x, y: transport.y };
    unit.nextBoardingRoute = state.time + .4;
  }
  return false;
}

function unloadSelection() {
  if (state.result) return;
  const unloaded = [];
  for (const transport of state.selected) {
    if (!onField(transport) || !transport.passengers?.length) continue;
    for (const radius of [37, 57, 78]) {
      for (let i = 0; i < 12 && transport.passengers.length; i++) {
        const heading = transport.angle + Math.PI + Math.PI * 2 * i / 12;
        const point = unitPoint(transport, heading, radius, 0);
        if (blocked(point.x, point.y) || !clearLine(transport, point, 12) ||
            state.units.some((unit) => onField(unit) && distance(unit, point) < 22)) continue;
        const unit = transport.passengers.shift();
        unit.x = point.x;
        unit.y = point.y;
        unit.carrier = null;
        unloaded.push(unit);
      }
    }
  }
  if (unloaded.length) selectUnits(unloaded);
}

function fire(from, to, damage, color) {
  if (!to.hp) return;
  const heading = angle(from, to);
  const friendlyUnit = state.units.includes(from);
  if (friendlyUnit) from.barrelSide *= -1;
  const barrel = from.type === "infantry" ? 9 : friendlyUnit ? PLAYER_BARREL.forward * PLAYER_SCALE : 20;
  const offset = friendlyUnit && from.type !== "infantry" ? from.barrelSide * PLAYER_BARREL.sideways * PLAYER_SCALE : 0;
  const muzzle = unitPoint(from, heading, Math.min(distance(from, to), barrel), offset);
  if (from.type === "tower") muzzle.y -= 36;
  gameAudio.play(friendlyUnit || from.type === "tower" ? "shot" : "guardShot", muzzle, cameraFocus());
  state.shots.push({ a: muzzle, b: { x: to.x, y: to.y }, age: 0, color });
  from.recoil = .14;
  damageTarget(to, damage, heading);
}

function damageTarget(to, damage, heading, { bypassShield = false } = {}) {
  if (to.ground) {
    to.hp = 0;
    scatter("dust", to, 7, 8, 39, .24, .52, 4, 9);
    return;
  }
  if (to.train) {
    damageTrain(to, damage, heading);
    return;
  }
  if (to.rail) {
    if (to.hp <= 0) return;
    to.hp = Math.max(0, to.hp - damage);
    to.flash = .16;
    scatter("spark", to, 6, 22, 72, .12, .34, .8, 1.8, heading + Math.PI, 1.25);
    if (to.hp <= 0 && !to.broken) {
      to.broken = true;
      state.railRevision++;
      scatter("smoke", to, 8, 6, 24, .7, 1.6, 6, 14);
      scatter("spark", to, 10, 30, 92, .2, .5, 1, 2.2);
    }
    return;
  }
  if (state.units.includes(to)) {
    const absorbed = bypassShield ? 0 : Math.min(damage, to.shield);
    to.shield -= absorbed;
    to.quiet = 0;
    damage -= absorbed;
  }
  to.hp = Math.max(0, to.hp - damage);
  to.flash = .16;
  if (!to.hp) {
    if (to.footprint) destroyStructure(to);
    else explode(to);
  }
  else {
    if (isInfantry(to) && onField(to)) injureInfantry(to, damage, heading);
    scatter(damage ? "spark" : "shield", to, 5, 22, 65, .12, .32, .8, 1.6, heading + Math.PI, 1.25);
  }
}

function finish(won, loss = "lostDetail") {
  state.result = won ? "won" : "lost";
  state.loss = loss;
  state.placement = null;
  state.yardPreview = false;
  state.demolition = null;
  state.aiming = false;
  state.patrolDraft = null;
  cancelSelectionGesture();
  state.revealResultAt = state.time + (won ? 0 : .85);
  keys.clear();
  for (const mech of state.units) {
    mech.route = [];
    mech.target = null;
  }
  if (won) {
    if (state.mission === 1) {
      saveCheckpoint(2);
      startMission2();
      return;
    }
    if (state.mission === 2) {
      saveCheckpoint(3);
      startMission3();
      return;
    }
    saveCheckpoint();
    showResult();
  }
  updateHud();
}

function showResult() {
  updateResultCopy();
  ui.result.hidden = false;
  ui.retry.focus({ preventScroll: true });
}

function updateResultCopy() {
  const won = state.result === "won";
  ui["result-label"].textContent = i18n.t(won ? "wonLabel" : "lostLabel");
  ui["result-title"].textContent = i18n.t(won ? "wonTitle" : "lostTitle");
  ui["result-detail"].textContent = i18n.t(won ? (state.mission === 3 ? "missionWon03" : state.mission === 2 ? "missionWon" : "cargoWon") : state.loss);
}

function setMissionHeader() {
  const mission2 = state && state.mission === 2;
  const mission3 = state && state.mission === 3;
  const eyebrow = document.querySelector(".brand .eyebrow");
  const heading = document.querySelector(".brand h1");
  const meta = document.querySelector('meta[name="description"]');
  if (eyebrow) eyebrow.textContent = i18n.t(mission3 ? "mission03" : mission2 ? "mission02" : "mission");
  if (heading) heading.textContent = i18n.t(mission3 ? "title03" : mission2 ? "title02" : "title");
  if (meta) meta.content = i18n.t(mission3 ? "description03" : mission2 ? "description02" : "description");
  document.title = "Rostfront · " + i18n.t(mission3 ? "title03" : mission2 ? "title02" : "title");
}

function serializeDeposit(deposit) {
  return {
    x: deposit.x, y: deposit.y, resource: deposit.resource,
    remaining: deposit.remaining, reserve: deposit.reserve,
    stones: (deposit.stones || []).map((stone) => ({ x: stone.x, y: stone.y, size: stone.size })),
  };
}

function restoreDeposit(data) {
  return {
    x: data.x, y: data.y, resource: data.resource,
    remaining: Math.max(0, data.remaining || 0), reserve: Math.max(0, data.reserve || 0),
    stones: (data.stones || []).map((stone) => ({ x: stone.x, y: stone.y, size: stone.size })),
  };
}

function serializeUnit(unit) {
  return {
    x: unit.x, y: unit.y, hp: unit.hp, shield: unit.shield, angle: unit.angle, type: unit.type,
    builder: !!unit.builder, scout: !!unit.scout,
    injury: unit.injury,
    route: (unit.route || []).map((point) => ({ x: point.x, y: point.y })),
    patrol: unit.patrol ? { points: unit.patrol.points, leg: unit.patrol.leg } : null,
    mineralCargo: unit.mineralCargo || 0, cargoResource: unit.cargoResource || null,
    carrier: unit.carrier ? state.units.indexOf(unit.carrier) : null,
    passengers: unit.passengers ? unit.passengers.map((passenger) => state.units.indexOf(passenger)) : null,
    harvestDeposit: unit.harvest?.deposit ? state.deposits.indexOf(unit.harvest.deposit) : null,
    harvestReturning: !!unit.harvest?.returning,
    outpostHaul: Boolean(unit.outpostHaul),
  };
}

function restoreUnit(data) {
  const type = data.type && UNIT_TYPES[data.type] ? data.type : "mech";
  const unit = unitAt({ x: clampPosX(data.x), y: clampPosY(data.y) }, type);
  unit.hp = clampHull(data.hp, UNIT_TYPES[type].hp);
  unit.shield = clampHull(data.shield, UNIT_TYPES[type].shield);
  unit.angle = typeof data.angle === "number" ? data.angle : unit.angle;
  unit.route = (data.route || []).map((point) => ({ x: point.x, y: point.y, dx: 0, dy: 0 }));
  unit.mineralCargo = Math.max(0, data.mineralCargo || 0);
  unit.cargoResource = data.cargoResource || null;
  unit.builder = !!data.builder;
  unit.scout = !!data.scout;
  if (isInfantry(unit) && data.injury) {
    const legs = Array.isArray(data.injury.legs) ? [...new Set(data.injury.legs.filter((side) => side === -1 || side === 1))] : [];
    const arm = [-1, 1].includes(data.injury.arm) ? data.injury.arm : 0;
    if (arm || legs.length) unit.injury = { arm, legs };
  }
  unit.carrier = null;
  unit.passengers = unit.type === "transport" ? [] : null;
  unit.boarding = null;
  unit.harvest = null;
  unit.target = null;
  unit.repair = null;
  if (Array.isArray(data.patrol?.points) && data.patrol.points.length === 2 &&
      data.patrol.points.every((point) => point && Number.isFinite(point.x) && Number.isFinite(point.y))) {
    const points = data.patrol.points.map(({ x, y }) => ({ x: clampPosX(x), y: clampPosY(y) }));
    unit.patrol = { points, leg: data.patrol.leg === 1 ? 1 : 0, retryAt: 0 };
    if (unit.route.length) unit.lastMotion = state.time;
  }
  unit._carrier = data.carrier != null ? data.carrier : null;
  unit._passengers = data.passengers || null;
  unit._harvestDeposit = data.harvestDeposit != null ? data.harvestDeposit : null;
  unit._harvestReturning = !!data.harvestReturning;
  unit.outpostHaul = type === "harvester" && data.outpostHaul === true ? { retryAt: 0 } : null;
  return unit;
}

function restoreUnitLinks(units, deposits) {
  for (const unit of units) {
    if (unit._carrier != null) unit.carrier = units[unit._carrier] || null;
    if (unit._passengers) {
      unit.passengers = unit._passengers.map((index) => units[index]).filter(Boolean);
      for (const passenger of unit.passengers) passenger.carrier = unit;
    }
    if (unit.type !== "transport") unit.passengers = null;
    if (unit._harvestDeposit != null) {
      const deposit = deposits[unit._harvestDeposit];
      if (deposit) unit.harvest = { deposit, returning: !!unit._harvestReturning, retryAt: 0 };
    }
    delete unit._carrier;
    delete unit._passengers;
    delete unit._harvestDeposit;
    delete unit._harvestReturning;
  }
}

function serializeGuard(guard) {
  return {
    x: guard.x, y: guard.y, hp: guard.hp, angle: guard.angle, shot: guard.shot, phase: guard.phase, raid: !!guard.raid, strong: !!guard.strong,
  };
}

// A small, fixed human garrison that stays behind to cover the freighter's
// departure. Spawned once, only after Relay 07 is captured, so it never affects
// the relay countdown. guardAt snaps each bot to a legal, unblocked position.
function spawnLaunchDefenders() {
  const offsets = [[-58, 24], [56, 30], [-4, 54]];
  offsets.forEach(([dx, dy]) => {
    state.guards.push(guardAt(LAUNCH_PAD.x + dx, LAUNCH_PAD.y + dy, state.guards.length));
  });
}

function mission2Guards() {
  return MISSION_ZONES.map((zone, index) => {
    const position = grid[nearestCell({ x: zone.x, y: zone.y - 40 + index * 80 })];
    return guardAt(position.x, position.y, index);
  });
}

function tickStationAttack(dt) {
  const attack = state.stationAttack;
  if (attack.active.some(onField)) return false;
  if (attack.next === STATION_WAVES.length) return true;
  if (attack.wait === null) {
    const approached = state.units.some((unit) => canAttack(unit) &&
      state.zones.some((zone) => distance(unit, zone) <= zone.radius));
    if (!approached) return false;
    attack.wait = STATION_WAVE_WARNING;
  }
  attack.wait -= dt;
  if (attack.wait > 0) return false;
  attack.active = [];
  for (const entry of STATION_WAVES[attack.next]) {
    const position = grid[nearestCell(entry)];
    const bot = guardAt(position.x, position.y, state.guards.length, true);
    routeTo(state.zones[entry.platform], bot);
    state.guards.push(bot);
    attack.active.push(bot);
  }
  // The first human wave is preceded by sabotage: a fixed, valid rail section
  // near the station is torn up. Engineers can repair it with the existing
  // system; it never blocks the platform/wave victory requirement.
  if (attack.next === 0) sabotageRailNearStation();
  attack.next++;
  attack.wait = STATION_WAVE_WARNING;
  return false;
}

// Damage one intact rail section close to the station using the same rail
// destruction path as combat damage, with a clear cue for the player.
function sabotageRailNearStation() {
  const target = railPoint(trainStops[1] + 40);
  let best = null;
  let bestGap = MISSION_ZONES[0].radius;
  for (const section of state.railSections) {
    if (section.hp <= 0) continue;
    const gap = Math.hypot(section.x - target.x, section.y - target.y);
    if (gap < bestGap) { bestGap = gap; best = section; }
  }
  if (!best) return;
  damageTarget(best, best.hp, target.angle);
  revealArea(best, 130);
  gameAudio.play("explosion", best, cameraFocus());
  state.sabotageCue = { section: best, until: state.time + 9 };
}

function mission3Guards() {
  const guards = [];
  let i = 0;
  for (const zone of SUBSTATIONS) {
    guards.push(guardAt(zone.x - 95, zone.y - 45, i++, true));
    guards.push(guardAt(zone.x + 95, zone.y + 45, i++, true));
  }
  return guards;
}

function updateReinforcements() {
  if (state.result) return;
  const active = state.guards.filter((bot) => bot.hp > 0 && bot.raid).length;
  if (active >= MAX_ACTIVE_RAIDS) return;
  if (state.time < (state.nextReinforcement || 0)) return;
  const zone = state.zones[Math.floor(Math.random() * state.zones.length)];
  const side = Math.floor(Math.random() * 4);
  let x;
  let y;
  if (side === 0) {
    x = 15 + Math.random() * (WORLD.w - 30);
    y = 15;
  } else if (side === 1) {
    x = 15 + Math.random() * (WORLD.w - 30);
    y = WORLD.h - 15;
  } else if (side === 2) {
    x = 15;
    y = 15 + Math.random() * (WORLD.h - 30);
  } else {
    x = WORLD.w - 15;
    y = 15 + Math.random() * (WORLD.h - 30);
  }
  for (let n = 0; n < 2; n++) {
    const bot = guardAt(x, y, state.guards.length, true, true);
    bot.home = { x: zone.x, y: zone.y };
    routeTo(zone, bot);
    state.guards.push(bot);
  }
  state.nextReinforcement = state.time + REINFORCE_INTERVAL + Math.random() * 20;
}

function serializeBase(base) {
  return {
    x: base.x, y: base.y,
    built: Array.from(base.built),
    positions: base.positions,
    repeatableFacilities: state.buildings.filter(({ type }) => repeatableFacility(type)).map(({ structure }) => ({
      type: structure.type, x: structure.x, y: structure.y, hp: structure.hp, mode: structure.mode,
      deposit: structure.deposit ? serializeDeposit(structure.deposit) : undefined,
      remoteMine: structure.remoteMine || undefined,
    })),
    solarFields: [...base.solarFields].map(({ x, y, hp, broken, failAt, repairAt }) => ({
      x, y, hp, broken, failAt: Number.isFinite(failAt) ? failAt : null, repairAt,
    })),
    facilityHull: Object.fromEntries(state.buildings
      .filter(({ type }) => type !== "solar" && !repeatableFacility(type) && Object.hasOwn(FACILITIES, type))
      .map(({ type, structure }) => [type, structure.hp])),
    ironMineStarted: base.ironMineStarted,
    weapons: !!base.weapons,
    captured: !!base.captured,
    production: base.production ? { type: base.production.type, remaining: base.production.remaining } : null,
    relay: base.relay ? { x: base.relay.x, y: base.relay.y, hp: base.relay.hp } : null,
    yard: base.yard ? { x: base.yard.x, y: base.yard.y, hp: base.yard.hp } : null,
    iron: base.iron, minerals: base.minerals,
    outpostStock: base.built.has("outpost") ? base.outpostStock : undefined,
  };
}

function restoreBase(data) {
  const base = {
    x: clampPosX(data.x), y: clampPosY(data.y),
    built: new Set((Array.isArray(data.built) ? data.built : []).filter((type) => Object.hasOwn(FACILITIES, type) || type === "yard")),
    positions: data.positions && typeof data.positions === "object" ? data.positions : {},
    yard: null, pipelines: [],
    outpostStock: {
      iron: clamp(clampResource(data.outpostStock?.iron), 0, OUTPOST_STORAGE.iron),
      minerals: clamp(clampResource(data.outpostStock?.minerals), 0, OUTPOST_STORAGE.minerals),
    },
    solarFields: new Set(),
    iron: clampResource(data.iron), minerals: clampResource(data.minerals),
    production: null, weapons: !!data.weapons,
    liftoff: null,
    captured: !!data.captured,
    ironMineStarted: data.ironMineStarted ?? data.built.includes("ironMine"),
  };
  if (data.relay) {
    base.relay = makeStructure("relay", { x: clampPosX(data.relay.x), y: clampPosY(data.relay.y) });
    base.relay.hp = clampHull(data.relay.hp, RELAY_HULL);
  }
  if (data.yard) {
    base.yard = makeStructure("yard", { x: clampPosX(data.yard.x), y: clampPosY(data.yard.y) });
    base.yard.hp = clampHull(data.yard.hp, STRUCTURE_HULL.yard);
  }
  if (data.production && data.production.type) {
    base.production = { type: data.production.type, remaining: Math.max(0, data.production.remaining || 0), exiting: null };
  }
  for (const field of data.solarFields || []) {
    const solar = makeStructure("solar", field);
    if (Number.isFinite(field.hp)) solar.hp = clampHull(field.hp, solar.hp);
    solar.broken = !!field.broken;
    solar.failAt = field.failAt ?? Infinity;
    solar.repairAt = field.repairAt ?? null;
    base.solarFields.add(solar);
  }
  return base;
}

function restoreRepeatableFacilities(data) {
  const { base } = state;
  const legacy = () => [...base.built].filter(repeatableFacility).map((type) => ({
    type, hp: data.facilityHull?.[type], mode: type === "tower" ? data.towerMode : undefined,
    deposit: data.mines?.[type], ...(!FACILITIES[type].resource ? data.positions?.[type] : {}),
  }));
  const savedFacilities = Array.isArray(data.repeatableFacilities) ? data.repeatableFacilities : legacy();
  for (const type of [...base.built].filter(repeatableFacility)) base.built.delete(type);
  for (const saved of savedFacilities) {
    if (!saved || !repeatableFacility(saved.type)) continue;
    const { type } = saved;
    const resource = FACILITIES[type].resource;
    const plot = resource ? saved.deposit : saved;
    if (!plot || !Number.isFinite(plot.x) || !Number.isFinite(plot.y)) continue;
    const deposit = resource ? restoreDeposit({ ...plot, resource }) : null;
    const position = deposit || { x: clampPosX(plot.x), y: clampPosY(plot.y) };
    if (state.buildings.some((site) => site.type === type &&
        site.structure.x === position.x && site.structure.y === position.y)) continue;
    const structure = makeStructure(type, position);
    if (Number.isFinite(saved.hp)) structure.hp = clampHull(saved.hp, structure.hp);
    if (!structure.hp) continue;
    if (deposit) {
      structure.remoteMine = saved.remoteMine === true;
      structure.deposit = state.deposits.find((field) => field.resource === resource &&
        field.x === deposit.x && field.y === deposit.y) || deposit;
    }
    if (type === "tower" && Object.hasOwn(TOWER_MODES, saved.mode)) structure.mode = saved.mode;
    state.buildings.push(structure.footprint);
    base.built.add(type);
  }
}

function restoreExploration(data) {
  if (Array.isArray(data) && data.length === grid.length) return new Uint8Array(data);
  return new Uint8Array(grid.length);
}

function restoreSurveyed(data) {
  const surveyed = new Set();
  if (Array.isArray(data)) {
    for (const entry of data) {
      const found = state.deposits.find((field) => field.resource === entry.resource && field.x === entry.x && field.y === entry.y);
      if (found) surveyed.add(found);
    }
  }
  return surveyed;
}

function saveCheckpoint(nextMission = state.mission) {
  const data = {
    version: CHECKPOINT_VERSION, mission: nextMission,
    time: state.time, capture: state.capture,
    player: state.units.indexOf(state.player),
    units: state.units.map(serializeUnit),
    guards: state.guards.map(serializeGuard),
    base: serializeBase(state.base),
    deposits: state.deposits.map(serializeDeposit),
    ruins: state.ruins.map((ruin) => ({ x: ruin.x, y: ruin.y, hp: ruin.hp, name: ruin.name })),
    explored: Array.from(state.explored),
    surveyed: [...state.surveyedDeposits].map((deposit) => ({ x: deposit.x, y: deposit.y, resource: deposit.resource })),
    rail: {
      closed: state.railClosed,
      trains: state.railTrains.map(({ id, hp, position, speed }) => ({ id, hp, position, speed })),
      sections: (state.railSections || []).map(({ hp }) => ({ hp })),
    },
  };
  memoryCheckpoint = JSON.stringify(data);
  try {
    localStorage.setItem(CHECKPOINT_KEY, memoryCheckpoint);
  } catch {
    // localStorage unavailable: the session keeps an in-memory checkpoint.
  }
}

function loadCheckpoint() {
  try {
    const raw = memoryCheckpoint ?? localStorage.getItem(CHECKPOINT_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    return saveValid(data) ? data : null;
  } catch {
    return null;
  }
}

function saveValid(data) {
  if (!data || data.version !== CHECKPOINT_VERSION || (data.mission !== 2 && data.mission !== 3)) return false;
  if (typeof data.time !== "number" || !isFinite(data.time)) return false;
  if (typeof data.capture !== "number" || !isFinite(data.capture)) return false;
  if (!Number.isInteger(data.player) || data.player < -1) return false;
  if (!Array.isArray(data.units) || !data.units.every(isSaveUnit)) return false;
  if (data.player >= data.units.length) return false;
  if (!data.base || !Array.isArray(data.base.built)) return false;
  if (!Array.isArray(data.deposits) || !data.deposits.every(isSaveDeposit)) return false;
  if (!Array.isArray(data.guards) || !data.guards.every(isSaveGuard)) return false;
  if (!Array.isArray(data.explored) || data.explored.length !== grid.length) return false;
  return data.explored.every((value) => value === 0 || value === 1);
}

function isSaveUnit(data) {
  return Boolean(
    data && typeof data.x === "number" && isFinite(data.x) &&
    typeof data.y === "number" && isFinite(data.y) &&
    typeof data.hp === "number" && isFinite(data.hp) &&
    typeof data.shield === "number" && isFinite(data.shield) &&
    typeof data.type === "string" && Object.hasOwn(UNIT_TYPES, data.type) &&
    (data.carrier == null || Number.isInteger(data.carrier)) &&
    (data.passengers == null || Array.isArray(data.passengers)) &&
    (data.harvestDeposit == null || Number.isInteger(data.harvestDeposit)) &&
    (data.route == null || Array.isArray(data.route))
  );
}

function isSaveDeposit(data) {
  return Boolean(
    data && typeof data.x === "number" && isFinite(data.x) &&
    typeof data.y === "number" && isFinite(data.y) &&
    typeof data.resource === "string" &&
    (data.resource === "iron" || data.resource === "minerals") &&
    typeof data.remaining === "number" && isFinite(data.remaining) &&
    typeof data.reserve === "number" && isFinite(data.reserve) &&
    Array.isArray(data.stones) &&
    data.stones.every((stone) => stone && typeof stone.x === "number" && typeof stone.y === "number" && typeof stone.size === "number")
  );
}

function isSaveGuard(data) {
  return Boolean(
    data && typeof data.x === "number" && isFinite(data.x) &&
    typeof data.y === "number" && isFinite(data.y) &&
    typeof data.hp === "number" && isFinite(data.hp)
  );
}

function startMission2() {
  const data = loadCheckpoint();
  if (!data) { reset(); return; }
  if (data.mission === 3) { startMission3(); return; }
  try {
    restoreMission(data);
  } catch {
    memoryCheckpoint = null;
    reset();
  }
}

function startMission3() {
  const data = loadCheckpoint();
  if (!data || data.mission !== 3) { reset(); return; }
  try {
    restoreMission(data);
  } catch {
    memoryCheckpoint = null;
    reset();
  }
}

function restoreMission(data) {
  if (!state) reset();
  gameAudio.stop();
  cancelSelectionGesture();
  state.mission = data.mission;
  state.result = null;
  state.time = Math.max(0, data.time);
  state.railClosed = data.rail?.closed === true;
  // Rebuild the fixed sections, then re-apply saved damage. Older checkpoints
  // without section data simply start with every section intact.
  state.railSections = makeRailSections();
  const savedSections = Array.isArray(data.rail?.sections) ? data.rail.sections : [];
  state.railRevision = 0;
  for (const [index, section] of state.railSections.entries()) {
    const saved = savedSections[index];
    if (saved && Number.isFinite(saved.hp)) section.hp = clamp(saved.hp, 0, section.maxHp);
    section.broken = section.hp <= 0;
    if (section.broken) state.railRevision++;
  }
  surveyed.railRevision = -1;
  const savedTrains = Array.isArray(data.rail?.trains) ? data.rail.trains : [];
  state.railTrains = savedTrains.filter((train) => train && Number.isInteger(train.id) && train.id >= 0 &&
    [train.hp, train.position, train.speed].every(Number.isFinite))
    .map(({ id, hp, position, speed }) => makeTrain(id, clamp(position, 0, railLength), clamp(hp, 0, TRAIN_HULL), clamp(speed, 0, 100)))
    .sort((a, b) => a.id - b.id);
  tickRailTraffic(0);
  state.capture = Math.max(0, Math.min(1, data.capture || 0));
  state.deposits = (data.deposits || []).map(restoreDeposit);
  const units = data.units.map(restoreUnit);
  restoreUnitLinks(units, state.deposits);
  state.units = units;
  state.player =
    typeof data.player === "number" && data.player >= 0 && data.player < units.length
      ? units[data.player]
      : (units.find((unit) => unit.builder && onField(unit)) || units[0] || null);
  if (!state.player) { reset(); return; }
  const fallback = units.find(onField);
  state.selected = new Set(onField(state.player) ? [state.player] : fallback ? [fallback] : []);
  state.selectionFocus = null;
  state.cameraTarget = null;
  state.guards = [];
  state.stationAttack = state.mission === 2 ? { next: 0, wait: null, active: [] } : null;
  state.evacuation = null;
  state.sabotageCue = null;
  state.powerNotice = null;
  state.zones = (state.mission === 3 ? SUBSTATIONS : MISSION_ZONES).map((zone) => ({ x: zone.x, y: zone.y, radius: zone.radius, held: 0 }));
  state.base = restoreBase(data.base);
  state.relay = state.base.relay;
  state.ruins = abandonedCamps.map((camp, index) => {
    const ruin = makeStructure("ruin", camp, camp.name);
    const saved = data.ruins && data.ruins[index];
    if (saved && typeof saved.hp === "number") ruin.hp = clampHull(saved.hp, STRUCTURE_HULL.ruin);
    return ruin;
  });
  state.buildings = [state.base.relay.footprint];
  if (state.base.yard) state.buildings.push(state.base.yard.footprint);
  for (const type of state.base.built) {
    if (!FACILITIES[type] || repeatableFacility(type)) continue;
    const position = state.base.positions[type];
    if (!position) continue;
    const structure = makeStructure(type, position);
    const hull = data.base.facilityHull?.[type];
    if (Number.isFinite(hull)) structure.hp = clampHull(hull, structure.hp);
    state.buildings.push(structure.footprint);
  }
  restoreRepeatableFacilities(data.base);
  state.selectedBuilding = null;
  state.yardPlan = null;
  state.buildings.push(...[...state.base.solarFields].map((solar) => solar.footprint));
  state.buildings.push(...state.ruins.filter((ruin) => ruin.hp).map((ruin) => ruin.footprint));
  state.explored = restoreExploration(data.explored);
  state.surveyedDeposits = restoreSurveyed(data.surveyed);
  state.visionPositions = new WeakMap();
  state.fogRevision = 0;
  const { zones } = state;
  state.cameraTarget = {
    x: zones.reduce((sum, zone) => sum + zone.x, 0) / zones.length,
    y: zones.reduce((sum, zone) => sum + zone.y, 0) / zones.length,
  };
  for (const zone of zones) revealArea(zone, 116);
  if (state.mission === 2) {
    for (let offset = trainStops[1] + 52; offset < trainStops[2]; offset += 78) {
      revealArea(railPoint(offset), 106);
    }
  }
  state.placement = null;
  state.yardPreview = false;
  state.demolition = null;
  state.aiming = false;
  state.patrolDraft = null;
  state.banter = null;
  state.nextBanter = state.time + 12;
  keys.clear();
  ui.result.hidden = true;
  setMissionHeader();
  rebuildNavigation();
  // Replan saved pipes against the intact railway: keep still-valid links
  // individually and omit legacy paths that can no longer reach the yard.
  state.base.pipelines = planPipelines(state.base);
  state.guards = state.mission === 3 ? mission3Guards() : mission2Guards();
  updateExploration();
  updateCamera();
  updateHud();
  gameAudio.ready("builder");
}

function moveUnit(unit, dt, speed, manual = false) {
  let dx = 0;
  let dy = 0;
  if (manual) {
    for (const key of keys) {
      dx += movement[key][0];
      dy += movement[key][1];
    }
    unit.route = [];
    unit.target = null;
  } else {
    while (unit.route.length && distance(unit, unit.route[0]) < .001) unit.route.shift();
    const next = unit.route[0];
    if (!next) {
      unit.target = null;
      return;
    }
    dx = next.x - unit.x;
    dy = next.y - unit.y;
  }
  const length = Math.hypot(dx, dy);
  if (!length) return;
  const step = manual ? speed * dt : Math.min(length, speed * dt);
  unit.angle = Math.atan2(dy, dx);
  advance(unit, dx / length * step, dy / length * step);
}

function startHarvest(deposit) {
  const { base } = state;
  if (!base?.yard) return false;
  const harvesters = [...state.selected].filter((unit) => unit.type === "harvester" && onField(unit));
  if (!harvesters.length) return false;
  for (const unit of harvesters) {
    const returning = !deposit || unit.mineralCargo >= HARVEST_CAPACITY ||
      (unit.mineralCargo > 0 && unit.cargoResource !== deposit.resource);
    clearUnitOrders(unit);
    unit.harvest = { deposit, returning, retryAt: 0 };
  }
  return true;
}

function startOutpostHaul() {
  const harvesters = [...state.selected].filter((unit) => unit.type === "harvester" && onField(unit));
  for (const unit of harvesters) {
    clearUnitOrders(unit);
    unit.outpostHaul = { retryAt: 0 };
  }
  return harvesters.length > 0;
}

function tickOutpostHaul(unit) {
  const { base } = state;
  if (!base?.yard) {
    unit.route = [];
    unit.target = null;
    return;
  }
  const outpost = miningOutpost();
  if (!outpost) {
    clearUnitOrders(unit);
    if (unit.mineralCargo) unit.harvest = { deposit: null, returning: true, retryAt: 0 };
    return;
  }
  const resource = unit.mineralCargo ? unit.cargoResource :
    ["iron", "minerals"].find((type) => base.outpostStock[type] > 0 && base[type] < storageCapacity(base, type));
  if (!resource) {
    unit.route = [];
    unit.target = null;
    return;
  }
  const goal = unit.mineralCargo ? base.yard : outpost;
  if (distance(unit, goal) > 85 || railSide(unit) !== railSide(goal)) {
    if (!unit.route.length && state.time >= unit.outpostHaul.retryAt) {
      routeTo(goal, unit);
      unit.outpostHaul.retryAt = state.time + .75;
    }
    return;
  }
  unit.route = [];
  unit.target = null;
  unit.outpostHaul.retryAt = 0;
  if (!unit.mineralCargo) {
    const free = storageCapacity(base, resource) - base[resource];
    const payload = Math.min(HARVEST_CAPACITY, base.outpostStock[resource], free);
    base.outpostStock[resource] -= payload;
    unit.mineralCargo = payload;
    unit.cargoResource = resource;
    return;
  }
  const free = Math.max(0, storageCapacity(base, resource) - base[resource]);
  const delivered = Math.min(free, unit.mineralCargo);
  base[resource] += delivered;
  unit.mineralCargo -= delivered;
  if (unit.mineralCargo <= 0) unit.cargoResource = null;
}

function tickHarvest(unit, dt) {
  const { base } = state;
  if (!base.yard) return;
  const order = unit.harvest;
  const { deposit } = order;
  if (!order.returning && deposit.remaining <= 0) {
    if (!unit.mineralCargo) {
      unit.harvest = null;
      unit.route = [];
      unit.target = null;
      return;
    }
    order.returning = true;
    order.retryAt = 0;
    unit.route = [];
  }
  const goal = order.returning ? base : deposit;
  const range = order.returning ? 78 : RESOURCE_RADIUS + 19;
  if (distance(unit, goal) > range) {
    if (!unit.route.length && state.time >= order.retryAt) {
      routeTo(goal, unit);
      order.retryAt = state.time + .75;
    }
    return;
  }
  unit.route = [];
  unit.target = null;
  if (order.returning) {
    if (unit.mineralCargo > 0) {
      const resource = unit.cargoResource;
      const free = Math.max(0, storageCapacity(base, resource) - base[resource]);
      const amount = Math.min(free, unit.mineralCargo);
      base[resource] += amount;
      unit.mineralCargo -= amount;
      if (unit.mineralCargo > 0) return;
      unit.cargoResource = null;
    }
    if (!deposit?.remaining) unit.harvest = null;
    else {
      order.returning = false;
      order.retryAt = 0;
    }
    return;
  }
  unit.angle = angle(unit, deposit);
  unit.cargoResource = deposit.resource;
  unit.mineralCargo += extractDeposit(deposit, Math.min(12 * dt, HARVEST_CAPACITY - unit.mineralCargo));
  if ((unit.nextHarvestDust ?? 0) <= state.time) {
    const scoop = unitPoint(unit, unit.angle, 23, 0);
    scatter("dust", scoop, 5, 6, 27, .33, .71, 5, 11, unit.angle + Math.PI, 1.5);
    unit.nextHarvestDust = state.time + .25;
  }
  if (unit.mineralCargo >= HARVEST_CAPACITY || !deposit.remaining) {
    order.returning = true;
    order.retryAt = 0;
  }
}

function canAttack(unit) {
  return onField(unit) && !unit.builder && !unit.scout && UNIT_TYPES[unit.type].damage > 0;
}

function attackPosition(unit, target, range) {
  const approach = angle(target, unit);
  const distanceToTarget = target.footprint ? Math.hypot(target.footprint.w, target.footprint.h) / 2 : 18;
  for (const fraction of [.75, .93, .54]) {
    const candidates = Array.from({ length: 12 }, (_, i) =>
      unitPoint(target, approach + i * Math.PI / 6, Math.max(distanceToTarget + 16, range * fraction), 0));
    for (const point of candidates.sort((a, b) => distance(a, unit) - distance(b, unit))) {
      if (distance(point, target) >= range || blocked(point.x, point.y) ||
          !clearLine(point, target, 0, target.footprint)) continue;
      routeTo(point, unit);
      if (unit.target) return;
    }
  }
}

function shootTarget(unit, target, spec) {
  unit.angle = angle(unit, target);
  unit.shot = spec.interval * (unit.injury?.arm ? 1.35 : 1);
  const bonus = state.base?.weapons ? (isInfantry(unit) ? 2 : 3) : 0;
  fire(unit, target, spec.damage + bonus, "#ff6661");
}

function tickAttack(unit, spec) {
  const order = unit.attack;
  const { target } = order;
  if (!onField(target)) {
    unit.attack = null;
    unit.route = [];
    unit.target = null;
    return;
  }
  if (distance(unit, target) < spec.range && clearLine(unit, target, 0, target.footprint)) {
    unit.route = [];
    unit.target = null;
    if (unit.shot <= 0) shootTarget(unit, target, spec);
  } else if (state.time >= order.retryAt) {
    if (!unit.route.length || !target.footprint) attackPosition(unit, target, spec.range);
    order.retryAt = state.time + .6;
  }
}

function railSectionAt(point, threshold = 32) {
  const sections = state.railSections;
  if (!sections) return null;
  let best = null;
  let bestGap = threshold;
  for (const section of sections) {
    for (let offset = section.start; offset <= section.end; offset += 12) {
      const sample = railPoint(offset);
      const gap = Math.hypot(sample.x - point.x, sample.y - point.y);
      if (gap < bestGap) { bestGap = gap; best = section; }
    }
    const tail = railPoint(section.end);
    const gap = Math.hypot(tail.x - point.x, tail.y - point.y);
    if (gap < bestGap) { bestGap = gap; best = section; }
  }
  return best;
}

function issueRepairAt(point) {
  const engineers = [...state.selected].filter((unit) => unit.type === "engineer" && onField(unit));
  if (!engineers.length) return false;
  const section = railSectionAt(point);
  if (!section || section.hp > 0 || !isExplored(section)) return false;
  for (const unit of engineers) {
    clearUnitOrders(unit);
    unit.repair = { section, progress: 0, retryAt: 0 };
  }
  updateHud();
  return true;
}

function tickRepair(mech, dt) {
  const order = mech.repair;
  const section = order.section;
  if (!section || section.hp > 0) {
    mech.repair = null;
    mech.route = [];
    mech.target = null;
    return;
  }
  if (distance(mech, section) > RAIL_REPAIR_RANGE) {
    order.progress = 0;
    if (!mech.route.length && state.time >= order.retryAt) {
      routeTo(section, mech);
      order.retryAt = state.time + .6;
    }
    return;
  }
  mech.route = [];
  mech.target = null;
  mech.angle = angle(mech, section);
  order.progress += dt;
  if (state.time >= (order.nextSpark ?? 0)) {
    const point = unitPoint(mech, mech.angle, 14, 0);
    scatter("spark", point, 2, 16, 48, .1, .26, .6, 1.4, mech.angle, .8);
    order.nextSpark = state.time + .3;
  }
  if (order.progress < RAIL_REPAIR_TIME) return;
  section.hp = section.maxHp;
  section.broken = false;
  section.flash = 0;
  state.railRevision++;
  scatter("spark", section, 8, 24, 70, .16, .4, .8, 1.8);
  mech.repair = null;
  updateHud();
}

function tickUnit(mech, dt) {
  if (!onField(mech)) return;
  const type = UNIT_TYPES[mech.type];
  const manual = state.selected.has(mech) && keys.size > 0;
  if (manual) clearUnitOrders(mech);
  if (mech.boarding && tickBoarding(mech)) return;
  if (mech.outpostHaul) tickOutpostHaul(mech);
  if (mech.harvest && state.base) tickHarvest(mech, dt);
  if (mech.repair) tickRepair(mech, dt);
  const patrolTarget = mech.patrol && canAttack(mech) ? firingTarget(mech, state.guards, type.range) : null;
  const resumePatrol = mech.patrol?.engaged && !patrolTarget && mech.route.length > 0;
  if (mech.patrol) mech.patrol.engaged = Boolean(patrolTarget);
  if (!patrolTarget && !resumePatrol) tickPatrol(mech);
  let speed = mech.type === "transport" && isOnRoad(mech) ? type.speed * TRANSPORT_ROAD_SPEED : type.speed;
  const legsLost = mech.injury?.legs.length ?? 0;
  if (legsLost) speed *= legsLost === 1 ? .66 : .31;
  if (patrolTarget) mech.angle = angle(mech, patrolTarget);
  else moveUnit(mech, dt, speed, manual);
  if (isInfantry(mech)) {
    const facing = state.time - mech.lastMotion < .12 ? mech.heading : mech.angle;
    const delta = facing - mech.visualAngle;
    mech.visualAngle += Math.atan2(Math.sin(delta), Math.cos(delta)) * Math.min(1, dt * 13);
  }
  mech.shot -= dt;
  mech.quiet += dt;
  mech.flash = Math.max(0, mech.flash - dt);
  mech.recoil = Math.max(0, mech.recoil - dt);
  if (mech.quiet > 2.4) mech.shield = Math.min(type.shield, mech.shield + 23 * dt);
  if (!canAttack(mech)) return;
  if (mech.attack) {
    tickAttack(mech, type);
    return;
  }
  if (mech.shot > 0) return;
  const target = patrolTarget || firingTarget(mech, state.guards, type.range) || trainFiringTarget(mech, type.range);
  if (target) shootTarget(mech, target, type);
}

function firingTarget(unit, candidates, range, ownFootprint = null) {
  let target;
  for (const candidate of candidates) {
    const gap = distance(unit, candidate);
    if (!onField(candidate) || gap >= range || !clearLine(unit, candidate, 0, candidate.footprint || ownFootprint)) continue;
    target = candidate;
    range = gap;
  }
  return target;
}

function tickGuard(bot, dt) {
  if (!bot.hp) return;
  if (blocked(bot.x, bot.y)) {
    const position = grid[nearestCell(bot)];
    if (!position) return;
    bot.x = position.x;
    bot.y = position.y;
    if (!bot.raid) bot.home = { ...position };
    if (bot.target) routeTo(bot.target, bot);
  }
  bot.flash = Math.max(0, bot.flash - dt);
  bot.recoil = Math.max(0, bot.recoil - dt);
  bot.shot -= dt;
  const structures = state.buildings.filter((site) => site.type === "yard" || FACILITIES[site.type] ||
    (site.type === "relay" && state.base?.captured)).map((site) => site.structure);
  const target = firingTarget(bot, state.units, 149) || firingTarget(bot, structures, 149) ||
    firingTarget(bot, state.ruins, 149);
  if (target) {
    bot.angle = angle(bot, target);
    if (bot.shot <= 0) {
      bot.shot = .48;
      fire(bot, target, 13, "#ffae6d");
    }
    return;
  }
  if (bot.raid) {
    moveUnit(bot, dt, 80);
    return;
  }
  const sway = state.time * .77 + bot.phase;
  const x = bot.home.x + Math.sin(sway) * 28;
  const y = bot.home.y + Math.cos(sway) * 9;
  const stride = Math.hypot(x - bot.x, y - bot.y);
  if (stride > 1) {
    bot.angle = Math.atan2(y - bot.y, x - bot.x);
    const step = Math.min(stride, dt * 48);
    advance(bot, (x - bot.x) / stride * step, (y - bot.y) / stride * step);
  }
}

function repeatableFacility(type) {
  return type === "tower" || Boolean(FACILITIES[type]?.resource);
}

function facilityPosition(base, type) {
  return base.positions[type];
}

function suggestedFacilityPosition(base, type) {
  const offset = FACILITIES[type];
  return { x: base.x + offset.x, y: base.y + offset.y };
}

function pipePorts(type, position, facing) {
  const [width, height] = BUILDING_FOOTPRINTS[type];
  const footprint = state.buildings.find((building) => building.type === type &&
    building.structure.x === position.x && building.structure.y === position.y);
  return [[-1, 0], [1, 0], [0, -1], [0, 1]]
    .map(([dx, dy]) => ({
      inlet: { x: position.x + dx * width / 4, y: position.y + dy * height / 4 },
      approach: { x: position.x + dx * (width / 2 + 17), y: position.y + dy * (height / 2 + 17) },
    }))
    .filter(({ inlet, approach }) => !blocked(approach.x, approach.y) && !nearRail(approach) &&
      clearLine(inlet, approach, 4, footprint) && !segmentCrossesRail(inlet, approach, RAIL_CLEARANCE))
    .sort((a, b) => distance(a.approach, facing) - distance(b.approach, facing));
}

function makePipeline(sourceType, source, destinationType, destination, colors) {
  if (railSide(source) !== railSide(destination)) return null;
  const outlets = pipePorts(sourceType, source, destination);
  const inlets = pipePorts(destinationType, destination, source);
  let best = null;
  for (const from of outlets) {
    for (const to of inlets) {
      const minimum = distance(from.inlet, from.approach) + distance(from.approach, to.approach) + distance(to.approach, to.inlet);
      if (minimum > PIPELINE_LIMIT || (best && minimum >= best.length)) continue;
      const guide = { ...from.approach, hp: 1, route: [], target: null };
      if (routeClear(from.approach, to.approach, 12, null, true)) guide.route = [to.approach];
      else {
        routeTo(to.approach, guide, true);
        if (!guide.target) continue;
      }
      const points = [from.inlet, from.approach, ...guide.route, to.inlet];
      if (polylineCrossesRail(points)) continue;
      let length = 0;
      const segments = [];
      for (let i = 1; i < points.length; i++) {
        const a = points[i - 1];
        const b = points[i];
        const span = distance(a, b);
        if (span < .01) continue;
        segments.push({ x: a.x, y: a.y, dx: (b.x - a.x) / span, dy: (b.y - a.y) / span, start: length, span });
        length += span;
      }
      if (length <= PIPELINE_LIMIT && (!best || length < best.length)) {
        best = { points: points.map(({ x, y }) => [x, y]), colors, segments, length,
          sourceType, destinationType, sourceX: source.x, sourceY: source.y };
      }
    }
  }
  return best;
}

function miningOutpost() {
  return state.buildings.find(({ type, structure }) => type === "outpost" && structure.hp > 0)?.structure;
}

function minePipeline(base, mine) {
  return base.pipelines.find((pipe) => pipe.sourceType === mine.type && pipe.sourceX === mine.x && pipe.sourceY === mine.y);
}

function planPipelines(base) {
  const pipes = [];
  const palette = new Set();
  const outpost = miningOutpost();
  for (const { type, structure } of state.buildings) {
    if (!structure.deposit) continue;
    const colors = [FACILITIES[type].color];
    const yardPipe = makePipeline(type, structure, "yard", base, colors);
    if (yardPipe) {
      pipes.push(yardPipe);
      palette.add(colors[0]);
    } else if (outpost) {
      const outpostPipe = makePipeline(type, structure, "outpost", outpost, colors);
      if (outpostPipe) pipes.push(outpostPipe);
    }
  }
  const colors = [...palette];
  if (!colors.length) return pipes;
  for (const type of ["workshop", "storage"]) {
    if (!base.built.has(type)) continue;
    const pipe = makePipeline("yard", base, type, facilityPosition(base, type), colors);
    if (pipe) pipes.push(pipe);
  }
  return pipes;
}

function footprintsOverlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function canPlaceBuilding(type, position, exclude = null) {
  const site = buildingFootprint(type, position);
  if (site.x < 15 || site.y < 15 || site.x + site.w > WORLD.w - 15 || site.y + site.h > WORLD.h - 15) return false;
  const overlaps = (other) => footprintsOverlap(site, other);
  return !walls.some(overlaps) && !substationSites.some(overlaps) && !state.buildings.some(overlaps) &&
    !STATION_TRACK.some(([x, y]) => inObstacle({ x, y }, site, 18)) &&
    !state.deposits.some((field) => (field !== position || !FACILITIES[type]?.resource) && Math.hypot(
      field.x - clamp(field.x, site.x, site.x + site.w),
      field.y - clamp(field.y, site.y, site.y + site.h),
    ) < RESOURCE_RADIUS) &&
    ![...state.units, ...state.guards].some((unit) => unit !== exclude && onField(unit) && inObstacle(unit, site, 12));
}

function mineFitsYard(type, deposit, yard, exclude = null) {
  return deposit.remaining > 0 && distance(yard, deposit) <= PIPELINE_LIMIT &&
    railSide(deposit) === railSide(yard) &&
    canPlaceBuilding(type, deposit, exclude) &&
    !footprintsOverlap(buildingFootprint(type, deposit), buildingFootprint("yard", yard));
}

function canPlaceMine(type, deposit) {
  const outpost = miningOutpost();
  return state.surveyedDeposits.has(deposit) && isExplored(deposit) &&
    (mineFitsYard(type, deposit, state.base) || (outpost && mineFitsYard(type, deposit, outpost)));
}

function missingSurvey() {
  const found = new Set([...state.surveyedDeposits].map((deposit) => deposit.resource));
  if (!found.size) return "surveyBoth";
  if (!found.has("iron")) return "surveyIron";
  if (!found.has("minerals")) return "surveyMinerals";
  return null;
}

function canDeploy() {
  const { player, base, result } = state;
  if (base?.yard || result || !player.builder || !onField(player)) return false;
  if (base) return !player.route.length && !keys.size && Boolean(relocatedYardPlan());
  if (distance(player, RELAY) < 280 || !surveyExit(player)) return false;
  return canPlaceBuilding("yard", player, player) &&
    ["ironMine", "mineralMine"].every((type) => state.deposits.some((deposit) =>
    deposit.resource === FACILITIES[type].resource && mineFitsYard(type, deposit, player, player)));
}

function surveyExit(yard) {
  const [width, height] = BUILDING_FOOTPRINTS.yard;
  return [[-width / 2 - 20, 0], [width / 2 + 20, 0], [0, -height / 2 - 20], [0, height / 2 + 20]]
    .map(([dx, dy]) => ({ x: yard.x + dx, y: yard.y + dy }))
    .find((point) => !blocked(point.x, point.y));
}

function relocatedYardPlan() {
  const { player, base, buildings } = state;
  if (!canPlaceBuilding("yard", player, player)) return null;
  const { x, y } = player;
  const cached = state.yardPlan;
  if (cached?.x === x && cached.y === y && cached.buildings === buildings) return cached.plan;
  const plan = planRelocatedYard(player, base);
  state.yardPlan = { x, y, buildings, plan };
  return plan;
}

function planRelocatedYard(player, base) {
  const { x, y } = player;
  const candidate = { ...base, x, y };
  const existingSolar = [...base.solarFields].filter((field) => solarCableRoute(base, field));
  if (existingSolar.some((field) => !solarCableRoute(candidate, field))) return null;

  const yard = makeStructure("yard", candidate);
  const previousOpen = open;
  state.buildings.push(yard.footprint);
  open = open.slice();
  try {
    rebuildNavigation(false);
    const workshop = candidate.positions.workshop;
    const exiting = candidate.production?.exiting;
    if (workshop && !workshopExitRoute(workshop)) return null;
    if (exiting && !workshopRouteClear(exiting, exiting.route)) return null;
    const pipelines = planPipelines(candidate);
    const disconnected = base.pipelines.some((existing) => !pipelines.some((pipe) =>
      pipe.sourceType === existing.sourceType && pipe.destinationType === existing.destinationType &&
      (pipe.sourceType === "yard" || (pipe.sourceX === existing.sourceX && pipe.sourceY === existing.sourceY))));
    return disconnected ? null : { yard, pipelines };
  } finally {
    state.buildings.pop();
    open = previousOpen;
  }
}

function packYard() {
  const { base } = state;
  if (state.result || !base?.yard?.hp || state.selectedBuilding !== base.yard) return;
  const yard = base.yard;
  const builder = { ...unitAt({ x: yard.x, y: yard.y }, "mech"), builder: true };
  builder.hp *= yard.hp / STRUCTURE_HULL.yard;
  builder.shield = 0;
  base.yard = null;
  state.buildings = state.buildings.filter((site) => site !== yard.footprint);
  for (const unit of state.units) {
    if (!unit.harvest?.returning) continue;
    unit.route = [];
    unit.target = null;
  }
  state.units.push(builder);
  state.player = builder;
  state.aiming = false;
  state.patrolDraft = null;
  state.placement = null;
  state.demolition = null;
  state.yardPreview = false;
  state.yardPlan = null;
  keys.clear();
  cancelSelectionGesture();
  rebuildNavigation();
  selectUnits([builder], true);
  updateHud();
}

function deployYard() {
  if (!canDeploy()) return;
  if (state.base) {
    const { base, player } = state;
    const { yard, pipelines } = relocatedYardPlan();
    yard.hp *= player.hp / UNIT_TYPES.mech.hp;
    base.yard = yard;
    base.x = yard.x;
    base.y = yard.y;
    base.pipelines = pipelines;
    for (const field of base.solarFields) solarCableRoutes.delete(field);
    state.buildings.push(yard.footprint);
    state.units = state.units.filter((unit) => unit !== player);
    state.yardPreview = false;
    state.yardPlan = null;
    keys.clear();
    rebuildNavigation();
    const scout = state.units.find((unit) => unit.scout && onField(unit));
    selectUnits(scout ? [scout] : [], Boolean(scout));
    updateExploration();
    updateHud();
    return;
  }
  gameAudio.activate();
  state.yardPreview = false;
  const { x, y } = state.player;
  const exit = surveyExit(state.player);
  state.base = {
    x, y, built: new Set(), positions: {}, pipelines: [], outpostStock: { iron: 0, minerals: 0 }, iron: 55, minerals: 0, production: null, weapons: false,
    ironMineStarted: false, solarFields: new Set(),
    liftoff: null, captured: false,
    relay: state.relay,
  };
  const scout = { ...unitAt(exit, "infantry"), scout: true };
  state.units = [scout];
  state.selected = new Set([scout]);
  state.selectionFocus = null;
  state.base.yard = makeStructure("yard", state.base);
  state.buildings.push(state.base.yard.footprint);
  rebuildNavigation();
  keys.clear();
  updateExploration();
  updateCamera();
  updateHud();
}

function powerBudget(base) {
  let capacity = base.captured ? RELAY_POWER : 0;
  if (state.mission === 3 && state.zones) {
    for (const zone of state.zones) if (zone.held >= 1) capacity += SUBSTATION_POWER;
  }
  let demand = 0;
  for (const field of base.solarFields) {
    if (!field.broken) capacity += FACILITIES.solar.power;
  }
  for (const { type, structure } of state.buildings) {
    if (!FACILITIES[type] || type === "solar") continue;
    demand -= FACILITIES[type].power;
    if (type === "tower") demand += towerMode(structure).power;
  }
  for (const unit of state.units) {
    if (unit.hp > 0 && !unit.scout) demand += UNIT_TYPES[unit.type].power;
  }
  if (base.production) demand += WORKSHOP_PRODUCTS[base.production.type].power;
  return { capacity, demand };
}

function hasOperatingPower(base) {
  if (!base.yard) return false;
  const { capacity, demand } = powerBudget(base);
  return capacity >= demand;
}

function nextSolarFailure() {
  return state.time + 100 + Math.random() * 75;
}

function updateSolar(base) {
  let failed = false;
  for (const field of base.solarFields) {
    if (!field.broken && state.time >= field.failAt) {
      field.broken = true;
      failed = true;
      scatter("spark", field, 11, 12, 46, .22, .62, 1, 2.4);
      scatter("smoke", field, 7, 5, 23, .6, 1.5, 5, 10);
    } else if (field.repairAt !== null && state.time >= field.repairAt) {
      field.broken = false;
      field.failAt = nextSolarFailure();
      field.repairAt = null;
    }
  }
  if (failed) announceSolarFailure(base);
}

function announceSolarFailure(base) {
  const { capacity, demand } = powerBudget(base);
  const key = capacity > 0 && capacity >= demand ? "solarReserveCall" : "powerOutageCall";
  state.powerNotice = { key, until: state.time + 10 };
  gameAudio.ready(key, { priority: true });
}

function canBuild(type) {
  const { base, result } = state;
  if (!base?.yard || result || (!repeatableFacility(type) && base.built.has(type)) || base.iron < FACILITIES[type].cost) return false;
  if (type === "solar") return true;
  if (type === "outpost") return base.built.has("workshop");
  if ((type === "storage" || type === "workshop") && !base.ironMineStarted) return false;
  const { capacity, demand } = powerBudget(base);
  return demand - FACILITIES[type].power <= capacity;
}

function planFacilityPlacement(type, position) {
  const { base } = state;
  const built = new Set(base.built);
  const positions = { ...base.positions };
  if (type !== "solar") {
    built.add(type);
    if (!repeatableFacility(type)) positions[type] = position;
  }
  const structure = makeStructure(type, position);
  if (FACILITIES[type].resource) structure.deposit = position;
  const { footprint } = structure;
  const previousOpen = open;
  // Test pipe routing against the proposed footprint without changing live unit orders.
  open = open.slice();
  const firstCol = Math.max(0, Math.floor((footprint.x - 12) / CELL));
  const lastCol = Math.min(COLS - 1, Math.floor((footprint.x + footprint.w + 12) / CELL));
  const firstRow = Math.max(0, Math.floor((footprint.y - 12) / CELL));
  const lastRow = Math.min(ROWS - 1, Math.floor((footprint.y + footprint.h + 12) / CELL));
  for (let row = firstRow; row <= lastRow; row++) {
    for (let col = firstCol; col <= lastCol; col++) {
      const index = row * COLS + col;
      if (inObstacle(grid[index], footprint, 12)) open[index] = false;
    }
  }
  state.buildings.push(footprint);
  try {
    const workshop = positions.workshop;
    const exiting = base.production?.exiting;
    if (workshop && !workshopExitRoute(workshop)) return { error: "workshopDoorNeedsSpace" };
    if (exiting && !workshopRouteClear(exiting, exiting.route)) return { error: "workshopDoorNeedsSpace" };
    const pipelines = planPipelines({ ...base, built, positions });
    if (base.pipelines.some((existing) => !pipelines.some((pipe) =>
      pipe.sourceType === existing.sourceType && pipe.destinationType === existing.destinationType &&
      pipe.sourceX === existing.sourceX && pipe.sourceY === existing.sourceY))) {
      return { error: "pipelineTooLong" };
    }
    if (type === "solar") {
      if (!solarCableRoute(base, position)) return { error: "pipelineTooLong" };
    } else if (FACILITIES[type].resource) {
      if (!pipelines.some((pipe) => pipe.sourceType === type && pipe.sourceX === position.x && pipe.sourceY === position.y)) {
        return { error: "pipelineTooLong" };
      }
    } else if (type === "workshop" || type === "storage") {
      if (railSide(base) !== railSide(position) ||
          (pipelines.some((pipe) => pipe.destinationType === "yard") && !pipelines.some((pipe) => pipe.destinationType === type))) {
        return { error: "pipelineTooLong" };
      }
    }
    return { footprint, built, positions, pipelines };
  } finally {
    state.buildings.pop();
    open = previousOpen;
  }
}

function placementAt(point) {
  const placement = state.placement;
  const { type } = placement;
  const { resource } = FACILITIES[type];
  const deposit = resource && state.deposits.find((field) => field.resource === resource &&
    state.surveyedDeposits.has(field) && distance(field, point) <= RESOURCE_RADIUS + 10);
  const position = deposit || point;
  if (!canBuild(type)) return { position, error: "buildingUnavailable" };
  if (!isExplored(position)) return { position, error: "placementUnexplored" };
  if (resource && !deposit) return { position, error: "minePlacementBlocked" };
  if (deposit?.remaining <= 0) return { position, error: "depositEmpty" };
  if (deposit && ![state.base, miningOutpost()].some((anchor) => anchor &&
      distance(anchor, deposit) <= PIPELINE_LIMIT && railSide(anchor) === railSide(deposit))) {
    return { position, error: "pipelineTooLong" };
  }
  if (!canPlaceBuilding(type, position)) return { position, error: "buildingPlacementBlocked" };

  const cached = placement.plan;
  if (cached?.x !== position.x || cached?.y !== position.y || cached.buildings !== state.buildings) {
    placement.plan = { x: position.x, y: position.y, buildings: state.buildings, result: planFacilityPlacement(type, position) };
  }
  const plan = placement.plan.result;
  return { position, plan: plan.error ? null : plan, error: plan.error || null };
}

function buildFacility(point) {
  if (!state.placement || !point) return;
  const { type } = state.placement;
  const { plan } = placementAt(point);
  if (!plan) {
    updateHud();
    return;
  }
  gameAudio.activate();
  const { base } = state;
  state.buildings.push(plan.footprint);
  base.iron -= FACILITIES[type].cost;
  base.built = plan.built;
  base.positions = plan.positions;
  base.pipelines = plan.pipelines;
  if (plan.footprint.structure.deposit) {
    plan.footprint.structure.remoteMine = minePipeline(base, plan.footprint.structure)?.destinationType === "outpost";
  }
  if (type === "ironMine") base.ironMineStarted = true;
  if (type === "tower") revealArea(plan.footprint.structure, 245);
  if (type === "solar") {
    const field = plan.footprint.structure;
    Object.assign(field, { broken: false, failAt: nextSolarFailure(), repairAt: null });
    base.solarFields.add(field);
  }
  rebuildNavigation();
  state.placement = null;
  updateCamera();
  updateHud();
}

function chooseFacility(type) {
  if (state.placement?.type === type) {
    cancelPlacement();
    return;
  }
  if (!canBuild(type) || (type === "outpost" && state.selectedBuilding !== state.base.yard)) return;
  state.selectedBuilding = null;
  state.demolition = null;
  state.aiming = false;
  state.patrolDraft = null;
  const { base } = state;
  const { resource } = FACILITIES[type];
  const deposit = resource && state.deposits.filter((field) => field.resource === resource && canPlaceMine(type, field))
    .sort((a, b) => distance(a, base) - distance(b, base))[0];
  state.placement = { type, focus: deposit || base, hover: null, target: null, plan: null };
  keys.clear();
  cancelSelectionGesture();
  canvas.scrollIntoView({ block: "nearest" });
  updateCamera();
  updateHud();
}

function cancelPlacement() {
  state.placement = null;
  state.yardPreview = false;
  cancelSelectionGesture();
  updateCamera();
  updateHud();
}

function canProduce(type) {
  const { base, result, units } = state;
  const spec = WORKSHOP_PRODUCTS[type];
  if (!base?.yard || result || !base.built.has("workshop") || base.production ||
      base.iron < spec.iron || base.minerals < spec.minerals) return false;
  const { capacity, demand } = powerBudget(base);
  if (demand + spec.power > capacity) return false;
  if (type === "weapons") return !base.weapons;
  return !spec.limit || units.filter((unit) => unit.hp && unit.type === type).length < spec.limit;
}

function demolitionRefund({ type, structure }) {
  const cost = FACILITIES[type].cost;
  if (type === "solar" || structure.deposit?.remaining === 0) return cost;
  return Math.floor(cost / 2);
}

function demolishFacility(site, refund = true) {
  const { base } = state;
  if (!base || state.result || !state.buildings.includes(site) || !FACILITIES[site.type]) return;
  const { type } = site;
  if (refund) base.iron += demolitionRefund(site);
  if (type === "solar") base.solarFields.delete(site.structure);
  if (type === "outpost") base.outpostStock = { iron: 0, minerals: 0 };
  if (state.selectedBuilding === site.structure) state.selectedBuilding = null;
  if (type === "workshop" && base.production) {
    if (refund) {
      const spent = WORKSHOP_PRODUCTS[base.production.type];
      base.iron += spent.iron;
      base.minerals += spent.minerals;
    }
    base.production = null;
  }
  state.buildings = state.buildings.filter((building) => building !== site);
  if (!state.buildings.some((building) => building.type === type)) {
    base.built.delete(type);
    delete base.positions[type];
  }
  rebuildNavigation();
  base.pipelines = planPipelines(base);
  state.demolition = null;
  updateHud();
}

function destroyStructure(structure) {
  if (state.selectedBuilding === structure) state.selectedBuilding = null;
  explode(structure);
  state.destroyedBuildings.push(structure);
  state.fogRevision++;
  if (FACILITIES[structure.type]) {
    demolishFacility(structure.footprint, false);
    if (structure.type === "solar" && !structure.broken && state.base && !state.result) announceSolarFailure(state.base);
  }
  else {
    state.buildings = state.buildings.filter((site) => site !== structure.footprint);
    rebuildNavigation();
    if (structure.type === "yard" || structure.type === "relay") {
      finish(false, structure.type === "yard" ? "yardLost" : "relayLost");
    }
  }
}

function repairSolar() {
  const field = state.selectedBuilding;
  if (state.result || field?.type !== "solar" || !field.hp || !field.broken || field.repairAt !== null) return;
  field.repairAt = state.time + SOLAR_REPAIR_TIME;
  updateHud();
}

function storageCapacity(base, resource) {
  return BASE_STORAGE[resource] + (base.built.has("storage") ? WAREHOUSE_STORAGE[resource] : 0);
}

function mineStorage(base, mine, powered) {
  if (!powered || !mine?.deposit?.remaining) return null;
  const pipe = minePipeline(base, mine);
  if (!pipe && mine.remoteMine) return null;
  const resource = mine.deposit.resource;
  const remote = pipe?.destinationType === "outpost";
  const stock = remote ? base.outpostStock : base;
  const capacity = remote ? OUTPOST_STORAGE[resource] : storageCapacity(base, resource);
  const free = capacity - stock[resource];
  return free > 0 ? { stock, resource, free } : null;
}

function extractDeposit(deposit, budget) {
  const amount = Math.min(deposit.remaining, budget);
  deposit.remaining = Math.max(0, deposit.remaining - amount);
  if (amount > 0 && deposit.remaining === 0) state.fogRevision++;
  return amount;
}

function completeProduction(base) {
  const { type } = base.production;
  if (type === "weapons") {
    base.weapons = true;
    base.production = null;
    return;
  }
  const workshop = facilityPosition(base, "workshop");
  const radius = WORKSHOP_EXIT_RADIUS[type] || 14;
  const route = workshopExitRoute(workshop, [...state.units, ...state.guards].filter(onField), radius);
  // No clear lane yet: keep the already paid unit queued and retry once the door clears.
  if (!route) return;
  const unit = unitAt({ x: workshop.x, y: workshop.y + WORKSHOP_DOOR.startY }, type);
  unit.angle = unit.visualAngle = Math.PI / 2;
  unit.route = route;
  base.production.exiting = unit;
  base.production.waiting = false;
}

function workshopRouteClear(start, route) {
  const footprint = state.buildings.find((site) => site.type === "workshop");
  return route.every((point, index) => clearLine(index ? route[index - 1] : start, point, 12, footprint));
}

function workshopExitRoute(workshop, occupied = [], radius = 14) {
  const apron = { x: workshop.x, y: workshop.y + WORKSHOP_DOOR.apronY };
  if (occupied.some((unit) => distance(unit, apron) < radius + 6)) return null;
  const start = { x: workshop.x, y: workshop.y + WORKSHOP_DOOR.startY };
  for (const [dx, dy] of [[0, 80], [-34, 73], [34, 73], [-57, 57], [57, 57], [-26, 107], [26, 107]]) {
    const point = { x: workshop.x + dx, y: workshop.y + dy };
    const route = [apron, point];
    if (occupied.every((unit) => distance(unit, point) >= radius + 16) && workshopRouteClear(start, route)) return route;
  }
  return null;
}

function distanceToSegment(point, a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lengthSq = dx * dx + dy * dy;
  if (!lengthSq) return distance(point, a);
  const t = clamp(((point.x - a.x) * dx + (point.y - a.y) * dy) / lengthSq, 0, 1);
  return Math.hypot(point.x - (a.x + dx * t), point.y - (a.y + dy * t));
}

function workshopExitBlocked(unit, next) {
  const clearance = (WORKSHOP_EXIT_RADIUS[unit.type] || 14) + 2;
  return [...state.units, ...state.guards].some((other) => other !== unit && onField(other) &&
    distanceToSegment(other, unit, next) < clearance);
}

function tickWorkshopExit(base, unit, dt) {
  const next = unit.route[0];
  if (!next) {
    releaseProducedUnit(base, unit);
    return;
  }
  // A unit that wandered into the lane blocks the door: wait, then roll out once it clears.
  base.production.waiting = workshopExitBlocked(unit, next);
  if (base.production.waiting) return;
  const gap = distance(unit, next);
  const step = Math.min(gap, 84 * dt);
  const angle = Math.atan2(next.y - unit.y, next.x - unit.x);
  const delta = angle - unit.visualAngle;
  unit.angle = angle;
  unit.visualAngle += Math.atan2(Math.sin(delta), Math.cos(delta)) * Math.min(1, dt * 13);
  const footprint = state.buildings.find((site) => site.type === "workshop");
  advance(unit, Math.cos(angle) * step, Math.sin(angle) * step, footprint);
  if (distance(unit, next) >= .001) return;
  unit.route.shift();
  if (!unit.route.length) releaseProducedUnit(base, unit);
}

function releaseProducedUnit(base, unit) {
  state.units.push(unit);
  base.production = null;
  gameAudio.ready(unit.type === "engineer" ? "infantry" : unit.type);
}

function towerMode(tower) {
  return TOWER_MODES[tower.mode] ?? TOWER_MODES.sentry;
}

function towerForUpgrade() {
  const tower = state.selectedBuilding;
  return tower?.type === "tower" && tower.hp > 0 ? tower : null;
}

function canUpgradeTower(mode) {
  const { base } = state;
  const spec = TOWER_MODES[mode];
  const tower = towerForUpgrade();
  if (!base?.yard || !spec?.iron || state.result || !tower || tower.mode || base.iron < spec.iron || base.minerals < spec.minerals) return false;
  const { capacity, demand } = powerBudget(base);
  return demand + spec.power <= capacity;
}

function upgradeTower(mode) {
  if (!canUpgradeTower(mode)) return;
  const { base } = state;
  const { iron, minerals } = TOWER_MODES[mode];
  base.iron -= iron;
  base.minerals -= minerals;
  towerForUpgrade().mode = mode;
  updateHud();
}

function tickTower(tower, dt, powered) {
  if (!tower?.hp) return;
  tower.shot = Math.max(0, (tower.shot ?? 0) - dt);
  tower.recoil = Math.max(0, (tower.recoil ?? 0) - dt * 2);
  if (!powered) return;
  const spec = towerMode(tower);
  const target = firingTarget(tower, state.guards, spec.range, tower.footprint);
  if (!target) return;
  tower.angle = angle(tower, target);
  if (tower.shot > 0) return;
  tower.shot = spec.interval;
  fire(tower, target, spec.damage, spec.color);
  if (!spec.radius) return;
  scatter("spark", target, 8, 24, 68, .18, .46, 1, 3);
  for (const nearby of state.guards) {
    if (nearby !== target && onField(nearby) && distance(target, nearby) < spec.radius &&
        clearLine(target, nearby)) damageTarget(nearby, Math.ceil(spec.damage / 2), angle(target, nearby));
  }
}

function tickBase(dt) {
  const { base, units, guards } = state;
  updateSolar(base);
  const powered = hasOperatingPower(base);
  for (const { type, structure } of state.buildings) {
    if (type === "tower") tickTower(structure, dt, powered);
    const storage = mineStorage(base, structure, powered);
    if (!storage) continue;
    const { stock, resource, free } = storage;
    const rate = type === "ironMine" ? 5 : 3;
    stock[resource] += extractDeposit(structure.deposit, Math.min(rate * dt, free));
  }
  if (base.production?.exiting) {
    tickWorkshopExit(base, base.production.exiting, dt);
  } else if (base.production !== null && powered) {
    base.production.remaining = Math.max(0, base.production.remaining - dt);
    if (base.production.remaining <= 0) completeProduction(base);
  }
  if (!base.captured) {
    if (guards.every((bot) => !bot.hp) && units.some((unit) => onField(unit) && distance(unit, RELAY) <= RELAY.radius)) {
      state.capture = Math.min(1, state.capture + dt / 4);
      if (state.capture >= 1) {
        base.captured = true;
        revealArea(LAUNCH_PAD, LAUNCH_VIEW_RADIUS);
        // The human crew evacuates on its own once the relay falls; alien power
        // or mineral shortages never delay the launch. A small group of
        // autonomous human combat robots stays behind to cover the departure.
        state.evacuation = EVAC_TIME;
        spawnLaunchDefenders();
      }
    } else {
      state.capture = Math.max(0, state.capture - dt / 2);
    }
  }
  if (!base.relay.hp) {
    finish(false, "relayLost");
    return;
  }
  if (state.mission === 1 && state.evacuation !== null) {
    if (state.evacuation > 0) {
      // The humans are still boarding; the timer is owned by the state and runs
      // regardless of the alien grid or stockpile.
      state.evacuation = Math.max(0, state.evacuation - dt);
      if (!state.evacuation) {
        // Boarding finished: start the visible lift-off and keep the pad in view.
        base.liftoff = LIFTOFF_TIME;
        state.cameraTarget = { x: LAUNCH_PAD.x, y: LAUNCH_PAD.y };
      }
    } else {
      base.liftoff ??= LIFTOFF_TIME;
      base.liftoff = Math.max(0, base.liftoff - dt);
      if (!base.liftoff) {
        // Only advance to mission 02 once the freighter has visibly lifted off.
        finish(true);
        return;
      }
    }
    if (base.liftoff !== null && base.liftoff > 0) {
      scatter("smoke", { x: LAUNCH_PAD.x, y: LAUNCH_PAD.y + 22 }, 1, 5, 18, .5, 1.1, 4, 9);
      if (Math.random() < .4) scatter("fire", { x: LAUNCH_PAD.x, y: LAUNCH_PAD.y + 24 }, 1, 9, 28, .18, .46, 3, 6);
    }
  }
  if (state.mission === 2 && state.zones) {
    const attacksRepelled = tickStationAttack(dt);
    let held = 0;
    for (const zone of state.zones) {
      const enemiesNear = state.guards.some((bot) => bot.hp > 0 && distance(bot, zone) <= zone.radius);
      const friendNear = state.units.some((unit) => onField(unit) && distance(unit, zone) <= zone.radius);
      if (friendNear && !enemiesNear) zone.held = Math.min(1, zone.held + dt / 3);
      else zone.held = Math.max(0, zone.held - dt / 2);
      if (zone.held >= 1) held++;
    }
    if (attacksRepelled && held === state.zones.length) {
      finish(true);
      return;
    }
  }
  if (state.mission === 3 && state.zones) {
    let held = 0;
    let captured = false;
    for (const zone of state.zones) {
      if (zone.held < 1) {
        const contested = state.guards.some((bot) => onField(bot) && distance(bot, zone) <= zone.radius);
        const engineer = units.some((unit) => unit.type === "engineer" && onField(unit) && distance(unit, zone) <= zone.radius);
        zone.held = engineer && !contested
          ? Math.min(1, zone.held + dt / 3 + Number.EPSILON)
          : 0;
        if (zone.held >= 1) captured = true;
      }
      if (zone.held >= 1) held++;
    }
    if (held === state.zones.length) {
      finish(true);
      return;
    }
    if (captured) updateHud();
  }
  if (state.mission === 3) updateReinforcements();
}

function tick(dt) {
  const { player, guards, units, base } = state;
  state.time += dt;
  tickRailTraffic(dt);
  updateEffects(dt);
  for (const shot of state.shots) shot.age += dt;
  state.shots = state.shots.filter((shot) => shot.age < .17);
  if (state.result) {
    if (ui.result.hidden && state.time >= state.revealResultAt) showResult();
    return;
  }

  for (const { structure } of state.buildings) {
    if (structure.flash > 0) structure.flash = Math.max(0, structure.flash - dt);
  }
  for (const mech of units) {
    tickUnit(mech, dt);
    if (state.result) return;
  }
  for (const bot of guards) {
    tickGuard(bot, dt);
    if (state.result) return;
  }
  if (base && !base.yard && !onField(player)) {
    finish(false, "yardLost");
    return;
  }
  if (base && state.mission === 3 && !units.some(onField)) {
    finish(false);
    return;
  }
  if (!base && !player.hp) {
    finish(false);
    return;
  }
  const survivors = [...state.selected].filter(onField);
  if (survivors.length !== state.selected.size) {
    selectUnits(survivors);
  }
  if (base) tickBase(dt);
  tickBanter();
  updateExploration();
}

function baseStatus(base) {
  if (!base.yard) return state.yardPreview && !canDeploy() ? "yardRelocationBlocked" : "yardPacked";
  if (state.aiming) return "chooseAttackTarget";
  if (state.demolition) return state.demolition.site ? "demolitionConfirm" : "demolitionSelect";
  if (state.placement) {
    const { type, hover, target } = state.placement;
    const point = hover || target;
    if (point) return placementAt(point).error || "placementReady";
    if (type === "outpost") return "placeOutpost";
    const { resource } = FACILITIES[type];
    return resource === "iron" ? "placeIronMine" : resource ? "placeMineralMine" : "chooseBuildingSite";
  }
  if (state.mission === 1 && state.evacuation !== null) return state.evacuation > 0 ? "defendWorking" : "cargoLiftoff";
  if (!hasOperatingPower(base)) return "gridOffline";
  if ([...base.solarFields].some((field) => field.broken)) {
    return [...base.solarFields].some((field) => field.broken && field.repairAt === null) ? "solarOffline" : "solarRepairing";
  }
  if (state.units.some((unit) => unit.scout && onField(unit)) && missingSurvey()) return "scoutFromYard";
  if (!base.solarFields.size) return "yardSolar";
  if (!base.built.has("ironMine") || !base.built.has("mineralMine")) return "buildMines";
  if (!base.built.has("workshop")) return "buildWorkshop";
  if (!state.units.some(canAttack)) return base.production !== null ? "producingUnit" : "produceSupport";
  if (base.captured) return "relayConnected";
  if (state.guards.some((bot) => bot.hp)) return "advanceRelay";
  return state.capture ? "holding" : "advance";
}

function unitIsIdle(unit) {
  return !unit.target && !unit.route.length && !unit.patrol && !unit.attack && !unit.harvest && !unit.outpostHaul && !unit.boarding && !unit.repair &&
    state.time - unit.lastMotion > .8 && unit.shot <= 0;
}

function tickBanter() {
  if (state.result || state.time < state.nextBanter || !state.banterEnabled) return;
  state.nextBanter = state.time + 5;
  const infantry = state.units.filter((unit) => isInfantry(unit) && onField(unit) && unitIsIdle(unit) &&
    terrainInView(unit.x, unit.y, 0) && !state.guards.some((guard) => guard.hp > 0 && distance(unit, guard) < 150));
  const speaker = infantry.find((unit) => infantry.some((other) => unit !== other && distance(unit, other) < 86));
  if (!speaker) return;
  const key = state.banter?.key === "banterOne" ? "banterTwo" : "banterOne";
  state.banter = { speaker, key, until: state.time + 5.5 };
  state.nextBanter = state.time + 32 + Math.random() * 15;
  gameAudio.ready(key, { ambient: true });
}

function selectUnits(units, follow = false, building = null) {
  if (state.result) return;
  if (!units.length && !state.selected.size && !state.selectedBuilding && !building) return;
  if (follow && (units.length || building)) state.cameraTarget = null;
  state.selectionFocus = units.length ? null : building || cameraFocus();
  state.selectedBuilding = building;
  state.aiming = false;
  if (!units.length) state.patrolDraft = null;
  state.selected = new Set(units);
  keys.clear();
  updateCamera();
  updateHud();
}

function updateChoice(id, name, detail) {
  const label = choiceLabels[id];
  if (label.name.textContent !== name) label.name.textContent = name;
  if (label.detail.textContent !== detail) label.detail.textContent = detail;
}

function updateBaseHud() {
  const { base, result, units, yardPreview, selectedBuilding } = state;
  const buildingMode = state.placement || state.demolition || yardPreview;
  const showBuildingActions = selectedBuilding && !result && !buildingMode && !state.aiming;
  const placement = state.placement;
  ui["cancel-placement"].hidden = !placement && !yardPreview;
  ui["confirm-placement"].hidden = !placement?.target && !yardPreview;
  ui["confirm-placement"].disabled = yardPreview ? !canDeploy() :
    !placement?.target || Boolean(placementAt(placement.target).error);
  ui["clear-selection"].hidden = Boolean(result || buildingMode || (!state.selected.size && !selectedBuilding));
  const fireButton = ui["manual-fire"];
  fireButton.hidden = Boolean(result || buildingMode || ![...state.selected].some(canAttack));
  fireButton.setAttribute("aria-pressed", String(state.aiming));
  fireButton.textContent = i18n.t(state.aiming ? "cancelAttack" : "manualFire");
  const patrolButton = ui.patrol;
  const draft = state.patrolDraft;
  patrolButton.hidden = Boolean(result || buildingMode || !state.selected.size);
  patrolButton.setAttribute("aria-pressed", String(Boolean(draft)));
  patrolButton.textContent = i18n.t(draft ? "cancelPatrol" : "patrol");
  const hint = ui["patrol-hint"];
  hint.hidden = !draft;
  if (draft) {
    const text = i18n.t(draft.error || (draft.start ? "patrolEnd" : "patrolStart"));
    if (hint.textContent !== text) hint.textContent = text;
  }
  const banter = state.banter;
  const caption = ui["banter-caption"];
  caption.hidden = Boolean(result || !banter || !state.banterEnabled || state.time > banter.until || !onField(banter.speaker) ||
    !unitIsIdle(banter.speaker) || !terrainInView(banter.speaker.x, banter.speaker.y, 0));
  if (!caption.hidden) {
    const text = i18n.t(banter.key);
    if (caption.textContent !== text) caption.textContent = text;
  }
  const passengers = [...state.selected].reduce((count, unit) => count + (unit.passengers?.length || 0), 0);
  ui.unload.hidden = !passengers || Boolean(result) || Boolean(buildingMode);
  ui.unload.textContent = i18n.t("unload") + " · " + i18n.number(passengers);
  ui["deploy-yard"].hidden = Boolean(base?.yard || result);
  ui["pack-yard"].hidden = !showBuildingActions || selectedBuilding !== base?.yard;
  ui["deploy-yard"].setAttribute("aria-pressed", String(yardPreview));
  ui["base-controls"].hidden = !base || Boolean(result);
  ui["base-resources"].hidden = ui["base-controls"].hidden;
  if (ui["base-controls"].hidden) return;
  const { capacity, demand } = powerBudget(base);
  const outpost = ui["outpost-status"];
  outpost.hidden = !showBuildingActions || selectedBuilding.type !== "outpost";
  if (!outpost.hidden) {
    const text = i18n.t("outpostStock") + " · " +
      i18n.t("iron") + " " + i18n.number(Math.floor(base.outpostStock.iron)) + "/" + i18n.number(OUTPOST_STORAGE.iron) + " · " +
      i18n.t("minerals") + " " + i18n.number(Math.floor(base.outpostStock.minerals)) + "/" + i18n.number(OUTPOST_STORAGE.minerals) + ". " + i18n.t("outpostHaulHint");
    if (outpost.textContent !== text) outpost.textContent = text;
  }
  const tower = towerForUpgrade();
  ui["tower-upgrades"].hidden = !showBuildingActions || !tower || Boolean(tower.mode);
  for (const mode of ["flak", "autogun", "rocket"]) {
    const upgrade = ui["tower-" + mode];
    const spec = TOWER_MODES[mode];
    upgrade.disabled = !canUpgradeTower(mode);
    upgrade.textContent = i18n.t(spec.label) + " · " +
      (demand + spec.power > capacity ? i18n.t("needsMorePower") :
        i18n.number(spec.iron) + " " + i18n.t("iron") + " / " + i18n.number(spec.minerals) + " " +
        i18n.t("minerals") + " · −" + i18n.number(spec.power) + " " + i18n.t("powerUnit"));
  }
  for (const resource of ["iron", "minerals"]) {
    ui[resource + "-value"].textContent = i18n.number(Math.floor(base[resource])) + " / " + i18n.number(storageCapacity(base, resource));
  }
  const full = ["iron", "minerals"].filter((resource) => base[resource] >= storageCapacity(base, resource));
  const exhausted = ["ironMine", "mineralMine"].filter((type) => {
    const mines = state.buildings.filter((site) => site.type === type);
    return mines.length > 0 && mines.every(({ structure }) => structure.deposit.remaining === 0);
  });
  const warning = exhausted.length ? (exhausted.length === 2 ? "allMinesDepleted" : exhausted[0] === "ironMine" ? "ironMineDepleted" : "mineralMineDepleted") :
    full.length ? (full.length === 2 ? "allStorageFull" : full[0] === "iron" ? "ironStorageFull" : "mineralStorageFull") : null;
  const fullText = warning ? i18n.t(warning) : "";
  ui["storage-status"].hidden = !warning;
  if (ui["storage-status"].textContent !== fullText) ui["storage-status"].textContent = fullText;
  ui["power-value"].textContent = i18n.number(demand) + " / " + i18n.number(capacity);
  ui["power-value"].setAttribute("data-shortage", String(demand > capacity));
  const notice = state.powerNotice;
  const key = notice && state.time <= notice.until ? notice.key : base.yard && demand > capacity ? "gridOffline" : null;
  const powerText = key ? i18n.t(key) : "";
  const powerStatus = ui["power-status"];
  powerStatus.hidden = !powerText;
  if (powerStatus.textContent !== powerText) powerStatus.textContent = powerText;
  ui["relay-health-row"].hidden = state.mission !== 1 || state.evacuation === null;
  ui["relay-health-value"].textContent = i18n.percent(Math.ceil(base.relay.hp / RELAY_HULL * 100));
  const repair = ui["repair-solar"];
  const brokenSolar = selectedBuilding?.type === "solar" && selectedBuilding.broken;
  const repairAt = brokenSolar ? selectedBuilding.repairAt : null;
  repair.hidden = !showBuildingActions || !brokenSolar;
  repair.disabled = repairAt !== null;
  repair.textContent = repairAt !== null
    ? i18n.t("solarRepairing") + " · " + i18n.number(Math.max(0, Math.ceil(repairAt - state.time))) + " s"
    : i18n.t("repairSolar");
  ui["demolish-buildings"].hidden = !base.built.size && !base.solarFields.size;
  ui["demolish-buildings"].setAttribute("aria-pressed", String(Boolean(state.demolition)));
  ui["demolish-buildings"].textContent = i18n.t(state.demolition ? "cancelDemolition" : "demolishBuildings");
  const demolition = state.demolition?.site?.type;
  ui["confirm-demolition"].hidden = !demolition;
  if (demolition) {
    ui["confirm-demolition"].textContent = i18n.t("confirmDemolition") + " · " + i18n.t(demolition) +
      " · +" + i18n.number(demolitionRefund(state.demolition.site)) + " " + i18n.t("iron");
  }
  for (const [type, facility] of Object.entries(FACILITIES)) {
    const id = "build-" + type;
    const button = ui[id];
    button.hidden = (!repeatableFacility(type) && base.built.has(type)) ||
      (type === "outpost" && ((!showBuildingActions || selectedBuilding !== base.yard || !base.built.has("workshop")) &&
        state.placement?.type !== "outpost"));
    const placing = state.placement?.type === type;
    button.disabled = !placing && !canBuild(type);
    button.setAttribute("aria-pressed", String(placing));
    let detail = i18n.number(facility.cost) + " " + i18n.t("iron");
    if (facility.power) detail += " · " +
      (facility.power > 0 ? "+" : "−") + i18n.number(Math.abs(facility.power)) + " " + i18n.t("powerUnit");
    if (placing) detail = i18n.t("cancelPlacement");
    else if (facility.power < 0 && demand - facility.power > capacity) detail = i18n.t("needsMorePower");
    updateChoice(id, i18n.t(type), detail);
  }
  for (const [type, spec] of Object.entries(WORKSHOP_PRODUCTS)) {
    const id = "produce-" + type;
    const button = ui[id];
    button.hidden = !base.built.has("workshop");
    button.disabled = !canProduce(type);
    let detail = i18n.number(spec.iron) + " " + i18n.t("iron") + " / " + i18n.number(spec.minerals) + " " + i18n.t("minerals");
    if (spec.power) detail += " · −" + i18n.number(spec.power) + " " + i18n.t("powerUnit");
    if (demand + spec.power > capacity) detail = i18n.t("needsMorePower");
    if (base.production?.type === type) {
      detail = i18n.t(base.production.exiting
        ? (base.production.waiting ? "workshopExitBlocked" : "unitLeavingWorkshop")
        : !hasOperatingPower(base) ? "gridOffline" : base.production.remaining <= 0 ? "workshopExitBlocked" : "producingUnit");
    }
    if (type === "weapons" && base.weapons) detail = i18n.t("weaponsReady");
    updateChoice(id, i18n.t(spec.label), detail);
  }
  ui["unit-hint"].hidden = !units.some((unit) => unit.hp && unit.type === "transport");
  ui["harvest-hint"].hidden = !units.some((unit) => unit.hp && unit.type === "harvester");
}

function updateHud() {
  const { selected, selectedBuilding, guards, capture, result, base } = state;
  function meter(id, value) {
    const percent = Math.ceil(value);
    ui[id].value = percent;
    ui[id + "-value"].textContent = i18n.percent(percent);
  }
  let hull = selectedBuilding?.hp ?? 0;
  let maxHull = selectedBuilding ? STRUCTURE_HULL[selectedBuilding.type] : 0;
  let shield = 0, maxShield = 0;
  for (const unit of selected) {
    hull += unit.hp;
    maxHull += UNIT_TYPES[unit.type].hp;
    shield += unit.hp ? unit.shield : 0;
    maxShield += UNIT_TYPES[unit.type].shield;
  }
  meter("health", maxHull ? hull / maxHull * 100 : 0);
  meter("shield", maxShield ? shield / maxShield * 100 : 0);
  const launching = state.mission === 1 && state.evacuation !== null;
  const lifting = launching && state.evacuation <= 0;
  const zoneProgress = state.zones ? state.zones.reduce((sum, zone) => sum + zone.held, 0) / state.zones.length : capture;
  const progress = lifting ? 1 - (base.liftoff ?? LIFTOFF_TIME) / LIFTOFF_TIME :
    launching ? 1 - state.evacuation / EVAC_TIME : zoneProgress;
  meter("capture", progress * 100);
  const captureLabel = i18n.t(lifting ? "cargoLiftoff" : launching ? "cargoProgress" : "capture");
  const captureTitle = ui["capture-label"];
  if (captureTitle.textContent !== captureLabel) {
    captureTitle.textContent = captureLabel;
    ui.capture.setAttribute("aria-label", captureLabel);
  }
  const left = guards.filter((bot) => bot.hp > 0).length;
  ui.hostiles.textContent = i18n.number(left);
  const assault = base && base.built.has("workshop") && (base.captured || state.units.some(canAttack));
  const survey = base && state.units.some((unit) => unit.scout && onField(unit)) && missingSurvey();
  let title = i18n.t(lifting ? "launchLiftoff" : launching ? "defendCargo" : assault ? "captureCamp" : survey ? "surveyObjective" : base ? "buildBase" : "deployYard");
  let detail = i18n.t(lifting ? "launchLiftoffBrief" : launching ? "defendBrief" : assault ? "briefing" : survey ? "scoutFromYard" : base ? "yardBrief" : "deployBrief");
  let status = base ? baseStatus(base) : canDeploy() ? "yardReady" : "yardBlocked";
  if (state.mission === 2) {
    const held = state.zones.filter((zone) => zone.held >= 1).length;
    const { next, wait, active } = state.stationAttack;
    const underAttack = active.some(onField);
    const repelled = next - Number(underAttack);
    title = i18n.t("briefing02");
    detail = i18n.t("zoneContested") + " · " +
      i18n.t("stationPlatforms") + " " + i18n.number(held) + "/" + i18n.number(state.zones.length) + " · " +
      i18n.t("stationRepelled") + " " + i18n.number(repelled) + "/" + i18n.number(STATION_WAVES.length);
    if (underAttack) status = "stationUnderAttack";
    else if (repelled === STATION_WAVES.length) status = "zoneStatus";
    else if (wait !== null) status = "stationIncoming";
    else status = state.units.some(canAttack) ? "stationAdvance" : "produceSupport";
    if (state.sabotageCue && state.time < state.sabotageCue.until) status = "railSabotage";
  } else if (state.mission === 3) {
    const held = state.zones.filter((zone) => zone.held >= 1).length;
    title = i18n.t("briefing03");
    detail = i18n.t(result === "won" ? "zoneSecure03" : "zoneContested03") +
      " · " + i18n.number(held) + "/" + i18n.number(state.zones.length);
    status = "zoneStatus03";
  }
  if (ui["objective-title"].textContent !== title) ui["objective-title"].textContent = title;
  if (ui["objective-detail"].textContent !== detail) ui["objective-detail"].textContent = detail;
  if (result === "won") status = state.mission === 3 ? "missionWon03" : state.mission === 2 ? "missionWon" : "cargoWon";
  if (base && !base.yard && !result) status = baseStatus(base);
  if (result === "lost") status = ["relayLost", "yardLost"].includes(state.loss) ? state.loss : "down";
  const message = i18n.t(status);
  if (ui.status.textContent !== message) ui.status.textContent = message;
  updateBaseHud();
}

function path(points, color, width = 1) {
  ctx.beginPath();
  points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

function disk(x, y, radius, color) {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
}

function ring(x, y, radius, color, width = 1, fraction = 1) {
  ctx.beginPath();
  ctx.arc(x, y, radius, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * fraction);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

function rect(x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}

function loadArt(file, onLoad) {
  const image = new Image();
  if (onLoad) image.addEventListener("load", () => onLoad(image), { once: true });
  image.src = "assets/" + file;
  return image;
}

function paintDryChannels(surface) {
  surface.save();
  for (const { width, start, bends } of dryChannels) {
    const channel = [start];
    let from = start;
    for (const bend of bends) {
      for (let i = 1; i <= 22; i++) channel.push(cubicPoint(from, bend, i / 22));
      from = bend.slice(4);
    }
    const profiles = channel.map(([x, y], i) => {
      const a = channel[Math.max(0, i - 1)];
      const b = channel[Math.min(channel.length - 1, i + 1)];
      const heading = Math.atan2(b[1] - a[1], b[0] - a[0]);
      return {
        x, y, nx: -Math.sin(heading), ny: Math.cos(heading),
        spread: width * (.43 + Math.sin(i * .31) * .10 + Math.sin(i * .87) * .07),
        offset: width * (.08 * Math.sin(i * .56) + .05 * Math.cos(i * 1.32)),
      };
    });
    function fillBed(color, scale, drift) {
      surface.beginPath();
      for (const [i, { x, y, nx, ny, spread, offset }] of profiles.entries()) {
        const depth = spread * scale + offset + drift;
        if (i === 0) surface.moveTo(x + nx * depth, y + ny * depth);
        else surface.lineTo(x + nx * depth, y + ny * depth);
      }
      for (let i = profiles.length - 1; i >= 0; i--) {
        const { x, y, nx, ny, spread, offset } = profiles[i];
        const depth = -spread * scale + offset + drift;
        surface.lineTo(x + nx * depth, y + ny * depth);
      }
      surface.closePath();
      surface.fillStyle = color;
      surface.fill();
    }
    fillBed("#e3af8736", 1.24, 5);
    fillBed("#47302a75", 1.03, -3);
    fillBed("#cdaad14d", .79, 3);
    fillBed("#87644d4e", .38, 7);
    for (let i = 4; i < profiles.length - 2; i++) {
      const { x, y, nx, ny, spread, offset } = profiles[i];
      for (let j = 0; j < 5; j++) {
        const side = i % 2 ? 1 : -1;
        const depth = side * spread * (.67 + .3 * Math.sin(i * 2.71 + j * 3.8)) + offset;
        surface.fillStyle = j % 3 ? "#48342b54" : "#dfbf9a69";
        const size = 1 + j % 3;
        surface.fillRect(x + nx * depth + Math.sin(j * 2.1) * 7, y + ny * depth + j % 3 * 3, size * 1.6, size);
      }
    }
  }
  surface.restore();
}

function terrain(texture) {
  const tile = document.createElement("canvas");
  tile.width = WORLD.w;
  tile.height = WORLD.h;
  const surface = tile.getContext("2d");
  let seed = 9847;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }

  if (texture) {
    for (let y = 0; y < WORLD.h; y += 620) {
      for (let x = 0; x < WORLD.w; x += 1100) surface.drawImage(texture, x, y, 1100, 620);
    }
  }
  const floor = surface.createLinearGradient(0, 0, WORLD.w, WORLD.h);
  floor.addColorStop(0, texture ? "#393b2d29" : "#554739");
  floor.addColorStop(.45, texture ? "#31291f26" : "#493b30");
  floor.addColorStop(1, texture ? "#21181171" : "#342b26");
  surface.fillStyle = floor;
  surface.fillRect(0, 0, WORLD.w, WORLD.h);

  for (let i = 0; i < (texture ? 180 : 520); i++) {
    const x = random() * WORLD.w;
    const y = random() * WORLD.h;
    const radius = 18 + random() * 84;
    const stain = surface.createRadialGradient(x, y, 0, x, y, radius);
    stain.addColorStop(0, i % 2 ? "#ac67432a" : "#121c1b42");
    stain.addColorStop(1, "#00000000");
    surface.fillStyle = stain;
    surface.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }

  paintDryChannels(surface);
  surface.save();
  surface.translate(CAMP.x, CAMP.y);
  surface.lineJoin = "round";
  function road(color, width, offset = 0, dashed = []) {
    surface.beginPath();
    surface.moveTo(ROAD_START[0], ROAD_START[1] + offset);
    for (const [ax, ay, bx, by, x, y] of ROAD_CURVES) {
      surface.bezierCurveTo(ax, ay + offset, bx, by + offset, x, y + offset);
    }
    surface.strokeStyle = color;
    surface.lineWidth = width;
    surface.setLineDash(dashed);
    surface.stroke();
  }
  road("#bd9d7721", 73);
  road("#2d29252d", 58);
  road("#2b292644", ROAD_WIDTH);
  road("#211c1644", 9, -15);
  road("#211c1644", 9, 15);
  road("#c7a77b27", 1.5, 0, [10, 19]);
  surface.setLineDash([]);

  const pad = surface.createLinearGradient(742, 128, 956, 244);
  pad.addColorStop(0, "#69665b");
  pad.addColorStop(.54, "#514e46");
  pad.addColorStop(1, "#3e3a34");
  surface.fillStyle = pad;
  surface.fillRect(742, 128, 214, 121);
  if (texture) {
    surface.globalAlpha = .25;
    surface.drawImage(texture, 400, 460, 500, 300, 742, 128, 214, 121);
    surface.globalAlpha = 1;
  }
  for (let y = 131; y < 246; y += 28) {
    for (let x = 746; x < 955; x += 35) {
      surface.strokeStyle = "#251f18aa";
      surface.strokeRect(x, y, Math.min(34, 954 - x), 25);
      surface.fillStyle = "#b5aa8b39";
      surface.fillRect(x + 1, y + 1, Math.min(32, 953 - x), 1);
    }
  }
  surface.setLineDash([6, 8]);
  surface.strokeStyle = "#e6a67477";
  surface.strokeRect(794, 247, 110, 33);
  surface.restore();

  for (let i = 0; i < (texture ? 4000 : 14000); i++) {
    const x = random() * WORLD.w;
    const y = random() * WORLD.h;
    const size = .5 + random() * 2.5;
    surface.fillStyle = ["#eee1ac0c", "#e7ae6626", "#0f161832", "#19191552"][i % 4];
    surface.fillRect(x, y, size * 1.8, size);
  }
  paintRailway(surface, random);
  return tile;
}

let terrainTexture = null;
let floorArt = terrain();
loadArt("minenboden.webp", (texture) => { terrainTexture = texture; floorArt = terrain(texture); });
const boulderArt = loadArt("basalt.webp");
const playerArt = loadArt("kampfmech.webp");
const builderArt = loadArt("baumech.webp");
const guardArt = loadArt("wachbot.webp");
const transportArt = loadArt("truppentransporter.webp");
const harvesterArt = loadArt("erntegeraet.webp");
const infantryArt = loadArt("infantry.webp");
const engineerArt = loadArt("engineer.webp");
const scoutArt = loadArt("scout.webp");
const infantryWreckArt = loadArt("infantry-wreck.webp");
const abandonedCampArt = loadArt("prospektionslager.webp");
const radioStationArt = loadArt("alte-funkstation.webp");
const freighterArt = loadArt("frachter.webp");
const locomotiveArt = loadArt("gueterlok.webp");
const railWagonArt = loadArt("gueterwagen.webp");
const trainCars = [
  { art: locomotiveArt, offset: 0, width: 90 },
  { art: railWagonArt, offset: 68, width: 48 },
  { art: railWagonArt, offset: 116, width: 48 },
];
const charredHulls = new WeakMap();
let solarArt;
const buildingArt = {
  yard: { image: loadArt("bauhof.webp"), width: 111, signal: [.5, .13] },
  solar: {
    image: loadArt("solarfeld.webp", (image) => { solarArt = splitSolarArt(image); }),
    width: 102, signal: [.51, .5],
  },
  ironMine: { image: loadArt("eisenmine.webp"), width: 76, signal: [.7, .69] },
  mineralMine: { image: loadArt("mineralienmine.webp"), width: 78, signal: [.5, .77] },
  workshop: { image: loadArt("werkstatt.webp"), width: 108, signal: [.52, .48] },
  storage: { image: loadArt("rohstofflager.webp"), width: 104, signal: [.64, .62] },
  outpost: { image: loadArt("foerderstuetzpunkt.webp"), width: 88, signal: [.5, .55] },
  tower: { image: loadArt("wachturm-basis.webp"), width: 66 },
  relay: { image: loadArt("relais.webp"), width: 92, signal: [.73, .67] },
};
const towerHeads = {
  sentry: { image: loadArt("wachturm-standard.webp"), width: 31, pivot: [.351, .528] },
  flak: { image: loadArt("wachturm-flak.webp"), width: 37, pivot: [.299, .551] },
  autogun: { image: loadArt("wachturm-automatik.webp"), width: 30, pivot: [.381, .514] },
  rocket: { image: loadArt("wachturm-raketen.webp"), width: 29, pivot: [.399, .593] },
};
const effectArt = Object.fromEntries(Object.entries({
  shadow: [[0, "#120e0cba"], [.63, "#120e0c70"], [1, "#120e0c00"]],
  dust: [[0, "#ebc7a3a8"], [.41, "#ce977268"], [.72, "#a8754940"], [1, "#9d704900"]],
  smoke: [[0, "#22201dde"], [.5, "#312721ae"], [1, "#21171400"]],
  buildingSmoke: [[0, "#5c5b55ed"], [.38, "#484641dd"], [.7, "#2c2b28a8"], [1, "#28252200"]],
  scorch: [[0, "#120f0dea"], [.53, "#241811ad"], [1, "#1c100900"]],
  fire: [[0, "#fffbe1"], [.19, "#fff1a7"], [.39, "#ffc85e"], [.64, "#ff6d23de"], [.82, "#ec351565"], [1, "#d8271000"]],
  glow: [[0, "#ffc878ac"], [.44, "#ff79234f"], [1, "#ff4f0a00"]],
}).map(([name, stops]) => {
  const sprite = document.createElement("canvas");
  sprite.width = sprite.height = 64;
  const brush = sprite.getContext("2d");
  const gradient = brush.createRadialGradient(32, 32, 0, 32, 32, 32);
  for (const [stop, color] of stops) gradient.addColorStop(stop, color);
  brush.fillStyle = gradient;
  brush.fillRect(0, 0, 64, 64);
  return [name, sprite];
}));

function glow(kind, x, y, radius, alpha = 1, squash = 1) {
  ctx.globalAlpha = alpha;
  ctx.drawImage(effectArt[kind], x - radius, y - radius * squash, radius * 2, radius * 2 * squash);
  ctx.globalAlpha = 1;
}

function splitSolarArt(image) {
  const { naturalWidth: width, naturalHeight: height } = image;
  const shapes = [
    { points: [[.08, 0], [.36, 0], [.28, .665], [0, .665]], pivot: [.15, .65] },
    { points: [[.63, 0], [1, 0], [.87, .665], [.553, .665]], pivot: [.72, .65] },
  ];
  function layer() {
    const surface = document.createElement("canvas");
    surface.width = width;
    surface.height = height;
    return surface;
  }
  function panelPath(brush, points) {
    brush.beginPath();
    points.forEach(([x, y], i) => i ? brush.lineTo(x * width, y * height) : brush.moveTo(x * width, y * height));
    brush.closePath();
  }
  const base = layer();
  const support = base.getContext("2d");
  support.drawImage(image, 0, 0);
  support.globalCompositeOperation = "destination-out";
  const panels = shapes.map(({ points, pivot }) => {
    panelPath(support, points);
    support.fill();
    const sprite = layer();
    const brush = sprite.getContext("2d");
    panelPath(brush, points);
    brush.clip();
    brush.drawImage(image, 0, 0);
    return { sprite, pivot };
  });
  return { base, panels };
}

function drawSolarBuilding(left, top, width, height) {
  ctx.drawImage(solarArt.base, left, top, width, height);
  // All arrays share the same simulated sun angle. Their mounts remain stationary.
  const azimuth = Math.sin(state.time * .113);
  const elevation = .89 + Math.cos(state.time * .113) * .17;
  for (const { sprite, pivot: [px, py] } of solarArt.panels) {
    ctx.save();
    ctx.translate(left + px * width, top + py * height);
    ctx.transform(1, azimuth * .045, azimuth * .24, elevation, 0, 0);
    ctx.drawImage(sprite, -px * width, -py * height, width, height);
    ctx.restore();
  }
}

function drawExhaust(x, y, kind, phase, strength) {
  const dust = kind === "dust";
  const scale = kind === "buildingSmoke" ? 1.55 : 1;
  for (let i = 0; i < 4; i++) {
    const age = (phase + i * .25) % 1;
    const fade = Math.sin(Math.PI * age) * strength;
    glow(kind, x + age * (dust ? 23 : 17) * scale, y - age * (dust ? 4 : 32) * scale,
      ((dust ? 5 : 4) + age * 10) * scale, fade, dust ? .55 : .8);
  }
}

function animateBuilding(type, position, left, top, width, height, color) {
  const { signal: [sx, sy] } = buildingArt[type];
  const clock = state.time;
  const flash = (clock * (type === "relay" ? .85 : 1.15) + sx) % 1 < .17;
  const lampX = left + sx * width;
  const lampY = top + sy * height;
  if (flash) disk(lampX, lampY, 5, color + "36");
  disk(lampX, lampY, flash ? 2.4 : 1.4, flash ? color : color + "88");

  if (type === "ironMine" && mineStorage(state.base, position, hasOperatingPower(state.base))) {
    const belt = (clock * 1.4) % 1;
    for (let i = 0; i < 4; i++) {
      const progress = (belt + i * .25) % 1;
      const x = left + (.397 + progress * .23) * width;
      const y = top + (.826 + progress * .019) * height;
      const size = i % 2 ? 1.6 : 2.35;
      disk(x, y, size, "#322622");
      disk(x - .5, y - .5, size * .72, i % 2 ? "#a57052" : "#b6835a");
    }
    drawExhaust(left + width * .18, top + height * .83, "dust", clock * .59, .54);
    drawExhaust(left + width * .79, top + height * .25, "smoke", clock * .41, .32);
  } else if (type === "mineralMine" && mineStorage(state.base, position, hasOperatingPower(state.base))) {
    drawExhaust(left + width * .72, top + height * .16, "smoke", clock * .46, .42);
  } else if (type === "workshop" && state.base.production !== null && hasOperatingPower(state.base)) {
    drawExhaust(left + width * .82, top + height * .25, "smoke", clock * .53, .42);
  } else if (type === "storage") {
    const bayX = left + width * .5;
    const bayY = top + height * .76;
    const iron = state.base.iron / storageCapacity(state.base, "iron");
    const minerals = state.base.minerals / storageCapacity(state.base, "minerals");
    for (const [i, level, tint] of [[0, iron, FACILITIES.ironMine.color], [1, minerals, FACILITIES.mineralMine.color]]) {
      rect(bayX + width * .17, bayY - 5 + i * 4, 17, 3, "#242b24");
      rect(bayX + width * .17, bayY - 5 + i * 4, 17 * level, 3, tint);
    }
    const powered = hasOperatingPower(state.base);
    const running = new Set(state.buildings.filter(({ structure }) =>
      mineStorage(state.base, structure, powered)?.stock === state.base).map(({ type }) => type));
    if (running.size) {
      const progress = (clock * .33) % 1;
      const y = bayY + (1 - progress) * height * .16;
      const cargo = running.has("ironMine") &&
        (!running.has("mineralMine") || Math.floor(clock * .33) % 2 === 0)
        ? FACILITIES.ironMine.color : FACILITIES.mineralMine.color;
      rect(bayX - 7, y, 14, 6, "#252b25");
      rect(bayX - 5, y - 3, 10, 6, "#686b5a");
      rect(bayX - 4, y - 2, 8, 2, cargo);
    }
  }
}

function drawParticles(ground) {
  for (const p of state.particles) {
    if ((p.kind === "dust") !== ground) continue;
    const life = p.age / p.life;
    const remaining = 1 - life;
    if (p.kind === "dust") {
      glow("dust", p.x, p.y, p.size * (1 + life * 1.5), remaining * .85, .62);
    } else if (p.kind === "smoke") {
      glow("smoke", p.x, p.y, p.size * (1 + life * 1.7), Math.min(1, life * 5) * remaining);
    } else if (p.kind === "fire") {
      const expansion = .47 + Math.sin(life * Math.PI) * .85;
      glow("fire", p.x, p.y - life * 12, p.size * expansion, remaining ** .63);
    } else {
      const color = p.kind === "shield" ? "#a5eaff" : life < .28 ? "#fff2bc" : "#ff8a40";
      ctx.globalAlpha = remaining;
      path([[p.x - p.dx * .065, p.y - p.dy * .065], [p.x, p.y]], color, p.size);
      ctx.globalAlpha = 1;
    }
  }
}

function drawDebris(airborne) {
  for (const piece of state.debris) {
    if (airborne === Boolean(piece.settled)) continue;
    const { x, y, z, size } = piece;
    glow("shadow", x + 2 + z * .15, y + 2 + z * .15, size + z * .09, 1 / (1 + z * .035), .68);
    ctx.save();
    ctx.translate(x, y - z * .72);
    ctx.rotate(piece.angle);
    const tumble = airborne ? .52 + .48 * Math.abs(Math.cos(piece.angle * 1.6)) : .82;
    ctx.scale(size, size * tumble);
    if (piece.limb) {
      const boot = piece.limb === "leg" ? .42 : .24;
      plate([[-1.2, -.24], [-.72, -.45], [.27, -.29], [.75, -.25], [1.12, boot],
        [.61, .47], [-.32, .27], [-1.12, .22]], "#80796a", "#292925", .17);
      path([[-.9, -.17], [-.48, -.28], [.05, -.13]], "#b6a78e", .13);
      rect(.48, -.12, .43, .29, "#343a36");
    } else if (piece.panel) {
      plate([[-1, -.28], [-.57, -.57], [.54, -.48], [1, -.09], [.53, .42], [-.61, .49]], piece.armor, "#252422", .17);
      path([[-.83, -.24], [-.54, -.44], [.47, -.35]], "#d3b99a", .13);
      rect(.16, -.26, .22, .18, "#262828");
    } else {
      plate([[-1, -.21], [.44, -.28], [.91, 0], [.65, .25], [-.78, .29]], "#484b49", "#242220", .17);
      path([[-.7, -.1], [.59, -.15]], "#c1b29d", .16);
    }
    ctx.restore();
  }
}

function drawWall({ x, y, w, h, kind }) {
  if (kind === "rock") {
    if (boulderArt.naturalWidth) {
      glow("shadow", x + w * .55 + 9, y + h * .63 + 5, w * .65, .88, .53);
      ctx.save();
      ctx.translate(x + w / 2, y + h / 2);
      ctx.scale(x === 505 ? -1 : 1, 1);
      ctx.rotate(x === 635 ? -.12 : .04);
      ctx.drawImage(boulderArt, -w * .53, -h * .53, w * 1.06, h * 1.06);
      ctx.restore();
      return;
    }
    ctx.beginPath();
    ctx.moveTo(x - 4, y + h * .65);
    ctx.lineTo(x + w * .17, y + 3);
    ctx.lineTo(x + w * .71, y - 10);
    ctx.lineTo(x + w, y + h * .21);
    ctx.lineTo(x + w + 4, y + h - 4);
    ctx.lineTo(x + w * .28, y + h + 4);
    ctx.closePath();
    ctx.fillStyle = "#221f1c";
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x + 2, y + h * .52);
    ctx.lineTo(x + w * .2, y + 3);
    ctx.lineTo(x + w * .71, y - 10);
    ctx.lineTo(x + w - 3, y + h * .22);
    ctx.lineTo(x + w * .63, y + h * .6);
    ctx.lineTo(x + w * .3, y + h - 8);
    ctx.closePath();
    ctx.fillStyle = "#554a3b";
    ctx.fill();
    path([[x + w * .2, y + 3], [x + w * .48, y + h * .28], [x + w * .71, y - 10]], "#948168", 2);
    path([[x + w * .48, y + h * .28], [x + w * .63, y + h * .6], [x + w - 3, y + h * .22]], "#6b5945", 3);
    return;
  }
  ctx.save();
  ctx.shadowColor = "#1c130fb9";
  ctx.shadowBlur = 6;
  ctx.shadowOffsetX = 7;
  ctx.shadowOffsetY = 9;
  rect(x + 1, y + 1, w, h, "#251d19");
  ctx.restore();
  const horizontal = w > h;
  const bevel = ctx.createLinearGradient(x, y, x + (horizontal ? 0 : w), y + (horizontal ? h : 0));
  bevel.addColorStop(0, "#938673");
  bevel.addColorStop(.21, "#6b665e");
  bevel.addColorStop(.53, "#464442");
  bevel.addColorStop(.86, "#333335");
  bevel.addColorStop(1, "#261f1b");
  rect(x, y, w, h, bevel);
  ctx.strokeStyle = "#27221f";
  ctx.strokeRect(x + .5, y + .5, w - 1, h - 1);
  path([[x + 2, y + h - 2], [x + 2, y + 2], [x + w - 2, y + 2]], "#c7b49a7b");
  if (kind === "crate") {
    rect(x + 4, y + 5, w - 8, h - 10, "#322b25");
    for (let rib = 8; rib < w - 5; rib += 6) {
      rect(x + rib, y + 6, 3, h - 12, "#77604b");
      rect(x + rib, y + 6, 1, h - 12, "#b18d68");
    }
    rect(x + 4, y + h * .43, w - 8, 4, "#796b54");
    for (const [bx, by] of [[5, 5], [w - 5, 5], [5, h - 5], [w - 5, h - 5]]) {
      disk(x + bx, y + by, 1.35, "#c7b796");
    }
  } else {
    const length = horizontal ? w : h;
    for (let i = 10; i < length - 6; i += 22) {
      const jointX = x + (horizontal ? i : 4);
      const jointY = y + (horizontal ? 4 : i);
      rect(jointX, jointY, horizontal ? 2 : w - 8, horizontal ? h - 7 : 2, "#292522");
      disk(jointX + 4, jointY + 4, 1.35, "#aa9276");
      if (i % 44 === 10) rect(jointX + 4, jointY + 7, 5, 1, "#d4975d");
    }
  }
}

function label(message, x, y, color) {
  ctx.font = '700 13px ui-monospace, "PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", monospace';
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const width = ctx.measureText(message).width + 16;
  rect(x - width / 2, y - 10, width, 20, "#121917e6");
  ctx.fillStyle = color;
  ctx.fillText(message, x, y + 1);
}

function drawTowerHead(tower, wreck = false) {
  const { image, width, pivot } = towerHeads[tower.mode] ?? towerHeads.sentry;
  if (!image.naturalWidth) return;
  const height = width * image.naturalHeight / image.naturalWidth;
  ctx.save();
  ctx.rotate(tower.angle ?? -.65);
  ctx.translate(-(tower.recoil ?? 0) * 12, 0);
  ctx.drawImage(wreck ? charredHull(image) : image, -width * pivot[0], -height * pivot[1], width, height);
  ctx.restore();
}

function drawTower(tower) {
  const { x, y } = tower;
  if (!terrainInView(x, y, 80)) return;
  const { image, width } = buildingArt.tower;
  if (!image.naturalWidth) return;
  const height = width * image.naturalHeight / image.naturalWidth;
  glow("shadow", x + 5, y + 9, 32, .9, .7);
  const top = y + 23 - height;
  ctx.drawImage(image, x - width / 2, top, width, height);
  ctx.save();
  ctx.translate(x, top + height * .176);
  drawTowerHead(tower);
  ctx.restore();
}

function drawBuilding(type, position, color) {
  if (type === "tower") {
    drawTower(position);
    return;
  }
  const { x, y, broken } = position;
  const { image, width } = buildingArt[type];
  if (x + width < camera.x || x - width > camera.x + camera.width / camera.scale ||
      y + width < camera.y || y - width > camera.y + camera.height / camera.scale) return;
  if (!image.naturalWidth) {
    disk(x, y, 13, "#222925");
    ring(x, y, 13, color, 1.4);
    return;
  }
  const height = width * image.naturalHeight / image.naturalWidth;
  glow("shadow", x + width * .09, y + height * .15, width * .52, .9, .65);
  const left = x - width / 2;
  const top = y - height * .62;
  if (type === "solar" && solarArt && !broken) drawSolarBuilding(left, top, width, height);
  else ctx.drawImage(image, left, top, width, height);
  animateBuilding(type, position, left, top, width, height, color);
}

function drawRelay() {
  if (!state.relay.hp) return;
  const { x, y, radius } = RELAY;
  const captured = state.base?.captured;
  const color = captured ? "#aaf2c9" : "#ffbc7d";
  disk(x, y, radius, captured ? "#aaf2c920" : "#ffae6d16");
  ctx.setLineDash([6, 5]);
  ring(x, y, radius, color, 1.5);
  ctx.setLineDash([]);
  if (!captured && state.capture > 0) ring(x, y, radius + 4, "#aaf2c9", 3, state.capture);
  if (state.mission === 1 && state.evacuation !== null && state.evacuation > 0) {
    ring(x, y, radius + 4, "#aaf2c9", 3, 1 - state.evacuation / EVAC_TIME);
  }
  drawBuilding("relay", RELAY, color);
  label(i18n.t("relay") + (captured ? " · +" + i18n.number(RELAY_POWER) : ""), x, y - radius - 7, color);
}

function pipePoint(pipe, offset) {
  const segment = pipe.segments.find(({ start, span }) => offset < start + span);
  if (!segment) return null;
  const along = offset - segment.start;
  const { x, y, dx, dy } = segment;
  return { x: x + dx * along, y: y + dy * along, dx, dy };
}

function drawPipeline(pipe, base, powered) {
  ctx.save();
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.translate(3, 5);
  path(pipe.points, "#1a1512a8", 14);
  ctx.translate(-3, -5);
  path(pipe.points, "#262621", 12);
  path(pipe.points, "#646b65", 8);
  path(pipe.points, "#afb1a3", 3);
  for (let offset = 19, i = 0; offset < pipe.length - 10; offset += 32, i++) {
    const point = pipePoint(pipe, offset);
    if (!point) continue;
    const { x, y, dx, dy } = point;
    const joint = [[x - dy * 6, y + dx * 6], [x + dy * 6, y - dx * 6]];
    path(joint, "#292923", 5);
    path(joint, pipe.colors[i % pipe.colors.length], 2);
  }
  const movingColors = pipe.sourceType === "yard"
    ? [...new Set(state.buildings.filter(({ structure }) => minePipeline(base, structure)?.destinationType === "yard" &&
        mineStorage(base, structure, powered)).map(({ type }) => FACILITIES[type].color))]
    : state.buildings.some(({ type, structure }) => type === pipe.sourceType &&
      structure.x === pipe.sourceX && structure.y === pipe.sourceY && mineStorage(base, structure, powered))
      ? pipe.colors : [];
  const spacing = 42;
  const travel = state.time * 29;
  for (let offset = 8 + travel % spacing, i = 0; movingColors.length && offset < pipe.length - 8; offset += spacing, i++) {
    const point = pipePoint(pipe, offset);
    if (!point) continue;
    const { x, y, dx, dy } = point;
    const cargo = movingColors[(i + Math.floor(travel / spacing)) % movingColors.length];
    path([[x - dx * 6 - dy * 2.8, y - dy * 6 + dx * 2.8], [x, y],
      [x - dx * 6 + dy * 2.8, y - dy * 6 - dx * 2.8]], "#24241f", 4);
    path([[x - dx * 6 - dy * 2.8, y - dy * 6 + dx * 2.8], [x, y],
      [x - dx * 6 + dy * 2.8, y - dy * 6 - dx * 2.8]], cargo, 2);
  }
  ctx.restore();
}

// Orthogonal start/middle/end geometry for the yard-to-solar power cable.
// orientation === null keeps the existing "longest gap" choice; otherwise the
// requested orientation is forced so callers can try the alternate route.
function solarCableGeometry(base, field, orientation = null) {
  const [yardWidth, yardHeight] = BUILDING_FOOTPRINTS.yard;
  const [solarWidth, solarHeight] = BUILDING_FOOTPRINTS.solar;
  const dx = field.x - base.x;
  const dy = field.y - base.y;
  const horizontalGap = Math.abs(dx) - (yardWidth + solarWidth) / 2;
  const verticalGap = Math.abs(dy) - (yardHeight + solarHeight) / 2;
  const horizontal = orientation === null ? horizontalGap >= verticalGap : orientation;
  const gap = horizontal ? horizontalGap : verticalGap;
  if (gap <= 0) return null;

  const direction = Math.sign(horizontal ? dx : dy);
  const offset = clamp((horizontal ? dy : dx) * .14, -18, 18);
  const start = horizontal
    ? { x: base.x + direction * yardWidth / 2, y: base.y + offset }
    : { x: base.x + offset, y: base.y + direction * yardHeight / 2 };
  const end = horizontal
    ? { x: field.x - direction * solarWidth / 2, y: field.y }
    : { x: field.x, y: field.y - direction * solarHeight / 2 };
  const middleX = (start.x + end.x) / 2;
  const middleY = (start.y + end.y) / 2;
  const crossGap = Math.abs(horizontal ? end.y - start.y : end.x - start.x);
  const radius = Math.min(13, gap * .25, crossGap * .5);
  return { horizontal, direction, start, end, middleX, middleY, radius, gap };
}

function solarCablePoints(geometry) {
  const { horizontal, start, end, middleX, middleY } = geometry;
  return horizontal
    ? [start, { x: middleX, y: start.y }, { x: middleX, y: end.y }, end]
    : [start, { x: start.x, y: middleY }, { x: end.x, y: middleY }, end];
}

// Returns a rail-safe cable geometry, trying the alternate orientation, or null
// when the railway cannot be avoided (legacy fields then simply skip drawing).
function solarCableRoute(base, field) {
  if (railSide(base) !== railSide(field)) return null;
  const primary = solarCableGeometry(base, field);
  if (!primary) return null;
  const candidates = [primary];
  const alternate = solarCableGeometry(base, field, !primary.horizontal);
  if (alternate) candidates.push(alternate);
  for (const geometry of candidates) {
    const points = solarCablePoints(geometry);
    if (polylineCrossesRail(points)) continue;
    // A rounded corner can deviate from the straight segments by up to 30% of its radius.
    if (polylineCrossesRail(points, RAIL_CLEARANCE + geometry.radius * .3)) geometry.radius = 0;
    return geometry;
  }
  return null;
}

const solarCableRoutes = new WeakMap();

function drawPowerCable(base, field) {
  if (!solarCableRoutes.has(field)) solarCableRoutes.set(field, solarCableRoute(base, field));
  const geometry = solarCableRoutes.get(field);
  if (!geometry) return;
  const { horizontal, direction, start, end, middleX, middleY, radius, gap } = geometry;

  const trace = () => {
    ctx.beginPath();
    ctx.moveTo(start.x, start.y);
    if (horizontal) {
      ctx.arcTo(middleX, start.y, middleX, end.y, radius);
      ctx.arcTo(middleX, end.y, end.x, end.y, radius);
    } else {
      ctx.arcTo(start.x, middleY, end.x, middleY, radius);
      ctx.arcTo(end.x, middleY, end.x, end.y, radius);
    }
    ctx.lineTo(end.x, end.y);
  };

  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.translate(1, 2.5);
  trace();
  ctx.lineWidth = 9;
  ctx.strokeStyle = "#1b130f86";
  ctx.stroke();
  ctx.translate(-1, -2.5);
  trace();
  ctx.lineWidth = 6.5;
  ctx.strokeStyle = "#252420";
  ctx.stroke();
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = "#77746b";
  ctx.stroke();
  ctx.lineWidth = 1;
  ctx.strokeStyle = "#aba69c";
  ctx.stroke();

  if (gap >= 28) {
    const inset = Math.min(15, gap / 4) * direction;
    const pulse = .68 + .18 * Math.sin(state.time * 2 + field.x * .1);
    const indicator = field.broken ? "#39332d" : "rgba(151,232,218," + pulse + ")";
    for (const [point, sign] of [[start, 1], [end, -1]]) {
      const x = point.x + (horizontal ? inset * sign : 0);
      const y = point.y + (horizontal ? 0 : inset * sign);
      const sleeve = horizontal ? [[x, y - 4.5], [x, y + 4.5]] : [[x - 4.5, y], [x + 4.5, y]];
      path(sleeve, "#24231f", 5);
      path(sleeve, "#9d9586", 2);
      disk(x, y, 1.8, indicator);
    }
  }
  ctx.restore();
}

function drawFacilities(base) {
  const powered = hasOperatingPower(base);
  if (base.yard) for (const pipe of base.pipelines) drawPipeline(pipe, base, powered);
  if (base.yard?.hp) drawBuilding("yard", base, "#aaf2c9");
  for (const field of base.solarFields) {
    const color = field.broken ? "#f87762" : FACILITIES.solar.color;
    drawBuilding("solar", field, color);
    label(i18n.t("solar"), field.x, field.y - 58, color);
  }
  for (const { type, structure: position } of state.buildings) {
    if (type === "solar" || !FACILITIES[type]) continue;
    const { x, y } = position;
    const { color } = FACILITIES[type];
    if (type === "workshop" && base.production !== null) {
      const progress = clamp(1 - base.production.remaining / WORKSHOP_PRODUCTS[base.production.type].time, 0, 1);
      ring(x, y, 58, color, 2, progress);
    }
    drawBuilding(type, position, color);
    if (FACILITIES[type].resource) {
      const reserve = position.deposit.remaining;
      const text = reserve > 0 ? i18n.t(type) + " · " + i18n.number(Math.ceil(reserve)) : i18n.t("depositEmpty");
      label(text, x, y + (y < base.y ? -49 : 51), reserve > 0 ? color : "#beb2a5");
    } else {
      label(i18n.t(type === "tower" ? towerMode(position).label : type), x, y - 58, color);
    }
  }
  if (state.selectedBuilding && !state.placement && !state.demolition) {
    const { x, y, w, h } = state.selectedBuilding.footprint;
    ctx.strokeStyle = "#aaf2c9";
    ctx.lineWidth = 2;
    ctx.strokeRect(x - 5, y - 5, w + 10, h + 10);
  }
  if (state.demolition) {
    ctx.setLineDash([6, 4]);
    for (const building of state.buildings) {
      if (!FACILITIES[building.type]) continue;
      const selected = state.demolition.site === building;
      ctx.strokeStyle = selected ? "#ff8b76" : "#ffd0ac96";
      ctx.lineWidth = selected ? 3 : 1.5;
      ctx.strokeRect(building.x - 6, building.y - 6, building.w + 12, building.h + 12);
    }
    ctx.setLineDash([]);
  }
  if (base.yard?.hp) label(i18n.t("yard"), base.x - 19, base.y + 43, "#aaf2c9");
}

function drawPlacement(type, position, valid) {
  const { x, y, w, h } = buildingFootprint(type, position);
  const art = buildingArt[type];
  const color = valid ? "#aaf2c9" : "#ff8b76";
  const stroke = 2 / camera.scale;
  ctx.save();
  rect(x, y, w, h, color + "38");
  if (type === "tower") {
    ctx.globalAlpha = .55;
    drawTower(position);
    ctx.globalAlpha = 1;
  } else if (art.image.naturalWidth) {
    const { image, width } = art;
    const height = width * image.naturalHeight / image.naturalWidth;
    ctx.globalAlpha = .55;
    ctx.drawImage(image, position.x - width / 2, position.y - height * .62, width, height);
    ctx.globalAlpha = 1;
  }
  ctx.strokeStyle = "#131a18";
  ctx.lineWidth = stroke * 2;
  ctx.strokeRect(x, y, w, h);
  if (!valid) ctx.setLineDash([6 / camera.scale, 4 / camera.scale]);
  ctx.strokeStyle = color;
  ctx.lineWidth = stroke;
  ctx.strokeRect(x, y, w, h);
  ctx.setLineDash([]);
  const points = valid ? [[-6, 0], [-2, 4], [6, -5]] : [[-5, -5], [5, 5]];
  const mark = points.map(([dx, dy]) => [position.x + dx / camera.scale, position.y + dy / camera.scale]);
  disk(position.x, position.y, 10 / camera.scale, "#131a18");
  path(mark, color, stroke);
  if (!valid) path([[position.x - 5 / camera.scale, position.y + 5 / camera.scale],
    [position.x + 5 / camera.scale, position.y - 5 / camera.scale]], color, stroke);
  ctx.restore();
}

function drawDeposits() {
  const { x, y, width, height, scale } = camera;
  const placement = state.placement && FACILITIES[state.placement.type].resource;
  if (placement) {
    ctx.setLineDash([11, 12]);
    ring(state.base.x, state.base.y, PIPELINE_LIMIT, "#b1d5bc72", 2);
    const outpost = miningOutpost();
    if (outpost) ring(outpost.x, outpost.y, PIPELINE_LIMIT, "#80cbbd90", 2);
    ctx.setLineDash([]);
  }
  for (const field of state.deposits) {
    if (field.x < x - 65 || field.x > x + width / scale + 65 ||
        field.y < y - 65 || field.y > y + height / scale + 65) continue;
    const iron = field.resource === "iron";
    const color = iron ? FACILITIES.ironMine.color : FACILITIES.mineralMine.color;
    const identified = state.surveyedDeposits.has(field);
    for (const stone of field.stones) {
      const sx = field.x + stone.x;
      const sy = field.y + stone.y;
      const r = stone.size;
      glow("shadow", sx + 2, sy + 3, r, .53, .58);
      if (boulderArt.naturalWidth) {
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(stone.x * .12);
        ctx.drawImage(boulderArt, -r, -r * .62, r * 2, r * 1.24);
        ctx.restore();
      } else {
        plate([[sx - r, sy + 3], [sx - r * .63, sy - r * .5], [sx + r * .19, sy - r],
          [sx + r, sy + 1], [sx + r * .5, sy + r * .6]], "#745748", "#46362e", 1);
      }
      path([[sx - r * .36, sy + r * .06], [sx + r * .2, sy - r * .26], [sx + r * .48, sy]],
        iron ? "#aa744a91" : "#a28c9a8f", 1.15);
    }
    if (!identified) continue;
    if (placement === field.resource) {
      ctx.setLineDash([5, 4]);
      ring(field.x, field.y, RESOURCE_RADIUS + 4, canPlaceMine(state.placement.type, field) ? color : "#ff8b76", 2.5);
      ctx.setLineDash([]);
    }
    if (!state.buildings.some(({ structure }) => structure.deposit === field)) {
      const text = field.remaining > 0
        ? i18n.t(iron ? "ironDeposit" : "mineralDeposit") + " · " + i18n.number(Math.ceil(field.remaining))
        : i18n.t("depositEmpty");
      label(text, field.x, field.y + RESOURCE_RADIUS + 12, field.remaining > 0 ? color : "#beb2a5");
    }
  }
}

function terrainInView(x, y, margin) {
  return x >= camera.x - margin && x <= camera.x + camera.width / camera.scale + margin &&
    y >= camera.y - margin && y <= camera.y + camera.height / camera.scale + margin;
}

function drawDestroyedBuildings() {
  for (const structure of state.destroyedBuildings) {
    const { x, y, type, name, footprint } = structure;
    if (!terrainInView(x, y, 85)) continue;
    const age = Math.max(0, state.time - structure.wreckAt);
    const art = type === "yard" || type === "relay" || FACILITIES[type] ? buildingArt[type]?.image :
      name === "relayCamp" ? radioStationArt : abandonedCampArt;
    glow("scorch", x, y + 4, footprint.w * .66, .96, .64);
    if (art?.naturalWidth) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(-.07);
      ctx.drawImage(charredHull(art), -footprint.w * .61, -footprint.h * .37, footprint.w * 1.22, footprint.h * .75);
      ctx.restore();
    }
    if (type === "tower") {
      ctx.save();
      ctx.translate(x + 13, y - 7);
      drawTowerHead(structure, true);
      ctx.restore();
    }
    for (let i = 0; i < 10; i++) {
      const bearing = i * 2.4 + x * .02;
      const px = x + Math.cos(bearing) * footprint.w * (.24 + i % 4 * .12);
      const py = y + Math.sin(bearing) * footprint.h * (.32 + i % 3 * .15);
      plate([[px - 5, py + 1], [px - 2, py - 4], [px + 6, py - 2], [px + 3, py + 4]],
        i % 3 ? "#48392f" : "#726351", "#28201b", 1);
    }
    drawExhaust(x, y, "buildingSmoke", age * .44, .18 + Math.max(0, 1 - age / 30) * .65);
  }
}

function drawStructureDamage() {
  const targeted = new Set([...state.selected].filter((unit) => unit.attack).map((unit) => unit.attack.target));
  for (const { structure, w, h } of state.buildings) {
    const { x, y, hp, type } = structure;
    if (!terrainInView(x, y, 95) || !isExplored(structure)) continue;
    const remaining = hp / STRUCTURE_HULL[type];
    if (remaining < .82) {
      glow("scorch", x - w * .15, y - h * .09, 11 + 16 * (1 - remaining), .65, .56);
      path([[x - w * .29, y - h * .14], [x - w * .16, y - h * .03], [x - w * .07, y - h * .19]],
        "#35241d", 3);
    }
    if (remaining < .49) {
      glow("scorch", x + w * .19, y + h * .11, 19, .74, .57);
      path([[x + w * .04, y + h * .11], [x + w * .17, y + h * .02], [x + w * .30, y + h * .13]],
        "#291e19", 3);
    }
    if (remaining < .32) {
      glow("glow", x - w * .11, y, 14, .23 + Math.sin(state.time * 13) * .09);
    }
    if (structure.broken || remaining < 1) {
      const smoke = structure.broken ? .9 : .43 + (1 - remaining) * .45;
      const phase = state.time * .45 + x * .01;
      drawExhaust(x - w * .11, y - h * .14, "buildingSmoke", phase, smoke);
      if (structure.broken || remaining < .49) {
        drawExhaust(x + w * .17, y + h * .04, "buildingSmoke", phase + .13, smoke * .68);
      }
    }
    if (structure.flash > 0) glow("glow", x, y, 16, structure.flash * 2.6);
    if (remaining < 1 || targeted.has(structure) || state.aiming) {
      const width = Math.min(52, w * .7);
      const top = y - h / 2 - 11;
      rect(x - width / 2 - 1, top - 1, width + 2, 6, "#141817");
      rect(x - width / 2, top, width, 4, "#3d3a33");
      rect(x - width / 2, top, width * remaining, 4, remaining < .32 ? "#ff8669" : "#e0bf83");
    }
    if (targeted.has(structure)) ring(x, y, Math.max(w, h) * .64, "#ff9d7c", 2);
  }
}

function drawAbandonedCamps() {
  for (const [index, camp] of abandonedCamps.entries()) {
    const { x, y } = camp;
    if (!terrainInView(x, y, 115)) continue;
    for (let i = 0; i < 13; i++) {
      const direction = index * .83 + i * 2.4;
      const spread = 58 + i % 4 * 13;
      const px = x + Math.cos(direction) * spread;
      const py = y + Math.sin(direction) * spread * .82;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(direction - .78);
      if (i % 4 === 0) {
        rect(-6, -4, 13, 8, "#352c27");
        rect(-4, -3, 10, 5, "#746651");
        path([[-3, -3], [-3, 2], [4, 2]], "#9a8265");
      } else {
        plate([[-4, -2], [1, -3], [5, 0], [1, 3], [-3, 2]],
          i % 2 ? "#807160" : "#493d32", "#392d26", .8);
      }
      ctx.restore();
    }
    if (!state.ruins[index].hp) continue;
    glow("shadow", x + 7, y + 9, 63, .78, .62);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(camp.angle);
    const image = camp.art === "radioStation" ? radioStationArt : abandonedCampArt;
    if (image.naturalWidth) {
      const width = camp.art === "radioStation" ? 127 : 115;
      const height = width * image.naturalHeight / image.naturalWidth;
      ctx.drawImage(image, -width / 2, -height * .59, width, height);
    } else {
      plate([[-44, -22], [28, -24], [44, -11], [40, 20], [-42, 23]], "#4d4438", "#30271e", 2);
      path([[-39, 3], [-15, -12], [8, 3], [24, -12]], "#877051", 2);
    }
    ctx.restore();
    if (isExplored(camp)) label(i18n.t(camp.name), x, y + 51, "#c4ab90");
  }
}

const windZones = [START, ...abandonedCamps, { x: 595, y: 680 }, { x: 1470, y: 896 }];

function drawWindblownDebris() {
  const gust = .42 + Math.sin(state.time * .49) * .28 + Math.sin(state.time * 1.36) * .13;
  for (const [index, zone] of windZones.entries()) {
    if (!terrainInView(zone.x, zone.y, 195)) continue;
    for (let i = 0; i < 11; i++) {
      const phase = ((303 + state.time * (15 + i % 4 * 3) + Math.sin(state.time * .5 + index) * 13 + i * 57) % 303) / 303;
      const x = zone.x - 145 + phase * 300;
      const lane = (i * 43 % 162) - 81;
      const y = zone.y + lane + phase * 25 + Math.sin(phase * 9 + i) * 9;
      const fade = Math.sin(Math.PI * phase);
      if (!terrainInView(x, y, 45)) continue;
      if (i % 3 === 0) glow("dust", x, y + 5, 15 + phase * 20, fade * gust * .28, .32);
      else {
        const height = Math.abs(Math.sin(state.time * (2.1 + i * .12) + i)) * (2 + gust * 8);
        glow("shadow", x + 2, y + 3, 5, fade * .4, .45);
        ctx.save();
        ctx.translate(x, y - height);
        ctx.rotate(state.time * (1.7 + i % 3 * .55) + i);
        ctx.globalAlpha = fade * .82;
        plate([[-4, -2], [2, -3], [5, 0], [2, 1], [-3, 2]],
          i % 2 ? "#b0a38b" : "#675e50", "#514436", .8);
        ctx.restore();
      }
    }
  }
}

function drawInfantry(unit) {
  if (!onField(unit)) return;
  const engineer = unit.type === "engineer";
  const scout = unit.scout;
  const art = engineer ? engineerArt : scout ? scoutArt : infantryArt;
  const pace = clamp(1 - (state.time - unit.lastMotion) * 9, 0, 1);
  const phase = unit.step * (Math.PI * 2 * STEP_LENGTH / 76);
  const missing = unit.injury?.legs ?? [];
  const missingArm = unit.injury?.arm ?? 0;
  const crawling = missing.length === 2;
  const hopping = missing.length === 1;
  glow("shadow", unit.x + 3, unit.y + 6, 18, .8, .65);
  ctx.save();
  ctx.translate(unit.x, unit.y);
  ctx.rotate(unit.visualAngle - Math.PI / 2);
  ctx.lineCap = "round";
  for (const side of [-1, 1]) {
    if (missing.includes(side)) continue;
    const cycle = phase * (hopping ? 1.8 : 1) + (side === 1 ? Math.PI : 0);
    const reach = Math.cos(cycle) * pace;
    const lift = Math.max(0, Math.sin(cycle)) * pace;
    const knee = { x: side * 4.9, y: 6 + 4 * reach - 3 * lift };
    const boot = { x: side * 5.2, y: 13 + 8 * reach - 5 * lift };
    const leg = [[side * 4, -1], [knee.x, knee.y], [boot.x, boot.y]];
    path(leg, "#222722", 6);
    path([leg[0], leg[1]], "#889086", 3.5);
    path([leg[1], leg[2]], "#6e766d", 3);
    disk(knee.x, knee.y, 1.7, "#b0a694");
    path([[boot.x, boot.y - 1.5], [boot.x, boot.y + 3]], "#272d2a", 5);
    rect(boot.x - 1.2, boot.y + .5, 2.4, 1.5, "#a29b84");
  }
  if (crawling) {
    for (const side of [-1, 1]) {
      if (side === missingArm) continue;
      const stroke = Math.sin(phase * 2.4 + (side === 1 ? Math.PI : 0)) * pace;
      const arm = [[side * 7, -13], [side * 11, -9 - 5 * stroke], [side * 9, -18 - 8 * stroke]];
      path(arm, "#282926", 6);
      path(arm, "#968b77", 3);
      disk(side * 9, -18 - 8 * stroke, 2.6, "#464841");
    }
  }
  const weightShift = Math.cos(phase) * pace;
  const bodyRise = crawling ? 0 : (.5 - Math.cos(phase * (hopping ? 3.6 : 2)) * .5) * (hopping ? 5.8 : 1.8) * pace;
  ctx.save();
  ctx.translate(weightShift * 1.65 - (hopping ? missing[0] * 2.2 : 0),
    (crawling ? 3 + Math.sin(phase * 2.4) * pace * 2 : 0) - bodyRise - unit.recoil * 5);
  ctx.rotate(-weightShift * .095 + (hopping ? missing[0] * .14 : 0));
  ctx.scale((crawling ? .88 : 1) - Math.abs(weightShift) * .035, crawling ? 1.2 : 1 + bodyRise * .017);
  if (art.naturalWidth) {
    const width = 25;
    const height = width * art.naturalHeight / art.naturalWidth;
    ctx.save();
    if (missingArm) {
      const outer = -missingArm * 16;
      const shoulder = missingArm * 6;
      const hip = missingArm * 7.5;
      ctx.beginPath();
      ctx.moveTo(outer, -height);
      ctx.lineTo(missingArm * 16, -height);
      ctx.lineTo(missingArm * 16, 3 - height * .78);
      ctx.lineTo(shoulder, 3 - height * .73);
      ctx.lineTo(hip, 3 - height * .18);
      ctx.lineTo(missingArm * 16, 0);
      ctx.lineTo(missingArm * 16, 5);
      ctx.lineTo(outer, 5);
      ctx.closePath();
      ctx.clip();
    }
    ctx.drawImage(art, -width / 2, 3 - height, width, height);
    ctx.restore();
  } else {
    plate([[-10, -5], [-8, -13], [8, -13], [10, -5], [5, 2], [-5, 2]], scout ? "#777854" : "#748378", "#222923", 2);
    disk(0, -15, 5.5, engineer ? "#f8c537" : scout ? "#82734d" : "#bcb39e");
    path([[-4, -13], [4, -13]], "#23434a", 2);
    if (engineer) {
      rect(-6, -8, 2, 9, "#d7a82b");
      rect(4, -8, 2, 9, "#d7a82b");
    } else if (scout) {
      rect(-6, -8, 5, 3, "#a69873");
      rect(2, -4, 4, 4, "#624638");
    } else path([[-8, -4], [8, -4]], "#343e38", 4);
  }
  if (unit.flash > 0) ring(0, -6, 13, "#ff9a7770", 1.3);
  ctx.restore();
  ctx.restore();
}

function drawWorkshopExit(base) {
  const unit = base?.production?.exiting;
  if (!unit) return;
  const workshop = facilityPosition(base, "workshop");
  const paint = () => {
    if (isInfantry(unit)) drawInfantry(unit);
    else if (unit.type === "transport") drawTransport(unit);
    else if (unit.type === "harvester") drawHarvester(unit);
    else drawUnit(unit, true);
  };
  if (unit.y >= workshop.y + WORKSHOP_DOOR.apronY) {
    paint();
    return;
  }
  // Clip to the doorway so every unit type visibly emerges through the gate.
  ctx.save();
  ctx.beginPath();
  ctx.rect(workshop.x - 26, workshop.y + WORKSHOP_DOOR.openingY, 52, WORKSHOP_DOOR.apronY + 36);
  ctx.clip();
  paint();
  ctx.restore();
}

function drawInfantryWreck(unit) {
  const { x, y } = unit;
  if (x + 38 < camera.x || x - 38 > camera.x + camera.width / camera.scale ||
      y + 38 < camera.y || y - 38 > camera.y + camera.height / camera.scale) return;
  const age = Math.max(0, state.time - unit.wreckAt);
  const spread = 1 - Math.exp(-age * .45);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(unit.wreckAngle - Math.PI / 2);
  const oilX = 4 + 8 * spread;
  const oilY = 3 + 2 * spread;
  ctx.beginPath();
  for (let i = 0; i < 13; i++) {
    const heading = i / 13 * Math.PI * 2;
    const edge = 1 + .17 * Math.sin(i * 2.49 + unit.wreckAngle) + .11 * Math.cos(i * 3.16);
    const px = oilX + Math.cos(heading) * (2 + 13 * spread) * edge;
    const py = oilY + Math.sin(heading) * (2 + 8 * spread) * edge;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = "#141818ea";
  ctx.fill();
  ctx.strokeStyle = "#273030aa";
  ctx.lineWidth = 1;
  ctx.stroke();
  if (spread > .35) {
    path([[oilX + 2, oilY - 5 * spread], [oilX + 8 * spread, oilY - 4 * spread],
      [oilX + 10 * spread, oilY - 2 * spread]], "#51626495", 1.2);
    disk(oilX + 17 * spread, oilY + 4 * spread, 1.6 * spread, "#151919d8");
  }
  if (unit.type !== "engineer" && !unit.scout && infantryWreckArt.naturalWidth) {
    const height = 37;
    const width = height * infantryWreckArt.naturalWidth / infantryWreckArt.naturalHeight;
    ctx.drawImage(infantryWreckArt, -width / 2, -height / 2, width, height);
  } else {
    path([[-5, 5], [-7, 12], [-9, 16]], "#656f64", 5);
    path([[4, 6], [1, 13], [6, 16]], "#a19f90", 4);
    plate([[-7, -7], [5, -9], [8, -3], [5, 6], [-6, 6]], "#748378", "#222923", 2);
    disk(-1, -12, 4.5, unit.type === "engineer" ? "#b88b23" : unit.scout ? "#777854" : "#a19f90");
  }
  ctx.restore();
}

function drawTransportHull(unit, wreck = false) {
  for (const offset of [-16, 11]) {
    const split = wreck && offset < 0;
    rect(-24, offset + (split ? -3 : 0), split ? 22 : 47, 6, "#252923");
    if (split) rect(3, offset + 1, 20, 6, "#252923");
    for (let x = -21; x < 23; x += 6) {
      rect(x, offset + (split && x < 0 ? -2 : 1), 3, 4, wreck ? "#514944" : "#626354");
    }
  }
  plate([[-22, -11], [14, -12], [24, -7], [24, 7], [14, 12], [-22, 11]],
    wreck ? "#4c4940" : unit.flash > 0 ? "#c7856f" : "#617c66", "#1e2b23", 2);
  rect(-17, -8, 20, 16, wreck ? "#201a17" : "#293e32");
  rect(12, -6, 6, 12, wreck ? "#312b26" : "#81bec3");
  rect(-22, -7, 4, 14, wreck ? "#665749" : "#9d9a74");
  if (wreck) path([[-16, 6], [-8, 3], [-3, 6], [3, 2]], "#89745e", 1.6);
}

function drawTrackedSprite(image, width, wreck = false) {
  const height = width * image.naturalHeight / image.naturalWidth;
  ctx.drawImage(wreck ? charredHull(image) : image, -width / 2, -height / 2, width, height);
}

function drawTransport(unit) {
  glow("shadow", unit.x + 5, unit.y + 6, 33, .85, .72);
  ctx.save();
  ctx.translate(unit.x, unit.y);
  ctx.rotate(unit.angle);
  if (transportArt.naturalWidth) drawTrackedSprite(transportArt, 55);
  else drawTransportHull(unit);
  rect(-11, 5, 21, 5, "#15221dcb");
  for (let i = 0; i < TRANSPORT_CAPACITY; i++) {
    rect(-9 + i * 4.7, 6, 3.2, 2.7, i < unit.passengers.length ? "#aaf2c9" : "#56665b");
  }
  if (unit.flash > 0) glow("glow", 3, 0, 15, unit.flash * 3);
  ctx.restore();
}

function drawHarvester(unit) {
  glow("shadow", unit.x + 5, unit.y + 6, 36, .86, .73);
  ctx.save();
  ctx.translate(unit.x, unit.y);
  ctx.rotate(unit.angle);
  if (harvesterArt.naturalWidth) drawTrackedSprite(harvesterArt, 63);
  else {
    drawTransportHull({ ...unit, passengers: [] });
    rect(17, -11, 14, 22, "#917c53");
  }
  if (unit.mineralCargo > 0) {
    const color = unit.cargoResource === "iron" ? FACILITIES.ironMine.color : FACILITIES.mineralMine.color;
    rect(-21, -6, 17, 4, "#292921");
    rect(-21, -6, 17 * unit.mineralCargo / HARVEST_CAPACITY, 4, color);
  }
  ctx.restore();
}

function charredHull(sprite) {
  if (charredHulls.has(sprite)) return charredHulls.get(sprite);
  const layer = document.createElement("canvas");
  layer.width = sprite.naturalWidth;
  layer.height = sprite.naturalHeight;
  const paint = layer.getContext("2d");
  paint.drawImage(sprite, 0, 0);
  paint.globalCompositeOperation = "source-atop";
  const soot = paint.createLinearGradient(0, 0, layer.width, layer.height);
  soot.addColorStop(0, "#36332dc4");
  soot.addColorStop(.55, "#261e19a8");
  soot.addColorStop(1, "#171816d4");
  paint.fillStyle = soot;
  paint.fillRect(0, 0, layer.width, layer.height);
  charredHulls.set(sprite, layer);
  return layer;
}

function drawWalkerWreck(unit, friendly) {
  const reach = friendly ? 19 : 14;
  for (const side of [-1, 1]) {
    const foot = side < 0 ? -12 : 5;
    const leg = [[-6, side * 4], [foot - 3, side * (reach - 6)], [foot, side * reach]];
    path(leg, "#22201d", 7);
    path(leg, "#5e554a", 3);
    rect(foot - 3, side * reach - 3, 9, 6, "#33312b");
    path([[foot - 1, side * reach - 2], [foot + 4, side * reach - 2]], "#7c6c5a");
  }
  const sprite = unit.builder && builderArt.naturalWidth ? builderArt : friendly ? playerArt : guardArt;
  const width = friendly ? 43 : 35;
  if (sprite.naturalWidth) {
    const height = width * sprite.naturalHeight / sprite.naturalWidth;
    ctx.drawImage(charredHull(sprite), -width * .49, -height / 2, width, height);
  } else {
    plate([[-16, -9], [8, -10], [17, -4], [14, 8], [-9, 10]], "#454037", "#27201b", 2);
  }
  path([[-12, -6], [-8, -9], [1, -8]], "#827260", 1.4);
  if (unit.builder) {
    for (const side of [-1, 1]) {
      path([[-13, side * 5], [-18, side * 8], [-15, side * 11]], "#88714d", 2.4);
    }
  }
}

function drawWreck(unit) {
  const { x, y } = unit;
  if (x + 70 < camera.x || x - 70 > camera.x + camera.width / camera.scale ||
      y + 70 < camera.y || y - 70 > camera.y + camera.height / camera.scale) return;
  const age = Math.max(0, state.time - unit.wreckAt);
  const heat = clamp(1 - age / 5, 0, 1);
  const friendly = unit.type === "mech";
  const crawler = unit.type === "transport" || unit.type === "harvester";
  glow("scorch", x, y, friendly ? 41 : 34, .88, .75);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(friendly ? PLAYER_SCALE : 1, friendly ? PLAYER_SCALE : 1);
  ctx.rotate(unit.angle + (crawler ? .16 : .32));
  const sprite = unit.type === "harvester" ? harvesterArt : transportArt;
  if (crawler && sprite.naturalWidth) {
    drawTrackedSprite(sprite, unit.type === "harvester" ? 63 : 55, true);
    path([[-17, -10], [-12, -14], [-4, -11]], "#66584c", 2);
  } else if (crawler) drawTransportHull(unit, true);
  else drawWalkerWreck(unit, friendly);
  disk(-3, 1, 6, "#1c1916b8");
  path([[-11, -2], [-5, 0], [-4, 5], [2, 2], [8, 4]], "#1b1715", 2.8);
  path([[-6, 1], [-4, 5], [2, 2], [6, 4]], heat > 0 ? "#c66839" : "#635041", 1.15);
  if (heat > 0) {
    const flicker = .7 + .3 * Math.sin(age * 19);
    glow("fire", -3, 1, 7 + 9 * heat, heat * flicker);
  }
  ctx.restore();
  const smoke = clamp(1 - age / 9, 0, 1);
  if (smoke > 0) drawExhaust(x, y, "smoke", age * .44, smoke * .65);
}

function plate(points, color, edge, thickness = 1.25) {
  ctx.beginPath();
  for (const [i, [x, y]] of points.entries()) {
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.strokeStyle = edge;
  ctx.lineWidth = thickness;
  ctx.stroke();
}

function drawPlayerArmor(unit) {
  const hit = unit.flash > 0;
  const steel = hit ? "#867d79" : "#43474c";
  const edge = "#141517";
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.scale(1, side);
    const kick = side === unit.barrelSide ? unit.recoil * 26 : 0;
    const muzzle = PLAYER_BARREL.forward - kick;
    const y = PLAYER_BARREL.sideways;
    plate([[-10, 8], [-7, 16], [6, 18], [13, 14], [9, 8]], steel, edge);
    path([[-7, 15], [6, 17], [11, 14]], "#94999c", 1.2);
    plate([[3, y - 3], [muzzle, y - 4], [muzzle, y + 4], [3, y + 3]], "#242529", edge);
    rect(muzzle - 4, y - 4, 4, 8, "#6d7074");
    rect(muzzle - 2, y - 2, 2, 4, "#191012");
    path([[-7, 11], [-4, 14], [-1, 14]], "#df554d", 1.75);
    ctx.restore();
  }

  plate([[-16, -8], [-11, -11], [4, -11], [12, -8], [16, -4], [16, 4], [12, 8],
    [4, 11], [-11, 11], [-16, 8]], steel, edge);
  path([[-13, -7], [-9, -9], [4, -9], [10, -7]], "#999da0", 1.1);
  rect(-13, -6, 6, 12, "#1c2023");
  for (const y of [-4, 0, 4]) rect(-12, y - .7, 4, 1.4, "#7c8386");
  plate([[-4, -6], [3, -7], [12, -5], [15, 0], [12, 5], [3, 7], [-4, 6]], "#25262a", edge);
  path([[10, -5], [13, 0], [10, 5]], "#7c141b", 4.5);
  path([[10, -5], [13, 0], [10, 5]], "#ff554b", 2);
  path([[12, -1.5], [13, 0], [12, 1.5]], "#ffd2a8", 1.2);
}

function drawUnit(unit, friendly) {
  const color = "#ffae75";
  const armor = friendly ? "#575b61" : "#86533f";
  const rim = friendly ? "#a9adb1" : "#de9a74";
  const size = friendly ? PLAYER_SCALE : 1;
  ctx.save();
  ctx.translate(unit.x, unit.y);
  ctx.scale(size, size);
  glow("shadow", 7, 9, friendly ? 26 : 20, .92, .68);
  if (friendly) ring(0, 0, 25, "#9ef8d582", 1);
  const moving = clamp(1 - (state.time - unit.lastMotion) * 7, 0, 1);
  const stomp = clamp(1 - (state.time - unit.lastStomp) * 12, 0, 1);
  const turn = Math.atan2(Math.sin(unit.heading - unit.angle), Math.cos(unit.heading - unit.angle));
  const feetHeading = unit.angle + turn * moving;
  ctx.rotate(feetHeading);
  for (const side of [-1, 1]) {
    const phase = ((unit.step + Number(side === 1)) % 2) / 2;
    const swing = clamp((phase - .62) / .38, 0, 1);
    const stride = (phase < .62 ? 1 - 2 * phase / .62 : -Math.cos(swing * Math.PI)) * 12 * moving;
    const lifted = Math.sin(swing * Math.PI) * 5 * moving;
    const knee = 1 + stride * .57;
    const footY = side * ((friendly ? 19 : 14) + lifted * .58);
    const kneeY = side * (friendly ? 14 : 10);
    path([[-5, side * 6], [knee, kneeY], [stride, footY]], "#161c1b", 7);
    path([[-5, side * 6], [knee, kneeY], [stride, footY]], armor, 4);
    disk(knee, kneeY, 2.2, "#c1b8a2");
    rect(stride - 5, footY - 2 + lifted, 12, 7, "#10171597");
    rect(stride - 5, footY - 3, 12, 6, "#202724");
    rect(stride - 3, footY - 2, 8, 4, armor);
    rect(stride + 4, footY - 2, 2, 4, rim);
  }
  ctx.rotate(unit.angle - feetHeading);
  ctx.translate(-stomp * 1.2, Math.sin(unit.step * Math.PI) * moving * 1.6);
  const sprite = unit.builder && builderArt.naturalWidth ? builderArt : friendly ? playerArt : guardArt;
  if (sprite.naturalWidth) {
    const width = friendly ? 42 : 34;
    const height = width * sprite.naturalHeight / sprite.naturalWidth;
    const recoil = unit.recoil * 11;
    ctx.drawImage(sprite, (friendly ? -18 : -14) - recoil, -height / 2, width, height);
    if (friendly && !unit.builder) {
      const visor = 14 - recoil;
      glow("glow", visor, 0, 7, .23);
      path([[visor - 3, -2.6], [visor + 1, 0], [visor - 3, 2.6]], "#ff5a47", 1.15);
    }
    if (unit.flash > 0) glow("glow", 0, 0, 19, unit.flash * 3);
    ctx.restore();
    return;
  }
  if (friendly) {
    drawPlayerArmor(unit);
    ctx.restore();
    return;
  }
  ctx.beginPath();
  ctx.moveTo(-13, -6);
  ctx.lineTo(-8, -10);
  ctx.lineTo(7, -10);
  ctx.lineTo(12, -5);
  ctx.lineTo(12, 5);
  ctx.lineTo(7, 9);
  ctx.lineTo(-8, 9);
  ctx.lineTo(-13, 5);
  ctx.closePath();
  ctx.fillStyle = unit.flash > 0 ? "#e7d4be" : armor;
  ctx.fill();
  ctx.strokeStyle = "#18201d";
  ctx.lineWidth = 2;
  ctx.stroke();
  path([[-11, -5], [-7, -8], [5, -8], [9, -5]], rim, 1.2);
  rect(-10, -3, 5, 6, "#26302a");
  rect(-9, -2, 2, 1, rim);
  rect(-9, 1, 2, 1, rim);
  disk(2, 0, 7, "#272d2a");
  const gun = 4 - unit.recoil * 26;
  rect(gun, -3.5, 16, 7, "#202825");
  rect(gun + 3, -2.5, 10, 1.7, rim);
  rect(gun + 13, -2.5, 3, 5, color);
  rect(-1, -5, 4, 3, color);
  ctx.restore();
}

function drawUnitEnergy(unit, friendly) {
  if (!onField(unit)) return;
  const spec = friendly ? UNIT_TYPES[unit.type] : null;
  const width = isInfantry(unit) ? 15 : friendly ? 36 : 28;
  const left = unit.x - width / 2;
  const top = unit.y - (isInfantry(unit) ? 15 : unit.type === "transport" ? 28 : friendly ? 43 : 32);
  const hull = unit.hp / (spec?.hp || (unit.raid ? RAID_HULL : GUARD_HULL));
  const barHeight = isInfantry(unit) ? 2 : 5;
  rect(left - 1, top - 1, width + 2, spec?.shield ? 11 : barHeight + 2, "#111616");
  rect(left, top, width, barHeight, "#4c4540");
  rect(left, top, width * hull, barHeight, friendly ? "#aaf2c9" : "#ffae75");
  if (spec?.shield) {
    rect(left, top + 6, width, 3, "#293e49");
    rect(left, top + 6, width * unit.shield / spec.shield, 3, "#7bcde4");
  }
}

function resize() {
  cancelSelectionGesture();
  camera.width = canvas.clientWidth;
  camera.height = canvas.clientHeight;
  camera.dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(camera.width * camera.dpr);
  canvas.height = Math.round(camera.height * camera.dpr);
  updateCamera();
}

function cameraFocus() {
  if (state.selected.size <= 1) return state.selected.values().next().value || state.selectionFocus || state.base || state.player;
  let x = 0;
  let y = 0;
  for (const mech of state.selected) {
    x += mech.x;
    y += mech.y;
  }
  return { x: x / state.selected.size, y: y / state.selected.size };
}

function updateCamera() {
  if (selectionGesture) return;
  const { width, height } = camera;
  camera.scale = Math.max(width / WORLD.w, Math.min(.72, height / 540));
  if (!camera.scale) return;
  const viewW = width / camera.scale;
  const viewH = height / camera.scale;
  const focus = state.placement?.focus || state.cameraTarget || cameraFocus();
  camera.x = viewW < WORLD.w ? clamp(focus.x - viewW / 2, 0, WORLD.w - viewW) : (WORLD.w - viewW) / 2;
  camera.y = viewH < WORLD.h ? clamp(focus.y - viewH / 2, 0, WORLD.h - viewH) : (WORLD.h - viewH) / 2;
}

function updateRelayButton() {
  const { width, height, scale, x, y } = camera;
  const markerX = (RELAY.x - x) * scale;
  const markerY = (RELAY.y - y) * scale;
  const inView = markerX > 25 && markerX < width - 25 && markerY > 26 && markerY < height - 23;
  const hide = Boolean(state.result || (inView && isExplored(RELAY)) || !state.base || !state.selected.size ||
    state.placement || state.demolition);
  if (ui["relay-button"].hidden !== hide) ui["relay-button"].hidden = hide;
}

function drawMinimap() {
  const { selected, units, result, base } = state;
  const { width, height } = minimap;
  const scaleX = width / WORLD.w;
  const scaleY = height / WORLD.h;
  const { x, y, scale } = camera;
  const viewRight = x + camera.width / scale;
  const viewBottom = y + camera.height / scale;
  const viewport = [
    Math.floor(Math.max(0, x) * scaleX), Math.floor(Math.max(0, y) * scaleY),
    Math.ceil(Math.min(WORLD.w, viewRight) * scaleX), Math.ceil(Math.min(WORLD.h, viewBottom) * scaleY),
  ];
  const [left, top, right, bottom] = viewport;
  const viewChanged = !surveyed.viewport || viewport.some((edge, i) => edge !== surveyed.viewport[i]);
  surveyed.viewport = viewport;
  const positions = units.flatMap((unit) => [unit.x, unit.y, onField(unit), selected.has(unit)]);
  const zonesFingerprint = state.zones ? state.zones.map((zone) => zone.held).join(",") : null;
  const changed = !surveyed.position || positions.length !== surveyed.position.length ||
    positions.some((value, i) => value !== surveyed.position[i]) || surveyed.base !== base || surveyed.captured !== base?.captured ||
    surveyed.zones !== zonesFingerprint;
  if (!viewChanged && !changed && surveyed.fogRevision === state.fogRevision &&
      surveyed.terrain === floorArt && surveyed.result === result) return;
  surveyed.position = positions;
  surveyed.base = base;
  surveyed.captured = base?.captured;
  surveyed.zones = zonesFingerprint;
  surveyed.terrain = floorArt;
  surveyed.result = result;
  surveyed.fogRevision = state.fogRevision;

  mapCtx.drawImage(floorArt, 0, 0, width, height);
  for (const obstacle of walls) {
    mapCtx.fillStyle = obstacle.kind === "rock" ? "#4c4237" : "#979285";
    mapCtx.fillRect(obstacle.x * scaleX, obstacle.y * scaleY, obstacle.w * scaleX, obstacle.h * scaleY);
  }
  for (const site of state.buildings) {
    if (site.type !== "ruin") continue;
    mapCtx.fillStyle = "#979285";
    mapCtx.fillRect(site.x * scaleX, site.y * scaleY, site.w * scaleX, site.h * scaleY);
  }
  for (const field of state.deposits) {
    if (!state.surveyedDeposits.has(field)) continue;
    mapCtx.fillStyle = field.remaining <= 0 ? "#7e746b" :
      field.resource === "iron" ? FACILITIES.ironMine.color : FACILITIES.mineralMine.color;
    mapCtx.fillRect(field.x * scaleX - 1.5, field.y * scaleY - 1.5, 3, 3);
  }
  mapCtx.strokeStyle = "#d8c48a";
  mapCtx.lineWidth = 2;
  mapCtx.beginPath();
  for (const [index, [trackX, trackY]] of STATION_TRACK.entries()) {
    if (index) mapCtx.lineTo(trackX * scaleX, trackY * scaleY);
    else mapCtx.moveTo(trackX * scaleX, trackY * scaleY);
  }
  mapCtx.stroke();
  for (const zone of MISSION_ZONES) {
    mapCtx.fillStyle = "#d8c48a";
    mapCtx.fillRect(zone.x * scaleX - 3, zone.y * scaleY - 1.5, 6, 3);
  }
  mapCtx.fillStyle = "#d0a069";
  for (const { x, y } of SUBSTATIONS) {
    mapCtx.fillRect(x * scaleX - 2, y * scaleY - 2, 4, 4);
  }
  mapCtx.drawImage(mapFog, 0, 0);
  if (state.zones) {
    for (const zone of state.zones) {
      const held = clamp(zone.held, 0, 1);
      mapCtx.fillStyle = held >= 1 ? "#aaf2c988" : "#ffae6d88";
      mapCtx.beginPath();
      mapCtx.arc(zone.x * scaleX, zone.y * scaleY, Math.max(1, zone.radius * scaleX), 0, Math.PI * 2);
      mapCtx.fill();
      mapCtx.strokeStyle = held >= 1 ? "#aaf2c9" : "#ff8b76";
      mapCtx.lineWidth = 2;
      mapCtx.stroke();
    }
  }
  if (left > 0 || top > 0 || right < width || bottom < height) {
    mapCtx.strokeStyle = "#d7e5d97a";
    mapCtx.lineWidth = 1;
    mapCtx.strokeRect(left + .5, top + .5, right - left - 1, bottom - top - 1);
  }
  if (state.relay.hp && isExplored(RELAY)) {
    const relayX = RELAY.x * scaleX;
    const relayY = RELAY.y * scaleY;
    mapCtx.strokeStyle = base?.captured ? "#aaf2c9" : "#ffbc7d";
    mapCtx.lineWidth = 2;
    mapCtx.strokeRect(relayX - 3.5, relayY - 3.5, 7, 7);
  }
  if (base?.yard) {
    mapCtx.fillStyle = "#aaf2c9";
    mapCtx.fillRect(base.x * scaleX - 2, base.y * scaleY - 2, 4, 4);
  }
  for (const mech of units) {
    if (!onField(mech)) continue;
    mapCtx.beginPath();
    mapCtx.arc(mech.x * scaleX, mech.y * scaleY, isInfantry(mech) ? 2 : selected.has(mech) ? 4.5 : 3.5, 0, Math.PI * 2);
    mapCtx.fillStyle = selected.has(mech) ? "#aaf2c9" : "#73988a";
    mapCtx.fill();
    mapCtx.lineWidth = 1.5;
    mapCtx.strokeStyle = "#141a1a";
    mapCtx.stroke();
  }
}

// Damaged (gapped) spans along the track, sorted front to back. Safe to call
// before state exists (initial terrain build) — then the whole line is intact.
function railGaps() {
  const sections = state?.railSections;
  if (!sections) return [];
  return sections.filter((section) => section.hp <= 0)
    .map((section) => [section.start, section.end]).sort((a, b) => a[0] - b[0]);
}

function railIntactSpans(gaps) {
  const spans = [];
  let cursor = 0;
  for (const [start, end] of gaps) {
    if (start > cursor) spans.push([cursor, start]);
    cursor = Math.max(cursor, end);
  }
  if (cursor < railLength) spans.push([cursor, railLength]);
  return spans;
}

function railSpanPoints(start, end, side = 0, step = 6) {
  const points = [];
  const count = Math.max(1, Math.ceil((end - start) / step));
  for (let i = 0; i <= count; i++) {
    const p = railPoint(start + (end - start) * i / count);
    points.push(side
      ? [p.x - Math.sin(p.angle) * 6 * side, p.y + Math.cos(p.angle) * 6 * side]
      : [p.x, p.y]);
  }
  return points;
}

function paintRailWreck(surface, start, end) {
  const span = end - start;
  surface.save();
  surface.lineJoin = "round";
  const charred = railSpanPoints(start, end, 0, 5);
  surface.beginPath();
  charred.forEach(([x, y], i) => i ? surface.lineTo(x, y) : surface.moveTo(x, y));
  surface.strokeStyle = "#1b1512aa";
  surface.lineWidth = 34;
  surface.stroke();
  const count = Math.max(3, Math.floor(span / 12));
  for (let i = 0; i < count; i++) {
    const p = railPoint(start + span * (i + .5) / count);
    const spread = (i % 2 ? 1 : -1) * (6 + (i * 37 % 16));
    surface.save();
    surface.translate(p.x - Math.sin(p.angle) * spread, p.y + Math.cos(p.angle) * spread);
    surface.rotate(p.angle + (i % 3 - 1) * .7);
    surface.fillStyle = i % 3 ? "#3a2f27" : "#6b5a48";
    surface.fillRect(-4, -1.6, 8, 3.2);
    surface.restore();
  }
  for (const [edge, dir] of [[start, 1], [end, -1]]) {
    const p = railPoint(edge);
    for (const side of [-1, 1]) {
      const bx = p.x - Math.sin(p.angle) * 6 * side;
      const by = p.y + Math.cos(p.angle) * 6 * side;
      const ex = bx + Math.cos(p.angle) * 10 * dir - Math.sin(p.angle) * 4 * side;
      const ey = by + Math.sin(p.angle) * 10 * dir + Math.cos(p.angle) * 4 * side;
      surface.strokeStyle = "#241f1b";
      surface.lineWidth = 4;
      surface.beginPath(); surface.moveTo(bx, by); surface.lineTo(ex, ey); surface.stroke();
      surface.strokeStyle = "#8d8478";
      surface.lineWidth = 2;
      surface.beginPath(); surface.moveTo(bx, by); surface.lineTo(ex, ey); surface.stroke();
    }
  }
  surface.restore();
}

function paintRailway(surface, random) {
  function stroke(points, color, width) {
    if (points.length < 2) return;
    surface.beginPath();
    points.forEach(([x, y], index) => index ? surface.lineTo(x, y) : surface.moveTo(x, y));
    surface.strokeStyle = color;
    surface.lineWidth = width;
    surface.stroke();
  }
  const gaps = railGaps();
  const spans = railIntactSpans(gaps);
  const inGap = (offset) => gaps.some(([start, end]) => offset >= start && offset <= end);

  // Decoration is generated over the whole line with the seeded RNG in a fixed
  // order, so intact stretches look identical on every rebuild; gaps only hide.
  const stones = [];
  for (let offset = 0; offset < railLength; offset += 4) {
    const { x, y, angle: heading } = railPoint(offset);
    for (const side of [-1, 1]) {
      const spread = side * (11 + random() * 8);
      const color = random() > .5 ? "#a2896d9e" : "#392c25bd";
      const width = 1 + random() * 2;
      stones.push({ x: x - Math.sin(heading) * spread, y: y + Math.cos(heading) * spread, width, color, offset });
    }
  }
  const sleepers = [];
  for (let offset = 4; offset < railLength; offset += 9) {
    const { x, y, angle: heading } = railPoint(offset);
    const nx = -Math.sin(heading) * 10;
    const ny = Math.cos(heading) * 10;
    sleepers.push({
      a: [x - nx, y - ny], b: [x + nx, y + ny],
      color: random() > .5 ? "#302921" : "#43392f", offset,
    });
  }

  surface.save();
  surface.lineJoin = "round";
  for (const [start, end] of spans) {
    const bed = railSpanPoints(start, end, 0, 6);
    stroke(bed, "#5e483858", 40);
    stroke(bed, "#292522a6", 30);
    stroke(bed, "#7763508c", 23);
  }
  for (const stone of stones) {
    if (inGap(stone.offset)) continue;
    surface.fillStyle = stone.color;
    surface.fillRect(stone.x, stone.y, stone.width, 1.4);
  }
  for (const sleeper of sleepers) {
    if (inGap(sleeper.offset)) continue;
    stroke([sleeper.a, sleeper.b], sleeper.color, 3);
    stroke([[sleeper.a[0], sleeper.a[1] - 1.1], [sleeper.b[0], sleeper.b[1] - 1.1]], "#a391765e", 1);
  }
  for (const side of [-1, 1]) {
    for (const [start, end] of spans) {
      const rail = railSpanPoints(start, end, side, 6);
      stroke(rail, "#241f1b", 4.5);
      stroke(rail, "#8d8478", 2.4);
      stroke(rail.map(([x, y]) => [x, y - .7]), "#d4c3a9ac", .8);
    }
  }
  surface.restore();
  for (const [start, end] of gaps) paintRailWreck(surface, start, end);
}

function drawStation() {
  MISSION_ZONES.forEach(drawPlatform);
}

// Scenic-only human iron-ore processing complex at the east end of the tracks.
// It is drawn with local canvas primitives, carries no collision or objective,
// and hints at the upstream human power station that feeds the grid.
function drawOreProcessingSite() {
  const x = 2400;
  const y = 470;
  if (!terrainInView(x, y, 170)) return;
  ctx.save();
  ctx.translate(x, y);
  plate([[-92, -30], [70, -30], [92, -8], [92, 34], [-92, 34]], "#2a2620", "#1a1512", 2);
  plate([[-70, -22], [10, -22], [10, 22], [-70, 22]], "#5b5348", "#37332c", 2);
  for (let seam = -64; seam < 8; seam += 16) rect(seam, -18, 1.5, 36, "#3f3a31");
  rect(-58, -30, 14, 8, "#6d675b");
  rect(-30, -30, 14, 8, "#6d675b");
  for (const sx of [34, 62]) {
    rect(sx - 12, -26, 24, 52, "#6a6357");
    rect(sx - 12, -26, 24, 6, "#847c6d");
    disk(sx, 26, 12, "#4a453d");
  }
  rect(6, -58, 12, 40, "#7a7264");
  rect(4, -62, 16, 6, "#8d8478");
  const drift = (state.time * 8) % 26;
  glow("smoke", 12 + Math.sin(state.time) * 3, -66 - drift, 10 + drift * .4, .18, 1.4);
  path([[-70, 22], [-96, 44], [-118, 62]], "#3a352d", 8);
  path([[-70, 22], [-96, 44], [-118, 62]], "#8d8478", 2);
  ctx.restore();
  label(i18n.t("orePlant"), x - 36, y + 43, "#c9b79a");
  label(i18n.t("orePlantHint"), x - 36, y + 60, "#8f8a7c");
}

function drawRailTraffic() {
  for (const train of state.railTrains) {
    for (const [index, { x, y, angle: heading, flash, width }] of train.parts.entries()) {
      const { art } = trainCars[index];
      if (!art.naturalWidth) continue;
      if (!terrainInView(x, y, width)) continue;
      const height = width * art.naturalHeight / art.naturalWidth;
      glow("shadow", x + 5, y + 6, width * .54, .62, .39);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(heading);
      if (index === 0 && train.hp) glow("glow", width / 2 + 5, 0, 15, .55, .55);
      ctx.drawImage(train.hp ? art : charredHull(art), -width / 2, -height * .67, width, height);
      if (flash > 0) glow("glow", 0, -4, 21, flash * 4);
      if (train.hp <= TRAIN_HULL * .24) {
        const flicker = .66 + Math.sin(state.time * 18 + index * 2) * .19;
        glow("fire", width * .16, -height * .30, 12, flicker, 1.22);
      }
      ctx.restore();
      if (index === 0 && train.hp > 0 && train.hp < TRAIN_HULL) {
        rect(x - 25, y - 28, 50, 5, "#171616");
        rect(x - 24, y - 27, 48 * train.hp / TRAIN_HULL, 3, "#ffad74");
      }
    }
  }
}

function drawRailDamage() {
  const sections = state.railSections;
  if (!sections || !sections.some((section) => section.hp <= 0)) return;
  const repairing = new Map();
  for (const unit of state.units) {
    if (onField(unit) && unit.repair && unit.repair.progress > 0 && !repairing.has(unit.repair.section)) {
      repairing.set(unit.repair.section, unit.repair);
    }
  }
  for (const section of sections) {
    if (section.hp > 0) continue;
    const { x, y } = section;
    if (!terrainInView(x, y, 60) || !isExplored(section)) continue;
    const pulse = .5 + .5 * Math.sin(state.time * 4 + x * .05);
    ring(x, y, 20, "rgba(255,140,90," + (.3 + pulse * .4).toFixed(3) + ")", 2);
    if (section.flash > 0) glow("glow", x, y, 22, section.flash * 3);
    const order = repairing.get(section);
    if (order) {
      const percent = clamp(order.progress / RAIL_REPAIR_TIME, 0, 1);
      label(i18n.t("railRepairing") + " · " + i18n.number(Math.round(percent * 100)) + "%", x, y - 27, "#9fe2ff");
      rect(x - 21, y - 17, 42, 4, "#141817");
      rect(x - 21, y - 17, 42 * percent, 4, "#9fe2ff");
    } else {
      const cue = state.sabotageCue && state.sabotageCue.section === section && state.time < state.sabotageCue.until;
      label(i18n.t(cue ? "railSabotage" : "railDamaged"), x, y - 27, cue ? "#ffd27c" : "#ff9d7c");
    }
  }
}

function drawPlatform({ x, y }, index) {
  const side = index === 0 ? -1 : 1;
  const halfLen = index === 0 ? 58 : 78;
  const halfWid = 20;
  ctx.save();
  ctx.translate(x - (index === 0 ? 24 : 0), y + side * 30);
  ctx.save();
  ctx.translate(6, 8);
  rect(-halfLen, -halfWid, halfLen * 2, halfWid * 2, "#191411a8");
  ctx.restore();
  const deck = ctx.createLinearGradient(0, -halfWid, 0, halfWid);
  deck.addColorStop(0, "#6d675b");
  deck.addColorStop(1, "#49453d");
  rect(-halfLen, -halfWid, halfLen * 2, halfWid * 2, deck);
  for (let seam = -halfLen + 14; seam < halfLen; seam += 24) {
    rect(seam, -halfWid + 3, 1.5, halfWid * 2 - 6, "#37332c");
  }
  const edgeY = -side * halfWid;
  rect(-halfLen, edgeY - 2, halfLen * 2, 4, "#d8c48a");
  for (let lx = -halfLen + 8; lx < halfLen; lx += 20) {
    const pulse = .55 + .45 * Math.sin(state.time * 3 + lx * .12 + index * 1.7);
    disk(lx, edgeY, 2.2, "rgba(255,226,150," + pulse.toFixed(3) + ")");
  }
  ctx.restore();
}

function drawLaunchSite() {
  const { x, y, radius } = LAUNCH_PAD;
  if (!terrainInView(x, y, 150)) return;
  const active = state.mission === 1 && state.evacuation !== null;
  const loading = active && state.evacuation > 0;
  const lifting = active && state.evacuation <= 0;
  glow("shadow", x + 9, y + 13, radius * 1.5, .82, .58);
  ctx.save();
  ctx.translate(x, y);
  plate([[-51, -21], [-42, -31], [42, -31], [51, -21], [51, 26], [40, 36], [-40, 36], [-51, 26]],
    "#29241f", "#1a1512", 2);
  const deck = ctx.createLinearGradient(0, -30, 0, 31);
  deck.addColorStop(0, "#77736a");
  deck.addColorStop(1, "#494640");
  plate([[-49, -22], [-41, -30], [41, -30], [49, -22], [49, 23], [39, 31], [-39, 31], [-49, 23]],
    deck, "#36332e", 2);
  for (const side of [-1, 1]) {
    rect(-44, side * 23 - 1, 88, 2, "#cdb47c90");
    for (let stripe = -42; stripe < 42; stripe += 12) {
      path([[stripe, side * 25], [stripe + 4, side * 29]], "#e1b45e", 2);
    }
    glow("glow", side * 39, 23, 8, .71);
    disk(side * 39, 23, 1.6, "#fff0a8");
  }
  ctx.restore();
  if (state.mission === 1) drawFreighter(x, y, loading, lifting);
  const color = lifting ? "#aaf2c9" : loading ? "#ffba78" : "#c9b79a";
  const stage = loading ? "cargoProgress" : lifting ? "cargoLiftoff" : null;
  const title = i18n.t("launchPad") + (stage ? " · " + i18n.t(stage) : "");
  label(title, x, y + radius + 18, color);
}

function drawFreighter(x, y, loading, lifting) {
  if (!freighterArt.naturalWidth) return;
  const progress = lifting ? clamp(1 - state.base.liftoff / LIFTOFF_TIME, 0, 1) : 0;
  const altitude = 42 * progress + 77 * progress ** 2;
  const height = 102;
  const width = height * freighterArt.naturalWidth / freighterArt.naturalHeight;
  const footY = y + 25 - altitude;
  const alpha = clamp((1 - progress) / .16, 0, 1);
  glow("shadow", x + 8 + altitude * .22, y + 19, 34, .82 * (1 - progress), .62);
  if (lifting) {
    const power = .65 + .35 * Math.sin(state.time * 28);
    for (const socket of [-.20, 0, .20]) {
      const exhaustX = x + width * socket;
      glow("glow", exhaustX, footY + 5, 15, alpha * .57, 1.4);
      glow("fire", exhaustX, footY + 3, 5 + power * 5, alpha * .93, 1.65);
    }
  }
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.drawImage(freighterArt, x - width / 2, footY - height, width, height);
  ctx.restore();
  if (loading) {
    for (let i = 0; i < 3; i++) {
      const t = (state.time * .55 + i / 3) % 1;
      const cx = x + 45 - t * 19;
      const cy = y + 28 - t * 34;
      rect(cx - 3, cy - 3, 6, 6, "#c9a06a");
      rect(cx - 3, cy - 3, 6, 1.5, "#e8cfa0");
    }
  }
}

function drawFriendly(unit) {
  const idle = unitIsIdle(unit);
  const phase = (state.time + unit.x * .024 + unit.y * .017) % 5.8;
  const shift = idle ? Math.sin(Math.PI * clamp(phase / 1.65, 0, 1)) : 0;
  let pose = unit;
  ctx.save();
  if (shift > .001) {
    const infantry = isInfantry(unit);
    ctx.translate(shift * (infantry ? 5 : 2), -shift * 1.5);
    pose = { ...unit, angle: unit.angle + shift * .14, visualAngle: unit.visualAngle + shift * .23 };
    if (infantry) {
      pose.step += phase * 1.2;
      pose.lastMotion = state.time - .08;
    }
  }
  if (isInfantry(unit)) drawInfantry(pose);
  else if (unit.type === "transport") drawTransport(pose);
  else if (unit.type === "harvester") drawHarvester(pose);
  else drawUnit(pose, true);
  ctx.restore();
}

function drawPatrol() {
  const draft = state.patrolDraft;
  const patrol = [...state.selected].find((unit) => unit.patrol)?.patrol;
  if (!draft && !patrol) return;
  const [a, b] = draft ? [draft.start, draft.hover] : patrol.points;
  if (!a) return;
  if (b) {
    ctx.setLineDash([6, 5]);
    path([[a.x, a.y], [b.x, b.y]], "#a9d8ffa8", 2);
    ctx.setLineDash([]);
    disk(b.x, b.y, 5, "#a9d8ff");
    label("B", b.x, b.y - 17, "#a9d8ff");
  }
  disk(a.x, a.y, 5, "#a9d8ff");
  label("A", a.x, a.y - 17, "#a9d8ff");
}

function draw() {
  updateCamera();
  const { width, height, dpr, scale, x, y } = camera;
  if (!scale) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  rect(0, 0, width, height, "#252823");
  ctx.setTransform(dpr * scale, 0, 0, dpr * scale, -x * scale * dpr, -y * scale * dpr);
  // Rebuild the terrain only when rail damage changes; the seeded RNG keeps the
  // rest of the map (and intact track) pixel-identical between rebuilds.
  if (surveyed.railRevision !== state.railRevision) {
    surveyed.railRevision = state.railRevision;
    floorArt = terrain(terrainTexture);
  }
  ctx.drawImage(floorArt, 0, 0, WORLD.w, WORLD.h);
  marsLighting.paintShadows(ctx, camera, walls, state.buildings, state.units, state.guards);
  if (state.base?.yard?.hp) {
    for (const field of state.base.solarFields) drawPowerCable(state.base, field);
  }
  drawDeposits();
  disk(START.x, START.y, 47, "#202d283b");
  ctx.setLineDash([12, 6, 3, 5]);
  ring(START.x, START.y, 47, "#b6c3a9a0", 1.5);
  ctx.setLineDash([]);
  ring(START.x, START.y, 38, "#b0b29555", 1);
  if (!state.base || distance(state.base, START) > 125) {
    label(i18n.t("landingZone"), START.x, START.y + 61, "#b2cebd");
  }
  for (const obstacle of walls) {
    if (obstacle.kind !== "ruin") drawWall(obstacle);
  }
  drawAbandonedCamps();
  drawDestroyedBuildings();
  drawRelay();
  const { selected, units, guards, base } = state;
  if (base) drawFacilities(base);
  drawStation();
  drawOreProcessingSite();
  drawRailDamage();
  drawSubstationInfrastructure(ctx, state.mission === 3 ? state.zones : SUBSTATIONS, terrainInView);
  drawLaunchSite();
  for (const unit of [...units, ...guards]) {
    if (unit.hp || unit.wreckAt === undefined) continue;
    if (isInfantry(unit)) drawInfantryWreck(unit);
    else drawWreck(unit);
  }
  // The passing cars cover wrecks on the track.
  drawRailTraffic();
  drawParticles(true);
  drawDebris(false);
  for (const mech of selected) {
    if (!onField(mech)) continue;
    if (mech.target) {
      ctx.setLineDash([5, 5]);
      path([mech, ...mech.route].map((p) => [p.x, p.y]), "#b2edd590", 1.5);
      ctx.setLineDash([]);
      ring(mech.target.x, mech.target.y, 8, "#b2edd5", 1.5);
    }
    ring(mech.x, mech.y, isInfantry(mech) ? 14 : 28, "#aaf2c9", 1.8);
  }
  for (const guard of guards) {
    if (onField(guard)) drawUnit(guard, false);
  }
  drawWorkshopExit(base);
  units.forEach((unit) => {
    if (!onField(unit)) return;
    drawFriendly(unit);
    if (unit.builder) {
      label(i18n.t("builder"), unit.x, unit.y + 38, "#ffba78");
    }
    if (unit.scout) label(i18n.t("yardScout"), unit.x, unit.y + 26, "#aaf2c9");
    if (unit.type === "engineer") label(i18n.t("engineer"), unit.x, unit.y + 26, "#9fe2ff");
  });
  for (const { a, b, color, age } of state.shots) {
    const fade = 1 - age / .17;
    glow("glow", a.x, a.y, 17, fade);
    glow("fire", a.x, a.y, 7 + age * 19, fade);
    ctx.globalAlpha = fade * .4;
    path([[a.x, a.y], [b.x, b.y]], color, 4.5);
    ctx.globalAlpha = fade;
    path([[a.x, a.y], [b.x, b.y]], "#fff4d6", 1.25);
    disk(b.x, b.y, 3.5 + age * 15, color);
    ctx.globalAlpha = 1;
  }
  drawParticles(false);
  drawDebris(true);
  for (const guard of guards) drawUnitEnergy(guard, false);
  for (const mech of units) drawUnitEnergy(mech, true);
  drawStructureDamage();
  drawWindblownDebris();
  marsLighting.paintSun(ctx, camera, WORLD);
  marsLighting.paintFlare(ctx, camera, WORLD, state.units, VISION_RADIUS);
  ctx.drawImage(mapFog, 0, 0, WORLD.w, WORLD.h);
  marsLighting.paintSun(ctx, camera, WORLD, true);
  drawPatrol();
  if (state.zones) {
    for (const [index, zone] of state.zones.entries()) {
      const held = clamp(zone.held, 0, 1);
      disk(zone.x, zone.y, zone.radius, held >= 1 ? "#aaf2c922" : "#ffae6d22");
      ring(zone.x, zone.y, zone.radius, held >= 1 ? "#aaf2c9" : "#ff8b76", 2, held);
      const station = state.mission === 2;
      const labelX = station && index === 0 ? zone.x - 24 : zone.x;
      const labelY = station ? zone.y + (index === 0 ? -62 : 62) : zone.y - zone.radius - 10;
      label(i18n.t(station ? "zoneObjective" : "substation") + " " + i18n.number(index + 1) +
        (!station && held >= 1 ? " · +" + i18n.number(SUBSTATION_POWER) : ""),
        labelX, labelY, held >= 1 ? "#aaf2c9" : "#ffcf91");
    }
  }
  const previewPoint = state.placement?.hover || state.placement?.target;
  if (previewPoint) {
    const { position, error } = placementAt(previewPoint);
    drawPlacement(state.placement.type, position, !error);
  } else if (state.yardPreview) {
    drawPlacement("yard", state.player, canDeploy());
  }
  if (selectionGesture?.dragging && !state.placement && !state.demolition && !state.aiming && !state.patrolDraft) {
    const { left, top, right, bottom } = selectionBounds(selectionGesture);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    rect(left, top, right - left, bottom - top, "#aaf2c92c");
    ctx.strokeStyle = "#aaf2c9";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(left, top, right - left, bottom - top);
  }
  updateRelayButton();
  drawMinimap();
}

function frame(now) {
  if (document.hidden) {
    previous = 0;
    requestAnimationFrame(frame);
    return;
  }
  const dt = previous ? Math.min((now - previous) / 1000, .05) : 0;
  previous = now;
  tick(dt);
  draw();
  hudFrame += dt;
  if (hudFrame > .09) {
    updateHud();
    hudFrame = 0;
  }
  requestAnimationFrame(frame);
}

function canvasPoint(event) {
  const bounds = canvas.getBoundingClientRect();
  return { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
}

function worldPointFromCanvas(point) {
  const { x, y, width, height, scale } = camera;
  if (point.x < 0 || point.x > width || point.y < 0 || point.y > height) return null;
  return { x: x + point.x / scale, y: y + point.y / scale };
}

function selectionBounds({ start, end }) {
  return {
    left: clamp(Math.min(start.x, end.x), 0, camera.width),
    right: clamp(Math.max(start.x, end.x), 0, camera.width),
    top: clamp(Math.min(start.y, end.y), 0, camera.height),
    bottom: clamp(Math.max(start.y, end.y), 0, camera.height),
  };
}

function cancelSelectionGesture() {
  if (!selectionGesture) return;
  const { pointerId } = selectionGesture;
  selectionGesture = null;
  if (canvas.hasPointerCapture(pointerId)) canvas.releasePointerCapture(pointerId);
}

function updateSelectionGesture(event) {
  const gesture = selectionGesture;
  if (!gesture || gesture.pointerId !== event.pointerId) return;
  gesture.end = canvasPoint(event);
  if (distance(gesture.start, gesture.end) >= gesture.threshold) gesture.dragging = true;
}

function toggleAim() {
  if (state.result || state.placement || state.demolition || ![...state.selected].some(canAttack)) return;
  state.aiming = !state.aiming;
  state.patrolDraft = null;
  keys.clear();
  updateHud();
}

function togglePatrol() {
  if (state.result || state.placement || state.demolition || state.yardPreview || !state.selected.size) return;
  cancelSelectionGesture();
  state.aiming = false;
  state.patrolDraft = state.patrolDraft ? null : {};
  keys.clear();
  updateHud();
}

function attackSelected(point) {
  const rail = railSectionAt(point, 36);
  const target = state.guards.find((guard) => guard.hp && distance(guard, point) < 27 && isExplored(guard)) ||
    trainTargetAt(point) ||
    state.buildings.find((site) => inObstacle(point, site, 12) && isExplored(site.structure))?.structure ||
    (rail && isExplored(rail) && rail.hp > 0 ? rail : null);
  if (!target && !isExplored(point)) return;
  for (const unit of state.selected) {
    if (!canAttack(unit)) continue;
    clearUnitOrders(unit);
    unit.attack = { target: target || { ...point, hp: 1, ground: true }, retryAt: 0 };
  }
  state.aiming = false;
  updateHud();
}

canvas.addEventListener("pointerdown", (event) => {
  if (event.button !== 0 || selectionGesture || state.result || !camera.scale) return;
  gameAudio.activate();
  const point = canvasPoint(event);
  selectionGesture = {
    pointerId: event.pointerId, start: point, end: point, dragging: false,
    threshold: event.pointerType === "touch" ? 12 : 6,
  };
  canvas.setPointerCapture(event.pointerId);
});
canvas.addEventListener("pointermove", (event) => {
  updateSelectionGesture(event);
  if (state.placement && event.pointerType !== "touch") state.placement.hover = worldPointFromCanvas(canvasPoint(event));
  if (state.patrolDraft && event.pointerType !== "touch") state.patrolDraft.hover = worldPointFromCanvas(canvasPoint(event));
});
canvas.addEventListener("pointerleave", () => {
  if (state.placement) state.placement.hover = null;
  if (state.patrolDraft) state.patrolDraft.hover = null;
});
canvas.addEventListener("pointerup", (event) => {
  if (selectionGesture?.pointerId !== event.pointerId) return;
  updateSelectionGesture(event);
  const gesture = selectionGesture;
  cancelSelectionGesture();
  if (state.result || event.button !== 0) return;
  gameAudio.activate();
  const { x, y, scale } = camera;
  if (gesture.dragging && !state.placement && !state.demolition && !state.aiming && !state.patrolDraft) {
    const { left, right, top, bottom } = selectionBounds(gesture);
    selectUnits(state.units.filter((mech) => {
      const screenX = (mech.x - x) * scale;
      const screenY = (mech.y - y) * scale;
      return onField(mech) && screenX >= left && screenX <= right && screenY >= top && screenY <= bottom;
    }), true);
    return;
  }
  if (gesture.dragging) return;
  const world = worldPointFromCanvas(gesture.end);
  if (!world) return;
  handleMapClick(world, event.pointerType, scale);
  panCamera(world, { mapClick: true });
});

function handleMapClick(world, pointerType, scale) {
  const draft = state.patrolDraft;
  if (draft) {
    if (!draft.start) draft.start = world;
    else if (distance(draft.start, world) < 30) draft.error = "patrolApart";
    else {
      issuePatrol(draft.start, world);
      state.patrolDraft = null;
    }
    updateHud();
    return;
  }
  if (state.aiming) {
    attackSelected(world);
    return;
  }
  if (state.demolition) {
    const candidates = state.buildings.filter((building) => FACILITIES[building.type]);
    state.demolition.site = candidates.find((building) => inObstacle(world, building)) ||
      candidates.find((building) => inObstacle(world, building, 10)) || null;
    updateHud();
    return;
  }
  if (state.placement) {
    if (pointerType === "touch") {
      state.placement.hover = null;
      state.placement.target = world;
      updateHud();
    } else {
      state.placement.hover = world;
      buildFacility(world);
    }
    return;
  }
  let hit;
  let radius = Math.max(26, (pointerType === "touch" ? 20 : 12) / scale);
  for (const mech of state.units) {
    const gap = distance(world, mech);
    if (!onField(mech) || gap > radius) continue;
    hit = mech;
    radius = gap;
  }
  const deposit = state.deposits.find((field) => state.surveyedDeposits.has(field) &&
    field.remaining > 0 && distance(field, world) <= RESOURCE_RADIUS + 10);
  if ((!hit || (hit.type === "harvester" && state.selected.has(hit))) && deposit && startHarvest(deposit)) return;
  if (hit) {
    if (!hit.passengers || !boardSelection(hit)) selectUnits([hit], true);
  } else if ([...state.selected].some(canAttack) && trainTargetAt(world)) {
    attackSelected(world);
  } else {
    if (state.base && distance(state.base, world) < 42 && startHarvest(null)) return;
    if (issueRepairAt(world)) return;
    const site = state.buildings.find((building) => building.structure.hp > 0 &&
      (building.type === "yard" || FACILITIES[building.type] || (building.type === "relay" && state.base?.captured)) &&
      inObstacle(world, building, 6));
    if (site) {
      if (site.type === "outpost" && startOutpostHaul()) return;
      selectUnits([], true, site.structure);
      return;
    }
    if (state.selectedBuilding) selectUnits([]);
    moveSelection({
      x: clamp(world.x, 16, WORLD.w - 16),
      y: clamp(world.y, 16, WORLD.h - 16),
    });
  }
}
for (const type of ["pointercancel", "lostpointercapture"]) {
  canvas.addEventListener(type, (event) => {
    if (selectionGesture?.pointerId === event.pointerId) cancelSelectionGesture();
  });
}

ui["relay-button"].addEventListener("click", () => {
  if (state.result) return;
  gameAudio.activate();
  state.aiming = false;
  state.patrolDraft = null;
  state.cameraTarget = null;
  moveSelection(RELAY_APPROACH);
  canvas.focus({ preventScroll: true });
});

ui["pack-yard"].addEventListener("click", () => {
  gameAudio.activate();
  packYard();
  canvas.scrollIntoView({ block: "nearest" });
  canvas.focus({ preventScroll: true });
});

ui["deploy-yard"].addEventListener("click", () => {
  if (state.base?.yard || state.result || !state.player.builder || !onField(state.player)) return;
  if (state.yardPreview) {
    cancelPlacement();
    return;
  }
  state.yardPreview = true;
  state.patrolDraft = null;
  cancelSelectionGesture();
  selectUnits([state.player], true);
  canvas.scrollIntoView({ block: "nearest" });
});
ui["cancel-placement"].addEventListener("click", cancelPlacement);
ui["confirm-placement"].addEventListener("click", () => {
  if (state.yardPreview) deployYard();
  else buildFacility(state.placement?.target);
});
ui["manual-fire"].addEventListener("click", () => {
  gameAudio.activate();
  toggleAim();
  if (state.aiming) canvas.scrollIntoView({ block: "nearest" });
  canvas.focus({ preventScroll: true });
});
ui.patrol.addEventListener("click", () => {
  gameAudio.activate();
  togglePatrol();
  if (state.patrolDraft) canvas.scrollIntoView({ block: "nearest" });
  canvas.focus({ preventScroll: true });
});
ui["repair-solar"].addEventListener("click", repairSolar);
ui["demolish-buildings"].addEventListener("click", () => {
  if (state.result || (!state.base?.built.size && !state.base?.solarFields.size)) return;
  state.placement = null;
  state.aiming = false;
  state.patrolDraft = null;
  state.demolition = state.demolition ? null : { site: null };
  if (state.demolition) {
    panCamera(state.base);
    canvas.scrollIntoView({ block: "nearest" });
  }
  updateHud();
});
ui["confirm-demolition"].addEventListener("click", () => {
  if (state.demolition?.site) demolishFacility(state.demolition.site);
});
ui["clear-selection"].addEventListener("click", () => {
  cancelSelectionGesture();
  selectUnits([]);
  canvas.focus({ preventScroll: true });
});
for (const type of Object.keys(FACILITIES)) {
  ui["build-" + type].addEventListener("click", () => chooseFacility(type));
}
for (const mode of ["flak", "autogun", "rocket"]) {
  ui["tower-" + mode].addEventListener("click", () => upgradeTower(mode));
}
for (const [type, spec] of Object.entries(WORKSHOP_PRODUCTS)) {
  ui["produce-" + type].addEventListener("click", () => {
    if (!canProduce(type)) return;
    gameAudio.activate();
    state.base.iron -= spec.iron;
    state.base.minerals -= spec.minerals;
    state.base.production = { type, remaining: spec.time };
    updateHud();
  });
}
ui.unload.addEventListener("click", unloadSelection);
function panCamera(point, { mapClick = false } = {}) {
  if (state.result) return;
  cancelSelectionGesture();
  if (mapClick || !state.placement) state.cameraTarget = point;
  if (state.placement) {
    state.placement.focus = point;
    if (!mapClick) state.placement.hover = null;
  }
  updateCamera();
}

function panToMinimap(event) {
  const bounds = minimap.getBoundingClientRect();
  if (!bounds.width || !bounds.height) return;
  panCamera({
    x: WORLD.w * clamp((event.clientX - bounds.left) / bounds.width, 0, 1),
    y: WORLD.h * clamp((event.clientY - bounds.top) / bounds.height, 0, 1),
  });
}

minimap.addEventListener("pointerdown", (event) => {
  if (event.button !== 0 || state.result || minimapPointer !== null) return;
  minimapPointer = event.pointerId;
  minimap.setPointerCapture(event.pointerId);
  panToMinimap(event);
});
minimap.addEventListener("pointermove", (event) => {
  if (event.pointerId === minimapPointer) panToMinimap(event);
});
minimap.addEventListener("pointerup", (event) => {
  if (event.pointerId !== minimapPointer) return;
  panToMinimap(event);
  minimapPointer = null;
});
for (const type of ["pointercancel", "lostpointercapture"]) {
  minimap.addEventListener(type, (event) => {
    if (event.pointerId === minimapPointer) minimapPointer = null;
  });
}
minimap.addEventListener("keydown", (event) => {
  if (state.result || !event.key.startsWith("Arrow")) return;
  const direction = movement[event.key.toLowerCase()];
  if (!direction) return;
  event.preventDefault();
  event.stopPropagation();
  panCamera({
    x: clamp(camera.x + camera.width * (.5 + direction[0] * .33) / camera.scale, 0, WORLD.w),
    y: clamp(camera.y + camera.height * (.5 + direction[1] * .33) / camera.scale, 0, WORLD.h),
  });
});

window.addEventListener("keydown", (event) => {
  const key = event.key.toLowerCase();
  if (!state.banterEnabled && !state.result && !event.altKey && !event.ctrlKey && !event.metaKey &&
      event.target !== ui.language && !event.target?.closest?.("input, textarea, select, [contenteditable]")) {
    if (event.repeat && banterCheatProgress > 0 && key === BANTER_CHEAT[banterCheatProgress - 1]) {
      event.preventDefault();
      return;
    }
    if (!event.repeat && key === BANTER_CHEAT[banterCheatProgress]) {
      banterCheatProgress++;
      if (banterCheatProgress === BANTER_CHEAT.length) {
        state.banterEnabled = true;
        banterCheatProgress = 0;
        gameAudio.activate();
        state.nextBanter = state.time;
      }
      event.preventDefault();
      return;
    }
    if (!event.repeat && key !== "shift") banterCheatProgress = 0;
  }
  if (key === "f" && !event.repeat && !event.ctrlKey && !event.altKey && !event.metaKey && event.target !== ui.language) {
    toggleAim();
    return;
  }
  if (key === "p" && !event.repeat && !event.ctrlKey && !event.altKey && !event.metaKey && event.target !== ui.language) {
    togglePatrol();
    return;
  }
  if (key === "escape" && !state.result) {
    if (state.patrolDraft) {
      togglePatrol();
    } else if (state.aiming) {
      state.aiming = false;
      updateHud();
    } else if (state.placement || state.yardPreview) {
      cancelPlacement();
    } else if (state.demolition) {
      state.demolition = null;
      cancelSelectionGesture();
      updateCamera();
      updateHud();
    } else {
      cancelSelectionGesture();
      selectUnits([]);
    }
    return;
  }
  if (state.placement || state.demolition || state.patrolDraft || !state.selected.size) return;
  if (state.result || event.target === ui.language || !Object.hasOwn(movement, key) ||
      event.altKey || event.ctrlKey || event.metaKey) return;
  gameAudio.activate();
  event.preventDefault();
  keys.add(key);
});
window.addEventListener("keyup", (event) => keys.delete(event.key.toLowerCase()));
window.addEventListener("blur", () => {
  keys.clear();
  cancelSelectionGesture();
});
document.addEventListener("visibilitychange", () => {
  keys.clear();
  cancelSelectionGesture();
  previous = 0;
});
ui.restart.addEventListener("click", () => {
  gameAudio.activate();
  reset();
  canvas.focus({ preventScroll: true });
});
ui.retry.addEventListener("click", () => {
  gameAudio.activate();
  (state.mission === 3 ? startMission3 : startMission2)();
  canvas.focus({ preventScroll: true });
});

i18n.onChange(() => {
  setMissionHeader();
  updateHud();
  if (state.result) updateResultCopy();
});
const saved = loadCheckpoint();
if (saved) {
  if (saved.mission === 3) startMission3();
  else startMission2();
} else reset();
resize();
new ResizeObserver(resize).observe(canvas);
requestAnimationFrame(frame);
