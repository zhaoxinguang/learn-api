<script setup lang="ts">
import { Check, FolderKanban, Pencil, Plus, Trash2, X } from "lucide-vue-next";
import { computed, nextTick, onMounted, ref, watch } from "vue";
import { RouterLink } from "vue-router";
import { projectsApi, todosApi } from "@/api/endpoints";
import { useToastStore } from "@/stores/toast";
import type { ProjectOut, TodoOut } from "@/types/api";
import { formatRelativeTime } from "@/utils/format";

const toast = useToastStore();

const projects = ref<ProjectOut[]>([]);
const todos = ref<TodoOut[]>([]);
const loading = ref(true);
const loadingMore = ref(false);
const nextCursor = ref<string | null>(null);
const hasMore = ref(false);

const doneFilter = ref<"all" | "open" | "done">("all");
const projectFilter = ref<number | "">("");

const newTitle = ref("");
const newProjectId = ref<number | "">("");
const creating = ref(false);

// 行内编辑状态
const editingId = ref<number | null>(null);
const editingTitle = ref("");
const editInputRef = ref<HTMLInputElement[] | null>(null);

const projectNameMap = computed(() => {
  const map = new Map<number, string>();
  for (const p of projects.value) {
    map.set(p.id, p.name);
  }
  return map;
});

async function loadTodos(reset = true): Promise<void> {
  if (reset) {
    loading.value = true;
  } else {
    if (!hasMore.value) return;
    loadingMore.value = true;
  }
  try {
    const doneParam = doneFilter.value === "all" ? null : doneFilter.value === "done";
    const page = await todosApi.listCursor({
      limit: 20,
      cursor: reset ? null : nextCursor.value,
      done: doneParam,
      project_id: projectFilter.value === "" ? null : projectFilter.value,
    });
    todos.value = reset ? page.items : [...todos.value, ...page.items];
    nextCursor.value = page.next_cursor;
    hasMore.value = page.has_more;
  } catch (err) {
    toast.error(err, "加载待办失败");
  } finally {
    loading.value = false;
    loadingMore.value = false;
  }
}

async function init(): Promise<void> {
  try {
    const res = await projectsApi.list({ limit: 100 });
    projects.value = res.items;
  } catch (err) {
    toast.error(err, "加载项目下拉选项失败");
  }
  await loadTodos(true);
}

watch([doneFilter, projectFilter], () => {
  void loadTodos(true);
});

async function handleCreate(): Promise<void> {
  if (!newTitle.value.trim() || creating.value) return;
  creating.value = true;
  try {
    const created = await todosApi.create({
      title: newTitle.value.trim(),
      project_id: newProjectId.value === "" ? null : newProjectId.value,
    });
    newTitle.value = "";
    toast.success("已添加待办");
    if (
      (doneFilter.value === "all" || doneFilter.value === "open") &&
      (projectFilter.value === "" || projectFilter.value === created.project_id)
    ) {
      todos.value = [created, ...todos.value];
    } else {
      await loadTodos(true);
    }
  } catch (err) {
    toast.error(err, "创建待办失败");
  } finally {
    creating.value = false;
  }
}

async function handleToggle(item: TodoOut): Promise<void> {
  try {
    const updated = await todosApi.update(item.id, { done: !item.done });
    item.done = updated.done;
  } catch (err) {
    toast.error(err, "更新待办失败");
  }
}

function startEdit(item: TodoOut): void {
  editingId.value = item.id;
  editingTitle.value = item.title;
  void nextTick(() => {
    editInputRef.value?.[0]?.focus();
    editInputRef.value?.[0]?.select();
  });
}

function cancelEdit(): void {
  editingId.value = null;
  editingTitle.value = "";
}

async function saveEdit(item: TodoOut): Promise<void> {
  if (editingId.value !== item.id) return;
  const trimmed = editingTitle.value.trim();
  if (!trimmed || trimmed === item.title) {
    cancelEdit();
    return;
  }
  try {
    const updated = await todosApi.update(item.id, { title: trimmed });
    item.title = updated.title;
    toast.success("待办已更新");
  } catch (err) {
    toast.error(err, "更新待办失败");
  } finally {
    cancelEdit();
  }
}

async function handleDelete(id: number): Promise<void> {
  try {
    await todosApi.remove(id);
    todos.value = todos.value.filter((t) => t.id !== id);
  } catch (err) {
    toast.error(err, "删除待办失败");
  }
}

onMounted(() => {
  void init();
});
</script>

<template>
  <div class="space-y-6">
    <!-- 快速新建条 -->
    <form
      class="flex flex-col gap-2.5 rounded-2xl border border-slate-200/85 bg-white/96 p-4 shadow-2xs sm:flex-row sm:items-center dark:border-slate-800/90 dark:bg-slate-900/94"
      @submit.prevent="handleCreate"
    >
      <input
        v-model="newTitle"
        type="text"
        maxlength="100"
        placeholder="添加一条新的待办任务…"
        class="min-w-0 flex-1 rounded-xl border border-slate-300/90 bg-white px-3.5 py-2.5 text-sm outline-none transition-colors duration-150 focus:border-sky-500 focus:ring-3 focus:ring-sky-500/15 dark:border-slate-700 dark:bg-slate-950/80"
      />

      <select
        v-model="newProjectId"
        class="rounded-xl border border-slate-300/90 bg-white px-3 py-2.5 text-sm outline-none transition-colors duration-150 focus:border-sky-500 dark:border-slate-700 dark:bg-slate-950/80"
      >
        <option value="">不关联项目</option>
        <option v-for="p in projects" :key="p.id" :value="p.id">
          项目：{{ p.name }}
        </option>
      </select>

      <button
        type="submit"
        :disabled="creating || !newTitle.trim()"
        class="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-sky-600 to-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm shadow-sky-600/25 transition hover:from-sky-500 hover:to-indigo-500 active:scale-[0.97] disabled:opacity-50"
      >
        <Plus class="h-4 w-4" />
        <span>添加</span>
      </button>
    </form>

    <!-- 过滤条 -->
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div class="flex items-center gap-1.5">
        <button
          v-for="opt in [
            { value: 'all', label: '全部' },
            { value: 'open', label: '待完成' },
            { value: 'done', label: '已完成' },
          ] as const"
          :key="opt.value"
          type="button"
          class="rounded-full px-3.5 py-1.5 text-xs font-medium transition-all duration-200 active:scale-95"
          :class="
            doneFilter === opt.value
              ? 'bg-slate-900 text-white shadow-sm dark:bg-sky-600'
              : 'bg-white/90 text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100 dark:bg-slate-900/90 dark:text-slate-300 dark:ring-slate-800'
          "
          @click="doneFilter = opt.value"
        >
          {{ opt.label }}
        </button>
      </div>

      <select
        v-model="projectFilter"
        class="rounded-xl border border-slate-200/90 bg-white/90 px-3 py-1.5 text-xs font-medium outline-none transition-colors duration-150 focus:border-sky-500 dark:border-slate-800 dark:bg-slate-900/90"
      >
        <option value="">全部项目</option>
        <option v-for="p in projects" :key="p.id" :value="p.id">
          仅看：{{ p.name }}
        </option>
      </select>
    </div>

    <!-- 待办列表 -->
    <div
      class="overflow-hidden rounded-2xl border border-slate-200/85 bg-white/96 shadow-2xs dark:border-slate-800/90 dark:bg-slate-900/94"
    >
      <div v-if="loading" class="space-y-3 p-5">
        <div v-for="n in 4" :key="n" class="h-11 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800/70" />
      </div>
      <div v-else-if="todos.length === 0" class="p-12 text-center text-sm text-slate-400">
        暂无待办任务，双击已有任务标题还可以直接行内修改
      </div>
      <TransitionGroup
        v-else
        name="list-flow"
        tag="ul"
        class="divide-y divide-slate-100 dark:divide-slate-800/80"
      >
        <li
          v-for="item in todos"
          :key="item.id"
          class="group flex items-center justify-between gap-3 px-4 py-3.5 transition-colors hover:bg-slate-50/90 dark:hover:bg-slate-800/45"
        >
          <div class="flex min-w-0 flex-1 items-center gap-3">
            <button
              type="button"
              class="flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-all duration-200"
              :class="
                item.done
                  ? 'check-pop border-emerald-500 bg-emerald-500 text-white shadow-xs shadow-emerald-500/30'
                  : 'border-slate-300 hover:border-sky-500 dark:border-slate-600'
              "
              @click="handleToggle(item)"
            >
              <Check v-if="item.done" class="h-3.5 w-3.5" />
            </button>

            <div class="min-w-0 flex-1">
              <div v-if="editingId === item.id" class="flex items-center gap-1.5">
                <input
                  ref="editInputRef"
                  v-model="editingTitle"
                  type="text"
                  maxlength="100"
                  class="w-full max-w-md rounded-lg border border-sky-400 bg-white px-2.5 py-1 text-sm outline-none ring-2 ring-sky-500/20 dark:bg-slate-950"
                  @keydown.enter.prevent="saveEdit(item)"
                  @keydown.esc.prevent="cancelEdit"
                  @blur="saveEdit(item)"
                />
                <button
                  type="button"
                  class="rounded-md p-1 text-slate-400 hover:text-slate-600"
                  @mousedown.prevent="cancelEdit"
                >
                  <X class="h-3.5 w-3.5" />
                </button>
              </div>
              <p
                v-else
                class="truncate text-sm font-medium transition-colors duration-200"
                :class="item.done ? 'text-slate-400 line-through' : 'text-slate-800 dark:text-slate-100'"
                title="双击直接修改标题"
                @dblclick="startEdit(item)"
              >
                {{ item.title }}
              </p>

              <div class="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                <RouterLink
                  v-if="item.project_id && projectNameMap.has(item.project_id)"
                  :to="{ name: 'project-detail', params: { id: item.project_id } }"
                  class="inline-flex items-center gap-1 rounded-md bg-sky-50 px-1.5 py-0.5 text-[11px] font-medium text-sky-700 transition hover:bg-sky-100 dark:bg-sky-950/70 dark:text-sky-300 dark:hover:bg-sky-900/70"
                >
                  <FolderKanban class="h-3 w-3" />
                  <span>{{ projectNameMap.get(item.project_id) }}</span>
                </RouterLink>
                <span>{{ formatRelativeTime(item.created_at) }}</span>
              </div>
            </div>
          </div>

          <div class="flex items-center gap-1 opacity-70 transition-opacity group-hover:opacity-100">
            <button
              type="button"
              class="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 active:scale-90 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              title="编辑标题"
              @click="startEdit(item)"
            >
              <Pencil class="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              class="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 active:scale-90 dark:hover:bg-rose-950/60 dark:hover:text-rose-400"
              title="删除"
              @click="handleDelete(item.id)"
            >
              <Trash2 class="h-4 w-4" />
            </button>
          </div>
        </li>
      </TransitionGroup>
    </div>

    <div v-if="hasMore" class="text-center">
      <button
        type="button"
        :disabled="loadingMore"
        class="rounded-xl border border-slate-200 bg-white/90 px-4 py-2 text-xs font-medium text-slate-600 transition hover:bg-slate-100 active:scale-95 disabled:opacity-50 dark:border-slate-800 dark:bg-slate-900/90 dark:text-slate-300 dark:hover:bg-slate-800"
        @click="loadTodos(false)"
      >
        {{ loadingMore ? "加载中…" : "加载更多待办" }}
      </button>
    </div>
  </div>
</template>
