# BuildrPost

A private content library for [ExpatBuildr](https://expatbuildr.com). It holds thousands of categorized posts and gets one onto your clipboard in a couple of taps.

It's an Android app (Android 8 or newer) that works entirely offline. It has no account, server or subscription, and it doesn't have permission to use the internet. Posts are stored only on your phone.

## Install it on your phone

**With a USB cable:** turn on USB debugging, connect the phone and run `adb install -r BuildrPost.apk`.

**Without a cable:**

1. Send `BuildrPost.apk` to your phone, for example through Google Drive.
2. Tap it. If Android asks, allow that app to install unknown apps.
3. Tap **Install**. Play Protect may ask to scan it, because the app isn't from the Play Store.

To update, install a newer APK over the old one. Your posts stay. Don't uninstall first, because that deletes them.

## Import your first library

1. In BuildrPost, go to **Settings → Import posts** and tap **Copy instructions for Claude**. Add them to each research tracker, so its exports use the right format.
2. Save each tracker's JSON export to your phone.
3. Tap **Choose JSON files** and select as many as you like, or paste the JSON.
4. Review the result, then tap **Import**. Nothing is saved before that.

| Group | What it means | What happens |
| --- | --- | --- |
| New | Not in your library | Imported |
| Similar | Close to a post you have | Imported and flagged under **Possible duplicates** |
| Same text | The words match a post you have | Left out unless you tick it |
| Invalid | No usable text | Can't be imported; the reason is shown |

Importing never changes or replaces a post you already have. The format is in [docs/TRACKER_PROMPT.md](docs/TRACKER_PROMPT.md), with examples in [samples](samples).

## Promote the Learn store

The **Learn** tab lists every product in the ExpatBuildr Learn store and the posts that promote it. A post belongs to a product when its `source` is that product's page. Products are listed in `src/lib/learn.ts`.

Settings is the gear at the top of Home.

## Post to a network

Tap **Post** on any card and choose Threads, X, LinkedIn, Facebook or Bluesky. The network's own app opens with the text filled in, and you publish from there. BuildrPost never signs in to your accounts. The text is also copied, in case you need to paste it.

If Bluesky shows your feed instead of a new post, go back and tap it again. It drops the text when it was fully closed.

## Build posts into the app

Put export files in `jsons/` and run `npm run apk`. When you install the update, BuildrPost adds the new posts by itself. It skips any you already have and doesn't bring back ones you deleted. Git ignores the folder, but anyone you give that APK to can read the posts inside it.

## Back up

Your library exists only on your phone. Save a backup regularly from **Settings → Save backup**. It goes to **Documents/BuildrPost**, then the share sheet opens so you can keep a copy somewhere else, such as Google Drive. Uninstalling the app deletes its posts, but not backups in Documents.

To move to another phone, install the app there and use **Restore backup**. Phones don't sync.

This repository is public. Don't commit your exports, your backups or the signing key.

## Development

The interface is React and TypeScript, packaged as an Android app with [Capacitor](https://capacitorjs.com). You need Node 24, Java 21, the Android SDK (platform 37), and Google Chrome for the interface tests.

```
npm install
npm test         # logic and storage tests
npm run build    # type check and build the interface
npm run e2e      # interface tests at phone size, against that build
npm run apk      # build android/app/build/outputs/apk/release/app-release.apk
```

To work on it in Android Studio, run `npm run sync` and open the `android` folder. `node e2e/device.mjs` checks a debug build on a connected, unlocked phone. It doesn't change your library.

For each new version, raise `versionCode` and `versionName` in `android/app/build.gradle`.

**Signing key:** release builds read `android/keystore.properties`, which git ignores. It holds `storeFile`, `storePassword`, `keyAlias` and `keyPassword`. Android only accepts updates signed with the same key, so keep a safe copy of it.

- `src/lib`: importing, duplicate detection, search, discovery, similar posts, backup and storage. No interface code.
- `src/store.ts`: the only place that changes data. Each change is saved before it shows on screen.
- `src/screens` and `src/ui`: the interface. `src/ui/device.ts` holds everything that talks to Android.
- `android`: the Android project.
