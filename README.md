# Dial-In Brew

Compare two pour-over brews by changing water ratio, temperature, or grind. Follow the pour timer, save your tasting preference, and brew the chosen recipe again. Recipes and brew history stay on the device.

## Development

```sh
pnpm install --frozen-lockfile
pnpm run check
pnpm --filter @seorilabs/mobile exec expo start
```

The TypeScript domain lives in `packages/product-core`. The Expo app uses SQLite on Android. The RN web target is a development environment with a local storage and ad substitute.

To verify the whole flow without Android, export and serve the web target, then point the Playwright test at the local URL.

```sh
pnpm --filter @seorilabs/mobile exec expo export --platform web --output-dir /tmp/dial-in-brew-web
python3 -m http.server 18947 --bind 127.0.0.1 --directory /tmp/dial-in-brew-web
python3 scripts/test_brew_flow.py http://127.0.0.1:18947
```

See the [approved design](docs/design/2026-12-02-dial-in-brew-v1/design.md) and [release checks](docs/06-release/release-checklist.md).
