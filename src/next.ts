import type { NextSignalApp } from "./app.js";
import { systemFail, type Result } from "./result.js";

export type NextRouteContext = {
  params?: Promise<Record<string, string | string[]>> | Record<string, string | string[]>;
};

export function createNextRoute(app: NextSignalApp, processName: string) {
  return async function nextSignalRoute(request: Request, routeContext: NextRouteContext = {}) {
    const process = app.processes.get(processName);
    if (process && process.kind !== "api") {
      return resultToResponse(systemFail(new Error(`Process is not an API process: ${processName}`)));
    }

    const input = await bindRequest(request, routeContext);
    const result = await app.dispatch(processName, input, {
      request: {
        method: request.method,
        url: request.url,
        headers: Object.fromEntries(request.headers.entries())
      },
      runtime: "api"
    });
    return resultToResponse(result);
  };
}

async function bindRequest(request: Request, routeContext: NextRouteContext) {
  const url = new URL(request.url);
  const query = Object.fromEntries(url.searchParams.entries());
  const params = routeContext.params ? await routeContext.params : {};
  const body = await readBody(request);

  return {
    ...params,
    ...query,
    ...(isPlainObject(body) ? body : body === undefined ? {} : { body })
  };
}

async function readBody(request: Request): Promise<unknown> {
  if (request.method === "GET" || request.method === "HEAD") return undefined;

  const contentType = request.headers.get("content-type") ?? "";
  if (contentType.includes("application/json")) {
    return request.json();
  }

  const text = await request.text();
  return text ? text : undefined;
}

function resultToResponse(result: Result<unknown>) {
  const status = resultStatus(result);
  return Response.json(result, { status });
}

function resultStatus(result: Result<unknown>) {
  if (result.ok) return 200;
  if (result.meta.kind === "auth") return 401;
  if (result.meta.kind === "forbidden") return 403;
  if (result.meta.kind === "notFound") return 404;
  if (result.meta.kind === "system") return 500;
  return 400;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
