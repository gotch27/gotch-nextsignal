import type { NextSignalApp } from "./app.js";
import { systemFail, validationFail, value, type Result } from "./result.js";

export type NextRouteContext = {
  params?: Promise<Record<string, string | string[]>> | Record<string, string | string[]>;
};

export function createNextRoute(app: NextSignalApp, processName: string) {
  return async function nextSignalRoute(request: Request, routeContext: NextRouteContext = {}) {
    const process = app.processes.get(processName);
    if (process && process.kind !== "api") {
      return resultToResponse(systemFail(new Error(`Process is not an API process: ${processName}`)));
    }

    const inputResult = await bindRequest(request, routeContext);
    if (!inputResult.ok) return resultToResponse(inputResult);

    const result = await app.dispatch(processName, inputResult.data, {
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

async function bindRequest(
  request: Request,
  routeContext: NextRouteContext
): Promise<Result<Record<string, unknown>>> {
  const url = new URL(request.url);
  const query = Object.fromEntries(url.searchParams.entries());
  const params = routeContext.params ? await routeContext.params : {};
  const bodyResult = await readBody(request);
  if (!bodyResult.ok) return bodyResult as Result<Record<string, unknown>>;

  return value({
    ...params,
    ...query,
    ...(isPlainObject(bodyResult.data)
      ? bodyResult.data
      : bodyResult.data === undefined
        ? {}
        : { body: bodyResult.data })
  });
}

async function readBody(request: Request): Promise<Result<unknown>> {
  if (request.method === "GET" || request.method === "HEAD") {
    return { ok: true, errors: [], meta: { kind: "success" } };
  }

  const contentType = request.headers.get("content-type") ?? "";
  try {
    if (contentType.includes("application/json")) {
      return value(await request.json());
    }

    const text = await request.text();
    return text ? value(text) : { ok: true, errors: [], meta: { kind: "success" } };
  } catch (error) {
    return validationFail({
      message: "Request body could not be parsed.",
      details: error
    });
  }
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
