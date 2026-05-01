import type { MaybePromise, ProcessContext } from "./process.js";
import { authFail, forbidden, ok, value, type Result } from "./result.js";

export type AuthHook<TServices = unknown, TInput = unknown> = (
  ctx: ProcessContext<TServices>,
  input: TInput
) => MaybePromise<Result>;

export function allowAnonymous<TServices = unknown, TInput = unknown>(): AuthHook<TServices, TInput> {
  return () => ok();
}

export function requireUser<TUser = unknown, TServices = unknown, TInput = unknown>(): AuthHook<
  TServices,
  TInput
> {
  return (ctx) => resolveRequiredUser<TUser>(ctx);
}

export function requireRole<TServices = unknown, TInput = unknown>(
  role: string,
  options: { message?: string } = {}
): AuthHook<TServices, TInput> {
  return async (ctx) => {
    const userResult = await resolveRequiredUser(ctx);
    if (!userResult.ok) return userResult;

    if (!ctx.auth.hasRole) {
      return forbidden("Role checks are not configured.");
    }

    const allowed = await ctx.auth.hasRole(ctx, role);
    return allowed ? ok() : forbidden(options.message ?? `Required role missing: ${role}.`);
  };
}

export function requireAnyRole<TServices = unknown, TInput = unknown>(
  roles: string[],
  options: { message?: string } = {}
): AuthHook<TServices, TInput> {
  return async (ctx) => {
    const userResult = await resolveRequiredUser(ctx);
    if (!userResult.ok) return userResult;

    if (!ctx.auth.hasRole) {
      return forbidden("Role checks are not configured.");
    }

    for (const role of roles) {
      if (await ctx.auth.hasRole(ctx, role)) return ok();
    }

    return forbidden(options.message ?? `One of these roles is required: ${roles.join(", ")}.`);
  };
}

async function resolveRequiredUser<TUser>(ctx: ProcessContext): Promise<Result<TUser>> {
  if (ctx.auth.requireUser) {
    return (await ctx.auth.requireUser(ctx)) as Result<TUser>;
  }

  if (ctx.auth.currentUser) {
    const user = await ctx.auth.currentUser(ctx);
    return user ? value(user as TUser) : fault(authFail());
  }

  return fault(authFail("Authentication adapter is not configured."));
}

function fault<T>(result: Result): Result<T> {
  return result as unknown as Result<T>;
}
