// Everything the eye sees: a dusk sky with a sunken sun and stars beneath the world, chunk meshes
// lit by baked face light and fog, a wireframe on the block you aim at, spark particles and the
// five bloom lights. Owns its GL resources; knows nothing about rules.

import { CAMERA, SKY } from './config.js';
import { multiply, perspective, viewFromYawPitch } from './mat4.js';
import { buildChunkMesh } from './mesher.js';

const SKY_VS = `#version 300 es
in vec2 aClip;
out vec2 vClip;
void main() { vClip = aClip; gl_Position = vec4(aClip, 0.0, 1.0); }`;

const SKY_FS = `#version 300 es
precision highp float;
in vec2 vClip;
uniform vec3 uForward;
uniform vec3 uRight;
uniform vec3 uUp;
uniform float uTan;
uniform float uAspect;
uniform vec3 uZenith;
uniform vec3 uHigh;
uniform vec3 uHorizon;
uniform vec3 uBelow;
uniform vec3 uSunColor;
uniform vec3 uSunDir;
uniform vec3 uMoonColor;
uniform vec3 uMoonDir;
uniform vec3 uMistColor;
out vec4 outColor;

float hash13(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}

void main() {
  vec3 dir = normalize(uForward + uRight * (vClip.x * uTan * uAspect) + uUp * (vClip.y * uTan));
  float h = dir.y;
  vec3 col;
  if (h >= 0.0) {
    col = mix(uHorizon, uHigh, smoothstep(0.0, 0.32, h));
    col = mix(col, uZenith, smoothstep(0.26, 0.92, h));
  } else {
    col = mix(uHorizon, uBelow, smoothstep(0.0, 0.16, -h));
  }
  float facing = max(dot(dir, uSunDir), 0.0);
  col += uSunColor * pow(facing, 26.0) * 0.22;
  col += uSunColor * pow(facing, 1800.0) * 1.1 * smoothstep(-0.12, 0.05, h);
  // Stars: thick in the deep under the island, faint survivors in the dusk above it.
  vec3 cell = floor(dir * 230.0);
  float star = step(0.9955, hash13(cell));
  float starMask = mix(0.2, 1.0, smoothstep(0.12, -0.16, h));
  col += vec3(0.74, 0.8, 1.0) * star * starMask * (0.4 + 0.6 * hash13(cell + 7.0));
  // The moon: a small hard disc with a cool halo, high over the far isle.
  float moonDot = max(dot(dir, uMoonDir), 0.0);
  col += uMoonColor * smoothstep(0.9991, 0.99955, moonDot) * 0.95;
  col += uMoonColor * (pow(moonDot, 700.0) * 0.55 + pow(moonDot, 34.0) * 0.06);
  // A band of mist at the horizon softens the two islands into the same dusk.
  float band = exp(-pow((h - 0.012) / 0.055, 2.0));
  col = mix(col, uMistColor, band * 0.4);
  outColor = vec4(col, 1.0);
}`;

const CHUNK_VS = `#version 300 es
in vec3 aPos;
in vec3 aColor;
uniform mat4 uViewProj;
uniform vec3 uEye;
out vec3 vColor;
out float vFog;
void main() {
  vColor = aColor;
  vFog = smoothstep(30.0, 118.0, length(aPos - uEye));
  gl_Position = uViewProj * vec4(aPos, 1.0);
}`;

const CHUNK_FS = `#version 300 es
precision highp float;
in vec3 vColor;
in float vFog;
uniform vec3 uFogColor;
out vec4 outColor;
void main() {
  outColor = vec4(mix(vColor, uFogColor, vFog), 1.0);
}`;

const LINE_VS = `#version 300 es
in vec3 aPos;
uniform mat4 uViewProj;
void main() { gl_Position = uViewProj * vec4(aPos, 1.0); }`;

const LINE_FS = `#version 300 es
precision highp float;
uniform vec4 uColor;
out vec4 outColor;
void main() { outColor = uColor; }`;

const POINT_VS = `#version 300 es
in vec3 aPos;
in vec3 aColor;
in float aSize;
uniform mat4 uViewProj;
uniform vec3 uEye;
uniform float uScale;
out vec3 vColor;
void main() {
  vColor = aColor;
  vec4 clip = uViewProj * vec4(aPos, 1.0);
  gl_Position = clip;
  gl_PointSize = clamp(aSize * uScale / max(length(aPos - uEye), 0.8), 1.0, 140.0);
}`;

const POINT_FS = `#version 300 es
precision highp float;
in vec3 vColor;
out vec4 outColor;
void main() {
  vec2 d = gl_PointCoord - vec2(0.5);
  float r = length(d) * 2.0;
  float soft = smoothstep(1.0, 0.05, r);
  outColor = vec4(vColor * soft * soft, soft);
}`;

function createProgram(gl, vsSource, fsSource, label) {
  const compile = (type, source) => {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      throw new Error(`${label} ${type === gl.VERTEX_SHADER ? 'vertex' : 'fragment'} shader: ${gl.getShaderInfoLog(shader)}`);
    }
    return shader;
  };
  const program = gl.createProgram();
  gl.attachShader(program, compile(gl.VERTEX_SHADER, vsSource));
  gl.attachShader(program, compile(gl.FRAGMENT_SHADER, fsSource));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(`${label} link: ${gl.getProgramInfoLog(program)}`);
  const uniforms = {};
  const attribs = {};
  const countU = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < countU; i += 1) {
    const name = gl.getActiveUniform(program, i).name;
    uniforms[name] = gl.getUniformLocation(program, name);
  }
  const countA = gl.getProgramParameter(program, gl.ACTIVE_ATTRIBUTES);
  for (let i = 0; i < countA; i += 1) {
    const name = gl.getActiveAttrib(program, i).name;
    attribs[name] = gl.getAttribLocation(program, name);
  }
  return { program, uniforms, attribs };
}

/** One cube's outline, reused every frame: highlighting the aimed block allocates nothing. */
const HIGHLIGHT = new Float32Array(72);

const CUBE_EDGES = [
  [0, 0, 0, 1, 0, 0], [1, 0, 0, 1, 0, 1], [1, 0, 1, 0, 0, 1], [0, 0, 1, 0, 0, 0],
  [0, 1, 0, 1, 1, 0], [1, 1, 0, 1, 1, 1], [1, 1, 1, 0, 1, 1], [0, 1, 1, 0, 1, 0],
  [0, 0, 0, 0, 1, 0], [1, 0, 0, 1, 1, 0], [1, 0, 1, 1, 1, 1], [0, 0, 1, 0, 1, 1],
];

export function createRenderer(canvas) {
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
  if (!gl) throw new Error('This browser has no WebGL2, and the garden needs it.');

  const sky = createProgram(gl, SKY_VS, SKY_FS, 'sky');
  const chunk = createProgram(gl, CHUNK_VS, CHUNK_FS, 'chunk');
  const line = createProgram(gl, LINE_VS, LINE_FS, 'line');
  const point = createProgram(gl, POINT_VS, POINT_FS, 'point');

  const skyQuad = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, skyQuad);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const skyVao = gl.createVertexArray();
  gl.bindVertexArray(skyVao);
  gl.enableVertexAttribArray(sky.attribs.aClip);
  gl.vertexAttribPointer(sky.attribs.aClip, 2, gl.FLOAT, false, 0, 0);

  const lineVao = gl.createVertexArray();
  const lineBuffer = gl.createBuffer();
  gl.bindVertexArray(lineVao);
  gl.bindBuffer(gl.ARRAY_BUFFER, lineBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(72), gl.DYNAMIC_DRAW);
  gl.enableVertexAttribArray(line.attribs.aPos);
  gl.vertexAttribPointer(line.attribs.aPos, 3, gl.FLOAT, false, 0, 0);

  const pointVao = gl.createVertexArray();
  const pointBuffer = gl.createBuffer();
  gl.bindVertexArray(pointVao);
  gl.bindBuffer(gl.ARRAY_BUFFER, pointBuffer);
  const pointStride = 7 * 4;
  gl.enableVertexAttribArray(point.attribs.aPos);
  gl.vertexAttribPointer(point.attribs.aPos, 3, gl.FLOAT, false, pointStride, 0);
  gl.enableVertexAttribArray(point.attribs.aColor);
  gl.vertexAttribPointer(point.attribs.aColor, 3, gl.FLOAT, false, pointStride, 12);
  gl.enableVertexAttribArray(point.attribs.aSize);
  gl.vertexAttribPointer(point.attribs.aSize, 1, gl.FLOAT, false, pointStride, 24);
  gl.bindVertexArray(null);

  const meshes = new Map();
  const proj = new Float32Array(16);
  const view = new Float32Array(16);
  const viewProj = new Float32Array(16);
  const eye = [0, 0, 0];
  let width = 1;
  let height = 1;
  let dpr = 1;
  let points = new Float32Array(0);
  let pointCount = 0;

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    width = Math.max(1, Math.floor(canvas.clientWidth * dpr));
    height = Math.max(1, Math.floor(canvas.clientHeight * dpr));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
  }

  /** Rebuild every chunk the world says has changed. Each rebuild is one buffer upload. */
  function sync(world) {
    if (world.dirty.size === 0) return;
    for (const key of world.dirty) {
      const [cx, cy, cz] = key.split(',').map(Number);
      const mesh = buildChunkMesh(world, cx, cy, cz);
      let entry = meshes.get(key);
      if (!mesh) {
        if (entry) {
          gl.deleteBuffer(entry.buffer);
          gl.deleteVertexArray(entry.vao);
          meshes.delete(key);
        }
        continue;
      }
      if (!entry) {
        const buffer = gl.createBuffer();
        const vao = gl.createVertexArray();
        gl.bindVertexArray(vao);
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.enableVertexAttribArray(chunk.attribs.aPos);
        gl.vertexAttribPointer(chunk.attribs.aPos, 3, gl.FLOAT, false, 24, 0);
        gl.enableVertexAttribArray(chunk.attribs.aColor);
        gl.vertexAttribPointer(chunk.attribs.aColor, 3, gl.FLOAT, false, 24, 12);
        gl.bindVertexArray(null);
        entry = { buffer, vao, count: 0 };
        meshes.set(key, entry);
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, entry.buffer);
      gl.bufferData(gl.ARRAY_BUFFER, mesh, gl.STATIC_DRAW);
      entry.count = mesh.length / 6;
    }
    world.dirty.clear();
  }

  function setCamera(camera) {
    eye[0] = camera.eye[0];
    eye[1] = camera.eye[1];
    eye[2] = camera.eye[2];
    const aspect = width / height;
    perspective(proj, (CAMERA.fov * Math.PI) / 180, aspect, CAMERA.near, CAMERA.far);
    viewFromYawPitch(view, eye, camera.yaw, camera.pitch);
    multiply(viewProj, proj, view);
    return aspect;
  }

  function drawSky(camera, aspect) {
    const cy = Math.cos(camera.yaw);
    const sy = Math.sin(camera.yaw);
    const cp = Math.cos(camera.pitch);
    const sp = Math.sin(camera.pitch);
    gl.disable(gl.DEPTH_TEST);
    gl.depthMask(false);
    gl.useProgram(sky.program);
    gl.uniform3f(sky.uniforms.uForward, -sy * cp, sp, -cy * cp);
    gl.uniform3f(sky.uniforms.uRight, cy, 0, -sy);
    gl.uniform3f(sky.uniforms.uUp, sy * sp, cp, cy * sp);
    gl.uniform1f(sky.uniforms.uTan, Math.tan((CAMERA.fov * Math.PI) / 360));
    gl.uniform1f(sky.uniforms.uAspect, aspect);
    gl.uniform3fv(sky.uniforms.uZenith, SKY.zenith);
    gl.uniform3fv(sky.uniforms.uHigh, SKY.high);
    gl.uniform3fv(sky.uniforms.uHorizon, SKY.horizon);
    gl.uniform3fv(sky.uniforms.uBelow, SKY.below);
    gl.uniform3fv(sky.uniforms.uSunColor, SKY.sun);
    const len = Math.hypot(...SKY.sunDir);
    gl.uniform3f(sky.uniforms.uSunDir, SKY.sunDir[0] / len, SKY.sunDir[1] / len, SKY.sunDir[2] / len);
    gl.uniform3fv(sky.uniforms.uMoonColor, SKY.moon);
    gl.uniform3fv(sky.uniforms.uMistColor, SKY.mist);
    const moonLen = Math.hypot(...SKY.moonDir);
    gl.uniform3f(
      sky.uniforms.uMoonDir,
      SKY.moonDir[0] / moonLen,
      SKY.moonDir[1] / moonLen,
      SKY.moonDir[2] / moonLen,
    );
    gl.bindVertexArray(skyVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.depthMask(true);
    gl.enable(gl.DEPTH_TEST);
  }

  function drawChunks() {
    gl.useProgram(chunk.program);
    gl.uniformMatrix4fv(chunk.uniforms.uViewProj, false, viewProj);
    gl.uniform3fv(chunk.uniforms.uEye, eye);
    gl.uniform3fv(chunk.uniforms.uFogColor, SKY.fog);
    for (const entry of meshes.values()) {
      if (entry.count === 0) continue;
      gl.bindVertexArray(entry.vao);
      gl.drawArrays(gl.TRIANGLES, 0, entry.count);
    }
    gl.bindVertexArray(null);
  }

  function drawHighlight(target) {
    if (!target) return;
    for (let i = 0; i < CUBE_EDGES.length; i += 1) {
      const e = CUBE_EDGES[i];
      HIGHLIGHT[i * 6 + 0] = target.x + e[0] - 0.002;
      HIGHLIGHT[i * 6 + 1] = target.y + e[1] - 0.002;
      HIGHLIGHT[i * 6 + 2] = target.z + e[2] - 0.002;
      HIGHLIGHT[i * 6 + 3] = target.x + e[3] + 0.002;
      HIGHLIGHT[i * 6 + 4] = target.y + e[4] + 0.002;
      HIGHLIGHT[i * 6 + 5] = target.z + e[5] + 0.002;
    }
    gl.useProgram(line.program);
    gl.uniformMatrix4fv(line.uniforms.uViewProj, false, viewProj);
    gl.uniform4f(line.uniforms.uColor, 0.97, 0.94, 0.82, 0.55);
    gl.bindVertexArray(lineVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, lineBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, HIGHLIGHT, gl.DYNAMIC_DRAW);
    gl.drawArrays(gl.LINES, 0, HIGHLIGHT.length / 3);
    gl.bindVertexArray(null);
  }

  /** Upload and draw the merged particle + bloom sprite list, additively blended. */
  function drawPoints(world, particles, time, falling) {
    const out = [];
    const allAwake = world.blooms.length > 0 && world.blooms.every((b) => b.awake);
    // Fireflies and spores drift over both islands on their own seeded loops. They are the only
    // light in the air, and they keep moving even while the run is over.
    for (const fly of world.fireflies ?? []) {
      const sway = Math.sin(time * fly.speed + fly.phase);
      const bob = Math.cos(time * fly.speed * 0.73 + fly.phase * 1.7);
      const twinkle = 0.5 + 0.5 * Math.sin(time * 1.6 + fly.phase * 2.1);
      out.push(
        fly.x + sway * 2.1,
        fly.y + bob * 1.15,
        fly.z + Math.cos(time * fly.speed * 0.91 + fly.phase) * 2.1,
        fly.color[0] * twinkle,
        fly.color[1] * twinkle,
        fly.color[2] * twinkle,
        fly.size * (0.7 + twinkle * 0.5),
      );
    }
    // Crystal and loam in free fall: a bright crumb where the block was.
    for (const block of falling ?? []) {
      const warm = block.kind === 4;
      out.push(block.x, block.y, block.z, warm ? 0.55 : 0.4, warm ? 0.95 : 0.5, warm ? 0.88 : 0.28, 1.5);
    }
    // Lumen buds keep a soft halo while they are still in the world.
    for (const lantern of world.lanterns ?? []) {
      if (world.get(Math.floor(lantern.x), Math.floor(lantern.y), Math.floor(lantern.z)) !== 5) continue;
      out.push(lantern.x, lantern.y, lantern.z, 0.5, 0.38, 0.16, 3.4);
    }
    for (const b of world.blooms) {
      const pulse = 0.86 + Math.sin(time * 2.1 + b.phase) * 0.14;
      if (b.awake) {
        const bloomGain = allAwake ? 1.5 : 1;
        out.push(b.x, b.y, b.z, 1.0, 0.95, 0.8, 1.5 * pulse * bloomGain);
        out.push(b.x, b.y, b.z, 0.8, 0.62, 0.3, 5.2 * pulse * bloomGain);
        out.push(b.x, b.y, b.z, 0.42, 0.3, 0.14, 12.5 * pulse * bloomGain);
        if (allAwake) out.push(b.x, b.y, b.z, 0.22, 0.16, 0.08, 24 * pulse);
      } else {
        out.push(b.x, b.y, b.z, 0.75, 0.96, 1.0, 1.2 * pulse);
        out.push(b.x, b.y, b.z, 0.3, 0.68, 0.76, 4.2 * pulse);
        out.push(b.x, b.y, b.z, 0.12, 0.3, 0.34, 9.5 * pulse);
      }
    }
    for (const p of particles) {
      const fade = Math.max(0, p.life / p.maxLife);
      out.push(p.x, p.y, p.z, p.color[0] * fade, p.color[1] * fade, p.color[2] * fade, p.size * (0.5 + fade * 0.5));
    }
    if (out.length === 0) return;
    if (points.length < out.length) points = new Float32Array(out.length * 2);
    points.set(out);
    pointCount = out.length / 7;
    gl.useProgram(point.program);
    gl.uniformMatrix4fv(point.uniforms.uViewProj, false, viewProj);
    gl.uniform3fv(point.uniforms.uEye, eye);
    gl.uniform1f(point.uniforms.uScale, height / (2 * Math.tan((CAMERA.fov * Math.PI) / 360)));
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.depthMask(false);
    gl.bindVertexArray(pointVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, pointBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, points.subarray(0, out.length), gl.DYNAMIC_DRAW);
    gl.drawArrays(gl.POINTS, 0, pointCount);
    gl.bindVertexArray(null);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  }

  function draw(scene) {
    resize();
    const aspect = setCamera(scene.camera);
    gl.viewport(0, 0, width, height);
    gl.clearColor(SKY.fog[0], SKY.fog[1], SKY.fog[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    drawSky(scene.camera, aspect);
    drawChunks();
    drawHighlight(scene.target);
    drawPoints(scene.world, scene.particles, scene.time, scene.falling);
  }

  return { gl, draw, sync, resize };
}
