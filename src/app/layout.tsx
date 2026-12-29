import type { Metadata, Viewport } from "next";
import "./globals.css";
import { CinematicToaster } from "@/components/ui/CinematicToaster";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f6f6f8" },
    { media: "(prefers-color-scheme: dark)", color: "#0b0c10" },
  ],
};

export const metadata: Metadata = {
  metadataBase: new URL("https://www.ri88.org"),
  title: "Ri88 | بوابة الأدوات العربية المجانية",
  description: "144 أداة عربية مجانية وفورية تعمل محلياً في متصفحك: أدوات سعودية، زاتكا، PDF، صور، نصوص، ومطورين بدون تسجيل.",
  keywords: ["أدوات", "تطوير", "إنتاجية", "أدوات سعودية", "زاتكا", "PDF", "ريان", "Ri88"],
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Ri88",
  },
  icons: {
    icon: [
      { url: "/favicon.ico" },
      { url: "/ri88-app/assets/icon.svg", type: "image/svg+xml" },
      { url: "/ri88-app/assets/icon-192.png", sizes: "192x192", type: "image/png" },
    ],
    apple: [
      { url: "/ri88-app/assets/icon-180.png", sizes: "180x180", type: "image/png" },
    ],
  },
  openGraph: {
    title: "Ri88 | بوابة الأدوات العربية المجانية",
    description: "144 أداة عربية مجانية وفورية تعمل محلياً في متصفحك بدون تسجيل أو رفع ملفات.",
    url: "https://www.ri88.org",
    siteName: "Ri88",
    locale: "ar_SA",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Ri88 | بوابة الأدوات العربية المجانية",
    description: "144 أداة عربية مجانية وفورية تعمل محلياً في متصفحك بدون تسجيل.",
  },
};

import SessionWrapper from "@/components/auth/SessionWrapper";

import { NavigationProvider } from "@/context/NavigationContext";
import { WorkspaceProvider } from "@/context/WorkspaceContext";
import { ThemeProvider } from "@/components/ThemeProvider";
import { FavoritesProvider } from "@/context/FavoritesContext";
import { RecentToolsProvider } from "@/context/RecentToolsContext";
import Ri88ControlBanner from "@/components/Ri88ControlBanner";
import PwaRegister from "@/components/Portal/PwaRegister";

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ar" dir="rtl" suppressHydrationWarning>
      <head>
        <script
          id="ri88-theme-init"
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var d=document,r=d&&d.documentElement;if(!r)return;var p=null;if(typeof d.cookie==='string'&&d.cookie){var c=d.cookie.split(';');for(var i=0;i<c.length;i++){var s=c[i].trim();if(s.indexOf('ri88_theme=')===0){var v='';try{v=decodeURIComponent(s.slice(11)).trim();}catch(e){}if(v==='light'||v==='dark'||v==='system'){p=v;break;}}}}if(!p){try{var ls=window.localStorage.getItem('theme');if(ls==='light'||ls==='dark')p=ls;}catch(e){}}if(!p)p='system';var t=p;if(t==='system'){var dark=typeof window!=='undefined'&&typeof window.matchMedia==='function'&&window.matchMedia('(prefers-color-scheme: dark)').matches;t=dark?'dark':'light';}r.dataset.theme=t;r.dataset.themePreference=p;r.classList.toggle('light',t==='light');r.classList.toggle('dark',t==='dark');r.style.colorScheme=t;try{var a=window.localStorage.getItem('accent');if(a==='teal'||a==='cobalt'||a==='gold'||a==='violet')r.setAttribute('data-accent',a);}catch(e){}}catch(e){}})();`,
          }}
        />
        <meta name="google-adsense-account" content="ca-pub-3947693179011741" />
        <script
          async
          src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-3947693179011741"
          crossOrigin="anonymous"
        />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&family=Geist+Mono:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
        <script
          id="ri88-cache-killer"
          dangerouslySetInnerHTML={{
            __html: `(function(){try{if('serviceWorker' in navigator&&typeof navigator.serviceWorker.getRegistrations==='function'){Promise.resolve(navigator.serviceWorker.getRegistrations()).then(function(regs){if(!regs)return;for(var i=0;i<regs.length;i++){try{var reg=regs[i];if(!reg)continue;var scopePath=new URL(reg.scope).pathname;if(scopePath==='/ri88-app/'||scopePath.indexOf('/ri88-app/')===0)continue;var w=reg.active||reg.waiting||reg.installing;var scriptPath=w&&w.scriptURL?new URL(w.scriptURL).pathname:'';if(scriptPath==='/service-worker.js'){Promise.resolve(reg.unregister()).catch(function(){});}}catch(e){}}}).catch(function(){});}if('caches' in window&&window.caches&&typeof caches.keys==='function'){Promise.resolve(caches.keys()).then(function(names){if(!names)return;for(var i=0;i<names.length;i++){try{if(names[i].indexOf('ri88-public-app-')!==0&&names[i].indexOf('ri88-tools-pwa-')!==0){Promise.resolve(caches.delete(names[i])).catch(function(){});}}catch(e){}}}).catch(function(){});}}catch(e){}})();`,
          }}
        />
      </head>
      <body>
        <SessionWrapper>
          <ThemeProvider>
            <FavoritesProvider>
              <RecentToolsProvider>
                <WorkspaceProvider>
                  <NavigationProvider>
                    <Ri88ControlBanner />
                    {children}
                    <PwaRegister />
                    <CinematicToaster />
                  </NavigationProvider>
                </WorkspaceProvider>
              </RecentToolsProvider>
            </FavoritesProvider>
          </ThemeProvider>
        </SessionWrapper>
      </body>
    </html>
  );
}
