import createClient from "openapi-fetch";
import { env } from "@/lib/env";
import type { components, paths } from "./schema";

/** Request/response shapes generated from FastAPI, e.g. `Schemas["ExpenseOut"]`. */
export type Schemas = components["schemas"];
export type ApiClient = ReturnType<typeof createApiClient>;

export function createApiClient(getAccessToken: () => Promise<string | null>) {
  const client = createClient<paths>({ baseUrl: env.apiUrl });
  client.use({
    async onRequest({ request }) {
      const token = await getAccessToken();
      if (token) request.headers.set("Authorization", `Bearer ${token}`);
      return request;
    },
  });
  return client;
}

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

type ValidationIssue = { loc?: (string | number)[]; msg?: string };

function errorMessage(error: unknown, status: number): string {
  const detail = (error as { detail?: unknown } | undefined)?.detail;
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) {
    return (detail as ValidationIssue[])
      .map((d) => {
        const field = d.loc?.filter((p) => p !== "body" && p !== "query").join(".");
        return field ? `${field}: ${d.msg}` : (d.msg ?? "Invalid value");
      })
      .join(", ");
  }
  return `Request failed (${status})`;
}

/** Return `data`, or throw an ApiError carrying FastAPI's error message. */
export function unwrap<T>(result: { data?: T; error?: unknown; response: Response }): T {
  if (!result.response.ok || result.error !== undefined) {
    throw new ApiError(errorMessage(result.error, result.response.status), result.response.status);
  }
  return result.data as T;
}
