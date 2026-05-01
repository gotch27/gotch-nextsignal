import { describe, expect, it, vi } from "vitest";
import {
  allowAnonymous,
  businessProcess,
  createNextSignalApp,
  ok,
  requireAnyRole,
  requireRole,
  requireUser,
  value
} from "../src";

describe("auth helpers", () => {
  it("allows anonymous processes explicitly", async () => {
    const process = businessProcess({
      name: "public.health",
      auth: allowAnonymous(),
      validate: () => ok(),
      handle() {
        return value("ok");
      }
    });
    const app = createNextSignalApp({ processes: [process], services: {} });

    const result = await app.dispatch("public.health");

    expect(result).toMatchObject({
      ok: true,
      data: "ok"
    });
  });

  it("requires a user through the configured requireUser adapter", async () => {
    const requireUserAdapter = vi.fn(() => value({ id: "user_1" }));
    const process = businessProcess({
      name: "users.me",
      auth: requireUser(),
      validate: () => ok(),
      handle() {
        return value("loaded");
      }
    });
    const app = createNextSignalApp({
      processes: [process],
      services: {},
      adapters: {
        auth: {
          requireUser: requireUserAdapter
        }
      }
    });

    const result = await app.dispatch("users.me");

    expect(result.ok).toBe(true);
    expect(requireUserAdapter).toHaveBeenCalledOnce();
  });

  it("falls back to currentUser when requireUser is not provided", async () => {
    const currentUser = vi.fn(() => ({ id: "user_1" }));
    const process = businessProcess({
      name: "users.current",
      auth: requireUser(),
      validate: () => ok(),
      handle() {
        return value("loaded");
      }
    });
    const app = createNextSignalApp({
      processes: [process],
      services: {},
      adapters: {
        auth: {
          currentUser
        }
      }
    });

    const result = await app.dispatch("users.current");

    expect(result.ok).toBe(true);
    expect(currentUser).toHaveBeenCalledOnce();
  });

  it("returns an auth fault when no auth adapter is configured", async () => {
    const process = businessProcess({
      name: "users.secure",
      auth: requireUser(),
      validate: () => ok(),
      handle() {
        return value("loaded");
      }
    });
    const app = createNextSignalApp({ processes: [process], services: {} });

    const result = await app.dispatch("users.secure");

    expect(result).toMatchObject({
      ok: false,
      errors: [{ message: "Authentication adapter is not configured." }],
      meta: {
        kind: "auth",
        process: "users.secure"
      }
    });
  });

  it("requires a role through the auth adapter", async () => {
    const hasRole = vi.fn((_ctx, role: string) => role === "admin");
    const process = businessProcess({
      name: "admin.dashboard",
      auth: requireRole("admin"),
      validate: () => ok(),
      handle() {
        return value("loaded");
      }
    });
    const app = createNextSignalApp({
      processes: [process],
      services: {},
      adapters: {
        auth: {
          currentUser: () => ({ id: "user_1" }),
          hasRole
        }
      }
    });

    const result = await app.dispatch("admin.dashboard");

    expect(result.ok).toBe(true);
    expect(hasRole).toHaveBeenCalledWith(expect.any(Object), "admin");
  });

  it("returns forbidden when the required role is missing", async () => {
    const process = businessProcess({
      name: "admin.missingRole",
      auth: requireRole("admin"),
      validate: () => ok(),
      handle() {
        return value("loaded");
      }
    });
    const app = createNextSignalApp({
      processes: [process],
      services: {},
      adapters: {
        auth: {
          currentUser: () => ({ id: "user_1" }),
          hasRole: () => false
        }
      }
    });

    const result = await app.dispatch("admin.missingRole");

    expect(result).toMatchObject({
      ok: false,
      errors: [{ message: "Required role missing: admin." }],
      meta: {
        kind: "forbidden",
        process: "admin.missingRole"
      }
    });
  });

  it("allows any configured role", async () => {
    const process = businessProcess({
      name: "staff.area",
      auth: requireAnyRole(["support", "admin"]),
      validate: () => ok(),
      handle() {
        return value("loaded");
      }
    });
    const app = createNextSignalApp({
      processes: [process],
      services: {},
      adapters: {
        auth: {
          currentUser: () => ({ id: "user_1" }),
          hasRole: (_ctx, role) => role === "support"
        }
      }
    });

    const result = await app.dispatch("staff.area");

    expect(result.ok).toBe(true);
  });
});
