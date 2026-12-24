<script setup lang="ts">
import { onMounted, onUnmounted, ref } from "vue";
import { useTheme } from "@/composables/useTheme";

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  baseVx: number;
  baseVy: number;
  r: number;
  phase: number;
  tint: number; // 0 = sky, 1 = indigo, 2 = emerald
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  life: number;
  maxLife: number;
  tint: number;
}

interface ClickRipple {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  alpha: number;
}

const TEXT_INPUT_SELECTOR =
  'input:not([type="checkbox"]):not([type="radio"]):not([type="range"]):not([type="button"]):not([type="submit"]), textarea, [contenteditable="true"]';

const canvasRef = ref<HTMLCanvasElement | null>(null);
const { isDark } = useTheme();

let rafId = 0;
let width = 0;
let height = 0;
let typingPaused = false;

const particles: Particle[] = [];
const sparks: Spark[] = [];
const ripples: ClickRipple[] = [];

const mouse = {
  x: -9999,
  y: -9999,
  lastX: -9999,
  lastY: -9999,
  active: false,
};

const DARK_PALETTE: ReadonlyArray<readonly [number, number, number]> = [
  [56, 189, 248],  // sky-400
  [129, 140, 248], // indigo-400
  [52, 211, 153],  // emerald-400
];

const LIGHT_PALETTE: ReadonlyArray<readonly [number, number, number]> = [
  [2, 132, 199],   // sky-600
  [79, 70, 229],   // indigo-600
  [5, 150, 105],   // emerald-600
];

function isTypingElement(el: Element | null): boolean {
  return Boolean(el && el.matches(TEXT_INPUT_SELECTOR));
}

function stopLoop(): void {
  if (rafId) {
    window.cancelAnimationFrame(rafId);
    rafId = 0;
  }
}

function startLoopIfAllowed(): void {
  if (!rafId && !document.hidden && !typingPaused) {
    rafId = window.requestAnimationFrame(renderFrame);
  }
}

function createParticles(): void {
  particles.length = 0;
  const targetCount = Math.min(58, Math.max(26, Math.floor((width * height) / 28000)));
  for (let i = 0; i < targetCount; i++) {
    const baseVx = (Math.random() - 0.5) * 0.4;
    const baseVy = (Math.random() - 0.5) * 0.4;
    particles.push({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: baseVx,
      vy: baseVy,
      baseVx,
      baseVy,
      r: 1.4 + Math.random() * 1.5,
      phase: Math.random() * Math.PI * 2,
      tint: i % 5 === 0 ? 2 : i % 2,
    });
  }
}

function resizeCanvas(): void {
  const canvas = canvasRef.value;
  if (!canvas) return;
  width = window.innerWidth;
  height = window.innerHeight;
  canvas.width = width;
  canvas.height = height;
  createParticles();
  if (typingPaused) {
    drawSingleStaticFrame();
  }
}

function spawnSpark(x: number, y: number, vx: number, vy: number, r = 1.6): void {
  if (sparks.length > 80) sparks.shift();
  sparks.push({
    x,
    y,
    vx,
    vy,
    r,
    life: 0,
    maxLife: 26 + Math.random() * 16,
    tint: Math.floor(Math.random() * 3),
  });
}

function onMouseMove(e: MouseEvent): void {
  if (typingPaused) return;
  const nx = e.clientX;
  const ny = e.clientY;

  if (mouse.active) {
    const dx = nx - mouse.lastX;
    const dy = ny - mouse.lastY;
    const speed = Math.hypot(dx, dy);
    if (speed > 15) {
      spawnSpark(
        nx + (Math.random() - 0.5) * 8,
        ny + (Math.random() - 0.5) * 8,
        -dx * 0.04 + (Math.random() - 0.5) * 0.7,
        -dy * 0.04 + (Math.random() - 0.5) * 0.7,
        1.2 + Math.random() * 1.0
      );
    }
  }

  mouse.x = nx;
  mouse.y = ny;
  mouse.lastX = nx;
  mouse.lastY = ny;
  mouse.active = true;
}

function onMouseLeave(): void {
  mouse.active = false;
  mouse.x = -9999;
  mouse.y = -9999;
}

function onWindowMouseOut(e: MouseEvent): void {
  if (!e.relatedTarget) onMouseLeave();
}

function onMouseDown(e: MouseEvent): void {
  if (typingPaused) return;
  const x = e.clientX;
  const y = e.clientY;
  ripples.push({
    x,
    y,
    radius: 4,
    maxRadius: 64,
    alpha: 0.42,
  });

  const count = 9;
  for (let i = 0; i < count; i++) {
    const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.35;
    const spd = 1.2 + Math.random() * 1.7;
    spawnSpark(x, y, Math.cos(angle) * spd, Math.sin(angle) * spd, 1.4 + Math.random());
  }
}

function drawParticles(stepPhysics: boolean): void {
  const canvas = canvasRef.value;
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  ctx.clearRect(0, 0, width, height);

  const dark = isDark.value;
  const palette = dark ? DARK_PALETTE : LIGHT_PALETTE;
  const linkColor = dark ? "56, 189, 248" : "2, 132, 199";
  const mouseLinkColor = dark ? "125, 211, 252" : "14, 165, 233";

  if (stepPhysics && mouse.active) {
    const aura = ctx.createRadialGradient(mouse.x, mouse.y, 0, mouse.x, mouse.y, 220);
    if (dark) {
      aura.addColorStop(0, "rgba(56, 189, 248, 0.10)");
      aura.addColorStop(0.5, "rgba(99, 102, 241, 0.04)");
      aura.addColorStop(1, "rgba(15, 23, 42, 0)");
    } else {
      aura.addColorStop(0, "rgba(14, 165, 233, 0.09)");
      aura.addColorStop(0.5, "rgba(99, 102, 241, 0.035)");
      aura.addColorStop(1, "rgba(248, 250, 252, 0)");
    }
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(mouse.x, mouse.y, 220, 0, Math.PI * 2);
    ctx.fill();
  }

  const connectDist = 126;
  const connectDistSq = connectDist * connectDist;
  const mouseDistLimit = 175;
  const mouseDistLimitSq = mouseDistLimit * mouseDistLimit;

  for (let i = 0; i < particles.length; i++) {
    const p = particles[i]!;
    if (stepPhysics) {
      p.phase += 0.02;

      if (mouse.active) {
        const dx = mouse.x - p.x;
        const dy = mouse.y - p.y;
        const dSq = dx * dx + dy * dy;

        if (dSq > 1 && dSq < mouseDistLimitSq) {
          const dist = Math.sqrt(dSq);
          const nx = dx / dist;
          const ny = dy / dist;
          if (dist > 68) {
            const pull = ((mouseDistLimit - dist) / mouseDistLimit) * 0.022;
            p.vx += (nx + -ny * 0.35) * pull;
            p.vy += (ny + nx * 0.35) * pull;
          } else {
            const push = ((68 - dist) / 68) * 0.04;
            p.vx -= nx * push;
            p.vy -= ny * push;
          }

          const lineAlpha = (1 - dist / mouseDistLimit) * (dark ? 0.36 : 0.28);
          ctx.strokeStyle = `rgba(${mouseLinkColor}, ${lineAlpha.toFixed(3)})`;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(mouse.x, mouse.y);
          ctx.stroke();
        }
      }

      p.vx += (p.baseVx - p.vx) * 0.03;
      p.vy += (p.baseVy - p.vy) * 0.03;
      p.x += p.vx;
      p.y += p.vy;

      if (p.x < -15) p.x = width + 15;
      else if (p.x > width + 15) p.x = -15;
      if (p.y < -15) p.y = height + 15;
      else if (p.y > height + 15) p.y = -15;
    }

    for (let j = i + 1; j < particles.length; j++) {
      const q = particles[j]!;
      const dx = p.x - q.x;
      const dy = p.y - q.y;
      const dSq = dx * dx + dy * dy;
      if (dSq < connectDistSq) {
        const alpha = (1 - Math.sqrt(dSq) / connectDist) * (dark ? 0.17 : 0.13);
        ctx.strokeStyle = `rgba(${linkColor}, ${alpha.toFixed(3)})`;
        ctx.lineWidth = 0.75;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(q.x, q.y);
        ctx.stroke();
      }
    }

    const rgb = palette[p.tint] ?? palette[0]!;
    const twinkle = 0.55 + Math.sin(p.phase) * 0.25;
    const baseAlpha = (dark ? 0.62 : 0.48) * twinkle;
    ctx.fillStyle = `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${baseAlpha.toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }

  if (!stepPhysics) return;

  for (let i = sparks.length - 1; i >= 0; i--) {
    const s = sparks[i]!;
    s.life += 1;
    if (s.life >= s.maxLife) {
      sparks.splice(i, 1);
      continue;
    }
    s.x += s.vx;
    s.y += s.vy;
    s.vx *= 0.95;
    s.vy *= 0.95;
    const progress = 1 - s.life / s.maxLife;
    const rgb = palette[s.tint] ?? palette[0]!;
    ctx.fillStyle = `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${(progress * (dark ? 0.72 : 0.58)).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r * progress, 0, Math.PI * 2);
    ctx.fill();
  }

  for (let i = ripples.length - 1; i >= 0; i--) {
    const rp = ripples[i]!;
    rp.radius += (rp.maxRadius - rp.radius) * 0.14;
    rp.alpha *= 0.9;
    if (rp.alpha < 0.015) {
      ripples.splice(i, 1);
      continue;
    }
    ctx.strokeStyle = `rgba(${mouseLinkColor}, ${rp.alpha.toFixed(3)})`;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(rp.x, rp.y, rp.radius, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawSingleStaticFrame(): void {
  drawParticles(false);
}

function renderFrame(): void {
  if (typingPaused || document.hidden) {
    rafId = 0;
    return;
  }
  drawParticles(true);
  rafId = window.requestAnimationFrame(renderFrame);
}

function onFocusIn(e: FocusEvent): void {
  if (isTypingElement(e.target instanceof Element ? e.target : null)) {
    typingPaused = true;
    stopLoop();
  }
}

function onFocusOut(): void {
  queueMicrotask(() => {
    if (!isTypingElement(document.activeElement)) {
      typingPaused = false;
      startLoopIfAllowed();
    }
  });
}

function onVisibilityChange(): void {
  if (document.hidden) {
    stopLoop();
  } else {
    startLoopIfAllowed();
  }
}

onMounted(() => {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    return;
  }
  resizeCanvas();
  typingPaused = isTypingElement(document.activeElement);
  window.addEventListener("resize", resizeCanvas, { passive: true });
  window.addEventListener("mousemove", onMouseMove, { passive: true });
  window.addEventListener("mouseout", onWindowMouseOut, { passive: true });
  window.addEventListener("mousedown", onMouseDown, { passive: true });
  document.addEventListener("focusin", onFocusIn, { passive: true });
  document.addEventListener("focusout", onFocusOut, { passive: true });
  document.addEventListener("visibilitychange", onVisibilityChange);
  if (typingPaused) {
    drawSingleStaticFrame();
  } else {
    startLoopIfAllowed();
  }
});

onUnmounted(() => {
  stopLoop();
  window.removeEventListener("resize", resizeCanvas);
  window.removeEventListener("mousemove", onMouseMove);
  window.removeEventListener("mouseout", onWindowMouseOut);
  window.removeEventListener("mousedown", onMouseDown);
  document.removeEventListener("focusin", onFocusIn);
  document.removeEventListener("focusout", onFocusOut);
  document.removeEventListener("visibilitychange", onVisibilityChange);
});
</script>

<template>
  <!-- 静态零开销环境渐变底色（替代耗费 GPU 的动态 blur-3xl 极光块） -->
  <div
    class="pointer-events-none fixed inset-0 z-0 bg-[radial-gradient(ellipse_80%_50%_at_15%_-10%,rgba(14,165,233,0.11),transparent),radial-gradient(ellipse_70%_50%_at_85%_105%,rgba(99,102,241,0.09),transparent)] dark:bg-[radial-gradient(ellipse_80%_50%_at_15%_-10%,rgba(56,189,248,0.09),transparent),radial-gradient(ellipse_70%_50%_at_85%_105%,rgba(99,102,241,0.08),transparent)]"
    aria-hidden="true"
  />
  <canvas
    ref="canvasRef"
    class="pointer-events-none fixed inset-0 z-0 h-full w-full"
    aria-hidden="true"
  />
</template>
