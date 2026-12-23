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
import { useTheme } from "@/composables/useTheme";
import { useAuthStore } from "@/stores/auth";
import { useToastStore } from "@/stores/toast";
import type { HealthResponse } from "@/types/api";

const auth = useAuthStore();
const toast = useToastStore();
const route = useRoute();
const router = useRouter();
const { isDark, toggleTheme } = useTheme();

const health = ref<HealthResponse | null>(null);
let healthTimer: number | undefined;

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
  void pollHealth();
  healthTimer = window.setInterval(() => void pollHealth(), 30000);
});

onUnmounted(() => {
  if (healthTimer) window.clearInterval(healthTimer);
});
</script>

<template>
  <div class="relative min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
    <!-- 柔和背景极光氛围层 -->
    <div class="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden="true">
      <div
        class="aurora-blob absolute -left-24 -top-24 h-80 w-80 rounded-full bg-sky-400/15 blur-3xl dark:bg-sky-500/10"
      />
      <div
        class="aurora-blob-reverse absolute -right-24 top-1/4 h-96 w-96 rounded-full bg-emerald-400/12 blur-3xl dark:bg-emerald-500/8"
      />
      <div
        class="aurora-blob absolute bottom-0 left-1/3 h-72 w-72 rounded-full bg-violet-400/10 blur-3xl dark:bg-indigo-500/8"
      />
    </div>

    <header
      class="sticky top-0 z-30 border-b border-slate-200/75 bg-white/80 backdrop-blur-md transition-colors dark:border-slate-800/75 dark:bg-slate-950/80"
    >
      <div class="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <div class="flex items-center gap-6">
          <RouterLink
            to="/"
            class="group flex items-center gap-2.5 font-semibold tracking-tight"
          >
            <span
              class="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-sky-500 to-indigo-600 text-white shadow-sm shadow-sky-500/25 transition-transform duration-300 group-hover:scale-105 group-hover:-rotate-3"
            >
              <FolderKanban class="h-4 w-4" />
            </span>
            <span
              class="bg-gradient-to-r from-slate-900 to-slate-700 bg-clip-text text-base font-bold text-transparent dark:from-white dark:to-slate-300"
            >
              TrackFlow
            </span>
          </RouterLink>

          <nav class="flex items-center gap-1 rounded-xl bg-slate-100/80 p-1 dark:bg-slate-900/90">
            <RouterLink
              to="/"
              class="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-all duration-200 active:scale-[0.97]"
              :class="
                route.name === 'dashboard' || route.name === 'project-detail'
                  ? 'bg-white text-sky-700 shadow-xs dark:bg-slate-800 dark:text-sky-300'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              "
            >
              <FolderKanban class="h-4 w-4" />
              <span>项目进度</span>
            </RouterLink>
            <RouterLink
              to="/todos"
              class="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-all duration-200 active:scale-[0.97]"
              :class="
                route.name === 'todos'
                  ? 'bg-white text-sky-700 shadow-xs dark:bg-slate-800 dark:text-sky-300'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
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
            class="hidden items-center gap-2 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors sm:inline-flex"
            :class="
              health.status === 'ok'
                ? 'border-emerald-200/80 bg-emerald-50/80 text-emerald-700 dark:border-emerald-900/70 dark:bg-emerald-950/60 dark:text-emerald-300'
                : 'border-rose-200/80 bg-rose-50/80 text-rose-700 dark:border-rose-900/70 dark:bg-rose-950/60 dark:text-rose-300'
            "
            :title="`DB: ${health.database} | Redis: ${health.redis}`"
          >
            <span class="relative flex h-2 w-2">
              <span
                v-if="health.status === 'ok'"
                class="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75"
              />
              <span
                class="relative inline-flex h-2 w-2 rounded-full"
                :class="health.status === 'ok' ? 'bg-emerald-500' : 'bg-rose-500'"
              />
            </span>
            <Activity class="h-3.5 w-3.5" />
            <span>{{ health.status === "ok" ? "PG · Redis 正常" : "后端异常" }}</span>
          </div>

          <button
            type="button"
            class="relative flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200/80 bg-white/80 text-slate-600 shadow-2xs transition hover:border-sky-300 hover:bg-sky-50/60 hover:text-sky-600 active:scale-90 dark:border-slate-800 dark:bg-slate-900/80 dark:text-slate-300 dark:hover:border-sky-700 dark:hover:bg-slate-800 dark:hover:text-sky-300"
            :title="isDark ? '切换浅色主题' : '切换深色主题'"
            @click="toggleTheme($event)"
          >
            <Transition name="icon-spin" mode="out-in">
              <Sun v-if="isDark" key="sun" class="h-4 w-4 text-amber-400" />
              <Moon v-else key="moon" class="h-4 w-4" />
            </Transition>
          </button>

          <div
            class="hidden items-center rounded-xl bg-slate-100/90 px-2.5 py-1.5 text-xs font-medium text-slate-700 sm:flex dark:bg-slate-800/90 dark:text-slate-200"
          >
            {{ auth.user?.username || "已登录" }}
          </div>

          <button
            type="button"
            class="inline-flex items-center gap-1.5 rounded-xl border border-slate-200/90 bg-white/80 px-2.5 py-1.5 text-xs font-medium text-slate-600 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 active:scale-95 dark:border-slate-800 dark:bg-slate-900/80 dark:text-slate-300 dark:hover:border-rose-900 dark:hover:bg-rose-950/50 dark:hover:text-rose-300"
            @click="handleLogout"
          >
            <LogOut class="h-3.5 w-3.5" />
            <span class="hidden sm:inline">登出</span>
          </button>
        </div>
      </div>
    </header>

    <main class="relative z-10 mx-auto max-w-6xl px-4 py-6 sm:px-6">
      <RouterView v-slot="{ Component, route: childRoute }">
        <Transition name="page-slide" mode="out-in">
          <component :is="Component" :key="childRoute.path" />
        </Transition>
      </RouterView>
    </main>
  </div>
</template>
