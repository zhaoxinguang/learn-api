import { apiClient } from "@/api/client";
import type {
  HealthResponse,
  ProgressLogCursorPage,
  ProgressLogOut,
  ProgressLogPayload,
  ProgressStage,
  ProjectOut,
  ProjectPage,
  ProjectPayload,
  ProjectStatus,
  ProjectSummary,
  TodoCursorPage,
  TodoOut,
  TokenResponse,
  UserOut,
} from "@/types/api";

export const authApi = {
  async register(username: string, password: string): Promise<UserOut> {
    const { data } = await apiClient.post<UserOut>("/users/register", { username, password });
    return data;
  },

  async login(username: string, password: string): Promise<TokenResponse> {
    const form = new URLSearchParams();
    form.set("username", username);
    form.set("password", password);
    const { data } = await apiClient.post<TokenResponse>("/users/login", form, {
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
    });
    return data;
  },

  async me(): Promise<UserOut> {
    const { data } = await apiClient.get<UserOut>("/users/me");
    return data;
  },

  async logout(refreshToken: string | null): Promise<void> {
    await apiClient.post("/users/logout", refreshToken ? { refresh_token: refreshToken } : {});
  },
};

export const systemApi = {
  async health(): Promise<HealthResponse> {
    const { data } = await apiClient.get<HealthResponse>("/health");
    return data;
  },
};

export const projectsApi = {
  async summary(): Promise<ProjectSummary> {
    const { data } = await apiClient.get<ProjectSummary>("/projects/summary");
    return data;
  },

  async list(params?: {
    limit?: number;
    offset?: number;
    status?: ProjectStatus | "";
    q?: string;
    sort?: string;
  }): Promise<ProjectPage> {
    const query: Record<string, string | number> = {
      limit: params?.limit ?? 50,
      offset: params?.offset ?? 0,
      sort: params?.sort ?? "-updated_at",
    };
    if (params?.status) query.status = params.status;
    if (params?.q?.trim()) query.q = params.q.trim();
    const { data } = await apiClient.get<ProjectPage>("/projects", { params: query });
    return data;
  },

  async get(projectId: number): Promise<ProjectOut> {
    const { data } = await apiClient.get<ProjectOut>(`/projects/${projectId}`);
    return data;
  },

  async create(payload: ProjectPayload): Promise<ProjectOut> {
    const { data } = await apiClient.post<ProjectOut>("/projects", payload);
    return data;
  },

  async update(projectId: number, payload: Partial<ProjectPayload>): Promise<ProjectOut> {
    const { data } = await apiClient.put<ProjectOut>(`/projects/${projectId}`, payload);
    return data;
  },

  async remove(projectId: number): Promise<void> {
    await apiClient.delete(`/projects/${projectId}`);
  },

  async listLogs(
    projectId: number,
    params?: { limit?: number; cursor?: string | null; stage?: ProgressStage | "" }
  ): Promise<ProgressLogCursorPage> {
    const query: Record<string, string | number> = { limit: params?.limit ?? 15 };
    if (params?.cursor) query.cursor = params.cursor;
    if (params?.stage) query.stage = params.stage;
    const { data } = await apiClient.get<ProgressLogCursorPage>(`/projects/${projectId}/logs`, {
      params: query,
    });
    return data;
  },

  async createLog(projectId: number, payload: ProgressLogPayload): Promise<ProgressLogOut> {
    const { data } = await apiClient.post<ProgressLogOut>(`/projects/${projectId}/logs`, payload);
    return data;
  },

  async updateLog(
    projectId: number,
    logId: number,
    payload: Partial<ProgressLogPayload>
  ): Promise<ProgressLogOut> {
    const { data } = await apiClient.put<ProgressLogOut>(
      `/projects/${projectId}/logs/${logId}`,
      payload
    );
    return data;
  },

  async removeLog(projectId: number, logId: number): Promise<void> {
    await apiClient.delete(`/projects/${projectId}/logs/${logId}`);
  },
};

export const todosApi = {
  async listCursor(params?: {
    limit?: number;
    cursor?: string | null;
    done?: boolean | null;
    project_id?: number | null;
  }): Promise<TodoCursorPage> {
    const query: Record<string, string | number | boolean> = { limit: params?.limit ?? 20 };
    if (params?.cursor) query.cursor = params.cursor;
    if (params?.done !== undefined && params?.done !== null) query.done = params.done;
    if (params?.project_id !== undefined && params?.project_id !== null) {
      query.project_id = params.project_id;
    }
    const { data } = await apiClient.get<TodoCursorPage>("/todos/cursor", { params: query });
    return data;
  },

  async create(payload: { title: string; done?: boolean; project_id?: number | null }): Promise<TodoOut> {
    const { data } = await apiClient.post<TodoOut>("/todos", payload);
    return data;
  },

  async update(
    todoId: number,
    payload: { title?: string; done?: boolean; project_id?: number | null }
  ): Promise<TodoOut> {
    const { data } = await apiClient.put<TodoOut>(`/todos/${todoId}`, payload);
    return data;
  },

  async remove(todoId: number): Promise<void> {
    await apiClient.delete(`/todos/${todoId}`);
  },
};
