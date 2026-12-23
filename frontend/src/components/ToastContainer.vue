<script setup lang="ts">
import { CheckCircle2, Copy, Info, X, XCircle } from "lucide-vue-next";
import { useToastStore } from "@/stores/toast";

const toast = useToastStore();

async function copyRequestId(requestId: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(requestId);
    toast.info(`已复制 Request-ID: ${requestId}`);
  } catch {
    // 忽略无剪贴板权限时的错误
  }
}
</script>

<template>
  <Teleport to="body">
    <div
      class="pointer-events-none fixed bottom-4 right-4 z-50 flex w-full max-w-sm flex-col gap-2.5 px-4 sm:px-0"
    >
      <TransitionGroup name="toast-stack" tag="div" class="relative flex flex-col gap-2.5">
        <div
          v-for="item in toast.items"
          :key="item.id"
          class="pointer-events-auto relative overflow-hidden rounded-2xl border p-3.5 shadow-xl backdrop-blur-md"
          :class="{
            'border-emerald-200/90 bg-white/92 text-slate-900 dark:border-emerald-900/80 dark:bg-slate-900/92 dark:text-slate-100':
              item.kind === 'success',
            'border-rose-200/90 bg-white/92 text-slate-900 dark:border-rose-900/80 dark:bg-slate-900/92 dark:text-slate-100':
              item.kind === 'error',
            'border-sky-200/90 bg-white/92 text-slate-900 dark:border-sky-900/80 dark:bg-slate-900/92 dark:text-slate-100':
              item.kind === 'info',
          }"
        >
          <div class="flex items-start gap-3">
            <CheckCircle2
              v-if="item.kind === 'success'"
              class="mt-0.5 h-5 w-5 shrink-0 text-emerald-500"
            />
            <XCircle
              v-else-if="item.kind === 'error'"
              class="mt-0.5 h-5 w-5 shrink-0 text-rose-500"
            />
            <Info v-else class="mt-0.5 h-5 w-5 shrink-0 text-sky-500" />

            <div class="min-w-0 flex-1 text-sm">
              <p class="font-medium leading-snug break-words">{{ item.message }}</p>
              <button
                v-if="item.requestId"
                type="button"
                class="mt-1.5 inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] text-slate-600 transition hover:bg-slate-200 active:scale-95 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                @click="copyRequestId(item.requestId)"
              >
                <span>req: {{ item.requestId.slice(0, 12) }}…</span>
                <Copy class="h-3 w-3" />
              </button>
            </div>

            <button
              type="button"
              class="rounded-lg p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 active:scale-90 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              @click="toast.remove(item.id)"
            >
              <X class="h-4 w-4" />
            </button>
          </div>

          <div
            class="toast-timer-bar absolute bottom-0 left-0 h-0.5 w-full opacity-75"
            :class="{
              'bg-emerald-500': item.kind === 'success',
              'bg-rose-500': item.kind === 'error',
              'bg-sky-500': item.kind === 'info',
            }"
            :style="{ animationDuration: `${item.durationMs}ms` }"
          />
        </div>
      </TransitionGroup>
    </div>
  </Teleport>
</template>
