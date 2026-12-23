import { ref } from "vue";

interface ViewTransitionLike {
  ready: Promise<void>;
  finished: Promise<void>;
}

type DocumentWithViewTransition = Document & {
  startViewTransition?: (callback: () => void) => ViewTransitionLike;
};

const THEME_KEY = "trackflow_theme";
const isDark = ref(false);
let initialized = false;

export function initTheme(): void {
  if (initialized) return;
  const saved = localStorage.getItem(THEME_KEY);
  const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
  applyTheme(saved ? saved === "dark" : prefersDark);
  initialized = true;
}

export function applyTheme(dark: boolean): void {
  isDark.value = dark;
  document.documentElement.classList.toggle("dark", dark);
  localStorage.setItem(THEME_KEY, dark ? "dark" : "light");
}

export function useTheme() {
  initTheme();

  function toggleTheme(event?: MouseEvent): void {
    const nextDark = !isDark.value;
    const doc = document as DocumentWithViewTransition;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (!doc.startViewTransition || reducedMotion) {
      // 平滑色彩渐变降级方案
      const root = document.documentElement;
      root.classList.add("theme-color-fade");
      applyTheme(nextDark);
      window.setTimeout(() => root.classList.remove("theme-color-fade"), 420);
      return;
    }

    const x = event ? event.clientX : window.innerWidth - 48;
    const y = event ? event.clientY : 32;
    const endRadius = Math.hypot(
      Math.max(x, window.innerWidth - x),
      Math.max(y, window.innerHeight - y)
    );

    const root = document.documentElement;
    root.classList.add("theme-ripple");

    const transition = doc.startViewTransition(() => {
      applyTheme(nextDark);
    });

    transition.ready
      .then(() => {
        root.animate(
          {
            clipPath: [
              `circle(0px at ${x}px ${y}px)`,
              `circle(${endRadius}px at ${x}px ${y}px)`,
            ],
          },
          {
            duration: 520,
            easing: "cubic-bezier(0.22, 1, 0.36, 1)",
            pseudoElement: "::view-transition-new(root)",
          }
        );
      })
      .catch(() => {
        // 忽略并发切换导致的中断异常
      });

    transition.finished.finally(() => {
      root.classList.remove("theme-ripple");
    });
  }

  return {
    isDark,
    toggleTheme,
  };
}
