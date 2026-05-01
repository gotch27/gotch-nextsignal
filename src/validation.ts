import type { MaybePromise, ProcessContext, ValidationAdapter } from "./process.js";
import { ok, validationFail, type Result, type ResultError } from "./result.js";

export type ValidationErrorMapper = (error: unknown) => ResultError | ResultError[];

export type SchemaValidationAdapterOptions = {
  mapError?: ValidationErrorMapper;
  functionFailureMessage?: string;
  unsupportedSchemaMessage?: string;
};

export function validateWith<TInput = unknown, TServices = unknown>(schema: unknown) {
  return (ctx: ProcessContext<TServices>, input: TInput): MaybePromise<Result> => ctx.validate(schema, input);
}

type SafeParseSuccess = {
  success: true;
  data?: unknown;
};

type SafeParseFailure = {
  success: false;
  error?: unknown;
  issues?: unknown;
};

type SafeParseSchema = {
  safeParse(input: unknown): MaybePromise<SafeParseSuccess | SafeParseFailure>;
};

type ParseSchema = {
  parse(input: unknown): MaybePromise<unknown>;
};

type ValidatorFunction = (input: unknown) => MaybePromise<Result | boolean | void>;

type StandardSchemaIssue = {
  message?: string;
  path?: readonly (PropertyKey | { key: PropertyKey })[];
  code?: string;
};

type StandardSchema = {
  "~standard": {
    validate(input: unknown): MaybePromise<{ value: unknown } | { issues: readonly StandardSchemaIssue[] }>;
  };
};

export function createSchemaValidationAdapter(
  options: SchemaValidationAdapterOptions = {}
): ValidationAdapter {
  return {
    async validate(schema, input) {
      if (isStandardSchema(schema)) {
        const result = await schema["~standard"].validate(input);
        return "issues" in result ? validationFail(result.issues.map(issueToError)) : ok();
      }

      if (isSafeParseSchema(schema)) {
        const result = await schema.safeParse(input);
        if (result.success === true) return ok();
        return validationFail(mapValidationError(result.error ?? result.issues, options.mapError));
      }

      if (isParseSchema(schema)) {
        try {
          await schema.parse(input);
          return ok();
        } catch (error) {
          return validationFail(mapValidationError(error, options.mapError));
        }
      }

      if (typeof schema === "function") {
        const result = await (schema as ValidatorFunction)(input);
        if (isResult(result)) return result;
        return result === false
          ? validationFail(options.functionFailureMessage ?? "Validation failed.")
          : ok();
      }

      return validationFail(options.unsupportedSchemaMessage ?? "Unsupported validation schema.");
    }
  };
}

export function mapValidationError(error: unknown, mapError?: ValidationErrorMapper): ResultError[] {
  if (mapError) {
    const mapped = mapError(error);
    return Array.isArray(mapped) ? mapped : [mapped];
  }

  if (Array.isArray(error)) return error.map(issueToError);

  if (isObject(error)) {
    const issues = error.issues ?? error.errors;
    if (Array.isArray(issues)) return issues.map(issueToError);

    if (typeof error.message === "string") {
      return [{ message: error.message, details: error }];
    }
  }

  if (typeof error === "string") return [{ message: error }];

  return [{ message: "Validation failed.", details: error }];
}

function issueToError(issue: unknown): ResultError {
  if (!isObject(issue)) return { message: String(issue) };

  return {
    code: typeof issue.code === "string" ? issue.code : undefined,
    message: typeof issue.message === "string" ? issue.message : "Validation failed.",
    details: issue
  };
}

function isSafeParseSchema(schema: unknown): schema is SafeParseSchema {
  return isObject(schema) && typeof schema.safeParse === "function";
}

function isParseSchema(schema: unknown): schema is ParseSchema {
  return isObject(schema) && typeof schema.parse === "function";
}

function isStandardSchema(schema: unknown): schema is StandardSchema {
  return (
    isObject(schema) &&
    isObject(schema["~standard"]) &&
    typeof schema["~standard"].validate === "function"
  );
}

function isResult(value: unknown): value is Result {
  return (
    isObject(value) &&
    typeof value.ok === "boolean" &&
    Array.isArray(value.errors) &&
    isObject(value.meta) &&
    typeof value.meta.kind === "string"
  );
}

function isObject(value: unknown): value is Record<PropertyKey, unknown> {
  return !!value && typeof value === "object";
}
