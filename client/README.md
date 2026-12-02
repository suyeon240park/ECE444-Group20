# Client

Expo app (React Native + TypeScript). One codebase for the web, iOS and Android. Node 22 or newer.

## Run locally

```
cd client
npm install
npm run web          # opens http://localhost:8081 in the browser
```

The home screen lets you upload a photo of a product barcode, or scan it live with the webcam, and shows the barcode the backend finds (`POST /api/barcode`, #13). A line at the bottom shows the result of the backend health check. Start the backend first (see `backend/README.md`), or uploads fail with "We couldn't reach the server" and the status line shows "Unreachable".

The second button is "Scan live" where the browser allows the webcam, and "Take photo" otherwise (Expo Go on a phone, or a plain `http://<LAN IP>` page). Photos must be JPEG, PNG or WebP and under 10 MB. On iOS the picker asks for the JPEG version of library photos; a HEIC photo that still arrives is rejected with a message.

**Scan live** opens the webcam and keeps sending frames to `POST /api/barcode` until one has a barcode (it gives up after a minute, and **Stop** ends it). Browsers only offer the webcam on `localhost` or https, so there the button is replaced by "Take photo".

**Photograph the Nutrition Facts** (#63) appears when the food database can't complete a product (on the results page), can't find it (on the error screen), or when no barcode can be read from the photo (on the scan screen, #87). The photo goes to `POST /api/analysis/label-photo`, the user checks each value on the confirm screen (#39), and the results page shows the re-analyzed product, or a nutrition-only result when the product wasn't found. The backend needs `GEMINI_API_KEY` for this; reading a photo can take up to a minute.

## Run on a phone (Expo Go)

Expo Go runs the real app on your phone, with real camera and barcode scanning. It loads the JavaScript from your own computer, so each teammate runs their own copy.

One-time setup:

1. Install **Expo Go** from the App Store or Google Play.
2. Create a free account at https://expo.dev/signup, then run `npx expo login` in `client/` and log in to Expo Go with the same account. Expo requires this.

Each time:

1. Phone and computer on the same Wi-Fi.
2. Find your computer's LAN IP (`ipconfig` on Windows, `ifconfig` or `ip a` on macOS/Linux), e.g. `192.168.1.23`.
3. Create `client/.env` from `client/.env.example` and set `EXPO_PUBLIC_API_BASE_URL=http://192.168.1.23:5000` with your IP. `.env` is ignored by git, so this never affects anyone else.
4. Start the backend so it accepts connections from the network: `flask --app wsgi run --debug --host 0.0.0.0`. Allow it through the firewall if asked.
5. In `client/`, run `npm start` and scan the QR code with the phone camera (iOS) or from inside Expo Go (Android).

Only changing the app, not the backend? Use the staging backend (#22) instead of running your own: set `EXPO_PUBLIC_API_BASE_URL=https://whats-in-my-food-api.onrender.com` in `client/.env`, skip step 4, and restart with `npx expo start -c` so the new value is picked up. The phone still loads the app from your computer, so step 1 still applies. This works in Expo Go only: in a browser on `localhost`, the staging backend refuses the request because it only accepts the staging app's origin.

If the status line on the phone says "Unreachable", open `http://<your IP>:5000/api/health` in the phone's browser. If that fails too, the problem is the network or the firewall, not the app.

Expo Go cannot produce an installable APK or App Store build. Those come from EAS Build in the release sprint.

## Backend URL

Resolution order, implemented in `src/api.ts`:

1. `EXPO_PUBLIC_API_BASE_URL` from `client/.env` or the build environment. Used for phone testing and by the staging deployment (#22).
2. `extra.apiBaseUrl` in `app.json` (`http://localhost:5000`), the browser-development default.

## Check and build

```
npm run typecheck    # tsc --noEmit
npm test             # unit tests (tests/), Node 22.6 or newer
npm run build:web    # static web build into dist/
```

CI runs all three on every pull request.

## Results page

After a barcode is read, the app calls `GET /api/analysis/{barcode}` and opens the results page
(`src/screens/ResultsScreen.tsx`): product and data source, nutrition per serving and for the
whole package, nutrient explanations, and the ingredient summary. A section the server could
not provide shows its "not available" message and the rest still show.


The ingredient summary shows how many ingredients were checked, up to three flagged ones with
their reason (the rest behind "Show N more"), the other ingredients that were checked, and
the ones not in the reviewed database yet. Tapping a checked ingredient opens its detail screen
(`src/screens/IngredientDetailScreen.tsx`): what it is, why it is used, an explanation, source
links and the last-reviewed date, plus the reason, category and each authority's position for a
flagged one. Going back returns to the same place on the results page.


## Past scans

**Past scans** on the scan screen lists the last 50 results, newest first
(`src/screens/HistoryScreen.tsx`). It works while the server is waking and with no connection.
Opening one shows the saved result at once, with the date it was saved and **Look up again**. If
that lookup fails, the saved result is still there. One result can be removed, or all of them
cleared.

- **What is saved:** every result that opened (a scan, or confirmed Nutrition Facts values), as
  a full copy. Failed lookups, photos and `?preview=` mocks are not.
- **Where:** on this device only (AsyncStorage on a phone, `localStorage` in a browser). Nothing
  about past scans is sent to the server. Anyone using the same browser profile can see them.
- **One entry per barcode:** scanning it again moves it to the top and updates it. Values
  confirmed from a photo update the same entry. A nutrition-only result with no barcode is an
  entry of its own.
- **Confirmed values are not lost by accident:** a plain rescan keeps them (the entry moves up
  but is not replaced), and **Look up again** warns first.
- A storage failure never blocks a scan, and an entry that cannot be read is skipped.

The logic is in `src/history.ts`, which takes the storage as an argument so
`tests/history.test.ts` can test it in Node.

## Going back

Every screen but the scan screen has a Back button; Android's Back and the browser's Back do the
same. The open screens are a stack (`src/navigation.ts`). Loading screens and the photo steps are
dropped once the results open, so Back from the results goes to the scan screen. Leaving edited
photo values asks first.


## Motion

React Native's own `Animated`, moving mostly `transform` and `opacity` (native driver on phones).
Buttons shrink slightly while pressed (`PressableScale`). A screen slides in a short way from the
right, or from the left when going back, and only fades when it replaces another one, e.g. loading
by results (`ScreenTransition`). The screen before it goes at once. Main actions give a light
haptic tap on phones (`expo-haptics`), nothing on the web.

While a product is looked up, grey placeholders in the shape of the results page breathe gently
under the loading text (`Skeleton`); the results replace them as soon as they arrive. While a photo
is checked, a thin line sweeps over it, or over the webcam (`ScanOverlay`). When a barcode is read,
corner brackets close in with a small check for about 300 ms: it means "barcode read", nothing
about the food. The lookup starts at once, so this never delays the result. The scan card rises in
once on first launch, and "Connecting to the server…" has a pulsing dot.

The results page starts with a pale green panel naming the product and brand (`ProductHeader`).
When it opens, its cards fade and rise 12 px one after another, about 400 ms in all (`CardRise`);
going back to it from an ingredient shows it as it was. In "What the numbers mean", one sentence
above the first bar says what the bars show and gives Health Canada's rule (5% or less is a little,
15% or more is a lot). Each %DV then has a line saying it in words, such as "22% of a day's value
· a lot" (the words after the dot are the server's; between 5% and 15% there are none), and a
0-100% bar in one neutral grey for every nutrient, filling once to its value (`DvBar`). Each
bar stays empty until it first scrolls into view, then fills, about 70 ms after any other bar
coming in with it; it never fills again, also not on the way back (`InViewport`). The
bar is just the fill and an empty track; marks at 5% and 15%
have a light edge so they show over the fill too, with "0", "5%", "15%" and "100%" under the bar,
moved apart when a narrow screen would make them touch. A value over 100% fills the bar and gets a
"177% ▸" marker. Screen readers skip the bars, since the text says everything.
"Show N more" and each "Sources (N)" toggle
fade their content in and out (`Reveal`); the height is never animated. A single source is shown
without a toggle.

In Past scans, the rows rise in one after another when the list opens, but not when going back to
it from a saved result. Remove takes the entry out of storage at once while its row fades and
slides a little, then the rows below close the gap, about 250 ms in all (`RemovableRow`; the
height runs on the JavaScript side). If removing fails, the row comes back with the error. "Clear
all" fades every row out together before the empty text shows. On the photo confirm screen, a
value's check pops in and its row tints to the confirmed green in about 200 ms; "Confirm all
values I checked" pops the newly confirmed ones 30 ms apart. The saved-result bar and its "Replace
the values you confirmed?" warning fade into each other, and the confirm question's card settles
in from slightly smaller.

Reduce Motion is followed live on every platform: nothing moves, screens fade briefly, buttons
dim instead of shrinking, placeholders and dots stay still, a photo gets a still frame instead
of the line and brackets, results cards are simply there, bars are full at once and toggles open
at once. Past scans simply appear and disappear, checks don't pop and rows tint at once. Motion never holds content back and never suggests a verdict. The numbers
and rules are in `src/motionRules.ts`, tested in `tests/motion.test.mjs` and
`tests/scanMotion.test.mjs`, `tests/resultsMotion.test.mjs` and `tests/listMotion.test.mjs`.


## Loading, partial-data and error states

Every screen shows these the same way through `src/components/StatusCard.tsx`:

- **Loading:** a spinner, or placeholders for a product lookup, and a line saying what is
  happening. A product lookup that takes more than 8 seconds says it is taking longer than usual
  (the request stops after 20 seconds).
- **Error:** a plain message and what to do next. A failed scan offers "Try again" (it repeats
  how the scan was started). A failed lookup offers "Try again" and "Scan another product".
- **Partial data:** an amber notice on the results page lists what is missing and what is still
  shown. A section the server could not provide at all gets a "Try again" button. When the
  database lists values per 100 g and no serving size, the Nutrition section shows those values
  (`PerBasisNutritionTable`) instead of a table of "Not available".

Not built yet: offering a Nutrition Facts photo as the next step after a not-found or an
incomplete product. It needs the photo upload and confirmation screens from #39.

To work on the page without a backend, start the web build (`npm run web`) and open
`http://localhost:8081/?preview=<name>`, where `<name>` is `complete`, `incomplete`,
`nutrition_only`, `flagged`, `multiple_flags`, `no_flags` or `sections_unavailable` (the last one shows the "part of the analysis didn't load" state). The data is

in `src/mocks/`: four are real pipeline responses, the other three use the documented
ingredient examples (`multiple_flags` has four flags, so "Show 1 more" appears). The preview
works in development only.


## Layout

```
client/
├── App.tsx          root component
├── index.ts         Expo entry point (registers App)
├── src/
│   ├── api.ts           backend base URL and typed fetch helpers; add one module per API area
│   ├── barcode.ts       detectBarcode(): uploads a photo to POST /api/barcode
│   ├── barcodeRules.ts  barcode error codes, plain-language messages, pre-upload checks
│   ├── analysisApi.ts   fetchAnalysis(): GET /api/analysis/{barcode}
│   ├── productResult.ts types of the product contract and the analysis response

│   ├── ingredientView.ts labels and helpers for showing the ingredient result
│   ├── navigation.ts    the stack of open screens and its rules
│   ├── useBrowserHistory.ts the browser's Back button on the web
│   ├── motionRules.ts   durations, distances and what Reduce Motion changes; no React Native
│   ├── motion.ts        easings, useReducedMotion()
│   ├── haptics.ts       light taps for main actions; haptics.web.ts does nothing
│   ├── format.ts        dates and joinWords() for text shown to people
│   ├── history.ts       past scans: save, list, remove, clear; storage is passed in
│   ├── historyStore.ts  the app's past scans, on AsyncStorage
│   ├── components/      shared pieces: Section, StatusCard (loading, error, notice), PressableScale, ScreenTransition, nutrition tables, explanations, ingredients, source links

│   ├── mocks/           mock analysis responses for the results page
│   └── screens/
│       ├── BarcodeScreen.tsx   take or upload a photo, show the barcode or the failure
│       ├── HistoryScreen.tsx   the past scans saved on this device
│       ├── ResultsScreen.tsx   the whole analysis for one product
│       └── IngredientDetailScreen.tsx   one ingredient in detail

├── tests/           unit tests (npm test); not part of the app or the typecheck
├── assets/          icons and splash images
├── app.json         Expo configuration (name, icons, web bundler, extra.apiBaseUrl)
└── tsconfig.json    strict TypeScript, extends expo/tsconfig.base
```

Screens and components go under `src/` as they are added (for example `src/screens/`, `src/components/`).
