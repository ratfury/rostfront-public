"use strict";

const substationImage = new Image();
substationImage.src = "assets/umspannwerk-gebaeude.webp";

function substationSpriteBounds({ x, y }) {
  const w = 145;
  const h = w * 311 / 640;
  return { x: x - w / 2, y: y + 29 - h, w, h };
}

function drawSubstationShadow(ctx, { x, y }) {
  ctx.save();
  ctx.translate(x + 5, y + 23);
  ctx.scale(1, .32);
  const shade = ctx.createRadialGradient(0, 0, 12, 0, 0, 94);
  shade.addColorStop(0, "#211810ac");
  shade.addColorStop(.64, "#261a1380");
  shade.addColorStop(1, "#261a1300");
  ctx.fillStyle = shade;
  ctx.fillRect(-94, -94, 188, 188);
  ctx.restore();
}

function drawSubstationInfrastructure(ctx, sites, visible) {
  ctx.save();
  ctx.lineCap = "round";

  for (const site of sites) {
    if (visible(site.x, site.y, 160)) drawSubstationShadow(ctx, site);
  }

  for (const [index, site] of sites.entries()) {
    const next = sites[(index + 1) % sites.length];
    if (!visible(site.x, site.y, 160) && !visible(next.x, next.y, 160)) continue;
    const side = Math.sign(next.x - site.x);
    const connected = site.held >= 1 && next.held >= 1;
    const from = { x: site.x + side * 59, y: site.y + 20 };
    const to = { x: next.x - side * 59, y: next.y + 20 };
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const length = Math.hypot(dx, dy);
    if (!length) continue;
    for (const offset of [-4, 4]) {
      const shiftX = -dy / length * offset;
      const shiftY = dx / length * offset;
      ctx.beginPath();
      ctx.moveTo(from.x + shiftX, from.y + shiftY);
      ctx.quadraticCurveTo(
        (from.x + to.x) / 2 + shiftX + 8, (from.y + to.y) / 2 + shiftY + 10,
        to.x + shiftX, to.y + shiftY,
      );
      ctx.lineWidth = 5;
      ctx.strokeStyle = "#201c1a";
      ctx.stroke();
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = connected ? "#83c6b0" : "#a78970";
      ctx.stroke();
    }
  }

  if (substationImage.naturalWidth) {
    for (const site of sites) {
      const { x, y } = site;
      if (!visible(x, y, 150)) continue;
      const bounds = substationSpriteBounds(site);
      ctx.drawImage(substationImage, bounds.x, bounds.y, bounds.w, bounds.h);
    }
  }
  ctx.restore();
}
