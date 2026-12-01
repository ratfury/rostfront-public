"use strict";

const substationImage = new Image();
substationImage.src = "assets/umspannwerk.webp";

function substationSpriteBounds({ x, y }) {
  const w = 145;
  const h = w * 316 / 620;
  return { x: x - w / 2, y: y + 29 - h, w, h };
}

function drawSubstationFoundation(ctx, { x, y }) {
  ctx.save();
  ctx.translate(x, y);
  ctx.save();
  ctx.translate(4, 25);
  ctx.scale(1, .32);
  const shadow = ctx.createRadialGradient(0, 0, 28, 0, 0, 108);
  shadow.addColorStop(0, "#211810ac");
  shadow.addColorStop(.68, "#261a1380");
  shadow.addColorStop(1, "#261a1300");
  ctx.fillStyle = shadow;
  ctx.fillRect(-108, -108, 216, 216);
  ctx.restore();

  // The concrete lip meets the soil below the six feet in the sprite.
  ctx.beginPath();
  ctx.moveTo(-80, 31);
  ctx.lineTo(-69, 39);
  ctx.lineTo(69, 39);
  ctx.lineTo(80, 31);
  ctx.lineTo(76, 39);
  ctx.lineTo(67, 45);
  ctx.lineTo(-67, 45);
  ctx.lineTo(-76, 39);
  ctx.closePath();
  ctx.fillStyle = "#53463a";
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(-80, 31);
  ctx.lineTo(-75, 12);
  ctx.lineTo(-64, 6);
  ctx.lineTo(64, 6);
  ctx.lineTo(75, 12);
  ctx.lineTo(80, 31);
  ctx.lineTo(69, 39);
  ctx.lineTo(-69, 39);
  ctx.closePath();
  const concrete = ctx.createLinearGradient(0, 8, 0, 39);
  concrete.addColorStop(0, "#65584b");
  concrete.addColorStop(1, "#96816a");
  ctx.fillStyle = concrete;
  ctx.fill();
  ctx.strokeStyle = "#6b5947";
  ctx.lineWidth = 1.1;
  ctx.stroke();

  ctx.fillStyle = "#c0a18488";
  ctx.fillRect(-65, 38, 130, 1.5);
  for (const foot of [-63, -38, -14, 14, 40, 63]) {
    ctx.fillStyle = "#3e3128b3";
    ctx.beginPath();
    ctx.ellipse(foot, 27, 8, 3.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#504237";
    ctx.fillRect(foot - 5, 25, 10, 4);
    ctx.fillStyle = "#8b7964";
    ctx.fillRect(foot - 4, 28, 8, 1);
  }
  ctx.restore();
}

function drawSubstationInfrastructure(ctx, sites, visible) {
  ctx.save();
  ctx.lineCap = "round";

  for (const site of sites) {
    if (visible(site.x, site.y, 160)) drawSubstationFoundation(ctx, site);
  }

  for (const [index, site] of sites.entries()) {
    const next = sites[(index + 1) % sites.length];
    if (!visible(site.x, site.y, 160) && !visible(next.x, next.y, 160)) continue;
    const side = Math.sign(next.x - site.x);
    const from = { x: site.x + side * 56, y: site.y + 32 };
    const to = { x: next.x - side * 56, y: next.y + 32 };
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
      ctx.strokeStyle = "#a78970";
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
