import React, { useEffect, useState } from "react";
import { AppState, View } from "react-native";
import {
  createComparison, describePour, isRecipeValid, preferredRecipe, runningCup, waterGrams,
  type ActiveBrew, type BrewAction, type BrewRecipe, type BrewRecord, type ComparisonField, type Preference,
} from "@seorilabs/product-core";
import type { Translate } from "./i18n";
import { useKeepScreenAwake } from "./platform/keep-awake";
import { Button, Copy, Field, Tile, layout, timeLabel } from "./ui";

const fields = ["ratio", "temperatureC", "grind"] as const;
const stageKeys = ["timer.bloom", "timer.secondPour", "timer.finalPour"] as const;
const preferences = ["first", "second", "none"] as const;

function variant(recipe: BrewRecipe, field: ComparisonField, t: Translate) {
  if (field === "ratio") return t("value.ratio", { value: recipe.ratio });
  if (field === "temperatureC") return t("value.temperature", { value: recipe.temperatureC });
  return recipe.grind;
}

export function RecipeSummary({ recipe, t }: { recipe: BrewRecipe; t: Translate }) {
  return <>
    <Copy kind="strong">{recipe.coffee}</Copy>
    <Copy kind="muted">{recipe.brewer}</Copy>
    <View style={layout.row}>
      <Copy>{t("value.grams", { value: recipe.doseGrams })}</Copy>
      <Copy>{variant(recipe, "ratio", t)}</Copy>
      <Copy>{variant(recipe, "temperatureC", t)}</Copy>
      <Copy>{recipe.grind}</Copy>
    </View>
  </>;
}

function parseNumber(text: string) {
  const normalized = text.trim().replace(",", ".");
  return /^\d+(\.\d+)?$/.test(normalized) ? Number(normalized) : NaN;
}

function differentValue(recipe: BrewRecipe, field: ComparisonField) {
  if (field === "ratio") return String(Math.round((recipe.ratio < 24 ? recipe.ratio + 1 : recipe.ratio - 1) * 10) / 10);
  if (field === "temperatureC") return String(recipe.temperatureC <= 61 ? recipe.temperatureC + 2 : recipe.temperatureC - 2);
  return "";
}

function Pair({ first, second, field, times, selected, t }: {
  first: BrewRecipe; second: BrewRecipe; field: ComparisonField;
  times?: [number, number]; selected?: Preference; t: Translate;
}) {
  return (
    <View style={layout.columns}>
      {([["first", first], ["second", second]] as const).map(([cup, recipe], index) => (
        <Tile key={cup} equalWidth emphasized={selected === cup || (!times && cup === "second")}>
          <Copy kind="muted">{selected === cup ? "✓ " : ""}{t(`cup.${cup}`)}</Copy>
          <Copy kind="strong">{variant(recipe, field, t)}</Copy>
          <Copy>{t("value.grams", { value: waterGrams(recipe) })}</Copy>
          {times && <Copy kind="muted">{t("result.elapsed", { time: timeLabel(times[index]!) })}</Copy>}
        </Tile>
      ))}
    </View>
  );
}

export function Setup({ base, t, busy, start }: {
  base: BrewRecipe; t: Translate; busy: boolean; start: (action: BrewAction) => void;
}) {
  const [field, setField] = useState<ComparisonField>("ratio");
  const [editing, setEditing] = useState(false);
  const [changed, setChanged] = useState(() => differentValue(base, "ratio"));
  const [form, setForm] = useState({
    coffee: base.coffee, brewer: base.brewer, grind: base.grind,
    doseGrams: String(base.doseGrams), ratio: String(base.ratio), temperatureC: String(base.temperatureC),
  });
  const recipe: BrewRecipe = {
    coffee: form.coffee.trim(), brewer: form.brewer.trim(), grind: form.grind.trim(),
    doseGrams: parseNumber(form.doseGrams), ratio: parseNumber(form.ratio), temperatureC: parseNumber(form.temperatureC),
  };
  const valid = isRecipeValid(recipe);
  const comparison = createComparison(recipe, field, field === "grind" ? changed : parseNumber(changed));

  return (
    <View style={layout.stack}>
      <Copy kind="title">{t("setup.title")}</Copy>
      <Tile><RecipeSummary recipe={valid ? recipe : base} t={t} /></Tile>
      <Button label={t(editing ? "setup.hide" : "setup.edit")} variant="secondary" onPress={() => setEditing(!editing)} />
      {editing && (["coffee", "brewer", "doseGrams", "ratio", "temperatureC", "grind"] as const).map((key) => (
        <Field key={key} label={t(`field.${key}`)} value={form[key]}
          numeric={key === "doseGrams" || key === "ratio" || key === "temperatureC"}
          onChange={(value) => setForm((current) => ({ ...current, [key]: value }))} />
      ))}
      {!valid && <Copy kind="error">{t("setup.invalidRecipe")}</Copy>}
      <View style={layout.row}>
        {fields.map((name) => (
          <Button key={name} label={t(`field.${name}`)} variant="secondary" selected={field === name}
            onPress={() => { setField(name); setChanged(differentValue(valid ? recipe : base, name)); }} />
        ))}
      </View>
      <Field label={t("setup.secondValue")} value={changed} onChange={setChanged} numeric={field !== "grind"} />
      {comparison
        ? <Pair first={comparison.first} second={comparison.second} field={field} t={t} />
        : valid && <Copy kind="error">{t("setup.invalidVariant")}</Copy>}
      <Button label={t("setup.start")} disabled={busy || !comparison}
        onPress={() => { if (comparison) start({ type: "start-comparison", comparison, now: Date.now() }); }} />
    </View>
  );
}

function Timer({ active, t, busy, act }: {
  active: ActiveBrew; t: Translate; busy: boolean; act: (action: BrewAction) => void;
}) {
  useKeepScreenAwake();
  const [now, setNow] = useState(Date.now);
  const [confirmEarly, setConfirmEarly] = useState(false);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const interval = setInterval(tick, 250);
    const subscription = AppState.addEventListener("change", tick);
    return () => { clearInterval(interval); subscription.remove(); };
  }, []);
  const running = runningCup(active);
  if (!running) return null;
  const step = describePour(running.recipe, running.startedAt, now);

  return (
    <View style={layout.stack}>
      <Copy kind="title">{t(`cup.${active.phase === "first" || active.phase === "second" ? active.phase : "single"}`)}</Copy>
      <Copy kind="muted">{t("value.grams", { value: waterGrams(running.recipe) })} · {variant(running.recipe, "ratio", t)}</Copy>
      {!step ? <>
        <Copy kind="error">{t("timer.clockChanged")}</Copy>
        <Button label={t("timer.restart")} disabled={busy} onPress={() => {
          const restartedAt = Date.now();
          setNow(restartedAt);
          act({ type: "restart-cup", now: restartedAt });
        }} />
      </> : <>
        <Copy kind="clock" testID="brew-clock">{timeLabel(step.elapsedSeconds)}</Copy>
        <Tile emphasized>
          <Copy kind="muted">{t(stageKeys[step.current.index])}</Copy>
          <Copy kind="strong" testID="current-target">
            {t("timer.target", { value: step.current.cumulativeGrams })}
          </Copy>
          {step.next && <Copy>{t("timer.next", { time: timeLabel(step.next.startSeconds) })}</Copy>}
        </Tile>
        <View style={layout.compact}>
          {step.targets.map((target) => (
            <Tile key={target.index} emphasized={target.index === step.current.index}>
              <Copy>{timeLabel(target.startSeconds)} · {t(stageKeys[target.index])} · {t("value.grams", { value: target.cumulativeGrams })}</Copy>
            </Tile>
          ))}
        </View>
        {confirmEarly && step.next ? <>
          <Copy>{t("timer.confirmEarly")}</Copy>
          <Button label={t("timer.finish")} disabled={busy}
            onPress={() => act({ type: "finish", now: Date.now(), confirmedEarly: true })} />
          <Button label={t("action.cancel")} variant="secondary" onPress={() => setConfirmEarly(false)} />
        </> : <Button label={t("timer.finish")} disabled={busy} onPress={() => {
          if (step.next) setConfirmEarly(true);
          else act({ type: "finish", now: Date.now() });
        }} />}
      </>}
    </View>
  );
}

function Taste({ active, t, busy, act }: {
  active: Extract<ActiveBrew, { phase: "tasting" }>; t: Translate;
  busy: boolean; act: (action: BrewAction) => void;
}) {
  const [choice, setChoice] = useState<Preference>();
  return (
    <View style={layout.stack}>
      <Copy kind="title">{t("taste.title")}</Copy>
      <Pair first={active.firstCup.recipe} second={active.secondCup.recipe} field={active.comparison.field}
        times={[active.firstCup.elapsedSeconds, active.secondCup.elapsedSeconds]} selected={choice} t={t} />
      <View style={layout.row}>
        {preferences.map((value) => (
          <Button key={value} label={t(`cup.${value}`)} variant="secondary"
            selected={choice === value} onPress={() => setChoice(value)} />
        ))}
      </View>
      <Button label={t("taste.save")} disabled={!choice || busy}
        onPress={() => { if (choice) act({ type: "choose", preference: choice, now: Date.now() }); }} />
    </View>
  );
}

export function Session({ active, t, busy, act }: {
  active: ActiveBrew; t: Translate; busy: boolean; act: (action: BrewAction) => void;
}) {
  if (active.phase === "between") return (
    <View style={layout.stack}>
      <Copy kind="title">{t("cup.second")}</Copy>
      <Tile><RecipeSummary recipe={active.comparison.second} t={t} /></Tile>
      <Button label={t("timer.startSecond")} disabled={busy}
        onPress={() => act({ type: "start-second", now: Date.now() })} />
    </View>
  );
  if (active.phase === "tasting") return <Taste active={active} t={t} busy={busy} act={act} />;
  return <Timer key={active.phase} active={active} t={t} busy={busy} act={act} />;
}

export function RecordScreen({ record, t, busy, repeat, compare, home }: {
  record: BrewRecord; t: Translate; busy: boolean;
  repeat: (recipe: BrewRecipe) => void; compare: (recipe: BrewRecipe) => void; home: () => void;
}) {
  const recipe = preferredRecipe(record);
  const title = record.kind === "single" ? "result.done"
    : record.preference === "none" ? "cup.none" : record.preference === "first" ? "result.first" : "result.second";
  return (
    <View style={layout.stack}>
      <Copy kind="title">{t(title)}</Copy>
      {record.kind === "comparison" ? <>
        <Copy kind="muted">{t(`field.${record.comparison.field}`)}</Copy>
        <Pair first={record.firstCup.recipe} second={record.secondCup.recipe} field={record.comparison.field}
          times={[record.firstCup.elapsedSeconds, record.secondCup.elapsedSeconds]} selected={record.preference} t={t} />
      </> : <Tile><RecipeSummary recipe={record.cup.recipe} t={t} />
        <Copy>{t("result.elapsed", { time: timeLabel(record.cup.elapsedSeconds) })}</Copy>
      </Tile>}
      {recipe ? <>
        <Button label={t("result.repeat")} disabled={busy} onPress={() => repeat(recipe)} />
        <Button label={t("result.compare")} disabled={busy} variant="secondary" onPress={() => compare(recipe)} />
      </> : <Button label={t("action.home")} onPress={home} />}
    </View>
  );
}
