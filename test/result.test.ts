import { describe, expect, it } from "vitest";
import {
  authFail,
  fail,
  forwardFault,
  forbidden,
  isFault,
  isOk,
  isSystemFault,
  list,
  notFound,
  ok,
  systemFail,
  validationFail,
  value
} from "../src/result";

describe("result helpers", () => {
  it("creates empty success results", () => {
    expect(ok()).toEqual({
      ok: true,
      errors: [],
      meta: { kind: "success" }
    });
  });

  it("creates value and list success results", () => {
    expect(value({ id: "user_1" })).toMatchObject({
      ok: true,
      data: { id: "user_1" },
      meta: { kind: "success" }
    });

    expect(list(["a", "b"]).data).toEqual(["a", "b"]);
  });

  it("creates expected fault results", () => {
    expect(fail("Rule failed.")).toMatchObject({
      ok: false,
      errors: [{ message: "Rule failed." }],
      meta: { kind: "business" }
    });

    expect(validationFail([{ code: "email.required", message: "Email is required." }])).toMatchObject({
      ok: false,
      errors: [{ code: "email.required", message: "Email is required." }],
      meta: { kind: "validation" }
    });

    expect(authFail().meta.kind).toBe("auth");
    expect(forbidden().meta.kind).toBe("forbidden");
    expect(notFound().meta.kind).toBe("notFound");
  });

  it("creates system fault results from thrown values", () => {
    const error = new Error("Queue unavailable.");
    const result = systemFail(error);

    expect(result).toMatchObject({
      ok: false,
      errors: [{ message: "Queue unavailable.", details: error }],
      meta: { kind: "system" }
    });
    expect(isSystemFault(result)).toBe(true);
  });

  it("checks success and fault states", () => {
    expect(isOk(value(1))).toBe(true);
    expect(isFault(fail("Nope."))).toBe(true);
  });

  it("forwards fault results across result data types", () => {
    const source = validationFail<{ email: string }>("Invalid email.");
    const forwarded = forwardFault<{ id: string }>(source);

    expect(forwarded).toEqual(source);
  });
});
