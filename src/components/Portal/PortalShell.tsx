"use client";

import React from 'react';
import { PortalCommandProvider } from '@/components/Portal/PortalCommandContext';
import PortalHeader, { type PortalHeaderProps } from '@/components/Portal/PortalHeader';
import PortalFooter from '@/components/Portal/PortalFooter';

export interface PortalShellProps {
  children: React.ReactNode;
  activeNav?: PortalHeaderProps['activeNav'];
  mainClassName?: string;
}

export default function PortalShell({
  children,
  activeNav = 'home',
  mainClassName = 'flex-1 w-full',
}: PortalShellProps) {
  return (
    <PortalCommandProvider>
      <div className="min-h-screen bg-surface-base text-text-primary flex flex-col" dir="rtl">
        <PortalHeader activeNav={activeNav} />
        <main className={mainClassName}>{children}</main>
        <PortalFooter />
      </div>
    </PortalCommandProvider>
  );
}
