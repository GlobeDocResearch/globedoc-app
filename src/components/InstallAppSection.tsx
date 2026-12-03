import { useEffect, useState } from "react";
import { Download, Share, Smartphone, SquarePlus } from "lucide-react";
import QRCode from "react-qr-code";
import { Button } from "@/components/ui/button";
import {
  getInstallDevice,
  getInstallPresentationMode,
  isInstalledApp,
  type InstallDevice,
} from "@/lib/installPresentation";

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const PLATFORM_LABELS = {
  android: { title: "Android · Chrome / Edge", steps: "Menu ⋮ → “Install app” or “Add to Home screen”" },
} as const;

const INSTALL_STEPS: Record<"ios" | "android", Array<"ios" | "android">> = {
  ios: ["ios", "android"],
  android: ["android", "ios"],
};

export function InstallAppSection() {
  const [device, setDevice] = useState<InstallDevice | null>(null);
  const [installed, setInstalled] = useState(false);
  const [prompt, setPrompt] = useState<InstallPromptEvent | null>(null);
  const [prompting, setPrompting] = useState(false);

  useEffect(() => {
    const display = window.matchMedia("(display-mode: standalone)");
    const nav = navigator as Navigator & { standalone?: boolean };
    const updateInstalled = () => setInstalled(isInstalledApp(display.matches, nav.standalone === true));
    updateInstalled();
    setDevice(getInstallDevice(nav.userAgent, nav.platform, nav.maxTouchPoints));
    const onPrompt = (event: Event) => {
      event.preventDefault();
      setPrompt(event as InstallPromptEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setPrompt(null);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    display.addEventListener("change", updateInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
      display.removeEventListener("change", updateInstalled);
    };
  }, []);

  const install = async () => {
    if (!prompt) return;
    setPrompting(true);
    try {
      await prompt.prompt();
      await prompt.userChoice;
    } finally {
      setPrompt(null);
      setPrompting(false);
    }
  };

  if (!device || installed) return null;

  const mode = getInstallPresentationMode(device, prompt !== null);

  return (
    <section aria-labelledby="install-heading" className="mt-9 w-full max-w-md border-t border-border pt-6 text-left">
      <h2 id="install-heading" className="flex items-center gap-2.5 text-xl font-semibold text-auth-heading">
        <Smartphone aria-hidden="true" className="size-5 shrink-0" strokeWidth={1.5} />
        Use GlobeDoc as an app
      </h2>
      <p className="mt-3 text-sm leading-6 text-muted-foreground">
        GlobeDoc can be installed on your phone like an app. It updates automatically, so you always have the latest version. No app store needed.
      </p>

      {mode === "native-prompt" && (
        <div className="mt-4">
          <Button
            variant="plain"
            onClick={install}
            disabled={prompting}
            className="bg-auth-action text-auth-header-foreground hover:opacity-90"
          >
            <Download aria-hidden="true" />
            Install GlobeDoc
          </Button>
        </div>
      )}

      {mode === "desktop-qr" && (
        <div className="mt-3 flex flex-wrap items-center gap-5 text-sm leading-6 text-muted-foreground">
          <p className="min-w-48 flex-1">On your phone, open this page to install GlobeDoc as an app.</p>
          <a
            href="https://ai.globedoc.com"
            target="_blank"
            rel="noreferrer"
            aria-label="Open GlobeDoc in a new tab"
            className="shrink-0 rounded-md border border-border bg-card p-2"
          >
            <QRCode
              value="https://ai.globedoc.com"
              size={112}
              bgColor="var(--card)"
              fgColor="var(--auth-heading)"
              aria-label="QR code linking to GlobeDoc"
            />
          </a>
        </div>
      )}

      {mode === "device-instructions" && (
        <div className="mt-3 space-y-3 text-sm leading-6 text-muted-foreground">
          {INSTALL_STEPS[device as "ios" | "android"].map((platform) =>
            platform === "ios" ? (
              <div key={platform}>
                <strong className="font-medium text-foreground">iPhone / iPad · Safari</strong>
                <ol className="mt-1.5 space-y-1.5">
                  <li className="flex items-center gap-2.5">
                    <Share aria-hidden="true" className="size-4 shrink-0 text-auth-heading" strokeWidth={1.7} />
                    <span>Tap the Share button</span>
                  </li>
                  <li className="flex items-center gap-2.5">
                    <SquarePlus aria-hidden="true" className="size-4 shrink-0 text-auth-heading" strokeWidth={1.7} />
                    <span>Then “Add to Home Screen”.</span>
                  </li>
                </ol>
              </div>
            ) : (
              <p key={platform}>
                <strong className="font-medium text-foreground">{PLATFORM_LABELS.android.title}</strong>
                <br />
                {PLATFORM_LABELS.android.steps}
              </p>
            ),
          )}
        </div>
      )}
    </section>
  );
}
