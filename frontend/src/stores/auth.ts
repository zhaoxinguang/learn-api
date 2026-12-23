import { defineStore } from "pinia";
import { computed, ref } from "vue";
import {
  clearTokens,
  getAccessToken,
  getRefreshToken,
  setTokens,
} from "@/api/client";
import { authApi } from "@/api/endpoints";
import type { UserOut } from "@/types/api";

export const useAuthStore = defineStore("auth", () => {
  const user = ref<UserOut | null>(null);
  const accessToken = ref<string | null>(getAccessToken());
  const initialized = ref(false);

  const isAuthenticated = computed(() => Boolean(accessToken.value));

  async function initSession(): Promise<void> {
    if (initialized.value) return;
    if (!accessToken.value) {
      initialized.value = true;
      return;
    }
    try {
      user.value = await authApi.me();
      accessToken.value = getAccessToken();
    } catch {
      forceLogout();
    } finally {
      initialized.value = true;
    }
  }

  async function login(username: string, password: string): Promise<void> {
    const tokens = await authApi.login(username, password);
    setTokens(tokens.access_token, tokens.refresh_token);
    accessToken.value = tokens.access_token;
    user.value = await authApi.me();
    initialized.value = true;
  }

  async function register(username: string, password: string): Promise<void> {
    await authApi.register(username, password);
    await login(username, password);
  }

  async function logout(): Promise<void> {
    try {
      if (accessToken.value) {
        await authApi.logout(getRefreshToken());
      }
    } catch {
      // 忽略网络错误，确保本地状态总能清理干净
    } finally {
      forceLogout();
    }
  }

  function forceLogout(): void {
    clearTokens();
    accessToken.value = null;
    user.value = null;
  }

  return {
    user,
    accessToken,
    initialized,
    isAuthenticated,
    initSession,
    login,
    register,
    logout,
    forceLogout,
  };
});
