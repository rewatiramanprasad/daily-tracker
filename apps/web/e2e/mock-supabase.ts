/**
 * A stand-in for Supabase Auth (GoTrue), so E2E tests never touch the real project.
 *
 * - Anyone can sign up; there is no email confirmation.
 * - Users live in memory and are gone when the server stops.
 * - Access tokens are HS256 JWTs. The E2E API verifies them with the same secret
 *   (SUPABASE_JWT_SECRET), exactly like a Supabase project on the legacy JWT secret.
 *
 * Run with Node 24+ (it runs TypeScript directly): node e2e/mock-supabase.ts
 */
import { createHash, createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";

const PORT = Number(process.env.E2E_SUPABASE_PORT ?? 54399);
const SECRET = process.env.E2E_JWT_SECRET ?? "e2e-jwt-secret-not-for-production";
const TOKEN_TTL = 60 * 60;

type User = { id: string; email: string; password: string; created_at: string };

const users = new Map<string, User>(); // by email
const refreshTokens = new Map<string, string>(); // refresh token -> email

/** The same email always gets the same id, like a real account would. */
function idFor(email: string): string {
  const h = createHash("sha256").update(email).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

function signJwt(claims: Record<string, unknown>): string {
  const part = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const body = `${part({ alg: "HS256", typ: "JWT" })}.${part(claims)}`;
  return `${body}.${createHmac("sha256", SECRET).update(body).digest("base64url")}`;
}

function verifyJwt(token: string): { email?: string } | null {
  const [head, payload, sig] = token.split(".");
  if (!head || !payload || !sig) return null;
  const expected = createHmac("sha256", SECRET).update(`${head}.${payload}`).digest();
  const given = Buffer.from(sig, "base64url");
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  const claims = JSON.parse(Buffer.from(payload, "base64url").toString());
  return claims.exp > Date.now() / 1000 ? claims : null;
}

function publicUser(u: User) {
  return {
    id: u.id,
    aud: "authenticated",
    role: "authenticated",
    email: u.email,
    email_confirmed_at: u.created_at,
    app_metadata: { provider: "email", providers: ["email"] },
    user_metadata: {},
    identities: [],
    created_at: u.created_at,
    updated_at: u.created_at,
  };
}

function session(u: User) {
  const now = Math.floor(Date.now() / 1000);
  const refresh_token = randomUUID();
  refreshTokens.set(refresh_token, u.email);
  return {
    access_token: signJwt({
      sub: u.id,
      email: u.email,
      aud: "authenticated",
      role: "authenticated",
      iat: now,
      exp: now + TOKEN_TTL,
    }),
    token_type: "bearer",
    expires_in: TOKEN_TTL,
    expires_at: now + TOKEN_TTL,
    refresh_token,
    user: publicUser(u),
  };
}

async function body(req: IncomingMessage): Promise<Record<string, string>> {
  let raw = "";
  for await (const chunk of req) raw += chunk;
  return raw ? JSON.parse(raw) : {};
}

function send(res: ServerResponse, status: number, data?: unknown) {
  res.writeHead(status, data === undefined ? {} : { "Content-Type": "application/json" });
  res.end(data === undefined ? undefined : JSON.stringify(data));
}

/** GoTrue's error shape, which supabase-js turns into an AuthError with this message. */
function fail(res: ServerResponse, status: number, code: string, msg: string) {
  send(res, status, { code: status, error_code: code, msg });
}

const server = createServer(async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", req.headers.origin ?? "*");
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,PUT,DELETE,OPTIONS");
  res.setHeader(
    "Access-Control-Allow-Headers",
    req.headers["access-control-request-headers"] ?? "*",
  );
  if (req.method === "OPTIONS") return send(res, 204);

  const url = new URL(req.url ?? "/", `http://localhost:${PORT}`);
  const route = `${req.method} ${url.pathname}`;

  try {
    if (route === "GET /health") return send(res, 200, { status: "ok" });

    if (route === "POST /auth/v1/signup") {
      const { email, password } = await body(req);
      const key = email?.trim().toLowerCase();
      if (!key || !password || password.length < 6) {
        return fail(res, 422, "validation_failed", "Password should be at least 6 characters.");
      }
      if (users.has(key)) return fail(res, 422, "user_already_exists", "User already registered");
      const user = { id: idFor(key), email: key, password, created_at: new Date().toISOString() };
      users.set(key, user);
      return send(res, 200, session(user));
    }

    if (route === "POST /auth/v1/token") {
      const grant = url.searchParams.get("grant_type");
      const data = await body(req);
      if (grant === "password") {
        const user = users.get(data.email?.trim().toLowerCase() ?? "");
        if (!user || user.password !== data.password) {
          return fail(res, 400, "invalid_credentials", "Invalid login credentials");
        }
        return send(res, 200, session(user));
      }
      if (grant === "refresh_token") {
        const email = refreshTokens.get(data.refresh_token ?? "");
        const user = email ? users.get(email) : undefined;
        if (!user) return fail(res, 400, "refresh_token_not_found", "Invalid Refresh Token");
        refreshTokens.delete(data.refresh_token);
        return send(res, 200, session(user));
      }
      return fail(res, 400, "unsupported_grant_type", `Unsupported grant: ${grant}`);
    }

    if (route === "GET /auth/v1/user") {
      const claims = verifyJwt((req.headers.authorization ?? "").replace(/^Bearer /, ""));
      const user = claims?.email ? users.get(claims.email) : undefined;
      if (!user) return fail(res, 401, "bad_jwt", "invalid JWT");
      return send(res, 200, publicUser(user));
    }

    if (route === "POST /auth/v1/logout") return send(res, 204);

    return fail(res, 404, "not_found", `Mock Supabase has no ${route}`);
  } catch (err) {
    return fail(res, 500, "unexpected_failure", String(err));
  }
});

server.listen(PORT, () => console.log(`Mock Supabase Auth on http://localhost:${PORT}`));
