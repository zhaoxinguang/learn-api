<script setup lang="ts">
import {
  Activity,
  CheckSquare,
  FolderKanban,
  LogOut,
  Moon,
  Sun,
} from "lucide-vue-next";
import { onMounted, onUnmounted, ref } from "vue";
import { RouterLink, RouterView, useRoute, useRouter } from "vue-router";
import { systemApi } from "@/api/endpoints";
import { useAuthStore } from "@/stores/auth";
import { useToastStore } from "@/stores/toast";
import type { HealthResponse } from "@/types/api";

const auth = useAuthStore();
const toast = useToastStore();
const route = useRoute();
const router = useRouter();

const isDark = ref(false);
const health = ref<HealthResponse | null>(null);
let healthTimer: number | undefined;

function applyTheme(dark: boolean): void {
  isDark.value = dark;
  document.documentElement.classList.toggle("dark", dark);
  localStorage.setItem("trackflow_theme", dark ? "dark" : "light");
}

function toggleTheme(): void {
  applyTheme(!isDark.value);
}

async function pollHealth(): Promise<void> {
  try {
    health.value = await systemApi.health();
  } catch {
    health.value = { status: "error", database: "unavailable", redis: "unavailable" };
  }
}

async function handleLogout(): Promise<void> {
  await auth.logout();
  toast.info("已安全登出");
  await router.push({ name: "login" });
}

onMounted(() => {
  const saved = localStorage.getItem("trackflow_theme");
  const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
  applyTheme(saved ? saved === "dark" : prefersDark);
  void pollHealth();
  healthTimer = window.setInterval(() => void pollHealth(), 30000);
});

onUnmounted(() => {
  if (healthTimer) window.clearInterval(healthTimer);
});
</script>

<template>
  <div class="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
    <header
      class="sticky top-0 z-30 border-b border-slate-200/80 bg-white/85 backdrop-blur dark:border-slate-800/80 dark:bg-slate-950/85"
    >
      <div class="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <div class="flex items-center gap-6">
          <RouterLink to="/" class="flex items-center gap-2.5 font-semibold tracking-tight">
            <span
              class="flex h-8 w-8 items-center justify-center rounded-xl bg-sky-600 text-white shadow-xs"
            >
              <FolderKanban class="h-4 w-4" />
            </span>
            <span class="text-base">TrackFlow</span>
          </RouterLink>

          <nav class="flex items-center gap-1">
            <RouterLink
              to="/"
              class="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors"
              :class="
                route.name === 'dashboard' || route.name === 'project-detail'
                  ? 'bg-sky-50 text-sky-700 dark:bg-sky-950/70 dark:text-sky-300'
                  : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800/70'
              "
            >
              <FolderKanban class="h-4 w-4" />
              <span>项目进度</span>
            </RouterLink>
            <RouterLink
              to="/todos"
              class="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors"
              :class="
                route.name === 'todos'
                  ? 'bg-sky-50 text-sky-700 dark:bg-sky-950/70 dark:text-sky-300'
                  : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800/70'
              "
            >
              <CheckSquare class="h-4 w-4" />
              <span>全部待办</span>
            </RouterLink>
          </nav>
        </div>

        <div class="flex items-center gap-2.5">
          <div
            v-if="health"
            class="hidden items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium sm:inline-flex"
            :class="
              health.status === 'ok'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300'
                : 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-300'
            "
            :title="`DB: ${health.database} | Redis: ${health.redis}`"
          >
            <Activity class="h-3.5 w-3.5" />
            <span>{{ health.status === "ok" ? "PG · Redis 正常" : "后端异常" }}</span>
          </div>

          <button
            type="button"
            class="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
            :title="isDark ? '切换浅色主题' : '切换深色主题'"
            @click="toggleTheme"
          >
            <Sun v-if="isDark" class="h-4 w-4" />
            <Moon v-else class="h-4 w-4" />
          </button>

          <div
            class="hidden items-center rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700 sm:flex dark:bg-slate-800 dark:text-slate-200"
          >
            {{ auth.user?.username || "已登录" }}
          </div>

          <button
            type="button"
            class="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            @click="handleLogout"
          >
            <LogOut class="h-3.5 w-3.5" />
            <span class="hidden sm:inline">登出</span>
          </button>
        </div>
      </div>
    </header>

    <main class="mx-auto max-w-6xl px-4 py-6 sm:px-6">
      <RouterView />
    </main>
  </div>
</template>
