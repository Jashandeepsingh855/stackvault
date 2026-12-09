import test from "node:test";
import assert from "node:assert/strict";
import {
  chooseDownloadStrategy,
  detectDownloadEnvironmentFromSignals,
} from "./file-download.ts";

test("detectDownloadEnvironmentFromSignals distinguishes Safari Home Screen WebClips, iPadOS, Mac Safari, and Chrome", () => {
  const iosHomeScreen = detectDownloadEnvironmentFromSignals({
    userAgent:
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148",
    platform: "iPhone",
    navigatorStandalone: true,
    userActivationActive: false,
  });
  assert.equal(iosHomeScreen.isIOS, true);
  assert.equal(iosHomeScreen.isStandalone, true);
  assert.equal(chooseDownloadStrategy(iosHomeScreen), "ios_share_or_sheet");

  const ipadHomeScreen = detectDownloadEnvironmentFromSignals({
    userAgent:
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15",
    platform: "MacIntel",
    maxTouchPoints: 5,
    navigatorStandalone: true,
  });
  assert.equal(ipadHomeScreen.isIOS, true);
  assert.equal(chooseDownloadStrategy(ipadHomeScreen), "ios_share_or_sheet");

  const macSafariDockApp = detectDownloadEnvironmentFromSignals({
    userAgent:
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15",
    platform: "MacIntel",
    maxTouchPoints: 0,
    displayModeStandalone: true,
    userActivationActive: true,
  });
  assert.equal(macSafariDockApp.isIOS, false);
  assert.equal(macSafariDockApp.isSafari, true);
  assert.equal(macSafariDockApp.isStandalone, true);
  assert.equal(chooseDownloadStrategy(macSafariDockApp), "safari_anchor_and_sheet");

  const macSafariExpiredGesture = detectDownloadEnvironmentFromSignals({
    userAgent:
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15",
    platform: "MacIntel",
    maxTouchPoints: 0,
    displayModeStandalone: false,
    userActivationActive: false,
  });
  assert.equal(
    chooseDownloadStrategy(macSafariExpiredGesture),
    "safari_anchor_and_sheet"
  );

  const desktopChrome = detectDownloadEnvironmentFromSignals({
    userAgent:
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    platform: "MacIntel",
    maxTouchPoints: 0,
    userActivationActive: false,
  });
  assert.equal(desktopChrome.isSafari, false);
  assert.equal(desktopChrome.isIOS, false);
  assert.equal(chooseDownloadStrategy(desktopChrome), "anchor_only");
});
