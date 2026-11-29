import { http, HttpResponse } from "msw";

export const SUPABASE = "http://supabase.test";

function b64url(obj: object) {
  return Buffer.from(JSON.stringify(obj)).toString("base64url");
}

/** A structurally valid (unsigned) JWT, which is all supabase-js needs on the client. */
export function fakeJwt(sub: string, email: string) {
  const now = Math.floor(Date.now() / 1000);
  return [
    b64url({ alg: "HS256", typ: "JWT" }),
    b64url({ sub, email, aud: "authenticated", role: "authenticated", exp: now + 3600 }),
    "sig",
  ].join(".");
}

export function fakeSession(email = "raman@test.dev", id = "11111111-1111-1111-1111-111111111111") {
  const now = Math.floor(Date.now() / 1000);
  return {
    access_token: fakeJwt(id, email),
    refresh_token: "refresh-1",
    token_type: "bearer",
    expires_in: 3600,
    expires_at: now + 3600,
    user: {
      id,
      email,
      aud: "authenticated",
      role: "authenticated",
      app_metadata: {},
      user_metadata: {},
      created_at: new Date().toISOString(),
    },
  };
}

export const supabaseHandlers = {
  signInOk: (email = "raman@test.dev") =>
    http.post(`${SUPABASE}/auth/v1/token`, () => HttpResponse.json(fakeSession(email))),
  signInBadPassword: () =>
    http.post(`${SUPABASE}/auth/v1/token`, () =>
      HttpResponse.json(
        { code: "invalid_credentials", error_code: "invalid_credentials", msg: "Invalid login credentials" },
        { status: 400 },
      ),
    ),
  signUpNeedsConfirmation: (email = "new@test.dev") =>
    http.post(`${SUPABASE}/auth/v1/signup`, () =>
      HttpResponse.json({ ...fakeSession(email).user, confirmation_sent_at: new Date().toISOString() }),
    ),
  signOutOk: () => http.post(`${SUPABASE}/auth/v1/logout`, () => new HttpResponse(null, { status: 204 })),
};
