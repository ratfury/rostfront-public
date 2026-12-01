"use strict";

const marsGlobe = (() => {
  const size = 320;
  const samples = [];
  const surface = document.createElement("canvas");
  surface.width = surface.height = size;
  const paint = surface.getContext("2d");
  const frame = paint.createImageData(size, size);
  let atlas;
  let source;
  let cached;
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

  for (let row = 0; row < size; row++) {
    for (let column = 0; column < size; column++) {
      const x = (column + .5) / size * 2 - 1;
      const y = 1 - (row + .5) / size * 2;
      if (x * x + y * y > 1) continue;
      const z = Math.sqrt(1 - x * x - y * y);
      const light = .5 + .52 * Math.max(0, -.46 * x + .52 * y + .72 * z);
      samples.push({ index: (row * size + column) * 4, x, y, z, light });
    }
  }

  function paintSphere(relief, center) {
    if (source !== relief) {
      source = relief;
      atlas = relief.getContext("2d").getImageData(0, 0, relief.width, relief.height);
      cached = null;
    }
    const lon = Math.round(center.lon * 2) / 2;
    const lat = Math.round(center.lat * 2) / 2;
    if (cached?.lon === lon && cached.lat === lat) return cached.axes;
    const axes = marsRouting.basis({ lon, lat });
    const { east, north, forward } = axes;
    for (const { index, x, y, z, light } of samples) {
      const px = x * east[0] + y * north[0] + z * forward[0];
      const py = x * east[1] + y * north[1] + z * forward[1];
      const pz = x * east[2] + y * north[2] + z * forward[2];
      const azimuth = (Math.atan2(py, px) / (Math.PI * 2) + 1) % 1;
      const elevation = .5 - Math.asin(Math.max(-1, Math.min(1, pz))) / Math.PI;
      const col = Math.min(atlas.width - 1, Math.floor(azimuth * atlas.width));
      const row = Math.min(atlas.height - 1, Math.floor(elevation * atlas.height));
      const offset = (row * atlas.width + col) * 4;
      frame.data[index] = atlas.data[offset] * light + (1 - z) * 6;
      frame.data[index + 1] = atlas.data[offset + 1] * light;
      frame.data[index + 2] = atlas.data[offset + 2] * light;
      frame.data[index + 3] = 255;
    }
    paint.putImageData(frame, 0, 0);
    cached = { lon, lat, axes };
    return axes;
  }

  function draw(ctx, relief, center, width, height) {
    const axes = paintSphere(relief, center);
    const radius = Math.min(width, height) * .44;
    const x = width / 2;
    const y = height / 2;
    const sky = ctx.createRadialGradient(x, y, radius * .6, x, y, Math.max(width, height) * .64);
    sky.addColorStop(0, "#2c1c1e");
    sky.addColorStop(1, "#0b1115");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(surface, x - radius, y - radius, radius * 2, radius * 2);
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.strokeStyle = "#d1916938";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    return (lon, lat) => {
      const { forward } = marsRouting.basis({ lon, lat });
      if (dot(forward, axes.forward) < 0) return { x: NaN, y: NaN };
      return { x: x + radius * dot(forward, axes.east), y: y - radius * dot(forward, axes.north) };
    };
  }

  return { draw };
})();
