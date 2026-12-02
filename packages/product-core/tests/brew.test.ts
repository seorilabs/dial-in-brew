import { describe, expect, it } from "vitest";
import {
  applyBrewAction, createBrewState, createComparison, describePour, pourTargets,
  preferredRecipe, type BrewRecipe,
} from "../src/brew.js";

const recipe: BrewRecipe = {
  coffee: "Sample coffee", brewer: "Cone dripper", doseGrams: 15, ratio: 16,
  temperatureC: 94, grind: "Medium",
};

describe("pour-over comparison", () => {
  it("freezes the basis and changes only the selected variable", () => {
    for (const [field, value] of [["ratio", 17], ["temperatureC", 92], ["grind", "Fine"]] as const) {
      const pair = createComparison(recipe, field, value);
      expect(pair).not.toBeNull();
      expect(pair?.first).toEqual(recipe);
      expect(pair?.first).not.toBe(recipe);
      expect(pair?.second).toEqual({ ...recipe, [field]: value });
    }
    expect(createComparison(recipe, "ratio", 16)).toBeNull();
    expect(createComparison(recipe, "grind", " Medium ")).toBeNull();
    expect(createComparison(recipe, "ratio", 16.05)).toBeNull();
    expect(createComparison(recipe, "temperatureC", 101)).toBeNull();
    expect(createComparison({ ...recipe, doseGrams: 4 }, "ratio", 17)).toBeNull();
  });

  it("rounds cumulative targets without losing any water", () => {
    expect(pourTargets(recipe).map((stage) => stage.cumulativeGrams)).toEqual([48, 144, 240]);
    expect(pourTargets({ ...recipe, ratio: 17 }).map((stage) => stage.cumulativeGrams)).toEqual([51, 153, 255]);
    const rounded = pourTargets({ ...recipe, doseGrams: 15.1, ratio: 16.3 });
    expect(rounded.reduce((sum, stage) => sum + stage.pourGrams, 0)).toBe(246);
    expect(rounded.at(-1)?.cumulativeGrams).toBe(246);
  });

  it("finds the current and next pour after a suspension and detects clock rollback", () => {
    expect(describePour(recipe, 10_000, 9_999)).toBeNull();
    expect(describePour(recipe, 10_000, 54_999)?.current.index).toBe(0);
    expect(describePour(recipe, 10_000, 55_000)?.current.index).toBe(1);
    expect(describePour(recipe, 10_000, 101_000)).toMatchObject({
      elapsedSeconds: 91, current: { index: 2 }, next: null,
    });
  });

  it("resumes the second cup, prevents duplicate writes and reuses the chosen snapshot", () => {
    const comparison = createComparison(recipe, "ratio", 17)!;
    const first = applyBrewAction(createBrewState(), { type: "start-comparison", comparison, now: 1_000 });
    const earlyFinish = { type: "finish", now: 30_000 } as const;
    expect(applyBrewAction(first, earlyFinish)).toBe(first);

    const finish = { type: "finish", now: 163_000 } as const;
    const between = applyBrewAction(first, finish);
    expect(applyBrewAction(between, finish)).toBe(between);
    const second = applyBrewAction(between, { type: "start-second", now: 191_000 });
    const reopened = JSON.parse(JSON.stringify(second)) as typeof second;
    expect(reopened.active).toMatchObject({ phase: "second", startedAt: 191_000, firstCup: { elapsedSeconds: 162 } });
    expect(applyBrewAction(reopened, { type: "finish", now: 180_000 })).toBe(reopened);

    const restarted = applyBrewAction(reopened, { type: "restart-cup", now: 181_000 });
    const tasting = applyBrewAction(restarted, { type: "finish", now: 352_000 });
    const pick = { type: "choose", preference: "second", now: 380_000 } as const;
    const result = applyBrewAction(tasting, pick);
    expect(applyBrewAction(result, pick)).toBe(result);
    expect(result.history).toHaveLength(1);
    expect(result.history[0]).toMatchObject({ firstCup: { elapsedSeconds: 162 }, secondCup: { elapsedSeconds: 171 } });
    expect(preferredRecipe(result.history[0]!)).toEqual(comparison.second);

    const single = applyBrewAction(result, { type: "start-single", recipe: preferredRecipe(result.history[0]!)!, now: 400_000 });
    const singleFinished = applyBrewAction(single, { type: "finish", now: 560_000 });
    expect(singleFinished.history[0]).toMatchObject({ kind: "single", cup: { recipe: comparison.second } });
    expect(singleFinished.history[1]).toBe(result.history[0]);
  });

  it.each(["first", "none"] as const)("records preference %s", (preference) => {
    const comparison = createComparison(recipe, "temperatureC", 90)!;
    let state = applyBrewAction(createBrewState(), { type: "start-comparison", comparison, now: 0 });
    state = applyBrewAction(state, { type: "finish", now: 90_000 });
    state = applyBrewAction(state, { type: "start-second", now: 100_000 });
    state = applyBrewAction(state, { type: "finish", now: 190_000 });
    state = applyBrewAction(state, { type: "choose", preference, now: 191_000 });
    expect(preferredRecipe(state.history[0]!)).toEqual(preference === "first" ? recipe : null);
  });
});
