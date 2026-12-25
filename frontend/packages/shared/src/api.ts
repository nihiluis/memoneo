import createClient from "openapi-fetch"
import type { operations, paths } from "./openapi-types.js"

type JsonContent<T> = T extends { content: { "application/json": infer Body } }
  ? Body
  : never

type JsonRequestBody<T> = T extends { requestBody: infer Body }
  ? JsonContent<Body>
  : never

type JsonResponse<T, Status extends number = 200> = T extends {
  responses: { [K in Status]: infer Response }
}
  ? JsonContent<Response>
  : never

export type Note = JsonResponse<operations["getNotes"]>[number] & {
  decryptedBody?: string
}
export type NoteInput = JsonRequestBody<operations["putNote"]>
export type NoteUpdate = JsonRequestBody<operations["putNotesById"]>
export type NoteFileData = JsonResponse<operations["putNotesByIdFile"]>
export type NoteFileDataInput = JsonRequestBody<operations["putNotesByIdFile"]>
export type NoteIdAndTitle = JsonResponse<operations["getNotesIds"]>[number]

export type PlannerItemRow = JsonResponse<operations["getPlannerTodos"]>[number]
export type PlannerItemRowInput = JsonRequestBody<operations["putPlannerTodosById"]>
/** `conflict` carries the stored item, which is no longer at the base version. */
export type PlannerItemSave =
  | { status: "saved" | "conflict"; item: PlannerItemRow }
  | { status: "missing" }

export type ApiResult<T> = { data?: T; error?: Error }
type DeletedNote = JsonResponse<operations["deleteNotes"]>[number]
type OpenApiResult<T> = { data?: T; error?: unknown; response: Response }

/** An error response from the API, as opposed to a failed connection. */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message)
    this.name = "ApiError"
  }
}

/** The note changed on the server since the update's `expected_version`. */
export function isVersionConflict(error: unknown) {
  return error instanceof ApiError && error.status === 409
}

export class MemoneoApiClient {
  private readonly client

  constructor(
    private readonly token: string,
    private readonly baseUrl: string
  ) {
    this.client = createClient<paths>({
      baseUrl,
      headers: {
        "content-type": "application/json",
        Authorization: `Bearer ${this.token}`,
      },
    })
  }

  async getNotes(): Promise<ApiResult<Note[]>> {
    return this.request(this.client.GET("/notes"))
  }

  async getNoteIds(): Promise<ApiResult<{ id: string; title: string }[]>> {
    return this.request(this.client.GET("/notes/ids"))
  }

  async upsertNotes(notes: NoteInput[]): Promise<ApiResult<Note[]>> {
    return this.request(this.client.POST("/notes/bulk", { body: notes }))
  }

  async updateNote(
    id: string,
    note: NoteUpdate
  ): Promise<ApiResult<Note>> {
    return this.request(
      this.client.PUT("/notes/{id}", {
        params: { path: { id } },
        body: note,
      })
    )
  }

  async archiveNotes(ids: string[]): Promise<ApiResult<DeletedNote[]>> {
    return this.request(this.client.POST("/notes/archive", { body: { ids } }))
  }

  async deleteNotes(ids: string[]): Promise<ApiResult<DeletedNote[]>> {
    return this.request(this.client.DELETE("/notes", { body: { ids } }))
  }

  async upsertNoteFiles(
    files: NoteFileDataInput[]
  ): Promise<ApiResult<NoteFileData[]>> {
    const returning: NoteFileData[] = []
    for (const file of files) {
      if (!file.note_id) {
        return { error: new Error("note_id is required for note file data") }
      }
      const result = await this.request<NoteFileData>(
        this.client.PUT(
          "/notes/{id}/file",
          {
            params: { path: { id: file.note_id } },
            body: file,
          }
        )
      )
      if (result.error) {
        return { error: result.error }
      }
      if (result.data) {
        returning.push(result.data)
      }
    }
    return { data: returning }
  }

  async getTodos(): Promise<ApiResult<PlannerItemRow[]>> {
    return this.request(this.client.GET("/planner/todos"))
  }

  async getGoals(): Promise<ApiResult<PlannerItemRow[]>> {
    return this.request(this.client.GET("/planner/goals"))
  }

  async getGoalFolders(): Promise<ApiResult<PlannerItemRow[]>> {
    return this.request(this.client.GET("/planner/goal-folders"))
  }

  async saveTodo(id: string, item: PlannerItemRowInput): Promise<ApiResult<PlannerItemSave>> {
    return this.savePlannerItem(
      this.client.PUT("/planner/todos/{id}", { params: { path: { id } }, body: item })
    )
  }

  async saveGoal(id: string, item: PlannerItemRowInput): Promise<ApiResult<PlannerItemSave>> {
    return this.savePlannerItem(
      this.client.PUT("/planner/goals/{id}", { params: { path: { id } }, body: item })
    )
  }

  async saveGoalFolder(id: string, item: PlannerItemRowInput): Promise<ApiResult<PlannerItemSave>> {
    return this.savePlannerItem(
      this.client.PUT("/planner/goal-folders/{id}", { params: { path: { id } }, body: item })
    )
  }

  private async savePlannerItem(
    request: Promise<OpenApiResult<PlannerItemRow>>
  ): Promise<ApiResult<PlannerItemSave>> {
    try {
      const { data, error, response } = await request
      if (data) return { data: { status: "saved", item: data } }
      if (response.status === 409) {
        return { data: { status: "conflict", item: error as PlannerItemRow } }
      }
      if (response.status === 404) return { data: { status: "missing" } }
      return { error: this.toError(error, response) }
    } catch (error) {
      return { error: this.toTransportError(error) }
    }
  }

  private async request<T>(request: Promise<OpenApiResult<T>>): Promise<ApiResult<T>> {
    try {
      const result = await request
      if (result.error) {
        return { error: this.toError(result.error, result.response) }
      }
      return { data: result.data as T }
    } catch (error) {
      return { error: this.toTransportError(error) }
    }
  }

  private toTransportError(error: unknown): Error {
    if (error instanceof Error) {
      return new Error(`API request failed for ${this.baseUrl}: ${getErrorMessages(error)}`, {
        cause: error,
      })
    }

    return new Error(`API request failed for ${this.baseUrl}: ${String(error)}`)
  }

  private toError(error: unknown, response: Response): Error {
    if (error instanceof Error) {
      return error
    }
    const detail = typeof error === "string" ? error : JSON.stringify(error)
    return new ApiError(
      `API request failed: ${response.status} ${response.statusText}${detail ? `: ${detail}` : ""}`,
      response.status
    )
  }
}

function getErrorMessages(error: Error): string {
  const messages: string[] = []
  let current: unknown = error

  while (current instanceof Error) {
    const currentMessage = current.message
    const alreadyIncluded = messages.some(
      message =>
        message === currentMessage || message.includes(currentMessage)
    )
    if (currentMessage && !alreadyIncluded) {
      messages.push(currentMessage)
    }

    current = current.cause
  }

  return messages.join(": ")
}

export function createApiClient(token: string, baseUrl: string) {
  return new MemoneoApiClient(token, baseUrl)
}
