# Building SMILE Wrapper as an Android and iPadOS app

The Vue app is built with Vite into static files. A small Flutter app bundles those files, serves them to itself over `http://localhost`, and shows them in a native WebView. The Vue code isn't rewritten.

```
npm run build  ->  dist/  ->  copied into flutter app assets  ->  flutter build apk / ipa
```

## Why a local server instead of loading `file://`

- Camera and microphone (`getUserMedia`) need a secure context. `http://localhost` counts as one. `file://` doesn't on every platform.
- The app uses module Web Workers and WASM (`analysis.worker.js`, the MediaPipe CV worker, sherpa-onnx). These need real HTTP responses with correct MIME types.
- The router uses `createMemoryHistory`, so there's no deep-link or history rewriting to handle.

## 1. Prerequisites

| Tool | Notes |
|---|---|
| Node | `^22.18.0 \|\| >=24.12.0` (from `package.json` `engines`) |
| Flutter | Stable channel. Check with `flutter doctor -v`. |
| Android | Android Studio, an SDK, and a device or emulator. Camera tests need a real device. |
| iPadOS | A Mac with Xcode, CocoaPods (`brew install cocoapods`), and an Apple Developer account for device installs. |

## 2. Build the web app

The Vite `base` defaults to `/smile-wrapper/` for GitHub Pages. The local server serves from `/`, so set `BASE_PATH=/`.

```sh
npm ci
# Downloads and verifies the speech engine and 49 MB model into public/speech-asr/
# (the Android in-browser transcriber needs them). Same script the deploy workflows run.
bash scripts/speech-asr/fetch-assets.sh
BASE_PATH=/ npm run build
```

Check that `dist/index.html` exists and that `dist/speech-asr/` contains the `model/` folder.

## 3. Create the Flutter project

Run this once, in a new folder next to the web app (or in `mobile/` inside the repo).

```sh
flutter create --org sg.edu.rp.smile --platforms android,ios smile_app
cd smile_app
flutter pub add flutter_inappwebview permission_handler
```

`flutter_inappwebview` is used because it has `InAppLocalhostServer` and a permission callback that grants the page's camera and microphone requests. The stock `webview_flutter` has neither built in.

## 4. Copy the web build into the app

Flutter's `assets:` entries are not recursive. Every subfolder must be listed. This script copies `dist/` and generates the list.

Save as `tool/sync_web.sh` in the Flutter project:

```sh
#!/usr/bin/env bash
set -euo pipefail
DIST="${1:?usage: sync_web.sh /path/to/smile-wrapper/dist}"
rm -rf assets/www && mkdir -p assets/www
cp -R "$DIST"/. assets/www/

# Print every directory under assets/www as a pubspec asset entry.
find assets/www -type d | sort | sed 's|^|    - |; s|$|/|'
```

Run it and paste the printed lines under `flutter:` in `pubspec.yaml`:

```sh
bash tool/sync_web.sh ../smile-wrapper/dist
```

```yaml
flutter:
  uses-material-design: true
  assets:
    - assets/www/
    - assets/www/assets/
    - assets/www/models/
    # ...one line per folder the script printed, including speech-asr/<version>/ and its model/
```

Rerun the script and update the list every time the web build changes its folder layout.

## 5. `lib/main.dart`

```dart
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_inappwebview/flutter_inappwebview.dart';
import 'package:permission_handler/permission_handler.dart';

final InAppLocalhostServer localServer = InAppLocalhostServer(
  documentRoot: 'assets/www',
  port: 8080,
);

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await localServer.start();
  await SystemChrome.setPreferredOrientations(DeviceOrientation.values);
  runApp(const SmileApp());
}

class SmileApp extends StatelessWidget {
  const SmileApp({super.key});
  @override
  Widget build(BuildContext context) => const MaterialApp(
        debugShowCheckedModeBanner: false,
        home: Scaffold(body: SafeArea(child: SmileWebView())),
      );
}

class SmileWebView extends StatefulWidget {
  const SmileWebView({super.key});
  @override
  State<SmileWebView> createState() => _SmileWebViewState();
}

class _SmileWebViewState extends State<SmileWebView> {
  @override
  void initState() {
    super.initState();
    // Ask for the OS permissions up front so the WebView's request succeeds.
    [Permission.camera, Permission.microphone].request();
  }

  @override
  Widget build(BuildContext context) {
    return InAppWebView(
      initialUrlRequest: URLRequest(url: WebUri('http://localhost:8080/index.html')),
      initialSettings: InAppWebViewSettings(
        javaScriptEnabled: true,
        mediaPlaybackRequiresUserGesture: false, // spoken instructions, model audio
        allowsInlineMediaPlayback: true,         // iOS: keep camera preview inline
        isInspectable: true,                     // Safari / Chrome remote debugging; set false for release
        useHybridComposition: true,              // Android: better camera/video performance
      ),
      onPermissionRequest: (controller, request) async {
        // Grant camera/microphone to our own bundled origin only.
        final isOurs = request.origin.host == 'localhost';
        return PermissionResponse(
          resources: request.resources,
          action: isOurs ? PermissionResponseAction.GRANT : PermissionResponseAction.DENY,
        );
      },
      onConsoleMessage: (c, m) => debugPrint('[web] ${m.message}'),
    );
  }
}
```

## 6. Android setup

`android/app/src/main/AndroidManifest.xml`, inside `<manifest>` and before `<application>`:

```xml
<uses-permission android:name="android.permission.INTERNET" />
<uses-permission android:name="android.permission.CAMERA" />
<uses-permission android:name="android.permission.RECORD_AUDIO" />
<uses-permission android:name="android.permission.MODIFY_AUDIO_SETTINGS" />
<uses-feature android:name="android.hardware.camera" android:required="false" />
<uses-feature android:name="android.hardware.camera.flash" android:required="false" />
```

On the `<application>` tag add `android:usesCleartextTraffic="true"`. The WebView talks to `http://localhost`, and Android blocks cleartext HTTP by default.

In `android/app/build.gradle` (or `build.gradle.kts`), set `minSdk` to at least 24.

Build:

```sh
flutter run -d <android-device-id>            # debug
flutter build apk --release                   # build/app/outputs/flutter-apk/app-release.apk
flutter build appbundle --release             # for Google Play
```

Release builds need a signing key: see <https://docs.flutter.dev/deployment/android>.

## 7. iPadOS setup

1. `ios/Runner/Info.plist`, add:

   ```xml
   <key>NSCameraUsageDescription</key>
   <string>SMILE uses the camera for the facial, pupil and arm screening modules.</string>
   <key>NSMicrophoneUsageDescription</key>
   <string>SMILE uses the microphone for the speech module.</string>
   <key>NSAppTransportSecurity</key>
   <dict>
     <key>NSAllowsLocalNetworking</key>
     <true/>
   </dict>
   ```

2. `ios/Podfile`: set the platform and enable the permission handler's camera and microphone code. `getUserMedia` in a WKWebView needs iOS 15 or later.

   ```ruby
   platform :ios, '15.0'
   ```

   In `post_install`, inside `target.build_configurations.each do |config|`:

   ```ruby
   config.build_settings['GCC_PREPROCESSOR_DEFINITIONS'] ||= ['$(inherited)']
   config.build_settings['GCC_PREPROCESSOR_DEFINITIONS'] += ['PERMISSION_CAMERA=1', 'PERMISSION_MICROPHONE=1']
   ```

3. Make it iPad-only: open `ios/Runner.xcworkspace` in Xcode, select the Runner target, and under General set Deployment Info to iPad only (`TARGETED_DEVICE_FAMILY = 2`). Under Signing & Capabilities pick your team and a unique bundle identifier.

4. Build:

   ```sh
   cd ios && pod install && cd ..
   flutter run -d <ipad-id>                 # debug on a connected iPad
   flutter build ipa --release              # build/ios/ipa/*.ipa
   ```

   Upload the `.ipa` through Xcode Organizer or Transporter for TestFlight or the App Store. Ad-hoc installs use `--export-method ad-hoc` with a provisioning profile that lists the device. Details: <https://docs.flutter.dev/deployment/ios>.

## 8. Known behaviour differences to test

These come from how the modules are written, not from Flutter. Test each on a real device.

| Area | Expectation | Why |
|---|---|---|
| **PLR torch (iPad)** | Controlled LED stimulus isn't available. Use demo mode or external-light mode. | iOS WebKit can't control the torch (`src/modules/plr/app/capabilities.js`). The iPad has no rear flash anyway. |
| **PLR torch (Android)** | Works if the WebView reports `track.getCapabilities().torch`. Verify on the target device. | Android WebView support for torch varies. |
| **Live speech transcription (iPad)** | Probably unavailable in a WKWebView, because `SpeechRecognition` is a Safari feature and isn't guaranteed in embedded views. The Speech module shows its "not supported" note. Recording and acoustic analysis should still work. | See `SPEECH_TRANSCRIPTION.md`. If transcription is required on iPad, plan a native bridge (the `speech_to_text` Flutter plugin plus a JS channel). That is extra work. |
| **Live speech transcription (Android)** | The Android WebView has no `SpeechRecognition`, so the bundled in-browser transcriber (`local-asr`) is the only route. It needs the files in `speech-asr/` from step 2. Confirm it loads (about 10–13 s) and that the app size (+64 MB) is acceptable. | `prototypes/android-asr/INTEGRATION.md` |
| **CSV / PDF export** | Downloads started with `<a download>` or `URL.createObjectURL` do nothing in a WebView by default. Add `onDownloadStartRequest`, or a JS channel that passes the blob to the `share_plus` or `path_provider` plugins. | Used by `plr/app/export.js`, `speech/src/app/export.js`, and jsPDF in `modules/summary`. |
| **Internet needed at run time** | The app still fetches MediaPipe models and WASM from `storage.googleapis.com` and `cdn.jsdelivr.net`, fonts from `fonts.googleapis.com`, and posts to Google Apps Script. Offline use works only for assets already vendored locally (for example `models/face_landmarker.task`). | `src/modules/smilefa/js/loader.js`, `pronator/.../AssessmentSession.ts`, `WebcamPreview.vue`. To go fully offline, vendor those files under `public/` and change the URLs. |
| **Session data** | Held in memory. Closing or reloading the WebView ends the session. | Same as the web app. |
| **Performance** | The CV modules use WebGL and a worker. Test frame rate on the oldest tablet you support. | |

## 9. Update workflow

After any change to the Vue code:

```sh
# in smile-wrapper
BASE_PATH=/ npm run build

# in smile_app
bash tool/sync_web.sh ../smile-wrapper/dist     # update pubspec.yaml asset list if folders changed
flutter build apk --release                     # and/or: flutter build ipa --release
```

## 10. Troubleshooting

| Symptom | Likely cause and fix |
|---|---|
| White screen | Check `[web]` console lines in the Flutter log. A wrong `BASE_PATH` makes the JS and CSS return 404. Rebuild with `BASE_PATH=/`. |
| `Asset not found` or 404 for one file | The folder is missing from the `pubspec.yaml` `assets:` list. |
| Camera prompt never appears | The OS permission was denied once. Reset it in system settings. Check the Info.plist or manifest entries. |
| `getUserMedia` is undefined | The page isn't a secure context. Confirm the URL is `http://localhost:8080`, not `127.0.0.1` or `file://`. |
| Worker or WASM fails to load | The local server sent the wrong MIME type for `.wasm`. Look at the web console error. If confirmed, serve the files with a custom handler (for example the `shelf` package) that sets `application/wasm`. |
| Android build fails on `minSdk` | Raise `minSdk` as in step 6. |
| iOS `pod install` fails | Run `pod repo update`, then `pod install` again. |

## Quick alternative: wrap the hosted site

For a prototype, skip steps 3, 4 and the local server. Point `initialUrlRequest` at `https://rp-hpi-smile.github.io/smile-wrapper/` (HTTPS is already a secure context). The app then needs a network connection to start and updates whenever the site is redeployed. Apple may reject apps that are only a website, so the bundled build is safer for App Store distribution.
