# Real Car Driving: Solace Bay — Play Store kit

Package: `com.solacebay.drive` · Version 1.5.0 (versionCode 6) · targetSdk 36 · minSdk 24

## Files in this folder

| File | Use in Play Console |
|---|---|
| `icon-512.png` | App icon (512×512) |
| `feature-graphic-1024x500.png` | Feature graphic |
| `screenshots/01..05.png` | Phone screenshots (1920×1080, landscape) |
| CI artifact **RealCarDriving-aab** | App bundle to upload (Releases) |
| `web/privacy.html` | Privacy policy text (needs a public URL, see step 4) |

## Listing text

**App name** (28/30): `Real Car Driving: Solace Bay`

**Short description** (80 max):
`Open-world car driving: city, highway, mountain trail and online drag races.`

**Full description:**

```
Drive a whole coastal city your way.

Real Car Driving: Solace Bay is an open-world driving game with real-feel physics, ten original cars and five ways to play:

• CITY DRIVE – free roam downtown towers, the marina, the harbour and the beach road with real traffic and traffic lights
• HIGHWAY – endless motorway, weave through traffic and chase near-misses
• MOUNTAINS – a steep offroad trail from the sea to the summit
• DRAG RACE – race real players online 1 vs 1, or practice against bots
• MISSIONS – parking, taxi fares, parcel deliveries and street sprints

CARS THAT FEEL DIFFERENT
Every car has its own engine sound, weight, gearbox, grip and steering wheel. Open the full spec sheet in the garage: power, torque, 0-100 time, top speed and more. Pick your colour and drive.

DAMAGE & ONE-TAP REPAIR
Crashes hurt: the engine loses power and starts to smoke. Tap REPAIR for a cheap fix and get back on the road.

YOUR CONTROLS
Steering wheel, buttons or tilt. Resize the wheel and drag any button – nitro, handbrake, pedals – anywhere on the screen.

SMOOTH ON YOUR PHONE
Graphics adjust to your device automatically for sharp, steady frame rates.

No ads. No in-app purchases.
```

**Category:** Game → Racing · **Tags:** Driving, Racing, Simulation, Open world

## Content rating (IARC questionnaire) — answers

- Violence: **No** (vehicles crash, no people harmed) · Sexual content: No · Language: No · Drugs/alcohol/tobacco: No · Gambling: No
- User interaction: **Yes** – players see each other's racer names (no chat). Shares location: No. Digital purchases: No.
- Expected result: PEGI 3 / Everyone.

## Data safety form — answers

- Does the app collect or share user data? **Yes, collects** (only in online Drag Race). Shared with third parties: **No**.
- Encrypted in transit: **Yes**. Users can request deletion: **Yes** (in-app: Settings → Online data → Delete my online data).
- Data types collected:
  - **Personal info → User IDs**: anonymous player ID. Purpose: App functionality. Optional (only if you play online).
  - **Personal info → Name**: racer nickname the player types. App functionality. Optional.
  - **App activity → Other actions**: drag race results. App functionality. Optional.
- No location, contacts, photos, audio, financial, health, device IDs, ads or analytics.
- Account creation: **No** (anonymous). Delete-data URL field: put the privacy policy URL; it explains in-app deletion.

## Steps (in order)

1. **Upload key → GitHub Secrets** (one time). Repo → Settings → Secrets and variables → Actions → New repository secret:
   - `UPLOAD_KEYSTORE_B64` = the whole text of `upload-keystore.b64.txt` (sent to you separately)
   - `UPLOAD_KEYSTORE_PASS` = the password in `upload-keystore-password.txt`
   Keep `upload-keystore.jks` and the password in Google Drive as backup. **Never put them in the repo.**
2. Run the **Test & build APK** workflow (Actions tab → Run workflow). Download the **RealCarDriving-aab** artifact.
3. Play Console → Create app → name above, Game, Free.
4. **Privacy policy URL**: Play needs a public link. Easiest free option: Google Sites → new site → paste the text of `web/privacy.html` → Publish → copy link. (Or a public GitHub Gist with the same text.)
5. App content: privacy policy, ads = **No**, content rating (answers above), target audience = **13+** (not "designed for children"), data safety (answers above), government app = No, financial features = No, health = No.
6. Store listing: text + icon + feature graphic + screenshots from this folder.
7. Testing → **Closed testing** → create track → upload the AAB → add **12+ testers** (emails / Google Group) → they must opt in and keep it installed **14 days** (rule for new personal developer accounts) → then apply for Production.
8. Play App Signing: accept Google-managed signing when uploading the first bundle (the upload key only proves uploads come from you; if lost, Play support can reset it).

## Every update

Bump `android:versionCode` (+1) and `versionName` in `android/AndroidManifest.xml` and `version` in `package.json`, push, download the new AAB, upload to the same track.
