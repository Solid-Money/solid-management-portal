import api from "@/lib/api";
import type {
  ClaudeJob,
  ClaudeJobs,
  TaskBoards,
  TaskPartners,
  TaskCreateInput,
  TaskDetail,
  TaskNotifications,
  TaskListFilters,
  TaskListPage,
  TaskPatchInput,
  TaskPerson,
  TaskReaction,
  TaskSprintPage,
  TaskUpdate,
  TaskUpload,
  TaskBodyInput,
  TaskBodyFormat,
  TaskCampaign,
  TaskCampaignColor,
  TaskCampaignInput,
  TaskMarketingOverview,
  TaskSearchPage,
  TaskTeamPage,
  TaskTeamScope,
  TaskArea,
} from "@/types/tasks";

/**
 * Admin Tasks (`/admin/v1/tasks/*`). admins-service checks the Firebase
 * token, then proxies to flash-support-service; the admin acting is always
 * the signed-in one.
 */
const base = "/admin/v1/tasks";

export const getTaskPeople = async () =>
  (await api.get<TaskPerson[]>(`${base}/people`)).data;

export const getTasks = async (filters: TaskListFilters, page = 0) =>
  (
    await api.get<TaskListPage>(base, {
      params: {
        view: filters.view,
        ...(filters.owner ? { owner: filters.owner } : {}),
        ...(filters.priority ? { priority: filters.priority } : {}),
        ...(filters.label ? { label: filters.label } : {}),
        ...(filters.q ? { q: filters.q } : {}),
        ...(filters.board ? { board: filters.board } : {}),
        ...(filters.area ? { area: filters.area } : {}),
        ...(page ? { page } : {}),
      },
    })
  ).data;

/** The Team tab: what everyone is on, by status. */
export const getTeam = async (params: { scope: TaskTeamScope; area: TaskArea | null; helpers: boolean }) =>
  (
    await api.get<TaskTeamPage>(`${base}/team`, {
      params: {
        scope: params.scope,
        ...(params.area ? { area: params.area } : {}),
        ...(params.helpers ? {} : { helpers: "false" }),
      },
    })
  ).data;

/** One search across every board, open and closed: words, "a phrase", or a task number. */
export const searchTasks = async (q: string) =>
  (await api.get<TaskSearchPage>(`${base}/search`, { params: { q } })).data;

/** A week's sprint (any day in it; this week's when absent) and the backlog. */
export const getTaskSprint = async (start?: string) =>
  (await api.get<TaskSprintPage>(`${base}/sprint`, { params: start ? { start } : {} })).data;

/** Polled for the nav badge: a failure just leaves the badge off. */
export const getTaskCounts = async () =>
  (
    await api.get<TaskListPage>(base, {
      params: { view: "mentions" },
      quietErrors: true,
    })
  ).data.counts;

// ---- Partners ----------------------------------------------------------------

/** Escalated support cases, by the partner (or team) they wait on. */
export const getTaskPartners = async () =>
  // Polled, and the tab shows its own error with a retry: no toast each minute.
  (await api.get<TaskPartners>(`${base}/partners`, { quietErrors: true })).data;

/** The partner's ticket and the follow-up date: not an escalation again. */
export const updateEscalation = async (
  caseId: string,
  input: { externalRef?: string | null; followUpAt?: string },
) => (await api.patch<unknown>(`/admin/v1/support/cases/${encodeURIComponent(caseId)}/escalation`, input)).data;

// ---- Boards ------------------------------------------------------------------

export const getTaskBoards = async () =>
  (await api.get<TaskBoards>(`${base}/boards`)).data;

export const createTaskBoard = async (name: string) =>
  (await api.post<TaskBoards>(`${base}/boards`, { name })).data;

export const renameTaskBoard = async (key: string, name: string) =>
  (await api.patch<TaskBoards>(`${base}/boards/${encodeURIComponent(key)}`, { name })).data;

/** Its tasks stay, on no board. */
export const deleteTaskBoard = async (key: string) =>
  (await api.delete<TaskBoards>(`${base}/boards/${encodeURIComponent(key)}`)).data;

export const getTask = async (id: string) =>
  (await api.get<TaskDetail>(`${base}/${id}`)).data;

export const createTask = async (input: TaskCreateInput) =>
  (await api.post<TaskDetail>(base, input)).data;

export const patchTask = async (id: string, input: TaskPatchInput) =>
  (await api.patch<TaskDetail>(`${base}/${id}`, input)).data;

/** Only the person who opened it can; the backend keeps a copy aside. */
export const deleteTask = async (id: string) =>
  (await api.delete<{ deleted: true }>(`${base}/${id}`)).data;

/**
 * Moves a support chat (its link, its customer's, its open cases) from this
 * task to another open one; `to` is "T-473" or an id. Returns this task.
 */
export const moveTaskChat = async (id: string, input: { conversationId: string; to: string }) =>
  (await api.post<TaskDetail>(`${base}/${id}/move-chat`, input)).data;

export const followTask = async (id: string, follow: boolean) =>
  (await api.post<{ following: boolean }>(`${base}/${id}/follow`, { follow })).data;

export const postTaskUpdate = async (
  id: string,
  input: TaskBodyInput & { parentId?: string },
) => (await api.post<TaskUpdate>(`${base}/${id}/updates`, input)).data;

export const editTaskUpdate = async (
  id: string,
  updateId: string,
  input: { body: string; format?: TaskBodyFormat; mentions?: string[] },
) => (await api.patch<TaskUpdate>(`${base}/${id}/updates/${updateId}`, input)).data;

export const deleteTaskUpdate = async (id: string, updateId: string) =>
  (await api.delete<{ deleted: true }>(`${base}/${id}/updates/${updateId}`)).data;

export const reactToTaskUpdate = async (id: string, updateId: string, emoji: TaskReaction) =>
  (await api.post<TaskUpdate>(`${base}/${id}/updates/${updateId}/reactions`, { emoji })).data;

export const addChecklistItem = async (
  id: string,
  input: { text: string; ownerEmail?: string },
) => (await api.post<TaskDetail>(`${base}/${id}/checklist`, input)).data;

export const patchChecklistItem = async (
  id: string,
  itemId: string,
  input: { text?: string; ownerEmail?: string | null; done?: boolean },
) => (await api.patch<TaskDetail>(`${base}/${id}/checklist/${itemId}`, input)).data;

export const deleteChecklistItem = async (id: string, itemId: string) =>
  (await api.delete<TaskDetail>(`${base}/${id}/checklist/${itemId}`)).data;

/** A pasted, dropped or picked image (or PDF), ready to attach to an update. */
export const uploadTaskFile = async (file: File) => {
  const form = new FormData();
  form.append("file", file, file.name || "image.png");
  return (await api.post<TaskUpload>(`${base}/uploads`, form)).data;
};

// ---- The bell ------------------------------------------------------------

/** Polled for the bell: a failure just leaves it quiet. */
export const getTaskNotifications = async () =>
  (await api.get<TaskNotifications>(`${base}/notifications`, { quietErrors: true })).data;

export const markTaskNotificationsRead = async (input: { ids?: string[]; all?: boolean }) =>
  (await api.post<{ unread: number }>(`${base}/notifications/read`, input)).data;

// ---- Marketing --------------------------------------------------------------

/** The live campaigns and their pieces, or the pieces going out between two days. */
export const getMarketing = async (range?: { from: string; to: string }) =>
  (await api.get<TaskMarketingOverview>(`${base}/marketing`, { params: range ?? {} })).data;

export const createCampaign = async (input: {
  name: string;
  startOn?: string;
  endOn?: string;
  color?: TaskCampaignColor;
}) => (await api.post<TaskCampaign>(`${base}/campaigns`, input)).data;

export const patchCampaign = async (id: string, input: TaskCampaignInput) =>
  (await api.patch<TaskCampaign>(`${base}/campaigns/${id}`, input)).data;

/** `request` asks the piece's approvers; `approve` signs it off. */
export const taskApproval = async (id: string, action: "request" | "approve") =>
  (await api.post<TaskDetail>(`${base}/${id}/approval`, { action })).data;

/**
 * Claude's jobs on one task (the chip in its drawer). Read quietly: it is a
 * side panel, and a backend without the queue has no such route.
 */
export const getClaudeJobs = async (taskId: string) =>
  (await api.get<ClaudeJobs>(`${base}/claude/jobs`, { params: { task: taskId }, quietErrors: true })).data;

/**
 * Ship to production: the backend lets only people on the ship list, and only
 * for the job as it was shown (its `rev`). If the job moved since (another
 * commit, other pull requests) it answers 409.
 */
export const shipClaudeJob = async (jobId: string, rev: number) =>
  (await api.post<ClaudeJob>(`${base}/claude/jobs/${jobId}/go`, { rev })).data;

/** The asker takes a job back while no run is on it. */
export const cancelClaudeJob = async (jobId: string) =>
  (await api.post<ClaudeJob>(`${base}/claude/jobs/${jobId}/cancel`)).data;
