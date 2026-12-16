import { describe, it as test } from "node:test";
import { strict as assert } from "node:assert";
import { DEFAULT_PREFERENCES, preferencesSchema, snoozeUntil, isSnoozed } from "./workspace-preferences";

describe("user control", () => {
  test("sending approval cannot be disabled in saved preferences", () => {
    assert.equal(preferencesSchema.safeParse({ ...DEFAULT_PREFERENCES, approvalFirst: false }).success, false);
    assert.equal(preferencesSchema.parse(DEFAULT_PREFERENCES).approvalFirst, true);
  });
  test("a 3-day snooze expires after exactly 72 hours", () => {
    const start = Date.parse("2026-12-13T09:00:00Z");
    const until = snoozeUntil(start);
    assert.equal(until, Date.parse("2026-12-16T09:00:00Z"));
    assert.equal(isSnoozed(until, until - 1), true);
    assert.equal(isSnoozed(until, until), false);
  });
});
