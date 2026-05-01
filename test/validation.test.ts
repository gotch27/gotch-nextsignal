import { describe, expect, it, vi } from "vitest";
import {
  businessProcess,
  createNextSignalApp,
  createSchemaValidationAdapter,
  ok,
  validateWith,
  validationFail,
  value
} from "../src";

describe("schema validation adapter", () => {
  it("accepts safeParse success results", async () => {
    const adapter = createSchemaValidationAdapter();
    const result = await adapter.validate(
      {
        safeParse: () => ({ success: true, data: { email: "ada@example.com" } })
      },
      { email: "ada@example.com" }
    );

    expect(result).toEqual(ok());
  });

  it("converts safeParse issues into validation faults", async () => {
    const adapter = createSchemaValidationAdapter();
    const result = await adapter.validate(
      {
        safeParse: () => ({
          success: false,
          error: {
            issues: [{ code: "invalid_email", message: "Invalid email." }]
          }
        })
      },
      { email: "" }
    );

    expect(result).toMatchObject({
      ok: false,
      errors: [{ code: "invalid_email", message: "Invalid email." }],
      meta: { kind: "validation" }
    });
  });

  it("converts parse exceptions into validation faults", async () => {
    const error = new Error("Name is required.");
    const adapter = createSchemaValidationAdapter();
    const result = await adapter.validate(
      {
        parse() {
          throw error;
        }
      },
      { name: "" }
    );

    expect(result).toMatchObject({
      ok: false,
      errors: [{ message: "Name is required.", details: error }],
      meta: { kind: "validation" }
    });
  });

  it("supports Standard Schema style validators", async () => {
    const adapter = createSchemaValidationAdapter();
    const result = await adapter.validate(
      {
        "~standard": {
          validate: () => ({
            issues: [{ code: "too_small", message: "Password is too short." }]
          })
        }
      },
      { password: "x" }
    );

    expect(result).toMatchObject({
      ok: false,
      errors: [{ code: "too_small", message: "Password is too short." }],
      meta: { kind: "validation" }
    });
  });

  it("supports validator functions that return result envelopes", async () => {
    const adapter = createSchemaValidationAdapter();
    const schema = vi.fn(() => validationFail("Custom validator failed."));
    const result = await adapter.validate(schema, { value: "" });

    expect(schema).toHaveBeenCalledWith({ value: "" });
    expect(result).toMatchObject({
      ok: false,
      errors: [{ message: "Custom validator failed." }],
      meta: { kind: "validation" }
    });
  });

  it("can be used through validateWith in a process", async () => {
    const schema = {
      safeParse: vi.fn(() => ({ success: true, data: { email: "ada@example.com" } }))
    };
    const process = businessProcess({
      name: "users.validateWithSchemaAdapter",
      auth: () => ok(),
      validate: validateWith(schema),
      handle() {
        return value("created");
      }
    });
    const app = createNextSignalApp({
      processes: [process],
      services: {},
      adapters: {
        validation: createSchemaValidationAdapter()
      }
    });

    const result = await app.dispatch("users.validateWithSchemaAdapter", {
      email: "ada@example.com"
    });

    expect(result.ok).toBe(true);
    expect(schema.safeParse).toHaveBeenCalledWith({ email: "ada@example.com" });
  });
});
