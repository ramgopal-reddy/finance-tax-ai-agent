import React, { useEffect, useRef } from "react";
import { HoloTheme } from "@/types";

interface WebGLQuantumCloudProps {
  theme: HoloTheme;
  isThinking: boolean;
  takeover?: boolean;
  particleCount?: number;
  className?: string;
}

const THEME_TO_SHAPE: Record<HoloTheme, number> = {
  jarvis: 0,   // Solaris Core — JARVIS Circuit Matrix
  ultron: 1,   // Crimson Knot — Torus Singularity Braid (+20% size)
  emerald: 2,  // Neural Cortex — Synaptic Axon Web
  platinum: 3, // Thermal Corona — Heatwave Plasma Field
  matrix: 4,   // Synaptic Mind — Dual-Hemisphere Lattice
};

const VERTEX_SHADER = `
  attribute vec3 aFromPos;
  attribute vec3 aFromMeta;
  attribute float aFromLayer;

  attribute vec3 aToPos;
  attribute vec3 aToMeta;
  attribute float aToLayer;

  attribute float aSize;
  attribute float aColorMix;

  uniform float uTime;
  uniform float uThinking;
  uniform float uScale;
  uniform float uPixelRatio;
  uniform vec2 uMouse;
  uniform float uAspect;
  uniform float uMorph;
  uniform float uFromShape;
  uniform float uToShape;

  varying float vAlpha;
  varying float vColorMix;
  varying float vEnergy;
  varying float vLayer;

  vec3 rotateY(vec3 p, float a) {
    float c = cos(a);
    float s = sin(a);
    return vec3(p.x * c + p.z * s, p.y, -p.x * s + p.z * c);
  }

  vec3 rotateX(vec3 p, float a) {
    float c = cos(a);
    float s = sin(a);
    return vec3(p.x, p.y * c - p.z * s, p.y * s + p.z * c);
  }

  vec3 rotateZ(vec3 p, float a) {
    float c = cos(a);
    float s = sin(a);
    return vec3(p.x * c - p.y * s, p.x * s + p.y * c, p.z);
  }

  // Compute animated position & pulse energy for each of the 5 distinct 3D architectures
  void computeShapeKinematics(
    float shapeId,
    vec3 basePos,
    vec3 meta,
    float layer,
    float t,
    out vec3 outPos,
    out float outPulse,
    out float outBaseAlpha
  ) {
    outPos = basePos;
    outPulse = 0.0;
    outBaseAlpha = 0.80;

    if (shapeId < 0.5) {
      // SHAPE 0: Solaris Core (Brighter JARVIS Circuit Matrix + Heatwave Shimmer)
      if (layer < 0.5) {
        float r = length(basePos);
        float breath = 1.0 + sin(t * 2.4 - r * 14.0 + meta.y) * mix(0.04, 0.11, uThinking);
        outPos = rotateX(rotateY(basePos * breath, t * 0.36), t * 0.20);
        outPulse = 0.55 + 0.35 * sin(t * 2.8 + meta.y);
        outBaseAlpha = 0.96;
      } else if (layer < 1.5) {
        float shellIdx = meta.x;
        float dir = mod(shellIdx, 2.0) < 0.5 ? 1.0 : -1.0;
        float rate = (0.12 + shellIdx * 0.05) * dir;
        float radialPulse = 1.0 + sin(t * 1.5 - shellIdx * 1.3) * mix(0.012, 0.038, uThinking);
        outPos = rotateY(basePos * radialPulse, t * rate);
        outPos = rotateX(outPos, t * 0.07 * -dir + shellIdx * 0.22);
        // Thermal heatwave shimmer along geodesic shell
        float shimmer = sin(basePos.y * 11.0 + t * 2.2 + basePos.x * 4.0) * mix(0.008, 0.022, uThinking);
        outPos += normalize(outPos + vec3(0.0001)) * shimmer;
        outPulse = 0.28 + 0.32 * uThinking + 0.16 * sin(t * 2.0 + meta.y);
        outBaseAlpha = 0.88;
      } else if (layer < 2.5) {
        // Segmented JARVIS circuit-platter arcs & orbital rings
        float ringIdx = meta.x;
        float dir = mod(ringIdx, 2.0) < 0.5 ? 1.0 : -1.0;
        float spin = t * (0.22 + ringIdx * 0.08) * dir;
        vec3 spun = rotateY(basePos, spin);
        float tiltX = 0.36 + ringIdx * 0.44 + sin(t * 0.20 + ringIdx) * 0.05;
        float tiltZ = meta.z + cos(t * 0.16 + ringIdx) * 0.04;
        outPos = rotateZ(rotateX(spun, tiltX), tiltZ);
        float arcPulse = pow(0.5 + 0.5 * sin(meta.y * 12.566 - t * 2.0 + ringIdx), 3.0);
        outPulse = 0.35 + arcPulse * mix(0.35, 0.75, uThinking);
        outBaseAlpha = 0.92;
      } else {
        float beamProgress = meta.y;
        float travelingPulse = pow(0.5 + 0.5 * sin(beamProgress * 14.0 - t * 3.0 + meta.x * 0.5), 4.0);
        outPos = rotateX(rotateY(basePos, t * 0.11), t * 0.05);
        outPulse = 0.20 + travelingPulse * mix(0.60, 1.15, uThinking);
        outBaseAlpha = 0.78;
      }
    } else if (shapeId < 1.5) {
      // SHAPE 1: Crimson Knot (Torus Singularity Braid — +20% scaled in geometry)
      if (layer < 0.5) {
        float breath = 1.0 + sin(t * 2.0 + meta.y) * mix(0.05, 0.14, uThinking);
        outPos = rotateY(basePos * breath, -t * 0.35);
        outPulse = 0.52 + 0.35 * sin(t * 2.4 + meta.y);
        outBaseAlpha = 0.94;
      } else {
        float wave = pow(0.5 + 0.5 * sin(meta.y * 18.8495 - t * 2.6 + meta.x), 4.0);
        float swell = 1.0 + sin(meta.y * 12.566 - t * 1.5) * mix(0.015, 0.05, uThinking);
        vec3 p = basePos * swell;
        p = rotateY(p, t * 0.22);
        p = rotateX(p, 0.45 + sin(t * 0.35) * 0.18);
        p = rotateZ(p, cos(t * 0.28) * 0.14);
        outPos = p;
        outPulse = 0.12 + wave * mix(0.50, 0.98, uThinking);
        outBaseAlpha = (layer < 1.5) ? 0.86 : 0.62;
      }
    } else if (shapeId < 2.5) {
      // SHAPE 2: Neural Cortex (Age of Ultron Neuron Somas & Firing Axons)
      if (layer < 0.5) {
        // Neuron Soma Hubs (throbbing synaptic nuclei)
        float somaPulse = 1.0 + sin(t * 2.2 + meta.x * 1.3) * mix(0.02, 0.065, uThinking);
        vec3 p = rotateY(basePos * somaPulse, t * 0.18);
        p = rotateX(p, 0.22 + sin(t * 0.20) * 0.08);
        outPos = p;
        outPulse = 0.50 + 0.40 * pow(0.5 + 0.5 * sin(t * 2.5 + meta.x), 3.0);
        outBaseAlpha = 0.95;
      } else if (layer < 1.5) {
        // Curved Bezier Axon Filaments with firing action-potential packets
        float axonProgress = meta.y;
        float actionPotential = pow(0.5 + 0.5 * sin(axonProgress * 10.0 - t * 2.8 + meta.x * 1.7), 6.0);
        vec3 p = rotateY(basePos, t * 0.18);
        p = rotateX(p, 0.22 + sin(t * 0.20) * 0.08);
        outPos = p;
        outPulse = 0.14 + actionPotential * mix(0.75, 1.25, uThinking);
        outBaseAlpha = 0.82;
      } else {
        // Dendrite / Cortical Aura
        vec3 p = rotateY(basePos, t * 0.14);
        p = rotateX(p, 0.22 + sin(t * 0.20) * 0.08);
        float drift = sin(basePos.y * 6.0 + t * 1.6 + meta.y) * 0.02;
        outPos = p + normalize(p + vec3(0.0001)) * drift;
        outPulse = 0.18 + 0.28 * uThinking;
        outBaseAlpha = 0.62;
      }
    } else if (shapeId < 3.5) {
      // SHAPE 3: Thermal Corona (Age of Ultron Heatwave Plasma Interference Field)
      float heatRippleY = sin(basePos.y * 8.5 - t * 2.4 + basePos.x * 4.5 + meta.x) * mix(0.032, 0.075, uThinking);
      float heatRippleX = cos(basePos.z * 7.5 - t * 2.0 + basePos.y * 5.0) * mix(0.025, 0.06, uThinking);
      vec3 p = basePos;
      p += normalize(basePos + vec3(0.0001)) * heatRippleY;
      p.x += heatRippleX * 0.55;
      p = rotateY(p, t * 0.16);
      p = rotateX(p, 0.24 + sin(t * 0.22) * 0.09);
      outPos = p;

      if (layer < 0.5) {
        outPulse = 0.52 + 0.35 * sin(t * 2.6 + meta.y);
        outBaseAlpha = 0.94;
      } else if (layer < 1.5) {
        float thermalBand = pow(0.5 + 0.5 * sin(basePos.y * 9.0 - t * 2.6 + meta.x * 1.4), 4.0);
        outPulse = 0.20 + thermalBand * mix(0.60, 1.10, uThinking);
        outBaseAlpha = 0.82;
      } else {
        float plumeWave = pow(0.5 + 0.5 * sin(meta.y * 12.0 - t * 2.8 + meta.x), 4.0);
        outPulse = 0.22 + plumeWave * mix(0.55, 1.05, uThinking);
        outBaseAlpha = 0.78;
      }
    } else {
      // SHAPE 4: Synaptic Mind (Dual-Hemisphere Brain Lattice + Thermal Wavefronts)
      float lobeX = abs(basePos.x);
      float waveSweep = pow(0.5 + 0.5 * sin(lobeX * 10.0 - t * 2.4 + basePos.y * 3.0), 5.0);
      float heatShimmer = sin(basePos.y * 10.0 - t * 2.0 + basePos.z * 6.0) * mix(0.008, 0.024, uThinking);
      vec3 p = basePos + normalize(basePos + vec3(0.0001)) * heatShimmer;
      p = rotateY(p, t * 0.19);
      p = rotateX(p, 0.28 + sin(t * 0.20) * 0.08);
      outPos = p;

      if (layer < 0.5) {
        // Corpus Callosum Bridge & Brainstem Core
        outPulse = 0.50 + 0.40 * sin(t * 2.6 + meta.y);
        outBaseAlpha = 0.95;
      } else if (layer < 1.5) {
        // Left & Right Cortical Gyri Lobes
        outPulse = 0.18 + waveSweep * mix(0.65, 1.15, uThinking);
        outBaseAlpha = 0.84;
      } else {
        // Cross-hemisphere Synaptic Firing Streams
        float streamPulse = pow(0.5 + 0.5 * sin(meta.y * 14.0 - t * 3.0 + meta.x), 5.0);
        outPulse = 0.20 + streamPulse * mix(0.65, 1.15, uThinking);
        outBaseAlpha = 0.78;
      }
    }
  }

  void main() {
    // Calm, deliberate speed (~30% of prior velocity)
    float speedMult = 0.30 + uThinking * 0.35;
    float t = uTime * speedMult;

    vec3 posA;
    float pulseA;
    float alphaA;
    computeShapeKinematics(uFromShape, aFromPos, aFromMeta, aFromLayer, t, posA, pulseA, alphaA);

    vec3 posB;
    float pulseB;
    float alphaB;
    computeShapeKinematics(uToShape, aToPos, aToMeta, aToLayer, t, posB, pulseB, alphaB);

    float m = smoothstep(0.0, 1.0, clamp(uMorph, 0.0, 1.0));
    float morphArc = sin(m * 3.14159265) * 0.14;
    vec3 pos = mix(posA, posB, m);
    pos += normalize(pos + vec3(0.0001)) * morphArc;

    float pulseBoost = mix(pulseA, pulseB, m);
    float baseAlpha = mix(alphaA, alphaB, m);
    float layer = mix(aFromLayer, aToLayer, m);

    // Apply global scale and gentle mouse parallax orientation
    pos *= uScale;
    float swayX = uMouse.x * 0.26 + sin(t * 0.45) * 0.07;
    float swayY = uMouse.y * 0.20 + cos(t * 0.38) * 0.05;
    pos = rotateY(pos, swayX);
    pos = rotateX(pos, swayY);

    // Subtle localized cursor magnetic ripple in 3D space (only when pointer has moved)
    if (length(uMouse) > 0.01) {
      vec2 mousePlane = vec2(uMouse.x * uAspect * 1.45, uMouse.y * 1.45);
      float mDist = length(pos.xy - mousePlane);
      if (mDist < 0.42) {
        float push = (1.0 - mDist / 0.42) * 0.055;
        pos.xy += normalize(pos.xy - mousePlane + vec2(0.0001)) * push;
        pos.z += push * 0.25;
      }
    }

    // View space translation
    vec4 mvPos = vec4(pos.x / uAspect, pos.y, pos.z - 3.25, 1.0);

    // Perspective projection
    float fov = 2.15;
    gl_Position = vec4(mvPos.x * fov, mvPos.y * fov, -mvPos.z * 0.1, -mvPos.z);

    // Depth-attenuated crisp particle size
    float depthScale = 2.75 / max(0.7, -mvPos.z);
    float energyBoost = 1.05 + uThinking * 0.25 + pulseBoost * 0.42;
    gl_PointSize = clamp(aSize * depthScale * uPixelRatio * energyBoost, 1.2, 12.0);

    // Depth alpha falloff + luminous geometric clarity
    float zAlpha = smoothstep(-5.0, -1.7, mvPos.z);
    vAlpha = clamp((baseAlpha * (0.48 + zAlpha * 0.52) + pulseBoost * 0.40) * mix(1.0, 1.2, uThinking), 0.16, 1.0);
    vColorMix = clamp(aColorMix + pulseBoost * 0.35, 0.0, 1.0);
    vEnergy = clamp(uThinking * 0.65 + pulseBoost * 0.55, 0.0, 1.0);
    vLayer = layer;
  }
`;

const FRAGMENT_SHADER = `
  precision mediump float;

  uniform vec3 uColorCore;
  uniform vec3 uColorPrimary;
  uniform vec3 uColorSecondary;

  varying float vAlpha;
  varying float vColorMix;
  varying float vEnergy;
  varying float vLayer;

  void main() {
    vec2 uv = gl_PointCoord - vec2(0.5);
    float d = length(uv);
    if (d > 0.5) discard;

    // Razor-sharp holographic pinpoint + luminous halo
    float core = exp(-d * d * 32.0);
    float halo = exp(-d * d * 8.5) * 0.45;
    float intensity = core + halo;

    vec3 col = mix(uColorPrimary, uColorSecondary, vColorMix);
    if (vLayer < 0.5) {
      col = mix(uColorSecondary, uColorCore, 0.55 + core * 0.45);
    } else if (vLayer > 1.5 && vLayer < 2.5) {
      col = mix(uColorSecondary, uColorCore, core * 0.55);
    } else {
      col = mix(col, uColorCore, core * (0.45 + vEnergy * 0.45));
    }

    gl_FragColor = vec4(col, intensity * vAlpha);
  }
`;

const THEME_PALETTES: Record<
  HoloTheme,
  { core: [number, number, number]; primary: [number, number, number]; secondary: [number, number, number] }
> = {
  jarvis: {
    core: [1.0, 0.95, 0.76],
    primary: [0.22, 0.80, 1.0],
    secondary: [1.0, 0.72, 0.16],
  },
  ultron: {
    core: [1.0, 0.80, 0.76],
    primary: [0.96, 0.18, 0.28],
    secondary: [0.98, 0.45, 0.09],
  },
  emerald: {
    core: [0.85, 1.0, 0.92],
    primary: [0.06, 0.82, 0.56],
    secondary: [0.95, 0.76, 0.14],
  },
  platinum: {
    core: [0.95, 0.98, 1.0],
    primary: [0.35, 0.74, 1.0],
    secondary: [0.64, 0.76, 0.92],
  },
  matrix: {
    core: [0.85, 1.0, 0.88],
    primary: [0.16, 0.86, 0.42],
    secondary: [0.24, 0.95, 0.68],
  },
};

interface ShapeBuffers {
  pos: Float32Array;
  meta: Float32Array;
  layer: Float32Array;
}

// SHAPE 0: Brighter JARVIS Solaris Core (Circuit Platters + Geodesic Shells + Synaptic Rays)
function buildSolarisCoreShape(particleCount: number): ShapeBuffers {
  const pos = new Float32Array(particleCount * 3);
  const meta = new Float32Array(particleCount * 3);
  const layer = new Float32Array(particleCount);

  const coreCount = Math.floor(particleCount * 0.12);
  const shellCount = Math.floor(particleCount * 0.36);
  const ringCount = Math.floor(particleCount * 0.30);
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));

  const shellRadii = [0.46, 0.74, 1.02];
  const ringRadii = [0.64, 0.88, 1.08, 1.24, 1.38];
  const ringTilts = [0.15, -0.55, 0.95, -1.25, 1.55];

  const beamCount = 36;
  const beamDirs: [number, number, number][] = [];
  for (let b = 0; b < beamCount; b++) {
    const y = 1 - (b / (beamCount - 1)) * 2;
    const rAtY = Math.sqrt(Math.max(0, 1 - y * y));
    const theta = goldenAngle * b;
    beamDirs.push([Math.cos(theta) * rAtY, y, Math.sin(theta) * rAtY]);
  }

  for (let i = 0; i < particleCount; i++) {
    const i3 = i * 3;
    if (i < coreCount) {
      const theta = Math.random() * 2.0 * Math.PI;
      const phi = Math.acos(2.0 * Math.random() - 1.0);
      const r = Math.pow(Math.random(), 1.35) * 0.27;
      const sinPhi = Math.sin(phi);
      pos[i3] = r * sinPhi * Math.cos(theta);
      pos[i3 + 1] = r * sinPhi * Math.sin(theta);
      pos[i3 + 2] = r * Math.cos(phi);
      layer[i] = 0;
      meta[i3] = 0;
      meta[i3 + 1] = Math.random() * Math.PI * 2;
      meta[i3 + 2] = 0;
    } else if (i < coreCount + shellCount) {
      const localIdx = i - coreCount;
      const shellIdx = localIdx % 3;
      const shellR = shellRadii[shellIdx];
      const perShell = Math.ceil(shellCount / 3);
      const idxInShell = Math.floor(localIdx / 3);
      let x = 0;
      let y = 0;
      let z = 0;
      if (idxInShell % 4 < 2) {
        if (idxInShell % 2 === 0) {
          const latBand = (idxInShell % 13) - 6;
          const latAngle = (latBand / 7) * (Math.PI * 0.46);
          const ringR = Math.cos(latAngle) * shellR;
          const lon = (idxInShell / perShell) * Math.PI * 42 + Math.random() * 0.03;
          x = Math.cos(lon) * ringR;
          y = Math.sin(latAngle) * shellR;
          z = Math.sin(lon) * ringR;
        } else {
          const lonIdx = idxInShell % 14;
          const lonAngle = (lonIdx / 14) * Math.PI * 2;
          const lat = ((idxInShell / perShell) * Math.PI * 28) % (Math.PI * 2);
          x = Math.cos(lat) * Math.cos(lonAngle) * shellR;
          y = Math.sin(lat) * shellR;
          z = Math.cos(lat) * Math.sin(lonAngle) * shellR;
        }
      } else {
        const t = (idxInShell + 0.5) / perShell;
        const fy = 1 - 2 * t;
        const rAtY = Math.sqrt(Math.max(0, 1 - fy * fy));
        const theta = goldenAngle * idxInShell;
        const jitter = 1.0 + (Math.random() - 0.5) * 0.01;
        x = Math.cos(theta) * rAtY * shellR * jitter;
        y = fy * shellR * jitter;
        z = Math.sin(theta) * rAtY * shellR * jitter;
      }
      pos[i3] = x;
      pos[i3 + 1] = y;
      pos[i3 + 2] = z;
      layer[i] = 1;
      meta[i3] = shellIdx;
      meta[i3 + 1] = (idxInShell / perShell) * Math.PI * 2;
      meta[i3 + 2] = 0;
    } else if (i < coreCount + shellCount + ringCount) {
      // Segmented JARVIS circuit platters & gyroscopic data rings
      const localIdx = i - (coreCount + shellCount);
      const ringIdx = localIdx % 5;
      const baseRingR = ringRadii[ringIdx];
      const mode = localIdx % 4;

      let angle: number;
      let r: number;
      let yOffset = 0;
      if (mode === 0) {
        // Segmented circuit arc blocks (8 arc platters around circumference)
        const segIdx = localIdx % 8;
        const segStart = (segIdx / 8) * Math.PI * 2;
        angle = segStart + Math.random() * 0.42;
        const platterBand = ((localIdx % 3) - 1) * 0.022;
        r = baseRingR + platterBand + (Math.random() - 0.5) * 0.006;
      } else if (mode === 1) {
        // Precision tick bars (36 ticks)
        const tickSlot = localIdx % 36;
        angle = (tickSlot / 36) * Math.PI * 2 + (Math.random() - 0.5) * 0.015;
        r = baseRingR + (Math.random() - 0.5) * 0.065;
        yOffset = (Math.random() - 0.5) * 0.014;
      } else {
        // Razor-sharp double concentric hairline tracks
        angle = Math.random() * Math.PI * 2;
        const subTrack = mode === 2 ? -0.018 : 0.018;
        r = baseRingR + subTrack + (Math.random() - 0.5) * 0.005;
      }

      pos[i3] = Math.cos(angle) * r;
      pos[i3 + 1] = yOffset;
      pos[i3 + 2] = Math.sin(angle) * r;
      layer[i] = 2;
      meta[i3] = ringIdx;
      meta[i3 + 1] = angle / (Math.PI * 2);
      meta[i3 + 2] = ringTilts[ringIdx];
    } else {
      const localIdx = i - (coreCount + shellCount + ringCount);
      const beamIdx = localIdx % beamCount;
      const dir = beamDirs[beamIdx];
      const progress = Math.random();
      const r = 0.22 + progress * 0.92;
      const spread = 0.007 + progress * 0.008;
      pos[i3] = dir[0] * r + (Math.random() - 0.5) * spread;
      pos[i3 + 1] = dir[1] * r + (Math.random() - 0.5) * spread;
      pos[i3 + 2] = dir[2] * r + (Math.random() - 0.5) * spread;
      layer[i] = 3;
      meta[i3] = beamIdx;
      meta[i3 + 1] = progress;
      meta[i3 + 2] = 0;
    }
  }
  return { pos, meta, layer };
}

// SHAPE 1: Crimson Knot (+20% scaled Torus Singularity Braid)
function buildCrimsonKnotShape(particleCount: number): ShapeBuffers {
  const pos = new Float32Array(particleCount * 3);
  const meta = new Float32Array(particleCount * 3);
  const layer = new Float32Array(particleCount);

  const scale = 1.2; // +20% model size
  const coreCount = Math.floor(particleCount * 0.14);
  const knotCount = Math.floor(particleCount * 0.72);
  const p = 3;
  const q = 5;
  const R = 0.72 * scale;
  const rTube = 0.26 * scale;

  for (let i = 0; i < particleCount; i++) {
    const i3 = i * 3;
    if (i < coreCount) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const r = Math.pow(Math.random(), 1.35) * (0.26 * scale);
      pos[i3] = r * Math.sin(phi) * Math.cos(theta);
      pos[i3 + 1] = r * Math.sin(phi) * Math.sin(theta);
      pos[i3 + 2] = r * Math.cos(phi);
      layer[i] = 0;
      meta[i3] = 0;
      meta[i3 + 1] = Math.random() * Math.PI * 2;
      meta[i3 + 2] = 0;
    } else if (i < coreCount + knotCount) {
      const strand = i % 3;
      const u = ((i - coreCount) / knotCount) * Math.PI * 2;
      const rBase = R + rTube * Math.cos(q * u);
      const cx = rBase * Math.cos(p * u);
      const cy = rTube * Math.sin(q * u) * 1.45;
      const cz = rBase * Math.sin(p * u);

      const localAngle = u * 24.0 + (strand * Math.PI * 2) / 3 + (Math.random() - 0.5) * 0.6;
      const tubeRadius = (0.045 + Math.random() * 0.055) * scale;
      const nx = Math.cos(p * u);
      const nz = Math.sin(p * u);

      pos[i3] = cx + Math.cos(localAngle) * tubeRadius * nx;
      pos[i3 + 1] = cy + Math.sin(localAngle) * tubeRadius;
      pos[i3 + 2] = cz + Math.cos(localAngle) * tubeRadius * nz;
      layer[i] = 1;
      meta[i3] = strand;
      meta[i3 + 1] = u / (Math.PI * 2);
      meta[i3 + 2] = localAngle;
    } else {
      const u = Math.random() * Math.PI * 2;
      const r = (1.05 + Math.random() * 0.28) * scale;
      const y = (Math.random() - 0.5) * 0.45 * scale;
      pos[i3] = Math.cos(u) * r;
      pos[i3 + 1] = y;
      pos[i3 + 2] = Math.sin(u) * r;
      layer[i] = 2;
      meta[i3] = 0;
      meta[i3 + 1] = u / (Math.PI * 2);
      meta[i3 + 2] = 0;
    }
  }
  return { pos, meta, layer };
}

// SHAPE 2: Neural Cortex (Age of Ultron Neuron Somas + Curved Firing Axons)
function buildNeuralCortexShape(particleCount: number): ShapeBuffers {
  const pos = new Float32Array(particleCount * 3);
  const meta = new Float32Array(particleCount * 3);
  const layer = new Float32Array(particleCount);

  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  const somaCount = 22;
  const somas: [number, number, number][] = [];

  // 4 inner core hubs + 18 cortical neuron somas
  for (let s = 0; s < somaCount; s++) {
    const y = 1 - (s / (somaCount - 1)) * 2;
    const rAtY = Math.sqrt(Math.max(0, 1 - y * y));
    const theta = goldenAngle * s;
    const rad = s < 4 ? 0.22 + (s % 2) * 0.14 : 0.68 + ((s * 7) % 5) * 0.09;
    somas.push([Math.cos(theta) * rAtY * rad, y * rad * 0.92, Math.sin(theta) * rAtY * rad]);
  }

  // Connect each soma to its 5 nearest neighbors with curved Bezier control points
  const edges: { a: [number, number, number]; b: [number, number, number]; ctrl: [number, number, number] }[] = [];
  for (let i = 0; i < somaCount; i++) {
    const dists: { j: number; d: number }[] = [];
    for (let j = 0; j < somaCount; j++) {
      if (i === j) continue;
      const dx = somas[i][0] - somas[j][0];
      const dy = somas[i][1] - somas[j][1];
      const dz = somas[i][2] - somas[j][2];
      dists.push({ j, d: Math.sqrt(dx * dx + dy * dy + dz * dz) });
    }
    dists.sort((u, v) => u.d - v.d);
    for (let k = 0; k < 5; k++) {
      const j = dists[k].j;
      if (i < j) {
        const a = somas[i];
        const b = somas[j];
        const mx = (a[0] + b[0]) * 0.5;
        const my = (a[1] + b[1]) * 0.5;
        const mz = (a[2] + b[2]) * 0.5;
        const mLen = Math.max(0.001, Math.sqrt(mx * mx + my * my + mz * mz));
        const bow = 0.22 + ((i + j) % 3) * 0.08;
        edges.push({
          a,
          b,
          ctrl: [mx + (mx / mLen) * bow, my + (my / mLen) * bow, mz + (mz / mLen) * bow],
        });
      }
    }
  }

  const somaParticles = Math.floor(particleCount * 0.24);
  const axonParticles = Math.floor(particleCount * 0.62);

  for (let i = 0; i < particleCount; i++) {
    const i3 = i * 3;
    if (i < somaParticles) {
      // Glowing Neuron Soma Nuclei + short radiating dendrites
      const sIdx = i % somaCount;
      const hub = somas[sIdx];
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const isDendrite = i % 3 === 0;
      const r = isDendrite ? 0.05 + Math.random() * 0.14 : Math.pow(Math.random(), 1.5) * 0.085;
      const sinPhi = Math.sin(phi);
      pos[i3] = hub[0] + r * sinPhi * Math.cos(theta);
      pos[i3 + 1] = hub[1] + r * sinPhi * Math.sin(theta);
      pos[i3 + 2] = hub[2] + r * Math.cos(phi);
      layer[i] = 0;
      meta[i3] = sIdx;
      meta[i3 + 1] = Math.random() * Math.PI * 2;
      meta[i3 + 2] = 0;
    } else if (i < somaParticles + axonParticles) {
      // Curved quadratic Bezier axon filaments connecting neuron hubs
      const localIdx = i - somaParticles;
      const edgeIdx = localIdx % edges.length;
      const e = edges[edgeIdx];
      const t = Math.random();
      const omt = 1 - t;
      const bx = omt * omt * e.a[0] + 2 * omt * t * e.ctrl[0] + t * t * e.b[0];
      const by = omt * omt * e.a[1] + 2 * omt * t * e.ctrl[1] + t * t * e.b[1];
      const bz = omt * omt * e.a[2] + 2 * omt * t * e.ctrl[2] + t * t * e.b[2];
      const spread = 0.011;
      pos[i3] = bx + (Math.random() - 0.5) * spread;
      pos[i3 + 1] = by + (Math.random() - 0.5) * spread;
      pos[i3 + 2] = bz + (Math.random() - 0.5) * spread;
      layer[i] = 1;
      meta[i3] = edgeIdx;
      meta[i3 + 1] = t;
      meta[i3 + 2] = 0;
    } else {
      // Sparse synaptic cortical halo
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const r = 0.85 + Math.random() * 0.36;
      const sinPhi = Math.sin(phi);
      pos[i3] = r * sinPhi * Math.cos(theta);
      pos[i3 + 1] = r * sinPhi * Math.sin(theta);
      pos[i3 + 2] = r * Math.cos(phi);
      layer[i] = 2;
      meta[i3] = 0;
      meta[i3 + 1] = Math.random() * Math.PI * 2;
      meta[i3 + 2] = 0;
    }
  }
  return { pos, meta, layer };
}

// SHAPE 3: Thermal Corona (Age of Ultron Heatwave Interference Shells + Rising Plasma Plumes)
function buildThermalCoronaShape(particleCount: number): ShapeBuffers {
  const pos = new Float32Array(particleCount * 3);
  const meta = new Float32Array(particleCount * 3);
  const layer = new Float32Array(particleCount);

  const coreCount = Math.floor(particleCount * 0.16);
  const shellCount = Math.floor(particleCount * 0.54);
  const shellRadii = [0.48, 0.72, 0.96, 1.18];
  const plumeCount = 24;

  for (let i = 0; i < particleCount; i++) {
    const i3 = i * 3;
    if (i < coreCount) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const r = Math.pow(Math.random(), 1.35) * 0.28;
      const sinPhi = Math.sin(phi);
      pos[i3] = r * sinPhi * Math.cos(theta);
      pos[i3 + 1] = r * sinPhi * Math.sin(theta);
      pos[i3 + 2] = r * Math.cos(phi);
      layer[i] = 0;
      meta[i3] = 0;
      meta[i3 + 1] = Math.random() * Math.PI * 2;
      meta[i3 + 2] = 0;
    } else if (i < coreCount + shellCount) {
      // Multi-layered thermal interference plasma strata (wave-sculpted shells)
      const localIdx = i - coreCount;
      const sIdx = localIdx % 4;
      const baseR = shellRadii[sIdx];
      const u = Math.random() * Math.PI * 2;
      const v = Math.acos(2 * Math.random() - 1);
      // Standing wave modulation on shell surface
      const wave = 1.0 + 0.10 * Math.sin(v * 6.0 + sIdx) * Math.cos(u * 4.0);
      const r = baseR * wave + (Math.random() - 0.5) * 0.018;
      const sinV = Math.sin(v);
      pos[i3] = r * sinV * Math.cos(u);
      pos[i3 + 1] = r * Math.cos(v) * 0.95;
      pos[i3 + 2] = r * sinV * Math.sin(u);
      layer[i] = 1;
      meta[i3] = sIdx;
      meta[i3 + 1] = u / (Math.PI * 2);
      meta[i3 + 2] = 0;
    } else {
      // Rising thermal convection ribbons curling from bottom to top pole
      const localIdx = i - (coreCount + shellCount);
      const pIdx = localIdx % plumeCount;
      const t = Math.random(); // 0..1 bottom to top
      const y = (t - 0.5) * 2.15;
      const envelope = Math.sin(t * Math.PI) * 0.92 + 0.18;
      const twist = (pIdx / plumeCount) * Math.PI * 2 + t * Math.PI * 1.6;
      const spread = (Math.random() - 0.5) * 0.032;

      pos[i3] = Math.cos(twist) * envelope + spread;
      pos[i3 + 1] = y + spread;
      pos[i3 + 2] = Math.sin(twist) * envelope + spread;
      layer[i] = 2;
      meta[i3] = pIdx;
      meta[i3 + 1] = t;
      meta[i3 + 2] = 0;
    }
  }
  return { pos, meta, layer };
}

// SHAPE 4: Synaptic Mind (Dual-Hemisphere Cybernetic Brain Lattice + Callosum Streams)
function buildSynapticMindShape(particleCount: number): ShapeBuffers {
  const pos = new Float32Array(particleCount * 3);
  const meta = new Float32Array(particleCount * 3);
  const layer = new Float32Array(particleCount);

  const bridgeCount = Math.floor(particleCount * 0.18);
  const cortexCount = Math.floor(particleCount * 0.62);
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));

  for (let i = 0; i < particleCount; i++) {
    const i3 = i * 3;
    if (i < bridgeCount) {
      // Corpus Callosum Bridge + Central Brainstem Core
      const t = (Math.random() - 0.5) * 2.0; // -1..1 left to right
      const isStem = i % 4 === 0;
      if (isStem) {
        const st = Math.random();
        const r = (1 - st * 0.4) * 0.16 * Math.sqrt(Math.random());
        const ang = Math.random() * Math.PI * 2;
        pos[i3] = Math.cos(ang) * r;
        pos[i3 + 1] = -0.15 - st * 0.62;
        pos[i3 + 2] = Math.sin(ang) * r - 0.08;
      } else {
        const ang = Math.random() * Math.PI * 2;
        const r = Math.sqrt(Math.random()) * 0.18;
        pos[i3] = t * 0.34;
        pos[i3 + 1] = Math.cos(ang) * r + 0.08 - t * t * 0.08;
        pos[i3 + 2] = Math.sin(ang) * r * 1.4;
      }
      layer[i] = 0;
      meta[i3] = 0;
      meta[i3 + 1] = Math.random() * Math.PI * 2;
      meta[i3 + 2] = 0;
    } else if (i < bridgeCount + cortexCount) {
      // Left & Right Sculpted Cerebral Hemisphere Cortical Lobes (with gyri fold ridges)
      const localIdx = i - bridgeCount;
      const side = localIdx % 2 === 0 ? 1 : -1;
      const idxInLobe = Math.floor(localIdx / 2);
      const perLobe = Math.ceil(cortexCount / 2);

      const t = (idxInLobe + 0.5) / perLobe;
      const fy = 1 - 2 * t;
      const rAtY = Math.sqrt(Math.max(0, 1 - fy * fy));
      const theta = goldenAngle * idxInLobe;

      let nx = Math.cos(theta) * rAtY;
      let ny = fy;
      let nz = Math.sin(theta) * rAtY;
      // Flatten inner medial face facing the opposite hemisphere
      nx = Math.abs(nx);

      // Sculpted cortical gyri fold undulations
      const gyri = 1.0 + 0.065 * Math.sin(nx * 10.0) * Math.cos(ny * 9.0) * Math.sin(nz * 9.0);
      const isInnerLayer = idxInLobe % 3 === 0;
      const shellScale = isInnerLayer ? 0.78 : 1.0;

      const x = side * (0.06 + nx * 0.72 * gyri * shellScale);
      const y = ny * 0.62 * gyri * shellScale + 0.08;
      const z = nz * 0.94 * gyri * shellScale;

      pos[i3] = x + (Math.random() - 0.5) * 0.012;
      pos[i3 + 1] = y + (Math.random() - 0.5) * 0.012;
      pos[i3 + 2] = z + (Math.random() - 0.5) * 0.012;
      layer[i] = 1;
      meta[i3] = side;
      meta[i3 + 1] = t;
      meta[i3 + 2] = 0;
    } else {
      // Cross-hemisphere arching synaptic streams over the cortex
      const localIdx = i - (bridgeCount + cortexCount);
      const streamIdx = localIdx % 20;
      const t = Math.random(); // 0..1 from left lobe to right lobe
      const x = (t - 0.5) * 1.38;
      const arcY = Math.sin(t * Math.PI) * (0.58 + (streamIdx % 4) * 0.09) - 0.04;
      const zAngle = (streamIdx / 20) * Math.PI * 2;
      const z = Math.sin(zAngle) * 0.68 * Math.sin(t * Math.PI);

      pos[i3] = x + (Math.random() - 0.5) * 0.014;
      pos[i3 + 1] = arcY + (Math.random() - 0.5) * 0.014;
      pos[i3 + 2] = z + (Math.random() - 0.5) * 0.014;
      layer[i] = 2;
      meta[i3] = streamIdx;
      meta[i3 + 1] = t;
      meta[i3 + 2] = 0;
    }
  }
  return { pos, meta, layer };
}

function compileShader(gl: WebGLRenderingContext, type: number, source: string): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    console.error("Shader compile error:", gl.getShaderInfoLog(shader));
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

export const WebGLQuantumCloud: React.FC<WebGLQuantumCloudProps> = ({
  theme,
  isThinking,
  takeover = false,
  particleCount = 65000,
  className = "",
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const initialPal = THEME_PALETTES[theme] || THEME_PALETTES.jarvis;
  const initialShape = THEME_TO_SHAPE[theme] ?? 0;

  const stateRef = useRef({
    isThinking,
    takeover,
    theme,
    fromShape: initialShape,
    toShape: initialShape,
    morphLerp: 1.0,
    thinkingLerp: isThinking ? 1 : 0,
    scaleLerp: takeover ? 1.18 : 0.98,
    mouseX: 0,
    mouseY: 0,
    targetMouseX: 0,
    targetMouseY: 0,
    currCore: [...initialPal.core] as [number, number, number],
    currPrimary: [...initialPal.primary] as [number, number, number],
    currSecondary: [...initialPal.secondary] as [number, number, number],
    onShapeChange: null as ((fromIdx: number, toIdx: number) => void) | null,
  });

  useEffect(() => {
    const st = stateRef.current;
    st.isThinking = isThinking;
    st.takeover = takeover;
    st.theme = theme;

    const nextShape = THEME_TO_SHAPE[theme] ?? 0;
    if (nextShape !== st.toShape) {
      st.fromShape = st.toShape;
      st.toShape = nextShape;
      st.morphLerp = 0.0;
      if (st.onShapeChange) {
        st.onShapeChange(st.fromShape, st.toShape);
      }
    }
  }, [isThinking, takeover, theme]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const gl = canvas.getContext("webgl", {
      alpha: true,
      antialias: false,
      powerPreference: "high-performance",
      premultipliedAlpha: false,
    });

    if (!gl) {
      console.warn("WebGL unavailable, skipping 3D particle shader.");
      return;
    }

    const vs = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
    if (!vs || !fs) return;

    const program = gl.createProgram();
    if (!program) return;
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);

    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      console.error("Program link error:", gl.getProgramInfoLog(program));
      return;
    }

    gl.useProgram(program);

    // Build all 5 geometric architectures once on mount
    const shapes: ShapeBuffers[] = [
      buildSolarisCoreShape(particleCount),
      buildCrimsonKnotShape(particleCount),
      buildNeuralCortexShape(particleCount),
      buildThermalCoronaShape(particleCount),
      buildSynapticMindShape(particleCount),
    ];

    const sizes = new Float32Array(particleCount);
    const colorMix = new Float32Array(particleCount);
    for (let i = 0; i < particleCount; i++) {
      const isNode = i % 17 === 0;
      sizes[i] = isNode ? 2.25 + Math.random() * 1.15 : 1.15 + Math.random() * 1.05;
      colorMix[i] = Math.random();
    }

    const createVBO = (data: Float32Array) => {
      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      return buf;
    };

    const shapeVBOs = shapes.map((s) => ({
      pos: createVBO(s.pos),
      meta: createVBO(s.meta),
      layer: createVBO(s.layer),
    }));

    const sizeVBO = createVBO(sizes);
    const colorMixVBO = createVBO(colorMix);

    const bindAttrib = (name: string, buf: WebGLBuffer | null, size: number) => {
      const loc = gl.getAttribLocation(program, name);
      if (loc >= 0 && buf) {
        gl.bindBuffer(gl.ARRAY_BUFFER, buf);
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
      }
    };

    bindAttrib("aSize", sizeVBO, 1);
    bindAttrib("aColorMix", colorMixVBO, 1);

    const bindShapePair = (fromIdx: number, toIdx: number) => {
      const fromSet = shapeVBOs[fromIdx] || shapeVBOs[0];
      const toSet = shapeVBOs[toIdx] || shapeVBOs[0];
      bindAttrib("aFromPos", fromSet.pos, 3);
      bindAttrib("aFromMeta", fromSet.meta, 3);
      bindAttrib("aFromLayer", fromSet.layer, 1);
      bindAttrib("aToPos", toSet.pos, 3);
      bindAttrib("aToMeta", toSet.meta, 3);
      bindAttrib("aToLayer", toSet.layer, 1);
    };

    bindShapePair(stateRef.current.fromShape, stateRef.current.toShape);
    stateRef.current.onShapeChange = bindShapePair;

    const uTimeLoc = gl.getUniformLocation(program, "uTime");
    const uThinkingLoc = gl.getUniformLocation(program, "uThinking");
    const uScaleLoc = gl.getUniformLocation(program, "uScale");
    const uPixelRatioLoc = gl.getUniformLocation(program, "uPixelRatio");
    const uMouseLoc = gl.getUniformLocation(program, "uMouse");
    const uAspectLoc = gl.getUniformLocation(program, "uAspect");
    const uMorphLoc = gl.getUniformLocation(program, "uMorph");
    const uFromShapeLoc = gl.getUniformLocation(program, "uFromShape");
    const uToShapeLoc = gl.getUniformLocation(program, "uToShape");
    const uColorCoreLoc = gl.getUniformLocation(program, "uColorCore");
    const uColorPrimaryLoc = gl.getUniformLocation(program, "uColorPrimary");
    const uColorSecondaryLoc = gl.getUniformLocation(program, "uColorSecondary");

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    gl.disable(gl.DEPTH_TEST);

    const handlePointerMove = (e: PointerEvent) => {
      stateRef.current.targetMouseX = (e.clientX / window.innerWidth) * 2 - 1;
      stateRef.current.targetMouseY = -((e.clientY / window.innerHeight) * 2 - 1);
    };

    window.addEventListener("pointermove", handlePointerMove);

    let animId: number;
    const startTime = performance.now();

    const render = (now: number) => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const displayWidth = Math.max(1, Math.floor(canvas.clientWidth * dpr));
      const displayHeight = Math.max(1, Math.floor(canvas.clientHeight * dpr));

      if (canvas.width !== displayWidth || canvas.height !== displayHeight) {
        canvas.width = displayWidth;
        canvas.height = displayHeight;
        gl.viewport(0, 0, displayWidth, displayHeight);
      }

      const st = stateRef.current;
      const targetThinking = st.isThinking ? 1.0 : 0.0;
      const targetScale = st.takeover ? 1.24 : 0.98;

      st.thinkingLerp += (targetThinking - st.thinkingLerp) * 0.045;
      st.scaleLerp += (targetScale - st.scaleLerp) * 0.045;
      st.mouseX += (st.targetMouseX - st.mouseX) * 0.06;
      st.mouseY += (st.targetMouseY - st.mouseY) * 0.06;
      if (st.morphLerp < 1.0) {
        st.morphLerp = Math.min(1.0, st.morphLerp + 0.022);
      }

      const elapsed = (now - startTime) * 0.001;
      const pal = THEME_PALETTES[st.theme] || THEME_PALETTES.jarvis;
      for (let c = 0; c < 3; c++) {
        st.currCore[c] += (pal.core[c] - st.currCore[c]) * 0.05;
        st.currPrimary[c] += (pal.primary[c] - st.currPrimary[c]) * 0.05;
        st.currSecondary[c] += (pal.secondary[c] - st.currSecondary[c]) * 0.05;
      }

      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);

      gl.uniform1f(uTimeLoc, elapsed);
      gl.uniform1f(uThinkingLoc, st.thinkingLerp);
      gl.uniform1f(uScaleLoc, st.scaleLerp);
      gl.uniform1f(uPixelRatioLoc, dpr);
      gl.uniform2f(uMouseLoc, st.mouseX, st.mouseY);
      gl.uniform1f(uAspectLoc, displayWidth / Math.max(1, displayHeight));
      gl.uniform1f(uMorphLoc, st.morphLerp);
      gl.uniform1f(uFromShapeLoc, st.fromShape);
      gl.uniform1f(uToShapeLoc, st.toShape);

      gl.uniform3fv(uColorCoreLoc, st.currCore);
      gl.uniform3fv(uColorPrimaryLoc, st.currPrimary);
      gl.uniform3fv(uColorSecondaryLoc, st.currSecondary);

      gl.drawArrays(gl.POINTS, 0, particleCount);

      animId = requestAnimationFrame(render);
    };

    animId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(animId);
      stateRef.current.onShapeChange = null;
      window.removeEventListener("pointermove", handlePointerMove);
      shapeVBOs.forEach((v) => {
        if (v.pos) gl.deleteBuffer(v.pos);
        if (v.meta) gl.deleteBuffer(v.meta);
        if (v.layer) gl.deleteBuffer(v.layer);
      });
      if (sizeVBO) gl.deleteBuffer(sizeVBO);
      if (colorMixVBO) gl.deleteBuffer(colorMixVBO);
      gl.deleteProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
    };
  }, [particleCount]);

  return (
    <div className={`relative w-full h-full pointer-events-none select-none ${className}`}>
      <canvas ref={canvasRef} className="w-full h-full block" />
    </div>
  );
};
