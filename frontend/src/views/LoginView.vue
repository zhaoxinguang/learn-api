<script setup lang="ts">
import {
  Eye,
  EyeOff,
  FolderKanban,
  Loader2,
  Moon,
  ShieldAlert,
  Sun,
} from "lucide-vue-next";
import { onUnmounted, ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import { ApiError } from "@/api/client";
import { useTheme } from "@/composables/useTheme";
import { useAuthStore } from "@/stores/auth";
import { useToastStore } from "@/stores/toast";

const auth = useAuthStore();
const toast = useToastStore();
const route = useRoute();
const router = useRouter();
const { isDark, toggleTheme } = useTheme();

const mode = ref<"login" | "register">("login");
const username = ref("");
const password = ref("");
const showPassword = ref(false);
const submitting = ref(false);
const lockoutSeconds = ref(0);
let countdownTimer: number | undefined;

function startLockoutCountdown(seconds: number): void {
  lockoutSeconds.value = seconds;
  if (countdownTimer) window.clearInterval(countdownTimer);
  countdownTimer = window.setInterval(() => {
    if (lockoutSeconds.value <= 1) {
      lockoutSeconds.value = 0;
      window.clearInterval(countdownTimer);
      countdownTimer = undefined;
    } else {
      lockoutSeconds.value -= 1;
    }
  }, 1000);
}

async function handleSubmit(): Promise<void> {
  if (!username.value.trim() || !password.value || submitting.value || lockoutSeconds.value > 0) {
    return;
  }
  submitting.value = true;
  try {
    if (mode.value === "login") {
      await auth.login(username.value.trim(), password.value);
      toast.success("欢迎回来");
    } else {
      await auth.register(username.value.trim(), password.value);
      toast.success("注册并登录成功");
    }
    const redirect = typeof route.query.redirect === "string" ? route.query.redirect : "/";
    await router.push(redirect);
  } catch (err) {
    if (err instanceof ApiError && err.status === 429 && err.retryAfter) {
      startLockoutCountdown(err.retryAfter);
    }
    toast.error(err, mode.value === "login" ? "登录失败" : "注册失败");
  } finally {
    submitting.value = false;
  }
}

onUnmounted(() => {
  if (countdownTimer) window.clearInterval(countdownTimer);
});
</script>

<template>
  <div
    class="relative flex min-h-screen items-center justify-center overflow-hidden bg-slate-50 p-4 text-slate-900 dark:bg-slate-950 dark:text-slate-100"
  >
    <!-- 动态极光背景 -->
    <div class="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
      <div
        class="aurora-blob absolute -left-20 top-10 h-80 w-80 rounded-full bg-sky-400/20 blur-3xl dark:bg-sky-500/15"
      />
      <div
        class="aurora-blob-reverse absolute -right-20 bottom-10 h-96 w-96 rounded-full bg-indigo-400/20 blur-3xl dark:bg-indigo-500/15"
      />
      <div
        class="aurora-blob absolute left-1/2 top-1/2 h-72 w-72 -translate-x-1/2 -translate-y-1/2 rounded-full bg-emerald-400/10 blur-3xl dark:bg-emerald-500/10"
      />
    </div>

    <!-- 右上角明暗主题切换 -->
    <button
      type="button"
      class="fixed right-5 top-5 z-20 flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200/80 bg-white/80 text-slate-600 shadow-sm backdrop-blur transition hover:border-sky-300 hover:text-sky-600 active:scale-90 dark:border-slate-800 dark:bg-slate-900/80 dark:text-slate-300 dark:hover:border-sky-700 dark:hover:text-sky-300"
      :title="isDark ? '切换浅色主题' : '切换深色主题'"
      @click="toggleTheme($event)"
    >
      <Transition name="icon-spin" mode="out-in">
        <Sun v-if="isDark" key="sun" class="h-4.5 w-4.5 text-amber-400" />
        <Moon v-else key="moon" class="h-4.5 w-4.5" />
      </Transition>
    </button>

    <div
      class="spotlight-card relative z-10 w-full max-w-md rounded-3xl border border-slate-200/80 bg-white/90 p-7 shadow-2xl shadow-slate-900/5 backdrop-blur-xl dark:border-slate-800/90 dark:bg-slate-900/88 dark:shadow-black/40"
    >
      <div class="flex flex-col items-center text-center">
        <div
          class="flex h-13 w-13 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-500 to-indigo-600 text-white shadow-lg shadow-sky-500/30 transition-transform duration-300 hover:scale-105 hover:-rotate-3"
        >
          <FolderKanban class="h-6 w-6" />
        </div>
        <h1 class="mt-4 text-2xl font-bold tracking-tight">TrackFlow</h1>
        <p class="mt-1 text-sm text-slate-500 dark:text-slate-400">
          记录项目演进里程碑，联动管理开发待办
        </p>
      </div>

      <!-- 滑块式登录/注册切换 -->
      <div
        class="relative mt-6 grid grid-cols-2 rounded-xl bg-slate-100/90 p-1 text-sm font-medium dark:bg-slate-800/90"
      >
        <div
          class="pointer-events-none absolute bottom-1 left-1 top-1 w-[calc(50%-4px)] rounded-lg bg-white shadow-xs transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] dark:bg-slate-900"
          :class="mode === 'register' ? 'translate-x-full' : 'translate-x-0'"
        />
        <button
          type="button"
          class="relative z-10 rounded-lg py-2 transition-colors duration-200"
          :class="
            mode === 'login'
              ? 'text-slate-900 dark:text-white'
              : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
          "
          @click="mode = 'login'"
        >
          登录账号
        </button>
        <button
          type="button"
          class="relative z-10 rounded-lg py-2 transition-colors duration-200"
          :class="
            mode === 'register'
              ? 'text-slate-900 dark:text-white'
              : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
          "
          @click="mode = 'register'"
        >
          注册新账号
        </button>
      </div>

      <Transition name="page-slide">
        <div
          v-if="lockoutSeconds > 0"
          class="mt-4 flex items-center gap-2.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800 dark:border-amber-900 dark:bg-amber-950/60 dark:text-amber-300"
        >
          <ShieldAlert class="h-4 w-4 shrink-0 animate-pulse" />
          <span>触发限流/防爆破保护，请 {{ lockoutSeconds }} 秒后再试</span>
        </div>
      </Transition>

      <form class="mt-5 space-y-4" @submit.prevent="handleSubmit">
        <div>
          <label class="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
            用户名
          </label>
          <input
            v-model="username"
            type="text"
            required
            minlength="3"
            maxlength="50"
            autocomplete="username"
            placeholder="至少 3 位字符"
            class="w-full rounded-xl border border-slate-300/90 bg-white px-3.5 py-2.5 text-sm outline-none transition focus:border-sky-500 focus:ring-3 focus:ring-sky-500/15 dark:border-slate-700 dark:bg-slate-950/80"
          />
        </div>

        <div>
          <label class="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
            密码
          </label>
          <div class="relative">
            <input
              v-model="password"
              :type="showPassword ? 'text' : 'password'"
              required
              minlength="6"
              maxlength="128"
              :autocomplete="mode === 'login' ? 'current-password' : 'new-password'"
              placeholder="至少 6 位字符"
              class="w-full rounded-xl border border-slate-300/90 bg-white py-2.5 pl-3.5 pr-10 text-sm outline-none transition focus:border-sky-500 focus:ring-3 focus:ring-sky-500/15 dark:border-slate-700 dark:bg-slate-950/80"
            />
            <button
              type="button"
              class="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 transition hover:text-slate-600 dark:hover:text-slate-200"
              :title="showPassword ? '隐藏密码' : '显示密码'"
              @click="showPassword = !showPassword"
            >
              <EyeOff v-if="showPassword" class="h-4 w-4" />
              <Eye v-else class="h-4 w-4" />
            </button>
          </div>
        </div>

        <button
          type="submit"
          :disabled="submitting || lockoutSeconds > 0"
          class="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-sky-600 to-indigo-600 py-2.5 text-sm font-semibold text-white shadow-md shadow-sky-600/25 transition-all hover:from-sky-500 hover:to-indigo-500 hover:shadow-lg hover:shadow-sky-500/30 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Loader2 v-if="submitting" class="h-4 w-4 animate-spin" />
          <span>
            {{
              submitting
                ? "提交中…"
                : mode === "login"
                  ? "登录工作台"
                  : "注册并进入"
            }}
          </span>
        </button>
      </form>
    </div>
  </div>
</template>
