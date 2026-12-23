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

const canvasRef = ref<HTMLCanvasElement | null>(null);
const { isDark } = useTheme();

let rafId = 0;
let width = 0;
let height = 0;
let dpr = 1;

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

function createParticles(): void {
  particles.length = 0;
  const targetCount = Math.min(78, Math.max(34, Math.floor((width * height) / 21000)));
  for (let i = 0; i < targetCount; i++) {
    const baseVx = (Math.random() - 0.5) * 0.42;
    const baseVy = (Math.random() - 0.5) * 0.42;
    particles.push({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: baseVx,
      vy: baseVy,
      baseVx,
      baseVy,
      r: 1.4 + Math.random() * 1.6,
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
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.floor(width * dpr);
  canvas.height = Math.floor(height * dpr);
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  createParticles();
}

function spawnSpark(x: number, y: number, vx: number, vy: number, r = 1.6): void {
  if (sparks.length > 90) sparks.shift();
  sparks.push({
    x,
    y,
    vx,
    vy,
    r,
    life: 0,
    maxLife: 28 + Math.random() * 18,
    tint: Math.floor(Math.random() * 3),
  });
}

function onMouseMove(e: MouseEvent): void {
  const nx = e.clientX;
  const ny = e.clientY;

  if (mouse.active) {
    const dx = nx - mouse.lastX;
    const dy = ny - mouse.lastY;
    const speed = Math.hypot(dx, dy);
    if (speed > 14) {
      spawnSpark(
        nx + (Math.random() - 0.5) * 8,
        ny + (Math.random() - 0.5) * 8,
        -dx * 0.04 + (Math.random() - 0.5) * 0.7,
        -dy * 0.04 + (Math.random() - 0.5) * 0.7,
        1.2 + Math.random() * 1.1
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

function onMouseDown(e: MouseEvent): void {
  const x = e.clientX;
  const y = e.clientY;
  ripples.push({
    x,
    y,
    radius: 4,
    maxRadius: 68,
    alpha: 0.45,
  });

  const count = 10;
  for (let i = 0; i < count; i++) {
    const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.35;
    const spd = 1.2 + Math.random() * 1.8;
    spawnSpark(x, y, Math.cos(angle) * spd, Math.sin(angle) * spd, 1.5 + Math.random());
  }
}

function renderFrame(): void {
  const canvas = canvasRef.value;
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  ctx.clearRect(0, 0, width, height);

  const dark = isDark.value;
  const palette = dark ? DARK_PALETTE : LIGHT_PALETTE;
  const linkColor = dark ? "56, 189, 248" : "2, 132, 199";
  const mouseLinkColor = dark ? "125, 211, 252" : "14, 165, 233";

  // 1) 鼠标位置环境柔光光晕
  if (mouse.active) {
    const aura = ctx.createRadialGradient(mouse.x, mouse.y, 0, mouse.x, mouse.y, 230);
    if (dark) {
      aura.addColorStop(0, "rgba(56, 189, 248, 0.11)");
      aura.addColorStop(0.5, "rgba(99, 102, 241, 0.05)");
      aura.addColorStop(1, "rgba(15, 23, 42, 0)");
    } else {
      aura.addColorStop(0, "rgba(14, 165, 233, 0.10)");
      aura.addColorStop(0.5, "rgba(99, 102, 241, 0.04)");
      aura.addColorStop(1, "rgba(248, 250, 252, 0)");
    }
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(mouse.x, mouse.y, 230, 0, Math.PI * 2);
    ctx.fill();
  }

  // 2) 更新并绘制背景星座粒子与鼠标引力场交互
  const connectDist = 132;
  const mouseDistLimit = 185;

  for (let i = 0; i < particles.length; i++) {
    const p = particles[i]!;
    p.phase += 0.02;

    if (mouse.active) {
      const dx = mouse.x - p.x;
      const dy = mouse.y - p.y;
      const dist = Math.hypot(dx, dy);

      if (dist > 1 && dist < mouseDistLimit) {
        const nx = dx / dist;
        const ny = dy / dist;
        // 外圈轻柔吸引 + 切向微旋，内圈弹性缓冲防止聚成一点
        if (dist > 68) {
          const pull = ((mouseDistLimit - dist) / mouseDistLimit) * 0.022;
          p.vx += (nx + -ny * 0.35) * pull;
          p.vy += (ny + nx * 0.35) * pull;
        } else {
          const push = ((68 - dist) / 68) * 0.04;
          p.vx -= nx * push;
          p.vy -= ny * push;
        }

        // 绘制鼠标与邻近粒子的能量连线
        const lineAlpha = (1 - dist / mouseDistLimit) * (dark ? 0.38 : 0.3);
        ctx.strokeStyle = `rgba(${mouseLinkColor}, ${lineAlpha.toFixed(3)})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(mouse.x, mouse.y);
        ctx.stroke();
      }
    }

    // 速度阻尼平滑回归基础漂移速度
    p.vx += (p.baseVx - p.vx) * 0.03;
    p.vy += (p.baseVy - p.vy) * 0.03;
    p.x += p.vx;
    p.y += p.vy;

    // 边界环绕
    if (p.x < -15) p.x = width + 15;
    else if (p.x > width + 15) p.x = -15;
    if (p.y < -15) p.y = height + 15;
    else if (p.y > height + 15) p.y = -15;

    // 粒子间星座连线
    for (let j = i + 1; j < particles.length; j++) {
      const q = particles[j]!;
      const dx = p.x - q.x;
      const dy = p.y - q.y;
      if (Math.abs(dx) > connectDist || Math.abs(dy) > connectDist) continue;
      const dist = Math.hypot(dx, dy);
      if (dist < connectDist) {
        const alpha = (1 - dist / connectDist) * (dark ? 0.18 : 0.14);
        ctx.strokeStyle = `rgba(${linkColor}, ${alpha.toFixed(3)})`;
        ctx.lineWidth = 0.75;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(q.x, q.y);
        ctx.stroke();
      }
    }

    // 粒子本体呼吸闪烁
    const rgb = palette[p.tint] ?? palette[0]!;
    const twinkle = 0.55 + Math.sin(p.phase) * 0.25;
    const baseAlpha = (dark ? 0.65 : 0.5) * twinkle;
    ctx.fillStyle = `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${baseAlpha.toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }

  // 3) 鼠标移动星尘拖尾与点击迸发微粒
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
    ctx.fillStyle = `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${(progress * (dark ? 0.75 : 0.6)).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r * progress, 0, Math.PI * 2);
    ctx.fill();
  }

  // 4) 点击扩散水波纹环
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

  rafId = window.requestAnimationFrame(renderFrame);
}

function onVisibilityChange(): void {
  if (document.hidden) {
    if (rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    }
  } else if (!rafId) {
    rafId = window.requestAnimationFrame(renderFrame);
  }
}

function onWindowMouseOut(e: MouseEvent): void {
  if (!e.relatedTarget) onMouseLeave();
}

onMounted(() => {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    return;
  }
  resizeCanvas();
  window.addEventListener("resize", resizeCanvas, { passive: true });
  window.addEventListener("mousemove", onMouseMove, { passive: true });
  window.addEventListener("mouseout", onWindowMouseOut, { passive: true });
  window.addEventListener("mousedown", onMouseDown, { passive: true });
  document.addEventListener("visibilitychange", onVisibilityChange);
  rafId = window.requestAnimationFrame(renderFrame);
});

onUnmounted(() => {
  if (rafId) window.cancelAnimationFrame(rafId);
  window.removeEventListener("resize", resizeCanvas);
  window.removeEventListener("mousemove", onMouseMove);
  window.removeEventListener("mouseout", onWindowMouseOut);
  window.removeEventListener("mousedown", onMouseDown);
  document.removeEventListener("visibilitychange", onVisibilityChange);
});
</script>

<template>
  <canvas
    ref="canvasRef"
    class="pointer-events-none fixed inset-0 z-0 h-full w-full"
    aria-hidden="true"
  />
</template>
