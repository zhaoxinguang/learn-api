export type ProjectStatus = "planning" | "active" | "paused" | "completed" | "archived";
export type ProgressStage = "design" | "dev" | "test" | "deploy" | "review";

export interface UserOut {
  id: number;
  username: string;
}

export interface TokenResponse {
  access_token: string;
  refresh_token: string;
  token_type: string;
}

export interface HealthResponse {
  status: "ok" | "error";
  database: string;
  redis: string;
}

export interface ProjectOut {
  id: number;
  name: string;
  description: string;
  status: ProjectStatus;
  repo_url: string | null;
  target_date: string | null;
  latest_progress: number;
  log_count: number;
  todo_total: number;
  todo_done: number;
  created_at: string;
  updated_at: string;
}

export interface ProjectPage {
  items: ProjectOut[];
  total: number;
  limit: number;
  offset: number;
}

export interface ProjectSummary {
  total_projects: number;
  active_projects: number;
  completed_projects: number;
  logs_last_7_days: number;
  todo_total: number;
  todo_done: number;
}

export interface ProjectPayload {
  name: string;
  description?: string;
  status?: ProjectStatus;
  repo_url?: string | null;
  target_date?: string | null;
}

export interface ProgressLogOut {
  id: number;
  project_id: number;
  title: string;
  content: string;
  stage: ProgressStage;
  progress_percent: number;
  created_at: string;
  updated_at: string;
}

export interface ProgressLogCursorPage {
  items: ProgressLogOut[];
  next_cursor: string | null;
  has_more: boolean;
  limit: number;
}

export interface ProgressLogPayload {
  title: string;
  content?: string;
  stage?: ProgressStage;
  progress_percent?: number;
}

export interface TodoOut {
  id: number;
  title: string;
  done: boolean;
  project_id: number | null;
  created_at: string;
  updated_at: string;
}

export interface TodoCursorPage {
  items: TodoOut[];
  next_cursor: string | null;
  has_more: boolean;
  limit: number;
}

export interface ApiErrorInfo {
  status: number;
  message: string;
  requestId?: string;
  retryAfter?: number;
}
