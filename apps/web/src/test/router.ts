import { vi } from "vitest";

/** Shared fake for next/navigation; mocked globally in vitest.setup.ts. */
export const router = {
  push: vi.fn(),
  replace: vi.fn(),
  back: vi.fn(),
  refresh: vi.fn(),
  prefetch: vi.fn(),
};

export const navigation = { pathname: "/", search: "" };
