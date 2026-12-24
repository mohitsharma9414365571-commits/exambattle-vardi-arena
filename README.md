# ExamBattle (Vardi Arena) — Frontend

Play Store policy-aware frontend for the **Google AdMob App Incubator Hackathon**.

## Highlights
- **Front-page Auth:** Google Sign-In (saves XP, streak, rank) vs. Guest Mode (non-persistent; no data saved).
- **12 Subjects:** Polity, History, Geography, Economy, Physics, Chemistry, Biology, Reasoning, Quantitative Aptitude, Current Affairs, Computer Awareness, Static GK & Defence (questions load after wiring your backend).
- **AdMob Frontend Setup:** Placeholder test IDs in `www/js/config.js` and `android/app/build.gradle`; replace with a **fresh** AdMob App ID before release.
- **GitHub Actions CI:** `.github/workflows/build-android.yml` builds APK/AAB.
