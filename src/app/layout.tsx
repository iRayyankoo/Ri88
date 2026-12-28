import type { Metadata, Viewport } from "next";
import "./globals.css";
import { CinematicToaster } from "@/components/ui/CinematicToaster";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
};

export const metadata: Metadata = {
  title: "Ri88 | بوابة المبدع العربي الرقمية",
  description: "أدوات ذكية، محولات أكواد، ومعالجة ملفات متقدمة - مصممة للمبدع العربي الحديث.",
  keywords: ["أدوات", "تطوير", "إنتاجية", "محول أكواد", "ذكاء اصطناعي", "ريان", "Ri88"],
  icons: {
    icon: "/favicon.ico",
  },
  openGraph: {
    title: "Ri88 | بوابة المبدع العربي الرقمية",
    description: "أدوات ذكية ومعالجة ملفات متقدمة.",
    url: "https://ri88.org",
    siteName: "Ri88",
    locale: "ar_SA",
    type: "website",
  },
};

import SessionWrapper from "@/components/auth/SessionWrapper";

import { NavigationProvider } from "@/context/NavigationContext";
import { WorkspaceProvider } from "@/context/WorkspaceContext";
import { ThemeProvider } from "@/components/ThemeProvider";
import { FavoritesProvider } from "@/context/FavoritesContext";
import Ri88ControlBanner from "@/components/Ri88ControlBanner";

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
        <link href="https://fonts.googleapis.com/css2?family=Geist+Mono:wght@300;400;500;600;700&family=Geist:wght@300;400;500;600;700;800&family=IBM+Plex+Sans+Arabic:wght@300;400;500;600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=Cairo:wght@400;600;700;900&display=swap" rel="stylesheet" />
        <link href="https://fonts.googleapis.com/icon?family=Material+Icons+Round" rel="stylesheet" />
        <link href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:wght@100..700,0..1&display=swap" rel="stylesheet" />
        <script
          id="ri88-cache-killer"
          dangerouslySetInnerHTML={{
            __html: `
              (function() {
                try {
                  if ('serviceWorker' in navigator) {
                    navigator.serviceWorker.getRegistrations().then(function(regs) {
                      for (var i = 0; i < regs.length; i++) {
                        if (new URL(regs[i].scope).pathname !== '/ri88-app/') regs[i].unregister();
                      }
                    });
                  }
                  if ('caches' in window) {
                    caches.keys().then(function(names) {
                      for (var i = 0; i < names.length; i++) {
                        if (!names[i].startsWith('ri88-public-app-')) caches.delete(names[i]);
                      }
                    });
                  }
                } catch(e) {}
              })();
            `,
          }}
        />
      </head>
      <body>
        <SessionWrapper>
          <ThemeProvider>
            <FavoritesProvider>
              <WorkspaceProvider>
                <NavigationProvider>
                  <Ri88ControlBanner />
                  {children}
                  <CinematicToaster />
                </NavigationProvider>
              </WorkspaceProvider>
            </FavoritesProvider>
          </ThemeProvider>
        </SessionWrapper>
      </body>
    </html>
  );
}
