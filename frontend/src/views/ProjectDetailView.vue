<script setup lang="ts">
import {
  ArrowLeft,
  Calendar,
  Check,
  ExternalLink,
  Pencil,
  Plus,
  Send,
  Trash2,
} from "lucide-vue-next";
import { computed, onMounted, reactive, ref, watch } from "vue";
import { RouterLink, useRoute, useRouter } from "vue-router";
import { projectsApi, todosApi } from "@/api/endpoints";
import AnimatedNumber from "@/components/AnimatedNumber.vue";
import ProjectModal from "@/components/ProjectModal.vue";
import { useConfirmStore } from "@/stores/confirm";
import { useToastStore } from "@/stores/toast";
import type {
  ProgressLogOut,
  ProgressStage,
  ProjectOut,
  ProjectPayload,
  ProjectStatus,
  TodoOut,
} from "@/types/api";
import {
  formatDateTime,
  PROGRESS_STAGE_META,
  PROJECT_STATUS_META,
} from "@/utils/format";

const route = useRoute();
const router = useRouter();
const toast = useToastStore();
const confirmStore = useConfirmStore();

const projectId = computed(() => Number(route.params.id));

const project = ref<ProjectOut | null>(null);
const loading = ref(true);
const formSectionRef = ref<HTMLElement | null>(null);

// 进度日志状态
const logs = ref<ProgressLogOut[]>([]);
const logsNextCursor = ref<string | null>(null);
const logsHasMore = ref(false);
const logsLoadingMore = ref(false);
const stageFilter = ref<ProgressStage | "">("");

const stages: ProgressStage[] = ["design", "dev", "test", "deploy", "review"];
const statuses: ProjectStatus[] = ["planning", "active", "paused", "completed", "archived"];

const logForm = reactive<{
  title: string;
  content: string;
  stage: ProgressStage;
  progress_percent: number;
}>({
  title: "",
  content: "",
  stage: "dev",
  progress_percent: 0,
});
const submittingLog = ref(false);
const editingLogId = ref<number | null>(null);

// 关联待办状态
const todos = ref<TodoOut[]>([]);
const newTodoTitle = ref("");
const addingTodo = ref(false);

// 编辑项目弹窗
const editModalOpen = ref(false);
const savingProject = ref(false);

// SVG 交互趋势图计算
interface ChartNode {
  id: number;
  x: number;
  y: number;
  title: string;
  percent: number;
  stage: ProgressStage;
  dateText: string;
}

const hoveredNode = ref<ChartNode | null>(null);

const chartData = computed(() => {
  const ordered = [...logs.value].reverse();
  if (ordered.length < 2) {
    return { nodes: [] as ChartNode[], linePath: "", areaPath: "" };
  }
  const w = 240;
  const h = 64;
  const padX = 8;
  const padY = 8;
  const usableW = w - padX * 2;
  const usableH = h - padY * 2;

  const nodes: ChartNode[] = ordered.map((item, idx) => {
    const x = padX + (idx / (ordered.length - 1)) * usableW;
    const y = padY + (1 - item.progress_percent / 100) * usableH;
    return {
      id: item.id,
      x,
      y,
      title: item.title,
      percent: item.progress_percent,
      stage: item.stage,
      dateText: formatDateTime(item.created_at),
    };
  });

  const linePath = nodes
    .map((pt, i) => `${i === 0 ? "M" : "L"} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
    .join(" ");
  const first = nodes[0]!;
  const last = nodes[nodes.length - 1]!;
  const baseline = h - 2;
  const areaPath = `${linePath} L ${last.x.toFixed(1)} ${baseline} L ${first.x.toFixed(1)} ${baseline} Z`;

  return { nodes, linePath, areaPath };
});

const todoRatioPercent = computed(() => {
  if (!project.value || project.value.todo_total === 0) return 0;
  return Math.round((project.value.todo_done / project.value.todo_total) * 100);
});

async function loadProjectAndTodos(): Promise<void> {
  const [proj, todoPage] = await Promise.all([
    projectsApi.get(projectId.value),
    todosApi.listCursor({ project_id: projectId.value, limit: 50 }),
  ]);
  project.value = proj;
  todos.value = todoPage.items;
  if (!editingLogId.value) {
    logForm.progress_percent = proj.latest_progress;
  }
}

async function loadLogs(reset = true): Promise<void> {
  if (!reset && !logsHasMore.value) return;
  if (!reset) logsLoadingMore.value = true;
  try {
    const page = await projectsApi.listLogs(projectId.value, {
      limit: 15,
      cursor: reset ? null : logsNextCursor.value,
      stage: stageFilter.value,
    });
    logs.value = reset ? page.items : [...logs.value, ...page.items];
    logsNextCursor.value = page.next_cursor;
    logsHasMore.value = page.has_more;
  } finally {
    logsLoadingMore.value = false;
  }
}

async function initPage(): Promise<void> {
  loading.value = true;
  try {
    await Promise.all([loadProjectAndTodos(), loadLogs(true)]);
  } catch (err) {
    toast.error(err, "加载项目详情失败");
    await router.push({ name: "dashboard" });
  } finally {
    loading.value = false;
  }
}

watch(stageFilter, () => {
  void loadLogs(true);
});

watch(projectId, () => {
  void initPage();
});

async function handleStatusChange(nextStatus: ProjectStatus): Promise<void> {
  if (!project.value) return;
  try {
    project.value = await projectsApi.update(project.value.id, { status: nextStatus });
    toast.success(`项目状态已切换为「${PROJECT_STATUS_META[nextStatus].label}」`);
  } catch (err) {
    toast.error(err, "更新状态失败");
  }
}

async function handleUpdateProject(payload: ProjectPayload): Promise<void> {
  if (!project.value) return;
  savingProject.value = true;
  try {
    project.value = await projectsApi.update(project.value.id, payload);
    editModalOpen.value = false;
    toast.success("项目信息已更新");
  } catch (err) {
    toast.error(err, "更新项目失败");
  } finally {
    savingProject.value = false;
  }
}

async function handleDeleteProject(): Promise<void> {
  if (!project.value) return;
  const ok = await confirmStore.ask({
    title: `删除项目「${project.value.name}」`,
    description: "删除后所有进度日志将一并清理，已关联的待办会保留为独立任务。确定继续吗？",
    confirmText: "确认删除",
    danger: true,
  });
  if (!ok) return;

  try {
    await projectsApi.remove(project.value.id);
    toast.success("项目已删除");
    await router.push({ name: "dashboard" });
  } catch (err) {
    toast.error(err, "删除项目失败");
  }
}

function startEditLog(item: ProgressLogOut): void {
  editingLogId.value = item.id;
  logForm.title = item.title;
  logForm.content = item.content;
  logForm.stage = item.stage;
  logForm.progress_percent = item.progress_percent;
  formSectionRef.value?.scrollIntoView({ behavior: "smooth", block: "center" });
}

function cancelEditLog(): void {
  editingLogId.value = null;
  logForm.title = "";
  logForm.content = "";
  logForm.stage = "dev";
  logForm.progress_percent = project.value?.latest_progress ?? 0;
}

async function handleSubmitLog(): Promise<void> {
  if (!logForm.title.trim() || submittingLog.value) return;
  submittingLog.value = true;
  try {
    const payload = {
      title: logForm.title.trim(),
      content: logForm.content.trim(),
      stage: logForm.stage,
      progress_percent: logForm.progress_percent,
    };
    if (editingLogId.value) {
      await projectsApi.updateLog(projectId.value, editingLogId.value, payload);
      toast.success("进度记录已更新");
    } else {
      await projectsApi.createLog(projectId.value, payload);
      toast.success("已记录最新进展");
    }
    cancelEditLog();
    await Promise.all([loadProjectAndTodos(), loadLogs(true)]);
  } catch (err) {
    toast.error(err, "保存进度记录失败");
  } finally {
    submittingLog.value = false;
  }
}

async function handleDeleteLog(item: ProgressLogOut): Promise<void> {
  const ok = await confirmStore.ask({
    title: "删除进度记录",
    description: `确认删除「${item.title}」这条里程碑记录吗？`,
    confirmText: "删除记录",
    danger: true,
  });
  if (!ok) return;

  try {
    await projectsApi.removeLog(projectId.value, item.id);
    if (editingLogId.value === item.id) cancelEditLog();
    toast.success("已删除进度记录");
    await Promise.all([loadProjectAndTodos(), loadLogs(true)]);
  } catch (err) {
    toast.error(err, "删除进度记录失败");
  }
}

async function handleAddTodo(): Promise<void> {
  if (!newTodoTitle.value.trim() || addingTodo.value) return;
  addingTodo.value = true;
  try {
    const created = await todosApi.create({
      title: newTodoTitle.value.trim(),
      project_id: projectId.value,
    });
    todos.value = [created, ...todos.value];
    newTodoTitle.value = "";
    if (project.value) {
      project.value.todo_total += 1;
    }
  } catch (err) {
    toast.error(err, "创建待办失败");
  } finally {
    addingTodo.value = false;
  }
}

async function handleToggleTodo(item: TodoOut): Promise<void> {
  const nextDone = !item.done;
  try {
    const updated = await todosApi.update(item.id, { done: nextDone });
    item.done = updated.done;
    if (project.value) {
      project.value.todo_done += nextDone ? 1 : -1;
    }
  } catch (err) {
    toast.error(err, "更新待办状态失败");
  }
}

async function handleDeleteTodo(item: TodoOut): Promise<void> {
  try {
    await todosApi.remove(item.id);
    todos.value = todos.value.filter((t) => t.id !== item.id);
    if (project.value) {
      project.value.todo_total = Math.max(0, project.value.todo_total - 1);
      if (item.done) {
        project.value.todo_done = Math.max(0, project.value.todo_done - 1);
      }
    }
  } catch (err) {
    toast.error(err, "删除待办失败");
  }
}

onMounted(() => {
  void initPage();
});
</script>

<template>
  <div v-if="loading" class="space-y-4">
    <div class="h-40 animate-pulse rounded-2xl bg-white/80 dark:bg-slate-900/80" />
    <div class="h-72 animate-pulse rounded-2xl bg-white/80 dark:bg-slate-900/80" />
  </div>

  <div v-else-if="project" class="space-y-6">
    <!-- 顶部项目概览卡片 -->
    <section
      class="spotlight-card rounded-2xl border border-slate-200/85 bg-white/96 p-6 shadow-2xs dark:border-slate-800/90 dark:bg-slate-900/94"
    >
      <div class="flex flex-wrap items-center justify-between gap-3">
        <RouterLink
          to="/"
          class="group inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 transition hover:text-sky-600 dark:text-slate-400 dark:hover:text-sky-400"
        >
          <ArrowLeft class="h-3.5 w-3.5 transition-transform group-hover:-translate-x-0.5" />
          <span>返回项目工作台</span>
        </RouterLink>

        <div class="flex flex-wrap items-center gap-2">
          <select
            :value="project.status"
            class="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium outline-none transition-colors duration-150 focus:border-sky-500 dark:border-slate-700 dark:bg-slate-800"
            @change="handleStatusChange(($event.target as HTMLSelectElement).value as ProjectStatus)"
          >
            <option v-for="st in statuses" :key="st" :value="st">
              状态：{{ PROJECT_STATUS_META[st].label }}
            </option>
          </select>

          <a
            v-if="project.repo_url"
            :href="project.repo_url"
            target="_blank"
            rel="noopener noreferrer"
            class="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-100 active:scale-95 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <ExternalLink class="h-3.5 w-3.5" />
            <span>仓库</span>
          </a>

          <button
            type="button"
            class="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-100 active:scale-95 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            @click="editModalOpen = true"
          >
            <Pencil class="h-3.5 w-3.5" />
            <span>编辑</span>
          </button>

          <button
            type="button"
            class="inline-flex items-center gap-1 rounded-xl border border-rose-200 px-2.5 py-1.5 text-xs font-medium text-rose-600 transition hover:bg-rose-50 active:scale-95 dark:border-rose-900 dark:text-rose-400 dark:hover:bg-rose-950/60"
            @click="handleDeleteProject"
          >
            <Trash2 class="h-3.5 w-3.5" />
            <span>删除</span>
          </button>
        </div>
      </div>

      <div class="mt-4 flex flex-col justify-between gap-6 md:flex-row md:items-end">
        <div class="min-w-0 flex-1">
          <div class="flex flex-wrap items-center gap-2.5">
            <h1 class="text-2xl font-bold tracking-tight">{{ project.name }}</h1>
            <span
              class="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium"
              :class="PROJECT_STATUS_META[project.status].badgeClass"
            >
              <span
                class="h-1.5 w-1.5 rounded-full"
                :class="PROJECT_STATUS_META[project.status].dotClass"
              />
              {{ PROJECT_STATUS_META[project.status].label }}
            </span>
          </div>
          <p class="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            {{ project.description || "暂无项目说明" }}
          </p>
          <div class="mt-3.5 flex flex-wrap items-center gap-4 text-xs text-slate-500 dark:text-slate-400">
            <span v-if="project.target_date" class="inline-flex items-center gap-1">
              <Calendar class="h-3.5 w-3.5" />
              目标日期：{{ project.target_date }}
            </span>
            <span>共 {{ project.log_count }} 条进度记录</span>
            <span>关联待办 {{ project.todo_done }} / {{ project.todo_total }} 已完成</span>
          </div>
        </div>

        <div class="w-full shrink-0 md:w-72">
          <div class="mb-1.5 flex items-baseline justify-between">
            <span class="text-xs font-medium text-slate-500">当前总进度</span>
            <span class="text-2xl font-bold text-sky-600 dark:text-sky-400">
              <AnimatedNumber :value="project.latest_progress" suffix="%" />
            </span>
          </div>
          <div class="h-2.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
            <div
              class="h-full rounded-full bg-gradient-to-r from-sky-500 via-cyan-500 to-emerald-500 transition-all duration-500 ease-out"
              :class="project.latest_progress > 0 && project.latest_progress < 100 ? 'progress-bar-shimmer' : ''"
              :style="{ width: `${project.latest_progress}%` }"
            />
          </div>

          <!-- 交互式 SVG 面积进度趋势图 -->
          <div v-if="chartData.nodes.length >= 2" class="relative mt-3">
            <svg
              viewBox="0 0 240 64"
              class="h-16 w-full overflow-visible"
              @mouseleave="hoveredNode = null"
            >
              <defs>
                <linearGradient id="progressAreaGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stop-color="#0ea5e9" stop-opacity="0.32" />
                  <stop offset="100%" stop-color="#10b981" stop-opacity="0.0" />
                </linearGradient>
              </defs>

              <path :d="chartData.areaPath" fill="url(#progressAreaGrad)" />
              <path
                :d="chartData.linePath"
                fill="none"
                stroke="#0ea5e9"
                stroke-width="2.2"
                stroke-linecap="round"
                stroke-linejoin="round"
                class="chart-line-animate"
              />

              <g v-for="pt in chartData.nodes" :key="pt.id">
                <circle
                  :cx="pt.x"
                  :cy="pt.y"
                  :r="hoveredNode?.id === pt.id ? 4.8 : 3"
                  class="cursor-pointer fill-white stroke-sky-500 stroke-2 transition-all duration-150 dark:fill-slate-900"
                  @mouseenter="hoveredNode = pt"
                />
              </g>
            </svg>

            <div class="mt-0.5 min-h-4 text-[11px] text-slate-400">
              <span v-if="hoveredNode" class="font-medium text-sky-600 dark:text-sky-400">
                [{{ PROGRESS_STAGE_META[hoveredNode.stage].label }}] {{ hoveredNode.percent }}% ·
                {{ hoveredNode.title }}
              </span>
              <span v-else>悬浮节点查看里程碑演化趋势</span>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- 主体两栏：左进度时间线，右关联待办 -->
    <section class="grid grid-cols-1 gap-6 lg:grid-cols-3">
      <!-- 左侧 2/3：进度日志 -->
      <div ref="formSectionRef" class="space-y-5 lg:col-span-2">
        <!-- 发布 / 编辑进展表单 -->
        <form
          class="rounded-2xl border bg-white/96 p-5 shadow-2xs transition-colors duration-200 dark:bg-slate-900/94"
          :class="
            editingLogId
              ? 'border-sky-400 ring-3 ring-sky-500/15 dark:border-sky-600'
              : 'border-slate-200/85 dark:border-slate-800/90'
          "
          @submit.prevent="handleSubmitLog"
        >
          <div class="flex items-center justify-between">
            <h2 class="text-sm font-semibold">
              {{ editingLogId ? "编辑进度记录" : "记录新进展" }}
            </h2>
            <button
              v-if="editingLogId"
              type="button"
              class="rounded-lg px-2 py-0.5 text-xs font-medium text-slate-500 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              @click="cancelEditLog"
            >
              取消编辑
            </button>
          </div>

          <div class="mt-3.5 space-y-3.5">
            <input
              v-model="logForm.title"
              type="text"
              required
              maxlength="120"
              placeholder="本次推进标题，例如：完成前端动效与交互体验升级"
              class="w-full rounded-xl border border-slate-300/90 bg-white px-3.5 py-2 text-sm outline-none transition-colors duration-150 focus:border-sky-500 focus:ring-3 focus:ring-sky-500/15 dark:border-slate-700 dark:bg-slate-950/80"
            />

            <textarea
              v-model="logForm.content"
              rows="3"
              maxlength="10000"
              placeholder="补充细节：做了什么、踩了什么坑、下一步计划…"
              class="w-full rounded-xl border border-slate-300/90 bg-white px-3.5 py-2 text-sm outline-none transition-colors duration-150 focus:border-sky-500 focus:ring-3 focus:ring-sky-500/15 dark:border-slate-700 dark:bg-slate-950/80"
            />

            <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div class="flex flex-wrap items-center gap-1.5">
                <button
                  v-for="st in stages"
                  :key="st"
                  type="button"
                  class="rounded-xl px-2.5 py-1 text-xs font-medium transition-all active:scale-95"
                  :class="
                    logForm.stage === st
                      ? 'bg-sky-600 text-white shadow-xs shadow-sky-600/25'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                  "
                  @click="logForm.stage = st"
                >
                  {{ PROGRESS_STAGE_META[st].label }}
                </button>
              </div>

              <div class="flex items-center gap-3">
                <label class="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                  <span>进度</span>
                  <input
                    v-model.number="logForm.progress_percent"
                    type="range"
                    min="0"
                    max="100"
                    step="5"
                    class="w-24 cursor-pointer accent-sky-600"
                  />
                  <span class="w-9 text-right font-semibold tabular-nums">
                    {{ logForm.progress_percent }}%
                  </span>
                </label>

                <button
                  type="submit"
                  :disabled="submittingLog || !logForm.title.trim()"
                  class="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-sky-600 to-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-sm shadow-sky-600/25 transition hover:from-sky-500 hover:to-indigo-500 active:scale-[0.97] disabled:opacity-50"
                >
                  <Send class="h-3.5 w-3.5" />
                  <span>{{ submittingLog ? "提交中…" : editingLogId ? "保存修改" : "发布进展" }}</span>
                </button>
              </div>
            </div>
          </div>
        </form>

        <!-- 阶段过滤条 -->
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h2 class="text-sm font-semibold">进度时间线</h2>
          <div class="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              class="rounded-full px-3 py-1 text-xs font-medium transition-all active:scale-95"
              :class="
                stageFilter === ''
                  ? 'bg-slate-900 text-white shadow-xs dark:bg-sky-600'
                  : 'bg-white/90 text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100 dark:bg-slate-900/90 dark:text-slate-300 dark:ring-slate-800'
              "
              @click="stageFilter = ''"
            >
              全部阶段
            </button>
            <button
              v-for="st in stages"
              :key="st"
              type="button"
              class="rounded-full px-3 py-1 text-xs font-medium transition-all active:scale-95"
              :class="
                stageFilter === st
                  ? 'bg-slate-900 text-white shadow-xs dark:bg-sky-600'
                  : 'bg-white/90 text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100 dark:bg-slate-900/90 dark:text-slate-300 dark:ring-slate-800'
              "
              @click="stageFilter = st"
            >
              {{ PROGRESS_STAGE_META[st].label }}
            </button>
          </div>
        </div>

        <!-- 时间线列表 -->
        <div
          v-if="logs.length === 0"
          class="rounded-2xl border border-dashed border-slate-300 bg-white/90 p-10 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900/85"
        >
          还没有进度记录，在上方写下第一条里程碑吧
        </div>

        <div
          v-else
          class="relative pl-5 before:absolute before:bottom-3 before:left-2 before:top-3 before:w-px before:bg-gradient-to-b before:from-sky-400/70 before:via-slate-200 before:to-transparent dark:before:from-sky-500/60 dark:before:via-slate-800"
        >
          <TransitionGroup name="list-flow" tag="div" class="space-y-4">
            <article
              v-for="item in logs"
              :key="item.id"
              class="group relative rounded-2xl border bg-white/96 p-4 shadow-2xs transition-transform duration-200 hover:-translate-y-0.5 hover:border-sky-300/80 hover:shadow-md dark:bg-slate-900/94 dark:hover:border-sky-700/70"
              :class="
                editingLogId === item.id
                  ? 'border-sky-400 ring-2 ring-sky-500/20 dark:border-sky-600'
                  : 'border-slate-200/85 dark:border-slate-800/90'
              "
            >
              <span
                class="absolute -left-5 top-5 h-3 w-3 -translate-x-1/2 rounded-full border-2 border-white bg-sky-500 shadow-xs shadow-sky-500/50 transition-transform duration-200 group-hover:scale-125 dark:border-slate-950"
              />
              <div class="flex flex-wrap items-start justify-between gap-2">
                <div class="flex flex-wrap items-center gap-2">
                  <span
                    class="rounded-md px-2 py-0.5 text-xs font-medium"
                    :class="PROGRESS_STAGE_META[item.stage].badgeClass"
                  >
                    {{ PROGRESS_STAGE_META[item.stage].label }}
                  </span>
                  <span
                    class="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold tabular-nums text-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    {{ item.progress_percent }}%
                  </span>
                  <span class="text-xs text-slate-400">{{ formatDateTime(item.created_at) }}</span>
                </div>

                <div class="flex items-center gap-1 opacity-70 transition-opacity group-hover:opacity-100">
                  <button
                    type="button"
                    class="rounded-lg p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 active:scale-90 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                    title="编辑"
                    @click="startEditLog(item)"
                  >
                    <Pencil class="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    class="rounded-lg p-1 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 active:scale-90 dark:hover:bg-rose-950/60 dark:hover:text-rose-400"
                    title="删除"
                    @click="handleDeleteLog(item)"
                  >
                    <Trash2 class="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <h3 class="mt-2 text-sm font-semibold text-slate-900 dark:text-white">
                {{ item.title }}
              </h3>
              <p
                v-if="item.content"
                class="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-slate-600 dark:text-slate-300"
              >
                {{ item.content }}
              </p>
            </article>
          </TransitionGroup>

          <div v-if="logsHasMore" class="pt-4 text-center">
            <button
              type="button"
              :disabled="logsLoadingMore"
              class="rounded-xl border border-slate-200 bg-white/90 px-4 py-2 text-xs font-medium text-slate-600 transition hover:bg-slate-100 active:scale-95 disabled:opacity-50 dark:border-slate-800 dark:bg-slate-900/90 dark:text-slate-300 dark:hover:bg-slate-800"
              @click="loadLogs(false)"
            >
              {{ logsLoadingMore ? "加载中…" : "加载更早记录" }}
            </button>
          </div>
        </div>
      </div>

      <!-- 右侧 1/3：关联 Todo 清单 -->
      <aside class="space-y-4">
        <div
          class="rounded-2xl border border-slate-200/85 bg-white/96 p-5 shadow-2xs dark:border-slate-800/90 dark:bg-slate-900/94"
        >
          <div class="flex items-center justify-between">
            <h2 class="text-sm font-semibold">关联待办清单</h2>
            <span class="text-xs font-medium tabular-nums text-slate-500">
              {{ project.todo_done }}/{{ project.todo_total }}
            </span>
          </div>

          <div v-if="project.todo_total > 0" class="mt-2.5 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
            <div
              class="h-full rounded-full bg-emerald-500 transition-all duration-500 ease-out"
              :style="{ width: `${todoRatioPercent}%` }"
            />
          </div>

          <form class="mt-3.5 flex gap-2" @submit.prevent="handleAddTodo">
            <input
              v-model="newTodoTitle"
              type="text"
              maxlength="100"
              placeholder="给该项目加一条待办…"
              class="min-w-0 flex-1 rounded-xl border border-slate-300/90 bg-white px-3 py-2 text-xs outline-none transition-colors duration-150 focus:border-sky-500 focus:ring-3 focus:ring-sky-500/15 dark:border-slate-700 dark:bg-slate-950/80"
            />
            <button
              type="submit"
              :disabled="addingTodo || !newTodoTitle.trim()"
              class="inline-flex shrink-0 items-center justify-center rounded-xl bg-sky-600 px-3 py-2 text-white shadow-xs transition hover:bg-sky-500 active:scale-95 disabled:opacity-50"
              title="添加待办"
            >
              <Plus class="h-4 w-4" />
            </button>
          </form>

          <TransitionGroup
            v-if="todos.length > 0"
            name="list-flow"
            tag="ul"
            class="mt-4 divide-y divide-slate-100 dark:divide-slate-800/80"
          >
            <li
              v-for="item in todos"
              :key="item.id"
              class="group flex items-center justify-between gap-2 py-2.5"
            >
              <button
                type="button"
                class="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                @click="handleToggleTodo(item)"
              >
                <span
                  class="flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-md border transition-all duration-200"
                  :class="
                    item.done
                      ? 'check-pop border-emerald-500 bg-emerald-500 text-white shadow-2xs shadow-emerald-500/30'
                      : 'border-slate-300 hover:border-sky-500 dark:border-slate-600'
                  "
                >
                  <Check v-if="item.done" class="h-3 w-3" />
                </span>
                <span
                  class="truncate text-sm transition-colors duration-200"
                  :class="item.done ? 'text-slate-400 line-through' : 'text-slate-700 dark:text-slate-200'"
                >
                  {{ item.title }}
                </span>
              </button>

              <button
                type="button"
                class="rounded-md p-1 text-slate-400 opacity-70 transition hover:bg-rose-50 hover:text-rose-600 active:scale-90 group-hover:opacity-100 dark:hover:bg-rose-950/60 dark:hover:text-rose-400"
                title="删除待办"
                @click="handleDeleteTodo(item)"
              >
                <Trash2 class="h-3.5 w-3.5" />
              </button>
            </li>
          </TransitionGroup>
          <p v-else class="mt-5 text-center text-xs text-slate-400">暂无关联待办</p>
        </div>
      </aside>
    </section>

    <ProjectModal
      :open="editModalOpen"
      :editing="project"
      :submitting="savingProject"
      @close="editModalOpen = false"
      @submit="handleUpdateProject"
    />
  </div>
</template>
