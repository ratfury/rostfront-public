"use strict";

const marsLighting = (() => {
  const shadowAngle = .56;
  const groundShadow = texture([
    [0, "#1c1211b8"], [.45, "#2215128c"], [.75, "#291a163f"], [1, "#291a1600"],
  ]);
  const sunHaze = texture([
    [0, "#ffe4b6a6"], [.16, "#ffcb826a"], [.52, "#ee985931"], [1, "#ee985900"],
  ]);
  const sunCore = texture([
    [0, "#fff5d8d0"], [.08, "#ffe5b683"], [.27, "#ffb06e36"], [1, "#ff984000"],
  ]);
  const rimShade = texture([
    [0, "#17111b00"], [.50, "#17111b00"], [.80, "#17111b34"], [1, "#13101a91"],
  ]);
  const flareColors = [
    { offset: .36, radius: .034, glow: "#ffd69925", edge: "#ffb67e51" },
    { offset: .70, radius: .056, glow: "#b3d2c019", edge: "#add6be39" },
    { offset: .92, radius: .019, glow: "#ffd48f37", edge: "#ffb37d55" },
    { offset: 1.17, radius: .079, glow: "#df9a6b10", edge: "#daab8c30" },
  ];
  const flareGhosts = flareColors.map(({ offset, radius, glow, edge }) => ({
    offset, radius,
    image: texture([[0, glow], [.67, glow], [.82, edge], [.94, "#ffffff00"], [1, "#ffffff00"]]),
  }));
  const flareStreak = texture([[0, "#fff0c47a"], [.26, "#ffd69746"], [1, "#ffb46b00"]]);

  function texture(stops) {
    const surface = document.createElement("canvas");
    const size = 160;
    surface.width = surface.height = size;
    const brush = surface.getContext("2d");
    const center = size / 2;
    const gradient = brush.createRadialGradient(center, center, 0, center, center, center);
    for (const [stop, color] of stops) gradient.addColorStop(stop, color);
    brush.fillStyle = gradient;
    brush.fillRect(0, 0, size, size);
    return surface;
  }

  function stamp(ctx, image, x, y, radiusX, radiusY = radiusX) {
    ctx.drawImage(image, x - radiusX, y - radiusY, radiusX * 2, radiusY * 2);
  }

  function paintShadows(ctx, camera, walls, buildings, units, guards) {
    const viewRight = camera.x + camera.width / camera.scale;
    const viewBottom = camera.y + camera.height / camera.scale;

    function cast(x, y, length, width, opacity) {
      if (x + length < camera.x || x - width > viewRight ||
          y + length < camera.y || y - width > viewBottom) return;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(shadowAngle);
      ctx.globalAlpha = opacity;
      stamp(ctx, groundShadow, length * .31, 0, length * .69, width);
      ctx.restore();
    }

    for (const wall of walls) {
      if (wall.kind === "ruin") continue;
      const { x, y, w, h } = wall;
      cast(x + w * .5, y + h * .62, 18 + Math.max(w, h) * .54, (w + h) * .19, .74);
    }
    for (const { x, y, w, h } of buildings) {
      cast(x + w * .5, y + h * .53, 24 + Math.max(w, h) * .78, (w + h) * .25, .92);
    }
    for (const group of [units, guards]) {
      for (const unit of group) {
        if (!unit.hp || unit.carrier) continue;
        const size = unit.type === "infantry" ? 9 : unit.type === "transport" || unit.type === "harvester" ? 29 : 22;
        cast(unit.x, unit.y + size * .2, size * 2.45, size * .72, .85);
      }
    }
  }

  function paintSun(ctx, camera, world, withFlare = false) {
    const { width, height, dpr, x, y } = camera;
    const span = Math.min(width, height);
    const sunX = width * (.12 - .12 * x / world.w);
    const sunY = height * (.08 - .09 * y / world.h);
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (withFlare) {
      ctx.globalCompositeOperation = "screen";
      ctx.globalAlpha = .3;
      stamp(ctx, sunCore, sunX, sunY, span * .26);
      stamp(ctx, flareStreak, sunX, sunY, span * .22, Math.max(2, span * .011));
    } else {
      stamp(ctx, rimShade, width / 2, height / 2, width * .72, height * .75);
      ctx.globalCompositeOperation = "screen";
      ctx.globalAlpha = .7;
      stamp(ctx, sunHaze, sunX, sunY, width * .84, height * 1.07);
    }
    ctx.restore();
  }

  const flareLayer = document.createElement("canvas");
  const flareCtx = flareLayer.getContext("2d");
  const maskCanvas = document.createElement("canvas");
  const maskCtx = maskCanvas.getContext("2d");

  function paintFlare(ctx, camera, world, units, visionRadius) {
    const { width, height, dpr, scale, x, y } = camera;
    const layerWidth = Math.ceil(width);
    const layerHeight = Math.ceil(height);
    if (flareLayer.width !== layerWidth || flareLayer.height !== layerHeight) {
      flareLayer.width = maskCanvas.width = layerWidth;
      flareLayer.height = maskCanvas.height = layerHeight;
    }

    maskCtx.clearRect(0, 0, layerWidth, layerHeight);
    const radius = visionRadius * scale;
    const innerRadius = Math.max(0, visionRadius - 30) * scale;
    let visible = false;
    for (const unit of units) {
      if (unit.hp <= 0 || unit.carrier) continue;
      const cx = (unit.x - x) * scale;
      const cy = (unit.y - y) * scale;
      if (cx + radius <= 0 || cy + radius <= 0 || cx - radius >= width || cy - radius >= height) continue;
      visible = true;
      const gradient = maskCtx.createRadialGradient(cx, cy, innerRadius, cx, cy, radius);
      gradient.addColorStop(0, "#fff");
      gradient.addColorStop(1, "#fff0");
      maskCtx.fillStyle = gradient;
      maskCtx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
    }
    if (!visible) return;

    const span = Math.min(width, height);
    const sunX = width * (.12 - .12 * x / world.w);
    const sunY = height * (.08 - .09 * y / world.h);
    const rayX = width * .54 - sunX;
    const rayY = height * .48 - sunY;
    flareCtx.clearRect(0, 0, layerWidth, layerHeight);
    flareCtx.globalCompositeOperation = "screen";
    for (const { image, offset, radius } of flareGhosts) {
      stamp(flareCtx, image, sunX + rayX * offset, sunY + rayY * offset, span * radius);
    }
    flareCtx.globalCompositeOperation = "destination-in";
    flareCtx.drawImage(maskCanvas, 0, 0);

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalCompositeOperation = "screen";
    ctx.drawImage(flareLayer, 0, 0);
    ctx.restore();
  }

  return { paintShadows, paintSun, paintFlare };
})();
