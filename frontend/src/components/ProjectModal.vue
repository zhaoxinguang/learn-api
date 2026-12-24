<script setup lang="ts">
import { X } from "lucide-vue-next";
import { nextTick, onMounted, onUnmounted, reactive, ref, watch } from "vue";
import type { ProjectOut, ProjectPayload, ProjectStatus } from "@/types/api";
import { PROJECT_STATUS_META } from "@/utils/format";

const props = defineProps<{
  open: boolean;
  editing?: ProjectOut | null;
  submitting?: boolean;
}>();

const emit = defineEmits<{
  close: [];
  submit: [payload: ProjectPayload];
}>();

const statuses: ProjectStatus[] = ["planning", "active", "paused", "completed", "archived"];
const nameInputRef = ref<HTMLInputElement | null>(null);

const form = reactive<{
  name: string;
  description: string;
  status: ProjectStatus;
  repo_url: string;
  target_date: string;
}>({
  name: "",
  description: "",
  status: "active",
  repo_url: "",
  target_date: "",
});

watch(
  () => [props.open, props.editing] as const,
  ([isOpen, editing]) => {
    if (!isOpen) return;
    if (editing) {
      form.name = editing.name;
      form.description = editing.description;
      form.status = editing.status;
      form.repo_url = editing.repo_url || "";
      form.target_date = editing.target_date || "";
    } else {
      form.name = "";
      form.description = "";
      form.status = "active";
      form.repo_url = "";
      form.target_date = "";
    }
    void nextTick(() => nameInputRef.value?.focus());
  },
  { immediate: true }
);

function onKeydown(e: KeyboardEvent): void {
  if (props.open && e.key === "Escape") {
    emit("close");
  }
}

onMounted(() => window.addEventListener("keydown", onKeydown));
onUnmounted(() => window.removeEventListener("keydown", onKeydown));

function handleSubmit(): void {
  if (!form.name.trim()) return;
  emit("submit", {
    name: form.name.trim(),
    description: form.description.trim(),
    status: form.status,
    repo_url: form.repo_url.trim() || null,
    target_date: form.target_date || null,
  });
}
</script>

<template>
  <Teleport to="body">
    <Transition name="modal-fade">
      <div
        v-if="open"
        class="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/60 p-4"
        @click.self="emit('close')"
      >
        <div
          class="modal-panel w-full max-w-lg rounded-2xl border border-slate-200/85 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900"
        >
          <div class="flex items-center justify-between">
            <h2 class="text-lg font-semibold text-slate-900 dark:text-white">
              {{ editing ? "编辑项目" : "新建项目" }}
            </h2>
            <button
              type="button"
              class="rounded-xl p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 active:scale-90 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              @click="emit('close')"
            >
              <X class="h-5 w-5" />
            </button>
          </div>

          <form class="mt-5 space-y-4" @submit.prevent="handleSubmit">
            <div>
              <label class="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
                项目名称 <span class="text-rose-500">*</span>
              </label>
              <input
                ref="nameInputRef"
                v-model="form.name"
                type="text"
                required
                maxlength="100"
                placeholder="例如：learn-api 全栈演进"
                class="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition-colors duration-150 focus:border-sky-500 focus:ring-3 focus:ring-sky-500/15 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>

            <div>
              <label class="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
                项目简介 / 目标
              </label>
              <textarea
                v-model="form.description"
                rows="3"
                maxlength="2000"
                placeholder="记录项目目标、核心技术栈或里程碑规划…"
                class="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition-colors duration-150 focus:border-sky-500 focus:ring-3 focus:ring-sky-500/15 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>

            <div>
              <label class="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
                当前状态
              </label>
              <div class="flex flex-wrap gap-1.5">
                <button
                  v-for="st in statuses"
                  :key="st"
                  type="button"
                  class="inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium transition-all active:scale-95"
                  :class="
                    form.status === st
                      ? 'bg-sky-600 text-white shadow-sm shadow-sky-600/25'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                  "
                  @click="form.status = st"
                >
                  <span
                    class="h-1.5 w-1.5 rounded-full"
                    :class="form.status === st ? 'bg-white' : PROJECT_STATUS_META[st].dotClass"
                  />
                  {{ PROJECT_STATUS_META[st].label }}
                </button>
              </div>
            </div>

            <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label class="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
                  目标完成日期
                </label>
                <input
                  v-model="form.target_date"
                  type="date"
                  class="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition-colors duration-150 focus:border-sky-500 focus:ring-3 focus:ring-sky-500/15 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>

              <div>
                <label class="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
                  代码仓库链接（可选）
                </label>
                <input
                  v-model="form.repo_url"
                  type="url"
                  maxlength="255"
                  placeholder="https://github.com/..."
                  class="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition-colors duration-150 focus:border-sky-500 focus:ring-3 focus:ring-sky-500/15 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>
            </div>

            <div class="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                class="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100 active:scale-[0.97] dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                @click="emit('close')"
              >
                取消
              </button>
              <button
                type="submit"
                :disabled="submitting || !form.name.trim()"
                class="rounded-xl bg-gradient-to-r from-sky-600 to-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm shadow-sky-600/25 transition hover:from-sky-500 hover:to-indigo-500 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {{ submitting ? "保存中…" : editing ? "保存修改" : "创建项目" }}
              </button>
            </div>
          </form>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>
