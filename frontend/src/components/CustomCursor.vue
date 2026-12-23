<script setup lang="ts">
import { onMounted, onUnmounted, ref } from "vue";

type CursorMode = "default" | "pointer" | "text";

const enabled = ref(false);
const visible = ref(false);
const pressed = ref(false);
const mode = ref<CursorMode>("default");

const dotRef = ref<HTMLDivElement | null>(null);
const ringRef = ref<HTMLDivElement | null>(null);

let rafId = 0;
let mx = -100;
let my = -100;
let rx = -100;
let ry = -100;

const TEXT_SELECTOR =
  'input[type="text"], input[type="password"], input[type="url"], input[type="search"], input[type="email"], input[type="number"], input[type="date"], textarea, [contenteditable="true"]';
const POINTER_SELECTOR =
  'a, button, select, summary, label, input[type="range"], input[type="checkbox"], input[type="radio"], [role="button"], .cursor-pointer';

function detectMode(target: EventTarget | null): CursorMode {
  if (!(target instanceof Element)) return "default";
  if (target.closest(TEXT_SELECTOR)) return "text";
  if (target.closest(POINTER_SELECTOR)) return "pointer";
  return "default";
}

function onMouseMove(e: MouseEvent): void {
  mx = e.clientX;
  my = e.clientY;
  if (!visible.value) {
    rx = mx;
    ry = my;
    visible.value = true;
  }
  mode.value = detectMode(e.target);
}

function onMouseDown(): void {
  pressed.value = true;
}

function onMouseUp(): void {
  pressed.value = false;
}

function onMouseOut(e: MouseEvent): void {
  if (!e.relatedTarget) {
    visible.value = false;
  }
}

function tick(): void {
  rx += (mx - rx) * 0.22;
  ry += (my - ry) * 0.22;

  if (dotRef.value) {
    dotRef.value.style.transform = `translate3d(${mx}px, ${my}px, 0) translate(-50%, -50%)`;
  }
  if (ringRef.value) {
    ringRef.value.style.transform = `translate3d(${rx.toFixed(2)}px, ${ry.toFixed(2)}px, 0) translate(-50%, -50%)`;
  }
  rafId = window.requestAnimationFrame(tick);
}

onMounted(() => {
  const isFinePointer = window.matchMedia("(pointer: fine)").matches;
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!isFinePointer || reducedMotion) return;

  enabled.value = true;
  document.documentElement.classList.add("custom-cursor-enabled");

  window.addEventListener("mousemove", onMouseMove, { passive: true });
  window.addEventListener("mousedown", onMouseDown, { passive: true });
  window.addEventListener("mouseup", onMouseUp, { passive: true });
  window.addEventListener("mouseout", onMouseOut, { passive: true });
  rafId = window.requestAnimationFrame(tick);
});

onUnmounted(() => {
  document.documentElement.classList.remove("custom-cursor-enabled");
  if (rafId) window.cancelAnimationFrame(rafId);
  window.removeEventListener("mousemove", onMouseMove);
  window.removeEventListener("mousedown", onMouseDown);
  window.removeEventListener("mouseup", onMouseUp);
  window.removeEventListener("mouseout", onMouseOut);
});
</script>

<template>
  <Teleport to="body">
    <div
      v-if="enabled"
      class="pointer-events-none fixed inset-0 z-[10000] overflow-hidden transition-opacity duration-200"
      :class="visible ? 'opacity-100' : 'opacity-0'"
      aria-hidden="true"
    >
      <!-- 外层弹簧跟随磁性光环 -->
      <div
        ref="ringRef"
        class="fixed left-0 top-0 will-change-transform"
      >
        <div
          class="transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]"
          :class="[
            mode === 'pointer'
              ? 'h-11 w-11 rounded-full border-2 border-sky-500/75 bg-sky-400/15 shadow-[0_0_20px_rgba(14,165,233,0.35)] dark:border-sky-400/80 dark:bg-sky-400/15'
              : mode === 'text'
                ? 'h-7 w-3 rounded-full border border-sky-500/45 bg-sky-400/10'
                : 'h-8 w-8 rounded-full border border-sky-500/55 bg-sky-500/5 shadow-[0_0_12px_rgba(14,165,233,0.18)] dark:border-sky-400/50',
            pressed ? 'scale-75 border-indigo-500 bg-indigo-500/20' : 'scale-100',
          ]"
        />
      </div>

      <!-- 内层零延迟精准光标核 -->
      <div
        ref="dotRef"
        class="fixed left-0 top-0 will-change-transform"
      >
        <div
          class="transition-all duration-150 ease-out"
          :class="[
            mode === 'text'
              ? 'h-5 w-[2px] rounded-full bg-sky-600 shadow-[0_0_8px_rgba(14,165,233,0.8)] dark:bg-sky-400'
              : mode === 'pointer'
                ? 'h-1.5 w-1.5 rounded-full bg-sky-600 shadow-[0_0_10px_rgba(14,165,233,0.9)] dark:bg-sky-300'
                : 'h-2 w-2 rounded-full bg-gradient-to-br from-sky-500 to-indigo-600 shadow-[0_0_10px_rgba(14,165,233,0.85)] dark:from-sky-300 dark:to-indigo-400',
            pressed ? 'scale-125' : 'scale-100',
          ]"
        />
      </div>
    </div>
  </Teleport>
</template>
