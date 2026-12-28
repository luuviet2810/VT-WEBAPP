# VT AUTO Assistant — Android beta

This is a small companion, not a replacement for Admin. It accepts only the public vehicle UUID, caption, image count and draft timestamp from the Admin browser. A `guide=1` flag asks version 0.1.1+ to append the bundled request-page screenshot as the final image, while `count` remains the actual vehicle-photo count (older APKs still share vehicle photos only). No login token, signed image URL or Facebook credential is passed. It retrieves only the existing read-only public endpoints, checks that the vehicle is public and not upcoming, then sends all prepared files using Android ACTION_SEND_MULTIPLE / FileProvider. The receiving app can still refuse or truncate images. No automatic publication.

## Install the test APK

1. Open the repository Actions tab → **VT AUTO Assistant Android** → successful run → **VT-AUTO-Assistant-test-apk**. Download and extract the APK.
2. Install the APK on Android 8+ (permit installation only for the application used to open the trusted APK). This is a debug-signed beta; CI-generated debug keys may differ on subsequent builds. Uninstall an older beta before installing a differently signed test APK. Stable distribution requires a securely managed release signing key.
3. Open Admin in Chrome/Samsung Internet → Pre-Web → select a public car → Đăng bài → Mở VT AUTO Assistant.
4. Wait for the count, tap Chia sẻ, choose Facebook, paste the caption if necessary, check all images and manually post. A 16-image car is the first acceptance test; also try 30 images, an image download failure, rotated screen and a sold/hidden car. App cache is private and old jobs are removed when the app next opens.

There is no iOS APK. iPhone/iPad use the existing web UI with Safari's file-sharing support where available; confirm the Facebook app accepts the whole batch. A native iOS companion would require a separately signed build via Xcode and a suitable distribution channel.

## Build locally

JDK 17, Gradle 8.9, Android SDK platform 35 and build-tools 35.0.0:
```sh
gradle -p android-assistant :app:assembleDebug :app:lintDebug
```
APK: app/build/outputs/apk/debug/app-debug.apk (under android-assistant/).

The Android public data URL is bound to the known production Supabase Edge Function. The app downloads HTTPS R2/Supabase images only, rejects redirects, verifies counts and file types, limits 100 files total (up to 99 vehicle photos plus the optional guide) / 20 MiB each / 250 MiB total, and refuses stale drafts. JPEG/PNG bytes are preserved; WebP is converted to JPEG at 95 quality. The app requires the user to initiate sharing and cannot confirm that Facebook received every file. The standard browser share and manual download remain available.


## Dautomall experiment (0.2.4-test)

**Branch only.** Application ID `kr.vtauto.assistant.dautomalltest`, deep link scheme `vtauto-assistant-test`; the original Assistant keeps its package and old scheme. Open the app and select Đăng xe từ link Dautomall. Enter the sale price, review flagged images, then share all images to the Android chooser. No production writes or external OCR calls. Original images and lossless edits stay in private cache for 24 hours. Full pasted links are automatically normalized in the input and again when loading. The validated listing ID alone is sent; all tracking parameters and the read timestamp are discarded. Exact OCR plus a blue-grey wall lettering detector handles clipped letters and logos near the roof; uncertain regions remain flagged for review. Exclude/restore individual photos before sharing; the originals stay in cache and the request guide remains last. The guide is bundled from the existing shared asset. Facebook may discard images on receipt; the app does not claim delivery or post automatically. The experiment workflow builds the separately installable APK and runs fixture, live-source and native tests independently. Real Samsung/Facebook behavior requires a device test.
