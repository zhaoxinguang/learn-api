import { defineStore } from "pinia";
import { ref } from "vue";
import { ApiError } from "@/api/client";

export type ToastKind = "success" | "error" | "info";

export interface ToastItem {
  id: number;
  kind: ToastKind;
  message: string;
  requestId?: string;
  durationMs: number;
}

let nextId = 1;

export const useToastStore = defineStore("toast", () => {
  const items = ref<ToastItem[]>([]);

  function push(kind: ToastKind, message: string, requestId?: string, durationMs = 4000): void {
    const id = nextId++;
    items.value.push({ id, kind, message, requestId, durationMs });
    window.setTimeout(() => remove(id), durationMs);
  }

  function remove(id: number): void {
    items.value = items.value.filter((item) => item.id !== id);
  }

  function success(message: string): void {
    push("success", message, undefined, 3000);
  }

  function info(message: string): void {
    push("info", message, undefined, 3500);
  }

  function error(err: unknown, fallback = "操作失败"): void {
    if (err instanceof ApiError) {
      push("error", err.message || fallback, err.requestId, 6000);
    } else if (err instanceof Error) {
      push("error", err.message || fallback, undefined, 5000);
    } else {
      push("error", fallback, undefined, 5000);
    }
  }

  return { items, push, remove, success, info, error };
});
