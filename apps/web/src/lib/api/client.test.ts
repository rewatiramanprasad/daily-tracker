import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { server } from "@/test/server";
import { ApiError, createApiClient, unwrap } from "./client";

const API = "http://api.test";

describe("API client", () => {
  it("sends the Supabase access token as a bearer token", async () => {
    let auth: string | null = null;
    server.use(
      http.get(`${API}/v1/me`, ({ request }) => {
        auth = request.headers.get("authorization");
        return HttpResponse.json({ id: "u1" });
      }),
    );
    const api = createApiClient(async () => "tok-123");
    await api.GET("/v1/me");
    expect(auth).toBe("Bearer tok-123");
  });

  it("sends no Authorization header when logged out", async () => {
    let auth: string | null = "unset";
    server.use(
      http.get(`${API}/health`, ({ request }) => {
        auth = request.headers.get("authorization");
        return HttpResponse.json({ status: "ok" });
      }),
    );
    await createApiClient(async () => null).GET("/health");
    expect(auth).toBeNull();
  });

  it("unwrap returns data on success", async () => {
    server.use(http.get(`${API}/health`, () => HttpResponse.json({ status: "ok" })));
    const data = unwrap(await createApiClient(async () => null).GET("/health"));
    expect(data).toEqual({ status: "ok" });
  });

  it("unwrap throws ApiError with status and FastAPI's detail message", async () => {
    server.use(
      http.get(`${API}/v1/me`, () =>
        HttpResponse.json({ detail: "Invalid token" }, { status: 401 }),
      ),
    );
    const res = await createApiClient(async () => "bad").GET("/v1/me");
    expect(() => unwrap(res)).toThrow(ApiError);
    expect(() => unwrap(res)).toThrow("Invalid token");
    try {
      unwrap(res);
    } catch (e) {
      expect((e as ApiError).status).toBe(401);
    }
  });

  it("unwrap explains validation errors in plain words", async () => {
    server.use(
      http.get(`${API}/v1/me`, () =>
        HttpResponse.json(
          { detail: [{ loc: ["body", "amount"], msg: "Input should be greater than 0" }] },
          { status: 422 },
        ),
      ),
    );
    const res = await createApiClient(async () => "t").GET("/v1/me");
    expect(() => unwrap(res)).toThrow("amount: Input should be greater than 0");
  });
});
