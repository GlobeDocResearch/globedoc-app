import type { ReactNode } from "react";
import { LanguageGlobeButton } from "@/components/LanguagePicker";
import headerLogo from "@/assets/globedoc-globe.svg";

export function ClinicEntryFrame({ children }: { children: ReactNode }) {
  return (
    <div className="entry-page flex min-h-screen flex-col bg-hub-bg font-sans text-hub-body">
      <header className="w-full bg-hub-navy">
        <div className="entry-header-inner flex flex-wrap items-center justify-between gap-4 px-5 py-3 sm:px-8">
          <a href="https://globedoc.com" className="flex items-center gap-3">
            <div className="hub-hexagon flex h-[50px] w-[50px] items-center justify-center bg-white">
              <img src={headerLogo} alt="GlobeDoc" className="h-9 w-9" />
            </div>
            <span className="entry-header-brand font-serif text-2xl leading-none">
              <span className="font-semibold text-hub-on-navy">GlobeDoc</span>{" "}
              <span className="entry-wordmark-sub font-normal text-hub-sky">Research Hub</span>
            </span>
          </a>
          <LanguageGlobeButton appearance="header" />
        </div>
      </header>

      <main className="relative flex w-full flex-1 flex-col items-center px-5 pb-12 pt-10 sm:pt-12">
        {children}
      </main>

      <footer className="w-full bg-hub-navy px-5 py-8">
        <p className="text-center text-[15px] text-hub-footer">
          © 2026 GlobeDoc Research Hub · Non-profit association · Org. no. 802558-6366 ·{" "}
          <a href="https://globedoc.com/privacy" className="text-hub-footer transition-colors hover:text-hub-on-navy">Privacy Policy</a> ·{" "}
          <a href="https://globedoc.com/terms" className="text-hub-footer transition-colors hover:text-hub-on-navy">Terms of Service</a> ·{" "}
          <a href="https://globedoc.com/about" className="text-hub-footer transition-colors hover:text-hub-on-navy">About</a> ·{" "}
          <a href="https://globedoc.com/contact" className="text-hub-footer transition-colors hover:text-hub-on-navy">Contact</a>
        </p>
        <p className="mx-auto mt-3 max-w-2xl text-center text-xs leading-relaxed text-hub-footer/70">
          GlobeDoc is open-source software – source code licensed under{" "}
          <a href="https://github.com/GlobeDocResearch/globedoc-app" className="underline decoration-hub-footer/40 underline-offset-2 transition-colors hover:text-hub-on-navy">AGPL-3.0</a>
          {" "}· Documentation{" "}
          <a href="https://creativecommons.org/licenses/by/4.0/" className="underline decoration-hub-footer/40 underline-offset-2 transition-colors hover:text-hub-on-navy">CC BY 4.0</a>
          {" "} (except photographs and the GlobeDoc name and logo) · Research prototype, not for clinical use or real patient data.
        </p>
      </footer>
    </div>
  );
}