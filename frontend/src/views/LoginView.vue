<script setup lang="ts">
import { FolderKanban, ShieldAlert } from "lucide-vue-next";
import { onUnmounted, ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import { ApiError } from "@/api/client";
import { useAuthStore } from "@/stores/auth";
import { useToastStore } from "@/stores/toast";

const auth = useAuthStore();
const toast = useToastStore();
const route = useRoute();
const router = useRouter();

const mode = ref<"login" | "register">("login");
const username = ref("");
const password = ref("");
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
    class="flex min-h-screen items-center justify-center bg-gradient-to-br from-slate-100 via-sky-50/40 to-slate-100 p-4 dark:from-slate-950 dark:via-slate-900 dark:to-slate-950"
  >
    <div
      class="w-full max-w-md rounded-2xl border border-slate-200 bg-white/95 p-7 shadow-xl backdrop-blur dark:border-slate-800 dark:bg-slate-900/95"
    >
      <div class="flex flex-col items-center text-center">
        <div
          class="flex h-12 w-12 items-center justify-center rounded-2xl bg-sky-600 text-white shadow-md shadow-sky-600/25"
        >
          <FolderKanban class="h-6 w-6" />
        </div>
        <h1 class="mt-4 text-2xl font-bold tracking-tight">TrackFlow</h1>
        <p class="mt-1 text-sm text-slate-500 dark:text-slate-400">
          记录项目演进里程碑，联动管理开发待办
        </p>
      </div>

      <div
        class="mt-6 grid grid-cols-2 rounded-xl bg-slate-100 p-1 text-sm font-medium dark:bg-slate-800"
      >
        <button
          type="button"
          class="rounded-lg py-2 transition-colors"
          :class="
            mode === 'login'
              ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white'
              : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
          "
          @click="mode = 'login'"
        >
          登录账号
        </button>
        <button
          type="button"
          class="rounded-lg py-2 transition-colors"
          :class="
            mode === 'register'
              ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white'
              : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
          "
          @click="mode = 'register'"
        >
          注册新账号
        </button>
      </div>

      <div
        v-if="lockoutSeconds > 0"
        class="mt-4 flex items-center gap-2.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800 dark:border-amber-900 dark:bg-amber-950/60 dark:text-amber-300"
      >
        <ShieldAlert class="h-4 w-4 shrink-0" />
        <span>触发限流/防爆破保护，请 {{ lockoutSeconds }} 秒后再试</span>
      </div>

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
            class="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 dark:border-slate-700 dark:bg-slate-950"
          />
        </div>

        <div>
          <label class="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
            密码
          </label>
          <input
            v-model="password"
            type="password"
            required
            minlength="6"
            maxlength="128"
            :autocomplete="mode === 'login' ? 'current-password' : 'new-password'"
            placeholder="至少 6 位字符"
            class="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 dark:border-slate-700 dark:bg-slate-950"
          />
        </div>

        <button
          type="submit"
          :disabled="submitting || lockoutSeconds > 0"
          class="mt-2 w-full rounded-xl bg-sky-600 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-sky-500 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {{
            submitting
              ? "提交中…"
              : mode === "login"
                ? "登录工作台"
                : "注册并进入"
          }}
        </button>
      </form>
    </div>
  </div>
</template>
