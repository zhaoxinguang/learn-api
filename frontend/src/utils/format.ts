import type { ProgressStage, ProjectStatus } from "@/types/api";

export const PROJECT_STATUS_META: Record<
  ProjectStatus,
  { label: string; badgeClass: string; dotClass: string }
> = {
  planning: {
    label: "规划中",
    badgeClass: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
    dotClass: "bg-slate-400",
  },
  active: {
    label: "进行中",
    badgeClass: "bg-sky-100 text-sky-700 dark:bg-sky-950/70 dark:text-sky-300",
    dotClass: "bg-sky-500",
  },
  paused: {
    label: "已暂停",
    badgeClass: "bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300",
    dotClass: "bg-amber-500",
  },
  completed: {
    label: "已完成",
    badgeClass: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300",
    dotClass: "bg-emerald-500",
  },
  archived: {
    label: "已归档",
    badgeClass: "bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-400",
    dotClass: "bg-zinc-500",
  },
};

export const PROGRESS_STAGE_META: Record<
  ProgressStage,
  { label: string; badgeClass: string }
> = {
  design: {
    label: "设计",
    badgeClass: "bg-violet-100 text-violet-700 dark:bg-violet-950/70 dark:text-violet-300",
  },
  dev: {
    label: "开发",
    badgeClass: "bg-sky-100 text-sky-700 dark:bg-sky-950/70 dark:text-sky-300",
  },
  test: {
    label: "测试",
    badgeClass: "bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300",
  },
  deploy: {
    label: "部署",
    badgeClass: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300",
  },
  review: {
    label: "复盘",
    badgeClass: "bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300",
  },
};

export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}

export function formatRelativeTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const diffSec = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diffSec < 60) return "刚刚";
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)} 分钟前`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)} 小时前`;
  if (diffSec < 86400 * 7) return `${Math.floor(diffSec / 86400)} 天前`;
  return formatDateTime(iso);
}
