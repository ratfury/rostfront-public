"use strict";

const marsRelief3d = (() => {
  const EXAGGERATION = 3.1;
  const COLUMNS = 123;
  const ROWS = 97;
  const TILT_Y = .64;
  const TILT_Z = .768;
  const STRIDE = 7;

  const vertexSource = `
    attribute vec3 aPosition;
    attribute vec3 aNormal;
    attribute float aExposure;
    uniform vec3 uCenter;
    uniform vec3 uScale;
    varying vec3 vNormal;
    varying float vHeight;
    varying float vExposure;
    varying float vDepth;
    void main() {
      vec3 p = aPosition - uCenter;
      vec2 view = vec2(p.y * ${TILT_Y} + p.z * ${TILT_Z}, p.y * ${TILT_Z} - p.z * ${TILT_Y});
      gl_Position = vec4(p.x / uScale.x, view.x / uScale.y, view.y / uScale.z, 1.0);
      vNormal = aNormal;
      vHeight = aPosition.z;
      vExposure = aExposure;
      vDepth = view.y / uScale.z;
    }
  `;
  const fragmentSource = `
    precision mediump float;
    varying vec3 vNormal;
    varying float vHeight;
    varying float vExposure;
    varying float vDepth;
    void main() {
      vec3 sun = normalize(vec3(-0.57, 0.63, 0.43));
      float diffuse = max(dot(normalize(vNormal), sun), 0.0);
      float heightColor = clamp((vHeight + 20.0) / 52.0, 0.0, 1.0);
      vec3 soil = mix(vec3(0.43, 0.20, 0.12), vec3(0.76, 0.47, 0.30), heightColor);
      float light = 0.42 + diffuse * (0.32 + vExposure * 0.55);
      vec3 air = vec3(0.53, 0.33, 0.27);
      float haze = clamp(vDepth - 0.09, 0.0, 0.43) * 0.36;
      gl_FragColor = vec4(mix(soil * light, air, haze), 1.0);
    }
  `;

  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

  function create(canvas) {
    const gl = canvas.getContext("webgl", { alpha: false, antialias: true, depth: true });
    if (!gl) return null;

    function compile(type, source) {
      const result = gl.createShader(type);
      gl.shaderSource(result, source);
      gl.compileShader(result);
      if (!gl.getShaderParameter(result, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(result));
      return result;
    }

    const program = gl.createProgram();
    const vertex = compile(gl.VERTEX_SHADER, vertexSource);
    const fragment = compile(gl.FRAGMENT_SHADER, fragmentSource);
    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.linkProgram(program);
    gl.deleteShader(vertex);
    gl.deleteShader(fragment);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);

    const points = new Float32Array(COLUMNS * ROWS * STRIDE);
    const heights = new Float32Array(COLUMNS * ROWS);
    const indices = new Uint16Array((COLUMNS - 1) * (ROWS - 1) * 6);
    let cursor = 0;
    for (let row = 0; row < ROWS - 1; row++) {
      for (let column = 0; column < COLUMNS - 1; column++) {
        const a = row * COLUMNS + column;
        indices.set([a, a + 1, a + COLUMNS, a + 1, a + COLUMNS + 1, a + COLUMNS], cursor);
        cursor += 6;
      }
    }

    const pointBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, pointBuffer);
    for (const [name, size, offset] of [["aPosition", 3, 0], ["aNormal", 3, 3], ["aExposure", 1, 6]]) {
      const location = gl.getAttribLocation(program, name);
      gl.enableVertexAttribArray(location);
      gl.vertexAttribPointer(location, size, gl.FLOAT, false, STRIDE * 4, offset * 4);
    }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
    const centerUniform = gl.getUniformLocation(program, "uCenter");
    const scaleUniform = gl.getUniformLocation(program, "uScale");
    gl.enable(gl.DEPTH_TEST);
    let mesh;

    function regenerate(state, width, height, zoom, heightAt, detailed) {
      const lon = state.lon;
      const lat = state.lat;
      const axes = marsRouting.basis(state);
      const radiusX = zoom * width / height * 1.28 + 26;
      const radiusY = zoom * 1.9 + 45;
      const dx = radiusX * 2 / (COLUMNS - 1);
      const dy = radiusY * 2 / (ROWS - 1);
      mesh = { lon, lat, axes, radiusY, zoom, aspect: width / height, detailed };
      for (let row = 0; row < ROWS; row++) {
        for (let col = 0; col < COLUMNS; col++) {
          const index = row * COLUMNS + col;
          const x = col * dx - radiusX;
          const y = row * dy - radiusY;
          const sample = marsRouting.surfacePoint(axes, x, y);
          heights[index] = heightAt(sample.lon, sample.lat) / 1000 * EXAGGERATION;
          points[index * STRIDE] = x;
          points[index * STRIDE + 1] = y;
          points[index * STRIDE + 2] = heights[index];
        }
      }
      const at = (col, row) => heights[clamp(row, 0, ROWS - 1) * COLUMNS + clamp(col, 0, COLUMNS - 1)];
      for (let row = 0; row < ROWS; row++) {
        for (let col = 0; col < COLUMNS; col++) {
          const index = row * COLUMNS + col;
          const xSlope = (at(col + 1, row) - at(col - 1, row)) / (2 * dx);
          const ySlope = (at(col, row + 1) - at(col, row - 1)) / (2 * dy);
          points[index * STRIDE + 3] = -xSlope;
          points[index * STRIDE + 4] = -ySlope;
          points[index * STRIDE + 5] = 1;
          let exposure = 1;
          for (let step = 1; step <= 8 && col >= step && row + step < ROWS; step++) {
            // Trace toward the northwest light and test whether a ridge blocks it.
            const rise = at(col - step, row + step) - heights[index];
            if (rise > Math.hypot(dx, dy) * step * .40 + .8) {
              exposure = .25;
              break;
            }
          }
          points[index * STRIDE + 6] = exposure;
        }
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, pointBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, points, gl.DYNAMIC_DRAW);
    }

    function draw(state, width, height, terrain, clearance, heightAt, detailed, multiplier = 1) {
      const zoom = Math.min(420, (state.flying ? 100 + clearance / 760 : 86) * multiplier);
      const zoomStep = Math.ceil(zoom / 18) * 18;
      const aspect = width / height;
      if (!mesh || marsRouting.distance(mesh, state) > 21 ||
          mesh.zoom !== zoomStep || mesh.aspect !== aspect || mesh.detailed !== detailed) {
        regenerate(state, width, height, zoomStep, heightAt, detailed);
      }
      const { east, north } = marsRouting.tangentOffset(mesh.axes, state);
      const z = terrain / 1000 * EXAGGERATION;
      gl.viewport(0, 0, width, height);
      gl.clearColor(.27, .16, .14, 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniform3f(centerUniform, east, north, z);
      gl.uniform3f(scaleUniform, zoom * aspect, zoom, mesh.radiusY + 120);
      gl.drawElements(gl.TRIANGLES, indices.length, gl.UNSIGNED_SHORT, 0);

      return (lon, lat, altitude = heightAt(lon, lat)) => {
        const offset = marsRouting.tangentOffset(mesh.axes, { lon, lat });
        const x = offset.east - east;
        const y = offset.north - north;
        const up = altitude / 1000 * EXAGGERATION - z;
        return { x: width / 2 + x * height / (2 * zoom), y: height / 2 - (y * TILT_Y + up * TILT_Z) * height / (2 * zoom) };
      };
    }

    return { draw };
  }

  return { create };
})();
