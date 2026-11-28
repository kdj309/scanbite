import {
  afterRestart,
  capUnsent,
  KEEP_UNSENT_MS,
  MAX_UNSENT,
  pillSummary,
  toSave,
} from "./outbox";
import type { OutboxEntry, OutboxStage } from "./outbox.types";

const NOW = 1_800_000_000_000;

function entry(id: string, stage: OutboxStage, ageMs = 0): OutboxEntry {
  return { id, barcode: null, photos: [], createdAt: NOW - ageMs, stage };
}

describe("afterRestart", () => {
  it("keeps labels on their way and drops finished ones", () => {
    const { kept, dropped } = afterRestart(
      [
        entry("a", "sending"),
        entry("b", "not_sent"),
        entry("c", "reading"),
        entry("d", "failed"),
        entry("e", "ready"),
        entry("f", "needs_review"),
      ],
      NOW
    );
    expect(kept.map((e) => e.id)).toEqual(["a", "b", "c", "d"]);
    expect(dropped.map((e) => e.id)).toEqual(["e", "f"]);
  });

  it("drops labels older than three days", () => {
    const { kept, dropped } = afterRestart(
      [
        entry("old", "not_sent", KEEP_UNSENT_MS),
        entry("new", "not_sent", 1000),
      ],
      NOW
    );
    expect(kept.map((e) => e.id)).toEqual(["new"]);
    expect(dropped.map((e) => e.id)).toEqual(["old"]);
  });
});

describe("capUnsent", () => {
  it("keeps only the newest unsent labels", () => {
    const unsent = Array.from({ length: MAX_UNSENT + 2 }, (_, i) =>
      entry(`u${i}`, "not_sent", i * 1000)
    );
    const { kept, dropped } = capUnsent([
      ...unsent,
      entry("r", "reading", 9e6),
    ]);
    // u0 is the newest; the two oldest go. Labels being read are left alone.
    expect(dropped.map((e) => e.id)).toEqual([
      `u${MAX_UNSENT}`,
      `u${MAX_UNSENT + 1}`,
    ]);
    expect(kept).toHaveLength(MAX_UNSENT + 1);
  });
});

describe("toSave", () => {
  it("doesn't save labels that are done", () => {
    expect(
      toSave([entry("a", "reading"), entry("b", "ready")]).map((e) => e.id)
    ).toEqual(["a"]);
  });
});

describe("pillSummary", () => {
  it("shows labels that need you before those being checked", () => {
    const summary = pillSummary([
      entry("a", "reading", 2000),
      entry("b", "not_sent", 1000),
      entry("c", "sending", 0),
    ]);
    expect(summary).toMatchObject({ kind: "needsYou", count: 1 });
    expect(summary?.latest.id).toBe("b");
  });

  it("counts sending and reading together as checking", () => {
    const summary = pillSummary([
      entry("a", "reading", 2000),
      entry("b", "sending", 0),
      entry("c", "ready", 0),
    ]);
    expect(summary).toMatchObject({ kind: "checking", count: 2 });
    expect(summary?.latest.id).toBe("b");
  });

  it("is empty when nothing is on its way", () => {
    expect(pillSummary([entry("a", "ready")])).toBeNull();
  });
});
