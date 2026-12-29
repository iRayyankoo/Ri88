"use client";

import { useEffect } from "react";

export default function PwaRegister() {
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!("serviceWorker" in navigator)) return;

    const registerSw = () => {
      try {
        navigator.serviceWorker
          .register("/sw.js", { scope: "/", updateViaCache: "none" })
          .catch(() => {
            // Silently ignore in restricted/headless contexts
          });
      } catch {
        // Ignore registration errors
      }
    };

    if (document.readyState === "complete") {
      registerSw();
      return;
    }

    window.addEventListener("load", registerSw, { once: true });
    return () => {
      window.removeEventListener("load", registerSw);
    };
  }, []);

  return null;
}
