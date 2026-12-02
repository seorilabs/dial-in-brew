import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, BackHandler, Linking, ScrollView, Text, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import {
  SUPPORTED_LOCALES, applyBrewAction, createBrewState, preferredRecipe,
  type BrewAction, type BrewRecipe, type BrewRecord, type BrewState, type SupportedLocale,
} from "@seorilabs/product-core";
import { createTranslator, detectDeviceLocale } from "./i18n";
import { useBrewPlatform } from "./platform/brew-storage";
import { HistoryBanner } from "./platform/ads";
import { RecipeSummary, RecordScreen, Session, Setup } from "./BrewScreens";
import { Button, Copy, Tile, layout, usePalette } from "./ui";

const RECORDS_KEY = "brews";
const LANGUAGE_KEY = "language";
const supportEmail = "cs@seorilabs.com";
type Screen = "home" | "setup" | "session" | "result" | "history" | "settings";
const languageNames = [
  "English", "한국어", "日本語", "Deutsch", "Français", "Español", "Português (Brasil)",
  "Italiano", "Nederlands", "Polski", "Türkçe", "Bahasa Indonesia", "Tiếng Việt", "简体中文", "繁體中文",
];

function AppScreens() {
  const p = usePalette();
  const { ready, storage, consent, openPrivacyOptions, exportLocalBackup, clearAllLocalData } = useBrewPlatform();
  const [locale, setLocale] = useState(detectDeviceLocale);
  const t = useMemo(() => createTranslator(locale), [locale]);
  const [state, setState] = useState<BrewState | null>(null);
  const stateRef = useRef<BrewState | null>(null);
  const [screen, setScreen] = useState<Screen>("home");
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [base, setBase] = useState<BrewRecipe>();
  const [record, setRecord] = useState<BrewRecord>();
  const locking = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [confirmation, setConfirmation] = useState<"discard" | "erase">();
  const [showLanguages, setShowLanguages] = useState(false);

  useLayoutEffect(() => { scroll.current?.scrollTo({ y: 0, animated: false }); }, [screen]);

  const load = useCallback(async () => {
    setError(false);
    try {
      const [stored, language] = await Promise.all([storage.getString(RECORDS_KEY), storage.getString(LANGUAGE_KEY)]);
      const latest: BrewState = stored === null ? createBrewState() : JSON.parse(stored);
      if (latest?.version !== 1 || !Array.isArray(latest.history)
        || (latest.active !== null && !["single", "first", "between", "second", "tasting"].includes(latest.active?.phase))) {
        throw new Error("Unsupported brew data");
      }
      const supportedLocale = SUPPORTED_LOCALES.find((value) => value === language);
      if (supportedLocale) setLocale(supportedLocale);
      stateRef.current = latest;
      setState(latest);
    } catch {
      setError(true);
    }
  }, [storage]);

  useEffect(() => { if (ready) void load(); }, [ready, load]);

  const home = useCallback(() => {
    setConfirmation(undefined);
    setError(false);
    setScreen("home");
  }, []);

  useEffect(() => {
    const listener = BackHandler.addEventListener("hardwareBackPress", () => {
      if (screen === "home" || locking.current) return locking.current;
      home();
      return true;
    });
    return () => listener.remove();
  }, [screen, home]);

  async function perform(operation: () => Promise<unknown>) {
    if (locking.current) return;
    locking.current = true;
    setBusy(true);
    setError(false);
    try {
      await operation();
    } catch {
      setError(true);
    } finally {
      locking.current = false;
      setBusy(false);
    }
  }

  function dispatch(action: BrewAction) {
    void perform(async () => {
      const current = stateRef.current;
      if (!current) return;
      const next = applyBrewAction(current, action);
      if (current === next) return;
      await storage.setString(RECORDS_KEY, JSON.stringify(next));
      stateRef.current = next;
      setState(next);
      setConfirmation(undefined);
      if (action.type === "discard") home();
      else if (next.history[0] && next.history.length > current.history.length) {
        setRecord(next.history[0]);
        setScreen("result");
      } else {
        setScreen("session");
      }
    });
  }

  function startSetup(recipe: BrewRecipe) {
    if (stateRef.current?.active) { setScreen("session"); return; }
    setBase(recipe);
    setScreen("setup");
  }

  function selectLanguage(value: SupportedLocale) {
    void perform(async () => {
      await storage.setString(LANGUAGE_KEY, value);
      setLocale(value);
      setShowLanguages(false);
    });
  }

  function deleteAll() {
    void perform(async () => {
      await clearAllLocalData();
      const initial = createBrewState();
      stateRef.current = initial;
      setState(initial);
      setLocale(detectDeviceLocale());
      setRecord(undefined);
      setBase(undefined);
      setShowLanguages(false);
      home();
    });
  }

  const sample: BrewRecipe = {
    coffee: t("sample.coffee"), brewer: t("sample.brewer"), grind: t("sample.grind"),
    doseGrams: 15, ratio: 16, temperatureC: 94,
  };
  const saved = state?.history.find((entry) => entry.kind === "comparison" && entry.preference !== "none");
  const defaultRecipe = (saved && preferredRecipe(saved)) || sample;
  const dateFormat = new Intl.DateTimeFormat(locale === "zh-Hans" ? "zh-CN" : locale, { dateStyle: "medium", timeStyle: "short" });
  const privacyPolicy = process.env.EXPO_PUBLIC_PRIVACY_POLICY_URL
    || `https://www.seorilabs.com${locale === "ko" ? "" : "/en"}/apps/dial-in-brew/privacy/`;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: p.background }}>
      <StatusBar style={p.background === "#131A1A" ? "light" : "dark"} />
      {error && <View style={{ paddingHorizontal: 18, paddingTop: 10 }}>
        <Copy kind="error">{t(state ? "state.actionFailed" : "state.loadFailed")}</Copy>
      </View>}
      <ScrollView ref={scroll} key={screen} keyboardShouldPersistTaps="handled" contentContainerStyle={{
        width: "100%", maxWidth: 600, alignSelf: "center", paddingHorizontal: 18, paddingVertical: 16, gap: 18,
      }}>
        <View style={{ ...layout.row, justifyContent: "space-between", alignItems: "center" }}>
          <Text accessibilityRole={screen === "home" ? "header" : undefined} style={{
            color: p.ink, flexShrink: 1, fontWeight: "800", fontSize: screen === "home" ? 30 : 17,
          }}>Dial-In Brew</Text>
          {screen !== "home" && <Button label={t("action.back")} variant="secondary" disabled={busy} onPress={home} />}
        </View>

        {!state && !error && <ActivityIndicator color={p.accent} accessibilityLabel={t("state.loading")} />}
        {!state && error && <>
          <Button label={t("action.retry")} onPress={() => void load()} />
          {screen !== "settings" && <Button label={t("settings.title")} variant="secondary" onPress={() => setScreen("settings")} />}
        </>}

        {screen === "home" && state && <>
          <Copy>{t("home.description")}</Copy>
          <Tile emphasized>
            <Copy kind="muted">{t(state.active ? "home.inProgress" : saved ? "home.saved" : "home.example")}</Copy>
            {state.active ? <Button label={t("home.resume")} onPress={() => setScreen("session")} /> : <>
              <RecipeSummary recipe={defaultRecipe} t={t} />
              <Button label={t("home.newComparison")} onPress={() => startSetup(defaultRecipe)} />
            </>}
          </Tile>
          <View style={layout.row}>
            <Button label={t("history.title")} variant="secondary" onPress={() => setScreen("history")} />
            <Button label={t("settings.title")} variant="secondary" onPress={() => setScreen("settings")} />
          </View>
        </>}

        {screen === "setup" && base && <Setup base={base} t={t} busy={busy} start={dispatch} />}
        {screen === "session" && state?.active && <>
          <Session active={state.active} t={t} busy={busy} act={dispatch} />
          {confirmation === "discard" ? <>
            <Copy>{t("session.discardConfirm")}</Copy>
            <Button label={t("session.discard")} variant="danger" disabled={busy}
              onPress={() => dispatch({ type: "discard" })} />
            <Button label={t("action.cancel")} variant="secondary" onPress={() => setConfirmation(undefined)} />
          </> : <Button label={t("session.discard")} variant="secondary" disabled={busy}
            onPress={() => setConfirmation("discard")} />}
        </>}
        {screen === "result" && record && <RecordScreen record={record} t={t}
          busy={busy || Boolean(state?.active)} home={home} compare={startSetup}
          repeat={(recipe) => dispatch({ type: "start-single", recipe, now: Date.now() })} />}

        {screen === "history" && state && <>
          <Copy kind="title">{t("history.title")}</Copy>
          {state.history.length === 0 && <Copy kind="muted">{t("history.empty")}</Copy>}
          {state.history.map((entry, index) => (
            <Tile key={`${entry.completedAt}-${index}`}>
              <Copy kind="strong">{entry.kind === "comparison" ? entry.comparison.first.coffee : entry.cup.recipe.coffee}</Copy>
              <Copy>{entry.kind === "comparison" ? t(`field.${entry.comparison.field}`) : t("cup.single")}</Copy>
              <Copy kind="muted">{dateFormat.format(entry.completedAt)}</Copy>
              <Button label={t("history.open")} variant="secondary" onPress={() => { setRecord(entry); setScreen("result"); }} />
            </Tile>
          ))}
        </>}

        {screen === "settings" && <>
          <Copy kind="title">{t("settings.title")}</Copy>
          <Button label={t("settings.language")} variant="secondary" onPress={() => setShowLanguages(!showLanguages)} />
          {showLanguages && <View style={layout.row}>
            {SUPPORTED_LOCALES.map((value, index) => <Button key={value} label={languageNames[index]!}
              selected={locale === value} disabled={busy} variant="secondary" onPress={() => selectLanguage(value)} />)}
          </View>}
          {consent.isPrivacyOptionsRequired && <Button label={t("settings.adPrivacy")} variant="secondary" disabled={busy}
            onPress={() => void perform(openPrivacyOptions)} />}
          <Button label={t("settings.export")} variant="secondary" disabled={busy}
            onPress={() => void perform(exportLocalBackup)} />
          <Button label={t("settings.privacy")} variant="secondary" onPress={() => void perform(() => Linking.openURL(privacyPolicy))} />
          <Button label={supportEmail} variant="secondary" onPress={() => void perform(() => Linking.openURL(`mailto:${supportEmail}`))} />
          {confirmation === "erase" ? <>
            <Copy>{t("settings.eraseConfirm")}</Copy>
            <Button label={t("settings.erase")} variant="danger" disabled={busy} onPress={deleteAll} />
            <Button label={t("action.cancel")} variant="secondary" onPress={() => setConfirmation(undefined)} />
          </> : <Button label={t("settings.erase")} variant="danger"
            onPress={() => setConfirmation("erase")} />}
        </>}
      </ScrollView>
      {screen === "history" && Boolean(state?.history.length) && !state?.active &&
        <HistoryBanner canRequestAds={consent.canRequestAds} backgroundColor={p.surface} dividerColor={p.line} />}
    </SafeAreaView>
  );
}

export default function App() {
  return <SafeAreaProvider><AppScreens /></SafeAreaProvider>;
}
