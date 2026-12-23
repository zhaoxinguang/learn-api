import { defineStore } from "pinia";
import { ref } from "vue";

export interface ConfirmOptions {
  title: string;
  description: string;
  confirmText?: string;
  cancelText?: string;
  danger?: boolean;
}

export const useConfirmStore = defineStore("confirm", () => {
  const open = ref(false);
  const options = ref<ConfirmOptions>({
    title: "确认操作",
    description: "",
    confirmText: "确认",
    cancelText: "取消",
    danger: false,
  });

  let resolver: ((accepted: boolean) => void) | null = null;

  function ask(opts: ConfirmOptions): Promise<boolean> {
    if (resolver) {
      resolver(false);
      resolver = null;
    }
    options.value = {
      confirmText: "确认",
      cancelText: "取消",
      danger: false,
      ...opts,
    };
    open.value = true;
    return new Promise<boolean>((resolve) => {
      resolver = resolve;
    });
  }

  function settle(accepted: boolean): void {
    open.value = false;
    if (resolver) {
      const fn = resolver;
      resolver = null;
      fn(accepted);
    }
  }

  return {
    open,
    options,
    ask,
    settle,
  };
});
