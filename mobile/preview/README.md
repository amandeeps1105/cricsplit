# Browser preview of the app

Pictures of the app's screens next to the same website screens, without a phone build.
The app is rendered in Chromium with react-native-web; both use the local test copy
(made-up players, never real data). Close to the phone, not exact (status bar, shadows,
fonts render slightly differently): the phone build is still the final check.

```bash
# from the repo root, with Postgres running (see CLAUDE.md "Checks")
npm run e2e:up                    # local test copy on :3100 and :54321
bash mobile/preview/build.sh      # export the app for the browser (/tmp/webapp)
node mobile/preview/shots.mjs /tmp/preview            # every screen in SCREENS
node mobile/preview/shots.mjs /tmp/preview team home  # just these
PREVIEW_DARK=1 node mobile/preview/shots.mjs ...      # dark mode as well
```

Each picture is `<screen>-light.jpg`: the app on the left, the website on the right.
Add new screens to `SCREENS` in `shots.mjs` as slices bring them into the app.
