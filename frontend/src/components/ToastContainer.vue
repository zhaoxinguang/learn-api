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
  <div class="fixed bottom-4 right-4 z-50 flex w-full max-w-sm flex-col gap-2 px-4 sm:px-0">
    <div
      v-for="item in toast.items"
      :key="item.id"
      class="flex items-start gap-3 rounded-xl border p-3.5 shadow-lg backdrop-blur transition-all"
      :class="{
        'border-emerald-200 bg-white/95 text-slate-900 dark:border-emerald-900 dark:bg-slate-900/95 dark:text-slate-100':
          item.kind === 'success',
        'border-rose-200 bg-white/95 text-slate-900 dark:border-rose-900 dark:bg-slate-900/95 dark:text-slate-100':
          item.kind === 'error',
        'border-sky-200 bg-white/95 text-slate-900 dark:border-sky-900 dark:bg-slate-900/95 dark:text-slate-100':
          item.kind === 'info',
      }"
    >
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
          class="mt-1.5 inline-flex items-center gap-1 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
          @click="copyRequestId(item.requestId)"
        >
          <span>req: {{ item.requestId.slice(0, 12) }}…</span>
          <Copy class="h-3 w-3" />
        </button>
      </div>

      <button
        type="button"
        class="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
        @click="toast.remove(item.id)"
      >
        <X class="h-4 w-4" />
      </button>
    </div>
  </div>
</template>
