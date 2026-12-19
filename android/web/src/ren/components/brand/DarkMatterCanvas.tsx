/**
 * Real-time raymarched WebGL2 sculptural "Dark Matter" obsidian fluid engine.
 *
 * Interactive & choreographed:
 * - Reacts physically to pointer position AND velocity (shearing and swirling organic obsidian
 *   lobes as the pointer sweeps across, igniting luminous Electric Orange magma veins in the
 *   crevices where energy passes).
 * - Click / pointer-down triggers a radial 3D shockwave ripple (`uPulse`) traveling across the
 *   sculpted folds with an incandescent orange rim flash.
 * - Morphs smoothly between 4 distinct sculptural formations (`mode: 0..3`) tied to the Opening
 *   Sequence chapters, and tracks the live horizontal meridian split (`meridianX: 0..1`) so the
 *   warm Electric Orange bounce light always matches the exact moving background split.
 * - Supports dramatic ignition bloom on entry (`bloom` smoothly opens from 0 -> 1).
 *
 * Respects `prefers-reduced-motion` (single crisp still frame) and falls back cleanly to a
 * sculpted SVG silhouette when WebGL2 is unavailable.
 */
import { useEffect, useRef, useState } from 'react'
import { cn } from '@/utils/cn'

export interface DarkMatterCanvasProps {
  className?: string | undefined
  /** Enable cursor swirl, velocity distortion, and click shockwaves. Default true. */
  interactive?: boolean
  /** Render a single still sculpture frame (reduced motion / static poster). */
  still?: boolean
  /** Warm Electric Orange rim/vein bounce intensity (0..1.8). Default 1.0. */
  emberIntensity?: number
  /** Sculptural scale multiplier (default 1.0). */
  scale?: number
  /** Active chapter morph target (0: Plume, 1: Orbit, 2: Coil, 3: Crown). */
  mode?: number
  /** Normalized X position (0..1) of the Electric Orange / Smoked Obsidian meridian. Default 0.5. */
  meridianX?: number
  /** External pulse trigger counter: increment to fire an electric-orange shockwave through the fluid. */
  pulseSignal?: number
  /** Set true on mount to animate an explosive ignition bloom from the center seam. */
  ignite?: boolean
}

const VERT = `#version 300 es
precision highp float;
const vec2 POS[3] = vec2[3](vec2(-1.0, -1.0), vec2(3.0, -1.0), vec2(-1.0, 3.0));
out vec2 vUv;
void main() {
  vec2 p = POS[gl_VertexID];
  vUv = p * 0.5 + 0.5;
  gl_Position = vec4(p, 0.0, 1.0);
}
`

const FRAG = `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 fragColor;

uniform vec2 uRes;
uniform float uTime;
uniform vec2 uMouse;      // -0.5..0.5 smoothed pointer
uniform vec2 uVel;        // pointer velocity for fluid shear & ember veins
uniform float uEmber;
uniform float uScale;
uniform float uMode;      // smoothly interpolated 0..3 chapter morph
uniform float uMeridian;  // 0..1 screen X of the orange/obsidian split
uniform float uPulse;     // decaying 0..1 shockwave energy
uniform float uPulseAge;  // seconds since last click/pulse
uniform float uBloom;     // 0..1 ignition expansion

mat2 rot(float a) {
  float c = cos(a), s = sin(a);
  return mat2(c, -s, s, c);
}

float smin(float a, float b, float k) {
  float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
  return mix(b, a, h) - k * h * (1.0 - h);
}

float gyroid(vec3 p) {
  return dot(sin(p), cos(p.yzx));
}

float billowFolds(vec3 p, float t, float energy) {
  float d = 0.0;
  float amp = 0.50;
  vec3 shift = vec3(t * 0.07, -t * 0.12, t * 0.09);
  for (int i = 0; i < 3; i++) {
    float g = gyroid(p + shift);
    float lobe = smoothstep(-1.12, 1.12, g) * 2.0 - 1.0;
    float crease = pow(abs(lobe), 1.52) * sign(lobe);
    d += amp * crease;
    p.xy *= rot(0.84 + energy * 0.16);
    p.yz *= rot(0.64);
    p *= 1.86;
    amp *= 0.46;
  }
  return d;
}

float map(vec3 p) {
  float t = uTime * 0.44;
  float speed = length(uVel);
  float bloom = max(0.001, uBloom);

  // Subtle horizontal alignment with the live meridian (pulls slightly toward seam)
  float meridianShift = (uMeridian - 0.5) * 0.75;
  p.x -= meridianShift;
  p.y -= 0.02;

  // Interactive 3D orbital tilt + fluid velocity drag
  p.xz *= rot(uMouse.x * 0.72 + sin(t * 0.42) * 0.16 + uMode * 0.42);
  p.yz *= rot(uMouse.y * 0.52 + cos(t * 0.34) * 0.11);
  p /= (uScale * bloom);

  // Compute radial shockwave displacement from clicks or chapter switches
  float r = length(p);
  float waveFront = uPulseAge * 2.4;
  float ripple = sin((r - waveFront) * 14.0) * exp(-abs(r - waveFront) * 3.8) * uPulse * 0.11;

  // Mode-dependent organic domain warp (4 distinct kinetic silhouettes)
  float m1 = clamp(1.0 - abs(uMode - 1.0), 0.0, 1.0); // Squad: wider orbiting tendrils
  float m2 = clamp(1.0 - abs(uMode - 2.0), 0.0, 1.0); // Execute: tighter coiled tension
  float m3 = clamp(1.0 - abs(uMode - 3.0), 0.0, 1.0); // Oubli finale: expansive sculptural crown

  vec3 q = p;
  float twist = (0.48 + m2 * 0.42 + speed * 1.1) * sin(p.y * 2.25 + t * 0.62);
  q.xz *= rot(twist);
  q.xy *= rot(uVel.x * 0.45 * smoothstep(1.2, 0.0, r));
  q.x += (0.17 + m1 * 0.08) * sin(p.y * 2.7 - t * 0.48) + 0.09 * cos(p.z * 3.0 + t * 0.36);
  q.y += (0.15 + m3 * 0.06) * cos(p.x * 2.6 + t * 0.44) + 0.09 * sin(p.z * 2.7 - t * 0.32);

  // Sculpted organic lobe cluster that shifts geometry per chapter
  float spread = 1.0 + m1 * 0.22 - m2 * 0.12 + m3 * 0.14;
  float coreRad = 0.40 - m1 * 0.06 + m3 * 0.06;

  float d = length(q - vec3(0.0, 0.0, 0.05)) - coreRad;
  d = smin(d, length(q - vec3(-0.46 * spread, 0.28 * spread, 0.18)) - 0.32, 0.16);
  d = smin(d, length(q - vec3(-0.56 * spread, -0.16 * spread, 0.24)) - 0.31, 0.15);
  d = smin(d, length(q - vec3(-0.22, -0.42 * spread, 0.26)) - 0.29, 0.15);
  d = smin(d, length(q - vec3(0.42 * spread, -0.26 * spread, 0.22)) - 0.34, 0.16);
  d = smin(d, length(q - vec3(0.58 * spread, 0.08 * spread, 0.08)) - 0.30, 0.15);
  d = smin(d, length(q - vec3(0.32 * spread, 0.36 * spread, 0.14)) - 0.29, 0.16);
  d = smin(d, length(q - vec3(-0.14, 0.46 * spread, 0.04)) - 0.28, 0.15);
  d = smin(d, length(q - vec3(0.10, -0.38 * spread, -0.02)) - 0.28, 0.15);
  d = smin(d, length(q - vec3(-0.72 * spread, 0.10, -0.04)) - 0.24, 0.15);
  d = smin(d, length(q - vec3(0.72 * spread, -0.14, -0.06)) - 0.25, 0.15);
  d = smin(d, length(q - vec3(0.04, 0.16, 0.36)) - 0.26, 0.14);
  d = smin(d, length(q - vec3(-0.32, -0.04, 0.38)) - 0.25, 0.14);

  // Orbiting satellite dark-matter droplets during Squad / Oubli beats
  float satVis = smoothstep(0.15, 0.85, m1 + m3 * 0.7);
  if (satVis > 0.01) {
    vec3 orb1 = vec3(cos(t * 0.9) * 0.92, sin(t * 0.75) * 0.48, sin(t * 0.9) * 0.35);
    vec3 orb2 = vec3(-cos(t * 0.8 + 1.4) * 0.88, -sin(t * 0.65 + 0.8) * 0.52, cos(t * 0.8) * 0.30);
    d = smin(d, length(q - orb1) - (0.14 * satVis), 0.14);
    d = smin(d, length(q - orb2) - (0.12 * satVis), 0.14);
  }

  float folds = billowFolds(q * 3.25, t, speed + uPulse);
  float striations = sin(q.x * 16.0 + q.y * 12.0 + folds * 4.5) * 0.008;
  d += folds * 0.145 + striations + ripple;

  return d * 0.58 * uScale * bloom;
}

vec3 calcNormal(vec3 p) {
  const vec2 e = vec2(0.0024, -0.0024);
  return normalize(
    e.xyy * map(p + e.xyy) +
    e.yyx * map(p + e.yyx) +
    e.yxy * map(p + e.yxy) +
    e.xxx * map(p + e.xxx)
  );
}

float calcAO(vec3 pos, vec3 nor) {
  float occ = 0.0;
  float sca = 1.0;
  for (int i = 0; i < 5; i++) {
    float h = 0.032 + 0.095 * float(i);
    float d = map(pos + h * nor);
    occ += (h - d) * sca;
    sca *= 0.72;
  }
  return clamp(1.0 - 2.35 * occ, 0.05, 1.0);
}

void main() {
  if (uBloom < 0.01) {
    fragColor = vec4(0.0);
    return;
  }

  vec2 uv = (gl_FragCoord.xy - 0.5 * uRes) / min(uRes.x, uRes.y);
  vec3 ro = vec3(0.0, 0.0, 4.75);
  vec3 rd = normalize(vec3(uv, -2.28));

  float bDot = dot(ro, rd);
  float bDisc = bDot * bDot - (dot(ro, ro) - 2.15 * 2.15);

  float t = 2.0;
  float maxT = 7.2;
  bool hit = false;

  if (bDisc > 0.0) {
    t = max(0.4, -bDot - sqrt(bDisc));
    for (int i = 0; i < 88; i++) {
      vec3 p = ro + rd * t;
      float d = map(p);
      if (d < 0.0016) {
        hit = true;
        break;
      }
      t += d;
      if (t > maxT) break;
    }
  }

  if (!hit) {
    // Soft cast shadow onto the full-bleed background
    vec2 shadowUv = uv + vec2(0.022, 0.048);
    vec3 sRd = normalize(vec3(shadowUv, -2.28));
    float st = 2.9;
    float sMin = 10.0;
    for (int i = 0; i < 18; i++) {
      float sd = map(ro + sRd * st);
      sMin = min(sMin, sd);
      st += max(sd, 0.15);
      if (st > 6.2) break;
    }
    float shadow = smoothstep(0.24, -0.05, sMin) * 0.46 * uBloom;
    fragColor = vec4(vec3(0.02, 0.015, 0.02), shadow);
    return;
  }

  vec3 pos = ro + rd * t;
  vec3 nor = calcNormal(pos);
  vec3 viewDir = -rd;
  float ao = calcAO(pos, nor);
  float aoSoft = pow(ao, 1.42);

  // Velvety obsidian ink base
  vec3 baseCol = vec3(0.022, 0.024, 0.029);

  // Studio key & opposite kicker lights so every folded lobe sculpts cleanly
  vec3 keyDir = normalize(vec3(-0.35, 0.82, 0.72));
  float keyDiff = clamp(dot(nor, keyDir), 0.0, 1.0);
  vec3 keyHalf = normalize(keyDir + viewDir);
  float keySheen = pow(clamp(dot(nor, keyHalf), 0.0, 1.0), 7.5);
  float keySpec = pow(clamp(dot(nor, keyHalf), 0.0, 1.0), 28.0);

  vec3 kickerDir = normalize(vec3(0.75, 0.48, 0.52));
  float kickerDiff = clamp(dot(nor, kickerDir), 0.0, 1.0);
  vec3 kickerHalf = normalize(kickerDir + viewDir);
  float kickerSheen = pow(clamp(dot(nor, kickerHalf), 0.0, 1.0), 10.0);

  // Electric orange bounce light aligned with the live meridian seam
  float meridianWorldX = (uMeridian - 0.5) * 0.75;
  float leftBias = smoothstep(meridianWorldX + 0.24, meridianWorldX - 0.48, pos.x);
  vec3 emberDir = normalize(vec3(-0.95, -0.10, 0.28));
  float emberDiff = clamp(dot(nor, emberDir), 0.0, 1.0);
  float fresnel = pow(1.0 - clamp(dot(nor, viewDir), 0.0, 1.0), 2.75);

  vec3 col = baseCol * (0.20 + 0.80 * aoSoft);
  col += vec3(0.20, 0.205, 0.22) * pow(keyDiff, 1.25) * aoSoft;
  col += vec3(0.14, 0.145, 0.16) * pow(kickerDiff, 1.35) * aoSoft;
  col += vec3(0.32, 0.33, 0.36) * keySheen * 0.36 * aoSoft;
  col += vec3(0.26, 0.27, 0.30) * kickerSheen * 0.26 * aoSoft;
  col += vec3(0.68, 0.70, 0.74) * keySpec * 0.28 * ao;

  // Warm Electric Orange bounce + grazing velvet rim
  vec3 emberCol = vec3(1.0, 0.44, 0.10);
  col += emberCol * emberDiff * leftBias * 0.18 * aoSoft * uEmber;
  col += mix(vec3(0.28, 0.30, 0.35), emberCol * 0.75, leftBias * 0.76 * uEmber) * fresnel * 0.34 * ao;

  // Interactive incandescent ember veins: cursor proximity + velocity + click shockwave ignite tight obsidian creases
  vec2 pointerWorld = uMouse * vec2(2.4, 1.6);
  float pointerProx = exp(-length(pos.xy - pointerWorld) * 2.1);
  float energy = clamp(length(uVel) * 1.8 * pointerProx + uPulse * 0.72, 0.0, 1.0);
  float creviceVein = smoothstep(0.42, 0.12, ao) * smoothstep(0.08, 0.68, energy);
  float shockRing = exp(-abs(length(pos) - uPulseAge * 2.6) * 8.5) * uPulse;
  col += vec3(1.0, 0.28, 0.02) * (creviceVein * 0.48 + shockRing * 0.58) * uEmber;
  col += vec3(1.0, 0.48, 0.08) * shockRing * fresnel * 0.45 * uEmber;

  col = col / (col + vec3(0.55)) * 1.24;
  col = pow(clamp(col, 0.0, 1.0), vec3(1.03));

  fragColor = vec4(col, 1.0);
}
`

function compileShader(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader | null {
  const shader = gl.createShader(type)
  if (!shader) return null
  gl.shaderSource(shader, src)
  gl.compileShader(shader)
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader)
    return null
  }
  return shader
}

/** Static SVG sculptural obsidian cloud fallback if WebGL2 cannot initialize. */
function DarkMatterFallback({ className }: { className?: string | undefined }) {
  return (
    <svg
      viewBox="0 0 600 600"
      aria-hidden
      className={cn('pointer-events-none select-none', className)}
    >
      <defs>
        <radialGradient id="dm-core" cx="42%" cy="38%" r="58%">
          <stop offset="0%" stopColor="#2B2D35" />
          <stop offset="48%" stopColor="#121318" />
          <stop offset="100%" stopColor="#07080B" />
        </radialGradient>
        <radialGradient id="dm-ember" cx="22%" cy="50%" r="55%">
          <stop offset="0%" stopColor="#FF6B1A" stopOpacity="0.35" />
          <stop offset="55%" stopColor="#FF6B1A" stopOpacity="0" />
        </radialGradient>
        <filter id="dm-shadow" x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="-8" dy="18" stdDeviation="20" floodColor="#06070B" floodOpacity="0.65" />
        </filter>
      </defs>
      <g filter="url(#dm-shadow)">
        <path
          d="M215,172 C248,128 326,122 368,164 C418,162 468,212 456,274 C492,318 468,396 410,418 C382,462 302,474 252,442 C188,456 132,402 146,336 C114,284 148,198 215,172 Z"
          fill="url(#dm-core)"
        />
        <path
          d="M215,172 C248,128 326,122 368,164 C418,162 468,212 456,274 C492,318 468,396 410,418 C382,462 302,474 252,442 C188,456 132,402 146,336 C114,284 148,198 215,172 Z"
          fill="url(#dm-ember)"
        />
      </g>
    </svg>
  )
}

export function DarkMatterCanvas({
  className,
  interactive = true,
  still = false,
  emberIntensity = 1.0,
  scale = 1.0,
  mode = 0,
  meridianX = 0.5,
  pulseSignal = 0,
  ignite = false,
}: DarkMatterCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [fallback, setFallback] = useState(false)

  // Live reactive uniform targets (updated without restarting the WebGL context!)
  const targetsRef = useRef({
    ember: emberIntensity,
    scale,
    mode,
    meridian: meridianX,
    pulseEnergy: 0,
    pulseStart: -10,
  })
  targetsRef.current.ember = emberIntensity
  targetsRef.current.scale = scale
  targetsRef.current.mode = mode
  targetsRef.current.meridian = meridianX

  const lastPulseSignalRef = useRef(pulseSignal)
  useEffect(() => {
    if (pulseSignal !== lastPulseSignalRef.current) {
      lastPulseSignalRef.current = pulseSignal
      targetsRef.current.pulseEnergy = 1.0
      targetsRef.current.pulseStart = performance.now()
    }
  }, [pulseSignal])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const gl = canvas.getContext('webgl2', {
      alpha: true,
      antialias: true,
      premultipliedAlpha: false,
      powerPreference: 'high-performance',
    })
    if (!gl) {
      setFallback(true)
      return
    }

    const vs = compileShader(gl, gl.VERTEX_SHADER, VERT)
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAG)
    if (!vs || !fs) {
      setFallback(true)
      return
    }

    const program = gl.createProgram()
    if (!program) {
      setFallback(true)
      return
    }
    gl.attachShader(program, vs)
    gl.attachShader(program, fs)
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      gl.deleteProgram(program)
      setFallback(true)
      return
    }

    const uRes = gl.getUniformLocation(program, 'uRes')
    const uTime = gl.getUniformLocation(program, 'uTime')
    const uMouse = gl.getUniformLocation(program, 'uMouse')
    const uVel = gl.getUniformLocation(program, 'uVel')
    const uEmber = gl.getUniformLocation(program, 'uEmber')
    const uScale = gl.getUniformLocation(program, 'uScale')
    const uMode = gl.getUniformLocation(program, 'uMode')
    const uMeridian = gl.getUniformLocation(program, 'uMeridian')
    const uPulse = gl.getUniformLocation(program, 'uPulse')
    const uPulseAge = gl.getUniformLocation(program, 'uPulseAge')
    const uBloom = gl.getUniformLocation(program, 'uBloom')

    const vao = gl.createVertexArray()
    gl.bindVertexArray(vao)
    gl.useProgram(program)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)

    const state = {
      mx: 0,
      my: 0,
      tx: 0,
      ty: 0,
      vx: 0,
      vy: 0,
      mode: targetsRef.current.mode,
      meridian: targetsRef.current.meridian,
      scale: targetsRef.current.scale,
      ember: targetsRef.current.ember,
      bloom: ignite && !still ? 0.02 : 1.0,
    }

    const onPointerMove = (e: PointerEvent) => {
      if (!interactive || still) return
      const nx = e.clientX / Math.max(1, window.innerWidth) - 0.5
      const ny = -(e.clientY / Math.max(1, window.innerHeight) - 0.5)
      state.vx = Math.max(-1.2, Math.min(1.2, state.vx + (nx - state.tx) * 2.6))
      state.vy = Math.max(-1.2, Math.min(1.2, state.vy + (ny - state.ty) * 2.6))
      state.tx = nx
      state.ty = ny
    }

    const onPointerDown = (e: PointerEvent) => {
      if (!interactive || still) return
      // Don't hijack button/input clicks; still let background/stage clicks ripple the dark matter!
      const el = e.target as HTMLElement | null
      if (el?.closest('input, textarea')) return
      targetsRef.current.pulseEnergy = 1.0
      targetsRef.current.pulseStart = performance.now()
    }

    if (interactive && !still) {
      window.addEventListener('pointermove', onPointerMove, { passive: true })
      window.addEventListener('pointerdown', onPointerDown, { passive: true })
    }

    let width = 0
    let height = 0
    const resize = () => {
      const rect = canvas.getBoundingClientRect()
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5)
      const nextW = Math.max(1, Math.round(rect.width * dpr))
      const nextH = Math.max(1, Math.round(rect.height * dpr))
      if (nextW !== width || nextH !== height) {
        width = nextW
        height = nextH
        canvas.width = width
        canvas.height = height
        gl.viewport(0, 0, width, height)
      }
    }
    resize()
    const ro = new ResizeObserver(resize)
    ro.observe(canvas)

    let raf = 0
    let alive = true
    const start = performance.now()

    const render = (now: number) => {
      if (!alive) return
      resize()

      const t = targetsRef.current
      state.mx += (state.tx - state.mx) * 0.08
      state.my += (state.ty - state.my) * 0.08
      state.vx *= 0.91
      state.vy *= 0.91
      state.mode += (t.mode - state.mode) * 0.065
      state.meridian += (t.meridian - state.meridian) * 0.08
      state.scale += (t.scale - state.scale) * 0.08
      state.ember += (t.ember - state.ember) * 0.08
      state.bloom += (1.0 - state.bloom) * 0.075

      const pulseAge = Math.max(0, (now - t.pulseStart) / 1000)
      t.pulseEnergy *= 0.962
      if (t.pulseEnergy < 0.004) t.pulseEnergy = 0

      const elapsed = still ? 2.4 : (now - start) / 1000

      gl.clearColor(0, 0, 0, 0)
      gl.clear(gl.COLOR_BUFFER_BIT)
      gl.uniform2f(uRes, width, height)
      gl.uniform1f(uTime, elapsed)
      gl.uniform2f(uMouse, state.mx, state.my)
      gl.uniform2f(uVel, state.vx, state.vy)
      gl.uniform1f(uEmber, state.ember)
      gl.uniform1f(uScale, state.scale)
      gl.uniform1f(uMode, state.mode)
      gl.uniform1f(uMeridian, state.meridian)
      gl.uniform1f(uPulse, t.pulseEnergy)
      gl.uniform1f(uPulseAge, pulseAge)
      gl.uniform1f(uBloom, still ? 1.0 : state.bloom)
      gl.drawArrays(gl.TRIANGLES, 0, 3)

      if (!still) {
        raf = requestAnimationFrame(render)
      }
    }

    const onVisibility = () => {
      if (still) return
      if (document.hidden) {
        cancelAnimationFrame(raf)
      } else {
        raf = requestAnimationFrame(render)
      }
    }
    document.addEventListener('visibilitychange', onVisibility)

    raf = requestAnimationFrame(render)

    return () => {
      alive = false
      cancelAnimationFrame(raf)
      ro.disconnect()
      document.removeEventListener('visibilitychange', onVisibility)
      if (interactive && !still) {
        window.removeEventListener('pointermove', onPointerMove)
        window.removeEventListener('pointerdown', onPointerDown)
      }
      gl.deleteVertexArray(vao)
      gl.deleteProgram(program)
      gl.deleteShader(vs)
      gl.deleteShader(fs)
    }
  }, [interactive, still, ignite])

  if (fallback) {
    return <DarkMatterFallback className={className} />
  }

  return (
    <canvas
      ref={canvasRef}
      aria-hidden
      className={cn('pointer-events-none block h-full w-full', className)}
    />
  )
}
