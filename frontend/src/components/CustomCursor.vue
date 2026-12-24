<script setup lang="ts">
import { onMounted, onUnmounted, ref } from "vue";

type CursorMode = "default" | "pointer" | "text";

const enabled = ref(false);
const visible = ref(false);
const pressed = ref(false);
const typingFocused = ref(false);
const mode = ref<CursorMode>("default");

const haloRef = ref<HTMLDivElement | null>(null);

let rafId = 0;
let lastTime = 0;
let mx = -100;
let my = -100;
let hx = -100;
let hy = -100;
let lastTarget: EventTarget | null = null;

const TEXT_SELECTOR =
  'input:not([type="checkbox"]):not([type="radio"]):not([type="range"]):not([type="button"]):not([type="submit"]), textarea, [contenteditable="true"]';
const POINTER_SELECTOR =
  'a, button, select, summary, label, input[type="range"], input[type="checkbox"], input[type="radio"], [role="button"], .cursor-pointer';

function detectMode(target: EventTarget | null): CursorMode {
  if (!(target instanceof Element)) return "default";
  if (target.closest(TEXT_SELECTOR)) return "text";
  if (target.closest(POINTER_SELECTOR)) return "pointer";
  return "default";
}

function updateHaloNow(x: number, y: number): void {
  if (haloRef.value) {
    haloRef.value.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%)`;
  }
}

function tickHalo(now: number): void {
  if (typingFocused.value) {
    rafId = 0;
    lastTime = 0;
    return;
  }
  const dt = lastTime ? Math.min((now - lastTime) / 1000, 0.05) : 1 / 60;
  lastTime = now;

  const alpha = 1 - Math.exp(-52 * dt);
  hx += (mx - hx) * alpha;
  hy += (my - hy) * alpha;
  updateHaloNow(hx, hy);

  if (Math.abs(mx - hx) > 0.15 || Math.abs(my - hy) > 0.15) {
    rafId = window.requestAnimationFrame(tickHalo);
  } else {
    hx = mx;
    hy = my;
    updateHaloNow(hx, hy);
    rafId = 0;
    lastTime = 0;
  }
}

function onPointerMove(e: PointerEvent): void {
  if (typingFocused.value) return;
  if (e.pointerType && e.pointerType !== "mouse" && e.pointerType !== "pen") return;

  mx = e.clientX;
  my = e.clientY;

  if (!visible.value) {
    hx = mx;
    hy = my;
    updateHaloNow(hx, hy);
    visible.value = true;
  } else if (!rafId) {
    lastTime = 0;
    rafId = window.requestAnimationFrame(tickHalo);
  }

  if (e.target !== lastTarget) {
    lastTarget = e.target;
    mode.value = detectMode(e.target);
  }
}

function onPointerDown(): void {
  pressed.value = true;
}

function onPointerUp(): void {
  pressed.value = false;
}

function onMouseOut(e: MouseEvent): void {
  if (!e.relatedTarget) {
    visible.value = false;
  }
}

function onFocusIn(e: FocusEvent): void {
  if (e.target instanceof Element && e.target.matches(TEXT_SELECTOR)) {
    typingFocused.value = true;
    if (rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }
}

function onFocusOut(): void {
  queueMicrotask(() => {
    typingFocused.value = Boolean(
      document.activeElement && document.activeElement.matches(TEXT_SELECTOR)
    );
  });
}

onMounted(() => {
  const isFinePointer = window.matchMedia("(pointer: fine)").matches;
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!isFinePointer || reducedMotion) return;

  enabled.value = true;
  document.documentElement.classList.add("custom-cursor-enabled");

  window.addEventListener("pointermove", onPointerMove, { passive: true });
  window.addEventListener("pointerdown", onPointerDown, { passive: true });
  window.addEventListener("pointerup", onPointerUp, { passive: true });
  window.addEventListener("mouseout", onMouseOut, { passive: true });
  document.addEventListener("focusin", onFocusIn, { passive: true });
  document.addEventListener("focusout", onFocusOut, { passive: true });
});

onUnmounted(() => {
  document.documentElement.classList.remove("custom-cursor-enabled");
  if (rafId) window.cancelAnimationFrame(rafId);
  window.removeEventListener("pointermove", onPointerMove);
  window.removeEventListener("pointerdown", onPointerDown);
  window.removeEventListener("pointerup", onPointerUp);
  window.removeEventListener("mouseout", onMouseOut);
  document.removeEventListener("focusin", onFocusIn);
  document.removeEventListener("focusout", onFocusOut);
});
</script>

<template>
  <Teleport to="body">
    <div
      v-if="enabled"
      class="pointer-events-none fixed inset-0 z-[10000] overflow-hidden transition-opacity duration-150"
      :class="visible && !typingFocused ? 'opacity-100' : 'opacity-0'"
      aria-hidden="true"
    >
      <div ref="haloRef" class="fixed left-0 top-0 will-change-transform">
        <div
          class="h-7 w-7 rounded-full border border-sky-400/50 bg-sky-400/10 transition-[transform,opacity] duration-120 ease-out dark:border-sky-300/45"
          :class="[
            mode === 'pointer'
              ? 'scale-135 opacity-100'
              : mode === 'text'
                ? 'scale-50 opacity-0'
                : 'scale-85 opacity-55',
            pressed ? '!scale-70 opacity-95' : '',
          ]"
        />
      </div>
    </div>
  </Teleport>
</template>
