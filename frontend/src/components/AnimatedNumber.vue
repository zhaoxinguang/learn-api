<script setup lang="ts">
import { onUnmounted, ref, watch } from "vue";

const props = withDefaults(
  defineProps<{
    value: number | null | undefined;
    suffix?: string;
    duration?: number;
    placeholder?: string;
  }>(),
  {
    suffix: "",
    duration: 520,
    placeholder: "-",
  }
);

const display = ref<number>(typeof props.value === "number" ? props.value : 0);
let rafId: number | undefined;

watch(
  () => props.value,
  (target) => {
    if (rafId) cancelAnimationFrame(rafId);
    if (typeof target !== "number") return;

    const from = display.value;
    if (from === target) return;

    const start = performance.now();
    const tick = (now: number) => {
      const elapsed = now - start;
      const t = Math.min(1, elapsed / props.duration);
      const eased = 1 - Math.pow(1 - t, 3);
      display.value = Math.round(from + (target - from) * eased);
      if (t < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };
    rafId = requestAnimationFrame(tick);
  },
  { immediate: true }
);

onUnmounted(() => {
  if (rafId) cancelAnimationFrame(rafId);
});
</script>

<template>
  <span class="tabular-nums">
    <template v-if="typeof value === 'number'">{{ display }}{{ suffix }}</template>
    <template v-else>{{ placeholder }}</template>
  </span>
</template>
