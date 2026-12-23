<script setup lang="ts">
import {
  ArrowUpRight,
  Calendar,
  CheckCircle2,
  ExternalLink,
  FileText,
  FolderKanban,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from "lucide-vue-next";
import { computed, onMounted, ref, watch } from "vue";
import { useRouter } from "vue-router";
import { projectsApi } from "@/api/endpoints";
import AnimatedNumber from "@/components/AnimatedNumber.vue";
import ProjectModal from "@/components/ProjectModal.vue";
import { useConfirmStore } from "@/stores/confirm";
import { useToastStore } from "@/stores/toast";
import type { ProjectOut, ProjectPayload, ProjectStatus, ProjectSummary } from "@/types/api";
import { formatRelativeTime, PROJECT_STATUS_META } from "@/utils/format";

const router = useRouter();
const toast = useToastStore();
const confirmStore = useConfirmStore();

const summary = ref<ProjectSummary | null>(null);
const projects = ref<ProjectOut[]>([]);
const loading = ref(true);
const searchText = ref("");
const statusFilter = ref<ProjectStatus | "">("");

const modalOpen = ref(false);
const editingProject = ref<ProjectOut | null>(null);
const saving = ref(false);

const filterOptions: Array<{ value: ProjectStatus | ""; label: string }> = [
  { value: "", label: "全部" },
  { value: "active", label: "进行中" },
  { value: "planning", label: "规划中" },
  { value: "paused", label: "已暂停" },
  { value: "completed", label: "已完成" },
  { value: "archived", label: "已归档" },
];

const todoCompletionRate = computed(() => {
  if (!summary.value || summary.value.todo_total === 0) return 0;
  return Math.round((summary.value.todo_done / summary.value.todo_total) * 100);
});

function handleSpotlightMove(e: MouseEvent): void {
  const el = e.currentTarget as HTMLElement | null;
  if (!el) return;
  const rect = el.getBoundingClientRect();
  el.style.setProperty("--mouse-x", `${e.clientX - rect.left}px`);
  el.style.setProperty("--mouse-y", `${e.clientY - rect.top}px`);
}

async function loadAll(): Promise<void> {
  loading.value = true;
  try {
    const [sumRes, listRes] = await Promise.all([
      projectsApi.summary(),
      projectsApi.list({ status: statusFilter.value, q: searchText.value, limit: 50 }),
    ]);
    summary.value = sumRes;
    projects.value = listRes.items;
  } catch (err) {
    toast.error(err, "加载项目列表失败");
  } finally {
    loading.value = false;
  }
}

let searchTimer: number | undefined;
watch([statusFilter, searchText], () => {
  if (searchTimer) window.clearTimeout(searchTimer);
  searchTimer = window.setTimeout(() => void loadAll(), 220);
});

function openCreate(): void {
  editingProject.value = null;
  modalOpen.value = true;
}

function openEdit(project: ProjectOut): void {
  editingProject.value = project;
  modalOpen.value = true;
}

async function handleSave(payload: ProjectPayload): Promise<void> {
  saving.value = true;
  try {
    if (editingProject.value) {
      await projectsApi.update(editingProject.value.id, payload);
      toast.success("项目信息已更新");
    } else {
      await projectsApi.create(payload);
      toast.success("已创建新项目");
    }
    modalOpen.value = false;
    await loadAll();
  } catch (err) {
    toast.error(err, "保存项目失败");
  } finally {
    saving.value = false;
  }
}

async function handleDelete(project: ProjectOut): Promise<void> {
  const ok = await confirmStore.ask({
    title: `删除项目「${project.name}」`,
    description: "关联的进度里程碑记录会一并删除，该项目下的待办任务会保留为独立待办。此操作不可撤销。",
    confirmText: "确认删除",
    danger: true,
  });
  if (!ok) return;

  try {
    await projectsApi.remove(project.id);
    toast.success("项目已删除");
    await loadAll();
  } catch (err) {
    toast.error(err, "删除项目失败");
  }
}

onMounted(() => {
  void loadAll();
});
</script>

<template>
  <div class="space-y-6">
    <!-- 顶部统计卡 -->
    <section class="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
      <div
        class="spotlight-card rounded-2xl border border-slate-200/85 bg-white/90 p-4 shadow-2xs backdrop-blur-xs transition duration-300 hover:-translate-y-0.5 hover:shadow-md dark:border-slate-800/90 dark:bg-slate-900/85"
        @mousemove="handleSpotlightMove"
      >
        <div class="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
          <span>进行中项目</span>
          <span class="flex h-7 w-7 items-center justify-center rounded-lg bg-sky-50 text-sky-600 dark:bg-sky-950/70 dark:text-sky-400">
            <FolderKanban class="h-3.5 w-3.5" />
          </span>
        </div>
        <div class="mt-2.5 flex items-baseline gap-2">
          <span class="text-2xl font-bold tracking-tight">
            <AnimatedNumber :value="summary?.active_projects" />
          </span>
          <span class="text-xs text-slate-400">/ 共 {{ summary?.total_projects ?? 0 }} 个</span>
        </div>
      </div>

      <div
        class="spotlight-card rounded-2xl border border-slate-200/85 bg-white/90 p-4 shadow-2xs backdrop-blur-xs transition duration-300 hover:-translate-y-0.5 hover:shadow-md dark:border-slate-800/90 dark:bg-slate-900/85"
        @mousemove="handleSpotlightMove"
      >
        <div class="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
          <span>近 7 天推进记录</span>
          <span class="flex h-7 w-7 items-center justify-center rounded-lg bg-violet-50 text-violet-600 dark:bg-violet-950/70 dark:text-violet-400">
            <Sparkles class="h-3.5 w-3.5" />
          </span>
        </div>
        <div class="mt-2.5 flex items-baseline gap-2">
          <span class="text-2xl font-bold tracking-tight">
            <AnimatedNumber :value="summary?.logs_last_7_days" />
          </span>
          <span class="text-xs text-slate-400">条里程碑</span>
        </div>
      </div>

      <div
        class="spotlight-card rounded-2xl border border-slate-200/85 bg-white/90 p-4 shadow-2xs backdrop-blur-xs transition duration-300 hover:-translate-y-0.5 hover:shadow-md dark:border-slate-800/90 dark:bg-slate-900/85"
        @mousemove="handleSpotlightMove"
      >
        <div class="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
          <span>已完成项目</span>
          <span class="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600 dark:bg-emerald-950/70 dark:text-emerald-400">
            <CheckCircle2 class="h-3.5 w-3.5" />
          </span>
        </div>
        <div class="mt-2.5 flex items-baseline gap-2">
          <span class="text-2xl font-bold tracking-tight">
            <AnimatedNumber :value="summary?.completed_projects" />
          </span>
          <span class="text-xs text-slate-400">个项目收官</span>
        </div>
      </div>

      <div
        class="spotlight-card rounded-2xl border border-slate-200/85 bg-white/90 p-4 shadow-2xs backdrop-blur-xs transition duration-300 hover:-translate-y-0.5 hover:shadow-md dark:border-slate-800/90 dark:bg-slate-900/85"
        @mousemove="handleSpotlightMove"
      >
        <div class="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
          <span>待办完成率</span>
          <span class="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-50 text-amber-600 dark:bg-amber-950/70 dark:text-amber-400">
            <FileText class="h-3.5 w-3.5" />
          </span>
        </div>
        <div class="mt-2.5 flex items-baseline gap-2">
          <span class="text-2xl font-bold tracking-tight">
            <AnimatedNumber :value="summary ? todoCompletionRate : null" suffix="%" />
          </span>
          <span class="text-xs text-slate-400">
            ({{ summary?.todo_done ?? 0 }}/{{ summary?.todo_total ?? 0 }})
          </span>
        </div>
      </div>
    </section>

    <!-- 筛选与操作栏 -->
    <section class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div class="flex flex-wrap items-center gap-1.5">
        <button
          v-for="opt in filterOptions"
          :key="opt.value"
          type="button"
          class="rounded-full px-3.5 py-1.5 text-xs font-medium transition-all duration-200 active:scale-95"
          :class="
            statusFilter === opt.value
              ? 'bg-slate-900 text-white shadow-sm dark:bg-sky-600 dark:shadow-sky-600/20'
              : 'bg-white/90 text-slate-600 ring-1 ring-slate-200/90 hover:bg-slate-100 dark:bg-slate-900/90 dark:text-slate-300 dark:ring-slate-800 dark:hover:bg-slate-800'
          "
          @click="statusFilter = opt.value"
        >
          {{ opt.label }}
        </button>
      </div>

      <div class="flex items-center gap-2.5">
        <div class="relative flex-1 sm:w-60">
          <Search class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            v-model="searchText"
            type="text"
            placeholder="搜索项目名称或简介…"
            class="w-full rounded-xl border border-slate-200/90 bg-white/90 py-2 pl-9 pr-8 text-sm outline-none transition focus:border-sky-500 focus:ring-3 focus:ring-sky-500/15 dark:border-slate-800 dark:bg-slate-900/90"
          />
          <button
            v-if="searchText"
            type="button"
            class="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-0.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
            @click="searchText = ''"
          >
            <X class="h-3.5 w-3.5" />
          </button>
        </div>

        <button
          type="button"
          class="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-gradient-to-r from-sky-600 to-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm shadow-sky-600/25 transition-all hover:from-sky-500 hover:to-indigo-500 hover:shadow-md hover:shadow-sky-500/30 active:scale-[0.97]"
          @click="openCreate"
        >
          <Plus class="h-4 w-4" />
          <span>新建项目</span>
        </button>
      </div>
    </section>

    <!-- 项目卡片列表 -->
    <section v-if="loading" class="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
      <div
        v-for="n in 3"
        :key="n"
        class="h-52 animate-pulse rounded-2xl border border-slate-200/80 bg-white/80 p-5 dark:border-slate-800 dark:bg-slate-900/80"
      />
    </section>

    <section
      v-else-if="projects.length === 0"
      class="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white/65 px-6 py-16 text-center backdrop-blur-xs dark:border-slate-800 dark:bg-slate-900/50"
    >
      <div
        class="flex h-14 w-14 items-center justify-center rounded-2xl bg-sky-50 text-sky-500 dark:bg-sky-950/60 dark:text-sky-400"
      >
        <FolderKanban class="h-7 w-7" />
      </div>
      <h3 class="mt-4 text-base font-semibold">还没有匹配的项目</h3>
      <p class="mt-1 text-sm text-slate-500 dark:text-slate-400">
        创建一个项目开始记录阶段里程碑与关联待办吧
      </p>
      <button
        type="button"
        class="mt-5 inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-sky-600 to-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm shadow-sky-600/25 transition hover:from-sky-500 hover:to-indigo-500 active:scale-[0.97]"
        @click="openCreate"
      >
        <Plus class="h-4 w-4" />
        <span>创建第一个项目</span>
      </button>
    </section>

    <TransitionGroup
      v-else
      name="card-grid"
      tag="section"
      class="relative grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3"
    >
      <article
        v-for="(project, idx) in projects"
        :key="project.id"
        :style="{ '--stagger': Math.min(idx, 8) }"
        class="spotlight-card group flex cursor-pointer flex-col justify-between rounded-2xl border border-slate-200/85 bg-white/90 p-5 shadow-2xs backdrop-blur-xs transition-all duration-300 hover:-translate-y-1 hover:border-sky-300/90 hover:shadow-xl hover:shadow-sky-500/8 dark:border-slate-800/90 dark:bg-slate-900/88 dark:hover:border-sky-700/80 dark:hover:shadow-sky-950/40"
        @mousemove="handleSpotlightMove"
        @click="router.push({ name: 'project-detail', params: { id: project.id } })"
      >
        <div>
          <div class="flex items-start justify-between gap-2">
            <span
              class="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium"
              :class="PROJECT_STATUS_META[project.status].badgeClass"
            >
              <span
                class="h-1.5 w-1.5 rounded-full"
                :class="[
                  PROJECT_STATUS_META[project.status].dotClass,
                  project.status === 'active' ? 'animate-pulse' : '',
                ]"
              />
              {{ PROJECT_STATUS_META[project.status].label }}
            </span>

            <div class="flex items-center gap-1 opacity-65 transition-opacity duration-200 group-hover:opacity-100">
              <a
                v-if="project.repo_url"
                :href="project.repo_url"
                target="_blank"
                rel="noopener noreferrer"
                class="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 active:scale-90 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                title="打开代码仓库"
                @click.stop
              >
                <ExternalLink class="h-3.5 w-3.5" />
              </a>
              <button
                type="button"
                class="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 active:scale-90 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                title="编辑项目"
                @click.stop="openEdit(project)"
              >
                <Pencil class="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                class="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 active:scale-90 dark:hover:bg-rose-950/60 dark:hover:text-rose-400"
                title="删除项目"
                @click.stop="handleDelete(project)"
              >
                <Trash2 class="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div class="mt-3 flex items-center justify-between gap-2">
            <h3 class="truncate text-base font-semibold text-slate-900 transition-colors group-hover:text-sky-600 dark:text-white dark:group-hover:text-sky-400">
              {{ project.name }}
            </h3>
            <ArrowUpRight
              class="h-4 w-4 shrink-0 text-slate-300 transition-all duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-sky-500 dark:text-slate-600"
            />
          </div>

          <p class="mt-1.5 line-clamp-2 min-h-10 text-sm text-slate-500 dark:text-slate-400">
            {{ project.description || "暂无项目简介，点击进入记录最新进展…" }}
          </p>
        </div>

        <div class="mt-5 space-y-3">
          <div>
            <div class="mb-1.5 flex items-center justify-between text-xs">
              <span class="text-slate-500 dark:text-slate-400">当前进度</span>
              <span class="font-semibold tabular-nums text-slate-700 dark:text-slate-200">
                {{ project.latest_progress }}%
              </span>
            </div>
            <div class="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
              <div
                class="h-full rounded-full bg-gradient-to-r from-sky-500 via-cyan-500 to-emerald-500 transition-all duration-500 ease-out"
                :class="project.latest_progress > 0 && project.latest_progress < 100 ? 'progress-bar-shimmer' : ''"
                :style="{ width: `${project.latest_progress}%` }"
              />
            </div>
          </div>

          <div
            class="flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500 dark:border-slate-800/90 dark:text-slate-400"
          >
            <div class="flex items-center gap-3">
              <span>{{ project.log_count }} 条记录</span>
              <span>待办 {{ project.todo_done }}/{{ project.todo_total }}</span>
            </div>
            <span v-if="project.target_date" class="inline-flex items-center gap-1">
              <Calendar class="h-3 w-3" />
              {{ project.target_date }}
            </span>
            <span v-else>{{ formatRelativeTime(project.updated_at) }}</span>
          </div>
        </div>
      </article>
    </TransitionGroup>

    <ProjectModal
      :open="modalOpen"
      :editing="editingProject"
      :submitting="saving"
      @close="modalOpen = false"
      @submit="handleSave"
    />
  </div>
</template>
