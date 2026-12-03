import { describe, expect, test } from "bun:test";
import { getInstallDevice, getInstallPresentationMode, isInstalledApp } from "./installPresentation.ts";

describe("entry installation presentation", () => {
  test("iPhone and iPad receive Safari home screen instructions", () => {
    expect(getInstallDevice("Mozilla/5.0 (iPhone)", "iPhone", 5)).toBe("ios");
    expect(getInstallDevice("Mozilla/5.0 (Macintosh)", "MacIntel", 5)).toBe("ios");
  });
  test("Android receives Chrome installation instructions", () => {
    expect(getInstallDevice("Mozilla/5.0 (Linux; Android 14)", "Linux", 5)).toBe("android");
  });
  test("desktop receives phone guidance", () => {
    expect(getInstallDevice("Mozilla/5.0 (Macintosh)", "MacIntel", 0)).toBe("desktop");
  });
  test("installation section is hidden for installed apps on either platform", () => {
    expect(isInstalledApp(true, false)).toBe(true);
    expect(isInstalledApp(false, true)).toBe(true);
    expect(isInstalledApp(false, false)).toBe(false);
  });
  test("supported Android and desktop browsers receive the native install action", () => {
    expect(getInstallPresentationMode("android", true)).toBe("native-prompt");
    expect(getInstallPresentationMode("desktop", true)).toBe("native-prompt");
  });
  test("iOS always receives home-screen steps instead of an install action", () => {
    expect(getInstallPresentationMode("ios", false)).toBe("device-instructions");
    expect(getInstallPresentationMode("ios", true)).toBe("device-instructions");
  });
  test("only unsupported desktop browsers receive the QR-code fallback", () => {
    expect(getInstallPresentationMode("desktop", false)).toBe("desktop-qr");
    expect(getInstallPresentationMode("android", false)).toBe("device-instructions");
  });
});