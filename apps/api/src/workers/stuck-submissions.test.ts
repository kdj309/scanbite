import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { MAX_STUCK_RETRIES, planForStuck } from "./stuck-submissions";

describe("planForStuck", () => {
  it("retries until it has been queued again a few times", () => {
    assert.equal(planForStuck(0), "retry");
    assert.equal(planForStuck(MAX_STUCK_RETRIES - 1), "retry");
  });

  it("then gives up", () => {
    assert.equal(planForStuck(MAX_STUCK_RETRIES), "give_up");
  });
});
