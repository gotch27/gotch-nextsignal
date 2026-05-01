export type ResultKind =
  | "success"
  | "validation"
  | "auth"
  | "forbidden"
  | "notFound"
  | "business"
  | "system";

export type ResultError = {
  code?: string;
  message: string;
  publicMessage?: string;
  details?: unknown;
};

export type ResultMeta = {
  kind: ResultKind;
  correlationId?: string;
  process?: string;
};

export type Result<T = unknown> = {
  ok: boolean;
  data?: T;
  errors: ResultError[];
  meta: ResultMeta;
};

export function ok(): Result<void> {
  return { ok: true, errors: [], meta: { kind: "success" } };
}

export function value<T>(data: T): Result<T> {
  return { ok: true, data, errors: [], meta: { kind: "success" } };
}

export function list<T>(items: T[]): Result<T[]> {
  return value(items);
}

export function fail<T = never>(messageOrError: string | ResultError): Result<T> {
  return fault("business", messageOrError);
}

export function validationFail<T = never>(errors: string | ResultError | ResultError[]): Result<T> {
  const normalized = Array.isArray(errors) ? errors : [normalizeError(errors)];
  return { ok: false, errors: normalized, meta: { kind: "validation" } };
}

export function authFail<T = never>(message = "Authentication required."): Result<T> {
  return fault("auth", message);
}

export function forbidden<T = never>(message = "Forbidden."): Result<T> {
  return fault("forbidden", message);
}

export function notFound<T = never>(message = "Not found."): Result<T> {
  return fault("notFound", message);
}

export function systemFail<T = never>(error: unknown): Result<T> {
  const message = error instanceof Error ? error.message : "Unexpected system failure.";
  return fault("system", { message, details: error });
}

export function forwardFault<T = never>(result: Result<unknown>): Result<T> {
  if (!result.ok) return result as Result<T>;

  return fault("system", {
    message: "Cannot forward a successful result as a fault.",
    details: result
  });
}

export function isOk<T>(result: Result<T>): result is Result<T> & { ok: true } {
  return result.ok;
}

export function isFault<T>(result: Result<T>): result is Result<T> & { ok: false } {
  return !result.ok;
}

export function isSystemFault(result: Result): boolean {
  return result.meta.kind === "system";
}

function fault<T = never>(kind: ResultKind, messageOrError: string | ResultError): Result<T> {
  return { ok: false, errors: [normalizeError(messageOrError)], meta: { kind } };
}

function normalizeError(messageOrError: string | ResultError): ResultError {
  return typeof messageOrError === "string" ? { message: messageOrError } : messageOrError;
}
