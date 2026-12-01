"use strict";

const substationImage = new Image();
substationImage.src = "assets/umspannwerk.webp";

function substationSpriteBounds({ x, y }) {
  const w = 145;
  const h = w * 316 / 620;
  return { x: x - w / 2, y: y + 29 - h, w, h };
}

function drawSubstationInfrastructure(ctx, sites, visible) {
  ctx.save();
  ctx.lineCap = "round";

  for (const [index, site] of sites.entries()) {
    const next = sites[(index + 1) % sites.length];
    if (!visible(site.x, site.y, 160) && !visible(next.x, next.y, 160)) continue;
    const dx = next.x - site.x;
    const dy = next.y - site.y;
    const length = Math.hypot(dx, dy);
    for (const offset of [-4, 4]) {
      const shiftX = -dy / length * offset;
      const shiftY = dx / length * offset;
      ctx.beginPath();
      ctx.moveTo(site.x + shiftX, site.y + 17 + shiftY);
      ctx.quadraticCurveTo(
        (site.x + next.x) / 2 + shiftX + 8, (site.y + next.y) / 2 + shiftY + 27,
        next.x + shiftX, next.y + 17 + shiftY,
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
      const shade = ctx.createRadialGradient(x + 13, y + 22, 4, x + 13, y + 22, 80);
      shade.addColorStop(0, "#1a130ec0");
      shade.addColorStop(1, "#1a130e00");
      ctx.fillStyle = shade;
      ctx.fillRect(x - 70, y - 16, 168, 71);
      const bounds = substationSpriteBounds(site);
      ctx.drawImage(substationImage, bounds.x, bounds.y, bounds.w, bounds.h);
    }
  }
  ctx.restore();
}
