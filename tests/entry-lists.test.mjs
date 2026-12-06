import assert from "node:assert/strict";
import test from "node:test";
import { monday } from "../entry-lists.mjs";

test("the displayed week can start in the previous year", () => {
    assert.equal(monday("2027-01-03"), "2026-12-28");
});
