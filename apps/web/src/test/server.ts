import { setupServer } from "msw/node";

/** Fake FastAPI. Each test adds the handlers it needs with `server.use(...)`. */
export const server = setupServer();

export const API = "http://api.test";
