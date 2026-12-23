<script setup lang="ts">
import { AlertTriangle, HelpCircle } from "lucide-vue-next";
import { onMounted, onUnmounted } from "vue";
import { useConfirmStore } from "@/stores/confirm";

const confirmStore = useConfirmStore();

function onKeydown(e: KeyboardEvent): void {
  if (!confirmStore.open) return;
  if (e.key === "Escape") {
    confirmStore.settle(false);
  }
}

onMounted(() => window.addEventListener("keydown", onKeydown));
onUnmounted(() => window.removeEventListener("keydown", onKeydown));
</script>

<template>
  <Teleport to="body">
    <Transition name="modal-fade">
      <div
        v-if="confirmStore.open"
        class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-sm"
        @click.self="confirmStore.settle(false)"
      >
        <div
          class="modal-panel w-full max-w-md rounded-2xl border border-slate-200/80 bg-white/95 p-6 shadow-2xl backdrop-blur dark:border-slate-800 dark:bg-slate-900/95"
        >
          <div class="flex items-start gap-3.5">
            <div
              class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
              :class="
                confirmStore.options.danger
                  ? 'bg-rose-100 text-rose-600 dark:bg-rose-950/70 dark:text-rose-400'
                  : 'bg-sky-100 text-sky-600 dark:bg-sky-950/70 dark:text-sky-400'
              "
            >
              <AlertTriangle v-if="confirmStore.options.danger" class="h-5 w-5" />
              <HelpCircle v-else class="h-5 w-5" />
            </div>

            <div class="min-w-0 flex-1">
              <h3 class="text-base font-semibold text-slate-900 dark:text-white">
                {{ confirmStore.options.title }}
              </h3>
              <p class="mt-1.5 text-sm leading-relaxed text-slate-500 dark:text-slate-400">
                {{ confirmStore.options.description }}
              </p>
            </div>
          </div>

          <div class="mt-6 flex justify-end gap-2.5">
            <button
              type="button"
              class="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100 active:scale-[0.97] dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              @click="confirmStore.settle(false)"
            >
              {{ confirmStore.options.cancelText }}
            </button>
            <button
              type="button"
              class="rounded-xl px-4 py-2 text-sm font-semibold text-white shadow-sm transition active:scale-[0.97]"
              :class="
                confirmStore.options.danger
                  ? 'bg-rose-600 hover:bg-rose-500 shadow-rose-600/20'
                  : 'bg-sky-600 hover:bg-sky-500 shadow-sky-600/20'
              "
              @click="confirmStore.settle(true)"
            >
              {{ confirmStore.options.confirmText }}
            </button>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>
