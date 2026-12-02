export interface BrewRecipe {
  readonly coffee: string;
  readonly brewer: string;
  readonly doseGrams: number;
  readonly ratio: number;
  readonly temperatureC: number;
  readonly grind: string;
}

export type ComparisonField = "ratio" | "temperatureC" | "grind";
export type Preference = "first" | "second" | "none";

interface Comparison {
  readonly field: ComparisonField;
  readonly first: BrewRecipe;
  readonly second: BrewRecipe;
}

interface Cup {
  readonly recipe: BrewRecipe;
  readonly elapsedSeconds: number;
}

type ComparisonProgress =
  | { phase: "first"; startedAt: number }
  | { phase: "between"; firstCup: Cup }
  | { phase: "second"; firstCup: Cup; startedAt: number }
  | { phase: "tasting"; firstCup: Cup; secondCup: Cup };

export type ActiveBrew =
  | { kind: "comparison"; comparison: Comparison } & ComparisonProgress
  | { kind: "single"; phase: "single"; recipe: BrewRecipe; startedAt: number };

export type BrewRecord =
  | { kind: "comparison"; completedAt: number; comparison: Comparison; firstCup: Cup; secondCup: Cup; preference: Preference }
  | { kind: "single"; completedAt: number; cup: Cup };

export interface BrewState {
  readonly version: 1;
  readonly active: ActiveBrew | null;
  readonly history: readonly BrewRecord[];
}

export type BrewAction =
  | { type: "start-comparison"; comparison: Comparison; now: number }
  | { type: "start-single"; recipe: BrewRecipe; now: number }
  | { type: "start-second" | "restart-cup"; now: number }
  | { type: "finish"; now: number; confirmedEarly?: boolean }
  | { type: "choose"; preference: Preference; now: number }
  | { type: "discard" };

export const FINAL_POUR_SECONDS = 90;

export function createBrewState(): BrewState {
  return { version: 1, active: null, history: [] };
}

export function isRecipeValid(recipe: BrewRecipe): boolean {
  return [recipe.coffee, recipe.brewer, recipe.grind].every((part) => part.trim().length > 0)
    && recipe.doseGrams >= 5 && recipe.doseGrams <= 80
    && recipe.ratio >= 10 && recipe.ratio <= 25 && Number.isInteger(recipe.ratio * 10)
    && recipe.temperatureC >= 60 && recipe.temperatureC <= 100 && Number.isInteger(recipe.temperatureC);
}

export function createComparison(first: BrewRecipe, field: ComparisonField, value: string | number): Comparison | null {
  if (field === "grind" ? typeof value !== "string" : typeof value !== "number") return null;
  const candidate = typeof value === "string" ? value.trim() : value;
  if (!isRecipeValid(first) || candidate === first[field]) return null;
  const second = { ...first, [field]: candidate };
  return isRecipeValid(second) ? { field, first: { ...first }, second } : null;
}

export function waterGrams(recipe: BrewRecipe): number {
  return Math.round(recipe.doseGrams * recipe.ratio);
}

export function pourTargets(recipe: BrewRecipe) {
  const water = waterGrams(recipe);
  const bloom = Math.round(water * 0.2);
  const second = Math.round(water * 0.6);
  return [
    { index: 0, startSeconds: 0, cumulativeGrams: bloom, pourGrams: bloom },
    { index: 1, startSeconds: 45, cumulativeGrams: second, pourGrams: second - bloom },
    { index: 2, startSeconds: FINAL_POUR_SECONDS, cumulativeGrams: water, pourGrams: water - second },
  ] as const;
}

export function describePour(recipe: BrewRecipe, startedAt: number, now: number) {
  if (now < startedAt) return null;
  const elapsedSeconds = Math.floor((now - startedAt) / 1000);
  const targets = pourTargets(recipe);
  const index = elapsedSeconds >= FINAL_POUR_SECONDS ? 2 : elapsedSeconds >= 45 ? 1 : 0;
  return { elapsedSeconds, current: targets[index], next: targets[index + 1] ?? null, targets };
}

export function preferredRecipe(record: BrewRecord): BrewRecipe | null {
  if (record.kind === "single") return record.cup.recipe;
  if (record.preference === "first") return record.firstCup.recipe;
  return record.preference === "second" ? record.secondCup.recipe : null;
}

export function runningCup(active: ActiveBrew | null) {
  if (!active || !("startedAt" in active)) return null;
  const recipe = active.kind === "single" ? active.recipe
    : active.phase === "first" ? active.comparison.first : active.comparison.second;
  return { recipe, startedAt: active.startedAt };
}

export function applyBrewAction(state: BrewState, action: BrewAction): BrewState {
  const { active } = state;
  switch (action.type) {
    case "start-comparison":
      return active ? state : { ...state, active: { kind: "comparison", phase: "first", comparison: action.comparison, startedAt: action.now } };
    case "start-single":
      return active || !isRecipeValid(action.recipe) ? state
        : { ...state, active: { kind: "single", phase: "single", recipe: { ...action.recipe }, startedAt: action.now } };
    case "discard":
      return active ? { ...state, active: null } : state;
    case "start-second":
      return active?.phase === "between" ? { ...state, active: { ...active, phase: "second", startedAt: action.now } } : state;
    case "restart-cup":
      return active && "startedAt" in active ? { ...state, active: { ...active, startedAt: action.now } } : state;
    case "finish": {
      const running = runningCup(active);
      if (!active || !running) return state;
      const elapsed = describePour(running.recipe, running.startedAt, action.now);
      if (!elapsed || (elapsed.next && !action.confirmedEarly)) return state;
      const cup = { recipe: running.recipe, elapsedSeconds: elapsed.elapsedSeconds };
      if (active.kind === "single") {
        return { ...state, active: null, history: [{ kind: "single", cup, completedAt: action.now }, ...state.history] };
      }
      const { comparison } = active;
      if (active.phase === "first") return { ...state, active: { kind: "comparison", phase: "between", comparison, firstCup: cup } };
      if (active.phase === "second") {
        return { ...state, active: { kind: "comparison", phase: "tasting", comparison, firstCup: active.firstCup, secondCup: cup } };
      }
      return state;
    }
    case "choose":
      if (active?.phase !== "tasting") return state;
      return {
        ...state,
        active: null,
        history: [{
          kind: "comparison", completedAt: action.now, comparison: active.comparison,
          firstCup: active.firstCup, secondCup: active.secondCup, preference: action.preference,
        }, ...state.history],
      };
  }
}
