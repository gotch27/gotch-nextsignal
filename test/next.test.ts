import { describe, expect, it } from "vitest";
import {
  apiProcess,
  authFail,
  businessProcess,
  createNextSignalApp,
  fail,
  forbidden,
  notFound,
  ok,
  requireUser,
  systemFail,
  validationFail,
  value
} from "../src";
import { createNextRoute } from "../src/next";

describe("createNextRoute", () => {
  it("binds JSON body, query params, and route params into one input object", async () => {
    const seenInputs: unknown[] = [];
    const process = apiProcess({
      name: "users.register",
      auth: () => ok(),
      validate: () => ok(),
      handle(ctx, input) {
        seenInputs.push(input);
        expect(ctx.metadata.runtime).toBe("api");
        return value(input);
      }
    });

    const app = createNextSignalApp({ processes: [process], services: {} });
    const route = createNextRoute(app, "users.register");
    const response = await route(
      new Request("https://example.com/api/workspaces/ws_1/users/register?invite=abc", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: "ada@example.com", name: "Ada" })
      }),
      { params: { workspaceId: "ws_1" } }
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(seenInputs[0]).toEqual({
      workspaceId: "ws_1",
      invite: "abc",
      email: "ada@example.com",
      name: "Ada"
    });
    expect(body.data).toEqual(seenInputs[0]);
  });

  it("supports async route params", async () => {
    const process = apiProcess({
      name: "users.lookup",
      auth: () => ok(),
      validate: () => ok(),
      handle(_ctx, input) {
        return value(input);
      }
    });

    const app = createNextSignalApp({ processes: [process], services: {} });
    const route = createNextRoute(app, "users.lookup");
    const response = await route(new Request("https://example.com/api/users/user_1", { method: "GET" }), {
      params: Promise.resolve({ userId: "user_1" })
    });
    const body = await response.json();

    expect(body.data).toEqual({ userId: "user_1" });
  });

  it("exposes request context to API processes", async () => {
    const process = apiProcess({
      name: "request.inspect",
      auth: () => ok(),
      validate: () => ok(),
      handle(ctx) {
        return value(ctx.request);
      }
    });

    const app = createNextSignalApp({ processes: [process], services: {} });
    const route = createNextRoute(app, "request.inspect");
    const response = await route(
      new Request("https://example.com/api/request?debug=1", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-playground-user-id": "admin"
        },
        body: JSON.stringify({ ok: true })
      })
    );
    const body = await response.json();

    expect(body.data).toMatchObject({
      method: "POST",
      url: "https://example.com/api/request?debug=1",
      headers: {
        "content-type": "application/json",
        "x-playground-user-id": "admin"
      }
    });
  });

  it("propagates request context through mediator chains", async () => {
    const child = businessProcess({
      name: "request.child",
      auth: () => ok(),
      validate: () => ok(),
      handle(ctx) {
        return value(ctx.request?.headers["x-playground-role"]);
      }
    });
    const parent = apiProcess({
      name: "request.parent",
      auth: () => ok(),
      validate: () => ok(),
      handle(ctx) {
        return ctx.mediator.dispatch("request.child");
      }
    });

    const app = createNextSignalApp({ processes: [parent, child], services: {} });
    const route = createNextRoute(app, "request.parent");
    const response = await route(
      new Request("https://example.com/api/request", {
        method: "GET",
        headers: { "x-playground-role": "admin" }
      })
    );
    const body = await response.json();

    expect(body.data).toBe("admin");
  });

  it("lets auth adapters read route headers through request context", async () => {
    const process = apiProcess({
      name: "request.secure",
      auth: requireUser(),
      validate: () => ok(),
      handle() {
        return value("secured");
      }
    });
    const app = createNextSignalApp({
      processes: [process],
      services: {},
      adapters: {
        auth: {
          currentUser(ctx) {
            const userId = ctx.request?.headers["x-user-id"];
            return userId ? { id: userId } : null;
          }
        }
      }
    });
    const route = createNextRoute(app, "request.secure");
    const response = await route(
      new Request("https://example.com/api/secure", {
        method: "GET",
        headers: { "x-user-id": "user_1" }
      })
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.data).toBe("secured");
  });

  it("wraps non-object request bodies under body", async () => {
    const process = apiProcess({
      name: "webhooks.receive",
      auth: () => ok(),
      validate: () => ok(),
      handle(_ctx, input) {
        return value(input);
      }
    });

    const app = createNextSignalApp({ processes: [process], services: {} });
    const route = createNextRoute(app, "webhooks.receive");
    const response = await route(
      new Request("https://example.com/api/webhooks", {
        method: "POST",
        headers: { "content-type": "text/plain" },
        body: "raw-payload"
      })
    );
    const body = await response.json();

    expect(body.data).toEqual({ body: "raw-payload" });
  });

  it("returns a validation response when request JSON cannot be parsed", async () => {
    const process = apiProcess({
      name: "webhooks.invalidJson",
      auth: () => ok(),
      validate: () => ok(),
      handle() {
        return ok();
      }
    });

    const app = createNextSignalApp({ processes: [process], services: {} });
    const route = createNextRoute(app, "webhooks.invalidJson");
    const response = await route(
      new Request("https://example.com/api/webhooks", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "{"
      })
    );
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body).toMatchObject({
      ok: false,
      errors: [{ message: "Request body could not be parsed." }],
      meta: { kind: "validation" }
    });
  });

  it.each([
    ["success", ok(), 200],
    ["validation", validationFail("Invalid."), 400],
    ["business", fail("Rule failed."), 400],
    ["auth", authFail(), 401],
    ["forbidden", forbidden(), 403],
    ["not found", notFound(), 404],
    ["system", systemFail(new Error("Broken.")), 500]
  ])("maps %s results to HTTP status %i", async (_name, result, status) => {
    const process = apiProcess({
      name: `status.${status}.${result.meta.kind}`,
      auth: () => ok(),
      validate: () => ok(),
      handle() {
        return result;
      }
    });

    const app = createNextSignalApp({ processes: [process], services: {} });
    const route = createNextRoute(app, process.name);
    const response = await route(new Request("https://example.com/api/status", { method: "POST" }));

    expect(response.status).toBe(status);
  });

  it("returns a system fault response when the process is missing", async () => {
    const app = createNextSignalApp({ processes: [], services: {} });
    const route = createNextRoute(app, "missing.process");
    const response = await route(new Request("https://example.com/api/missing", { method: "POST" }));
    const body = await response.json();

    expect(response.status).toBe(500);
    expect(body).toMatchObject({
      ok: false,
      errors: [{ message: "Process not registered: missing.process" }],
      meta: { kind: "system" }
    });
  });

  it("returns a system fault response when the process is not an API process", async () => {
    const process = businessProcess({
      name: "users.create",
      auth: () => ok(),
      validate: () => ok(),
      handle() {
        return ok();
      }
    });
    const app = createNextSignalApp({ processes: [process], services: {} });
    const route = createNextRoute(app, "users.create");
    const response = await route(new Request("https://example.com/api/users", { method: "POST" }));
    const body = await response.json();

    expect(response.status).toBe(500);
    expect(body).toMatchObject({
      ok: false,
      errors: [{ message: "Process is not an API process: users.create" }],
      meta: { kind: "system" }
    });
  });

  it("dispatches API processes through mediator chains", async () => {
    const child = businessProcess<{ name: string }, { name: string; normalized: true }>({
      name: "users.normalize",
      auth: () => ok(),
      validate: () => ok(),
      handle(_ctx, input) {
        return value({ name: input.name.trim(), normalized: true });
      }
    });
    const parent = apiProcess<{ name: string }, unknown>({
      name: "users.register",
      auth: () => ok(),
      validate: () => ok(),
      handle(ctx, input) {
        return ctx.mediator.dispatch("users.normalize", input);
      }
    });

    const app = createNextSignalApp({ processes: [parent, child], services: {} });
    const route = createNextRoute(app, "users.register");
    const response = await route(
      new Request("https://example.com/api/users/register", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: " Ada " })
      })
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.data).toEqual({ name: "Ada", normalized: true });
    expect(body.meta.process).toBe("users.register");
  });
});
