"""Exercise the exported RN web app with isolated browser data and a fixed clock."""
import argparse
from datetime import datetime, timedelta, timezone
from pathlib import Path
from time import monotonic

from playwright.sync_api import expect, sync_playwright


START = datetime(2026, 12, 2, 9, 0, tzinfo=timezone.utc)


def button(page, label):
    return page.get_by_role("button", name=label, exact=True)


def advance(page, seconds):
    page.clock.set_fixed_time(START + timedelta(seconds=seconds))


def finish_early(page):
    button(page, "Finish brew").click()
    expect(page.get_by_text("There are pours left. Finish this cup now?")).to_be_visible()
    button(page, "Finish brew").click()


def compare(page, preference, screenshots):
    page.goto("/")
    advance(page, 0)
    expect(button(page, "New comparison")).to_be_visible()
    opened_at = monotonic()
    button(page, "New comparison").click()
    expect(button(page, "Water ratio")).to_have_attribute("aria-pressed", "true")
    second_setting = page.get_by_role("textbox", name="Setting for the second cup")
    second_setting.fill("16")
    expect(button(page, "Start the first cup")).to_be_disabled()
    second_setting.fill("17")
    expect(page.get_by_text("255 g", exact=True)).to_be_visible()
    if screenshots:
        page.screenshot(path=screenshots / "compare.png")
    button(page, "Start the first cup").click()
    expect(page.get_by_test_id("current-target")).to_have_text("Pour to 48 g")
    assert monotonic() - opened_at < 30, "Opening the first timer took more than 30 seconds"
    expect(page.get_by_test_id("dev-history-banner")).to_have_count(0)
    advance(page, 45)
    expect(page.get_by_test_id("current-target")).to_have_text("Pour to 144 g")
    if screenshots:
        page.screenshot(path=screenshots / "timer.png")
    advance(page, 162)
    expect(page.get_by_test_id("brew-clock")).to_have_text("2:42")
    button(page, "Finish brew").click()
    advance(page, 180)
    button(page, "Start the second cup").click()
    expect(page.get_by_test_id("current-target")).to_have_text("Pour to 51 g")
    page.reload()
    button(page, "Resume brewing").click()
    advance(page, 351)
    expect(page.get_by_test_id("brew-clock")).to_have_text("2:51")
    page.context.set_offline(True)
    button(page, "Finish brew").click()
    button(page, preference).press("Space")
    expect(button(page, preference)).to_have_attribute("aria-pressed", "true")
    button(page, "Save tasting result").click()
    expected_title = {"First cup": "First recipe saved", "Second cup": "Second recipe saved", "No difference": "No difference"}
    expect(page.get_by_role("heading", name=expected_title[preference])).to_be_visible()
    expect(page.get_by_text("Brew time 2:42")).to_be_visible()
    expect(page.get_by_text("Brew time 2:51")).to_be_visible()
    if screenshots:
        page.screenshot(path=screenshots / "result.png")
    if preference != "No difference":
        button(page, "Brew this recipe").click()
        expect(page.get_by_test_id("current-target")).to_have_text("Pour to 51 g" if preference == "Second cup" else "Pour to 48 g")
        finish_early(page)
        button(page, "Compare this recipe").click()
        expect(page.get_by_role("textbox", name="Setting for the second cup")).to_have_value("18" if preference == "Second cup" else "17")
    button(page, "Back").click()
    button(page, "Brew history").click()
    expect(page.get_by_test_id("dev-history-banner")).to_have_count(1)
    page.context.set_offline(False)


def test_retry_and_lifecycle(page):
    page.goto("/?consent=denied")
    advance(page, 0)
    button(page, "New comparison").click()
    page.evaluate("""() => {
      const write = Storage.prototype.setItem;
      Storage.prototype.setItem = function (key, value) {
        if (key === "dial-in-brew.brews") {
          Storage.prototype.setItem = write;
          throw new Error("Test write failure");
        }
        return write.call(this, key, value);
      };
    }""")
    button(page, "Start the first cup").click()
    expect(page.get_by_text("That didn’t work. Try again.")).to_be_visible()
    expect(page.get_by_role("textbox", name="Setting for the second cup")).to_have_value("17")
    button(page, "Start the first cup").click()
    expect(page.get_by_test_id("current-target")).to_have_text("Pour to 48 g")
    advance(page, -10)
    expect(button(page, "Restart this cup")).to_be_visible()
    button(page, "Restart this cup").click()
    expect(page.get_by_test_id("current-target")).to_have_text("Pour to 48 g")
    finish_early(page)
    button(page, "Start the second cup").click()
    finish_early(page)
    button(page, "Second cup").click()
    button(page, "Save tasting result").click()
    button(page, "Back").click()
    button(page, "Brew history").click()
    expect(button(page, "View brew")).to_be_visible()
    expect(page.get_by_test_id("dev-history-banner")).to_have_count(0)
    page.goto("/?noFill=1")
    button(page, "Brew history").click()
    expect(button(page, "View brew")).to_be_visible()
    expect(page.get_by_test_id("dev-history-banner")).to_have_count(0)
    button(page, "Back").click()
    button(page, "Settings").click()
    button(page, "App language").click()
    button(page, "한국어").click()
    expect(button(page, "앱 언어")).to_be_visible()
    page.reload()
    expect(button(page, "새 비교")).to_be_visible()
    button(page, "설정").click()
    button(page, "기기의 데이터 모두 삭제").click()
    button(page, "기기의 데이터 모두 삭제").click()
    button(page, "Brew history").click()
    expect(page.get_by_text("Completed brews will appear here.")).to_be_visible()


def main():
    args = argparse.ArgumentParser()
    args.add_argument("base_url")
    args.add_argument("--screenshots", type=Path)
    args.add_argument("--viewport", default="360x640")
    args.add_argument("--scale", type=float, default=3)
    options = args.parse_args()
    width, height = map(int, options.viewport.split("x"))
    if options.screenshots:
        options.screenshots.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch()
        for preference in ["Second cup", "First cup", "No difference"]:
            with browser.new_context(base_url=options.base_url, locale="en-US",
                                     viewport={"width": width, "height": height}, device_scale_factor=options.scale) as context:
                compare(context.new_page(), preference, options.screenshots if preference == "Second cup" else None)
        with browser.new_context(base_url=options.base_url, locale="en-US",
                                 viewport={"width": 320, "height": 568}, color_scheme="dark") as context:
            test_retry_and_lifecycle(context.new_page())
    print("RN web comparison, three preferences, restart, retry, offline, consent, language and deletion passed.")


if __name__ == "__main__":
    main()
