# Platform packaging

**State:** scripts and settings are written and syntax-checked. No package has been built: that needs Unreal, and for Apple platforms the full Xcode. Store rules and SDK versions change every year, so check the linked pages before a release.

## Android

| Setting | Value |
|---|---|
| Package name | `com.zeeyo.uniquecombat` (`PackageName` in `Game/Config/DefaultEngine.ini`). It can never change after the first store release |
| Minimum / target SDK | 28 (Android 9) / 35. Google raises the required target every August |
| Graphics | Vulkan only |
| Processor, textures | arm64, ASTC |
| Format | App bundle (`.aab`) |
| SDK, NDK, Java | Use exactly the versions in Epic's *Android Development Requirements* page for the pinned engine. For 5.5 start from NDK r25b and Java 17, then confirm |

**Phones left out:** Vulkan-only with SDK 28 excludes old devices. Use Play Console device targeting to hide the game from them instead of letting it crash.

**Download size:** Google limits the base module, so game data ships through Play Asset Delivery. Old OBB files are not accepted with app bundles.

| Pack | Delivery | Contents |
|---|---|---|
| Base | Install time | Engine, menu, warmup area |
| `uc_island` | Fast follow | Island and match content |
| `uc_hd` | On demand | High-resolution textures for strong phones |
| `uc_cosmetics_sNN` | On demand | Cosmetics of one season |

Splitting content into packs needs real content first: assign Primary Asset Labels to chunks, then enable the Google PAD plugin.

**Signing key**

1. Create it once, outside the repository:

```bash
keytool -genkeypair -v -keystore "$HOME/uc-release.keystore" -alias uc -keyalg RSA -keysize 4096 -validity 10000
```

2. Turn on Play App Signing, so Google holds the final key and yours can be replaced if it is lost.
3. Store the file and passwords in a password manager and in CI secrets. `.gitignore` blocks `*.keystore` and `*.jks`.

```bash
bash Tools/package_android.sh Development
```

## iOS and iPadOS

| Setting | Value |
|---|---|
| Bundle ID | `com.zeeyo.uniquecombat` |
| Minimum version | iOS 16 |
| Graphics | Metal |
| Orientation | Landscape |

Needs a **paid Apple Developer Program** membership. Then:

1. Enrol at developer.apple.com. A company needs a D-U-N-S number; an individual's legal name is shown in the store.
2. Open Xcode, Settings, Accounts, and sign in. Copy the 10-character team ID.
3. Register the bundle ID with the capabilities the game uses (Sign in with Apple, Push, In-App Purchase).
4. Let Xcode create the development certificate and profile. For release create an *Apple Distribution* certificate and an *App Store* profile.
5. Register test devices, or use TestFlight.

```bash
UC_APPLE_TEAM=ABCDE12345 bash Tools/package_ios.sh Development
```

**App Thinning:** the store sends each device only its own variant when textures are in asset catalogues. Unreal's data is in its own container, so most savings come from on-demand chunks, as on Android.

**Interruptions:** a call, notification or app switch moves the game to the background. Already handled: telemetry is sent and the run is marked clean (`UUCTelemetrySubsystem`). The match goes on, because the server owns it; the pawn stands still and can be hit. Still to do: a reconnect flow when iOS suspends the app for longer than the network timeout, and pausing sound.

## macOS

Universal build for Apple silicon and Intel. The script checks that both are present.

```bash
bash Tools/package_mac.sh Development
```

To share it outside the Mac App Store it must be signed with a *Developer ID Application* certificate and notarised:

1. Create the certificate in Xcode, Settings, Accounts, Manage Certificates.
2. Save notary credentials once with `xcrun notarytool store-credentials` (uses an app-specific password, kept in the keychain).
3. Run `Tools/package_mac.sh Shipping --notarise` with `UC_MAC_IDENTITY` and `UC_NOTARY_PROFILE` set. It signs, uploads, waits, staples and checks.

The Mac App Store is different: it needs the sandbox entitlement and another certificate.

## Performance profiles

`Game/Config/DefaultDeviceProfiles.ini` has Android, Android_Mid, Android_High, IOS and Mac tiers. View distance never drops below 0.8, so low settings do not hide players. Engine rules pick Android_Mid or Android_High by GPU; add rules after testing real phones.

## Accounts, certificates and fees

Prices are the published ones known when this was written. Check them.

| Needed for | Item | Cost |
|---|---|---|
| iOS, macOS notarising | Apple Developer Program | US$99 a year |
| Android store | Google Play Console | US$25 once |
| Windows on Steam | Steam Direct | US$100 per game, recoverable after sales |
| Windows on Epic | Epic Games Store self-publishing | US$100 per game |
| Windows, avoiding warnings | Code-signing certificate or cloud signing | About US$120-500 a year |
| Unreal Engine | Royalty | 5% above US$1 million lifetime gross per product. Read the current licence |
| In-app purchases | Store commission | 15-30% |
| Crash reports | Sentry or Backtrace | Free tier, then usage-based |
| Servers, traffic, backend | Hosting | Usage-based, the largest running cost. See [server packaging](server_packaging.md) |
| Build machines | Self-hosted or rented | See [CI](../ci.md) |

- [ ] Apple: membership, team ID, development and distribution certificates, App Store profile, Developer ID certificate, APNs key
- [ ] Google: Play Console with identity checks, Play App Signing, upload key backed up twice
- [ ] Windows: signing certificate, store account, tax and bank forms
- [ ] All stores: privacy policy address, data-safety answers, age rating, support address, export-compliance answer for encryption
- [ ] Each account belongs to the company, with two owners and two-factor sign-in
