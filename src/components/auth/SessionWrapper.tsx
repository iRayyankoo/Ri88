"use client";

import React from 'react';
import { usePathname } from 'next/navigation';
import { SessionProvider } from 'next-auth/react';

const AUTH_ROUTE_PREFIXES = ['/auth', '/login', '/pro', '/dashboard', '/admin', '/beta'];

export function isAuthSessionRoute(pathname: string | null): boolean {
    if (!pathname) return false;
    return AUTH_ROUTE_PREFIXES.some(
        (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
    );
}

export default function SessionWrapper({ children }: { children: React.ReactNode }) {
    const pathname = usePathname();
    const needsAuthSession = isAuthSessionRoute(pathname);

    return (
        <SessionProvider
            key={needsAuthSession ? 'auth' : 'public'}
            session={needsAuthSession ? undefined : null}
            refetchOnWindowFocus={false}
            refetchWhenOffline={false}
        >
            {children}
        </SessionProvider>
    );
}
