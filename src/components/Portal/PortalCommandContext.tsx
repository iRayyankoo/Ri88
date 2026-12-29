"use client";

import React, { createContext, useContext, useState, useCallback, useMemo } from 'react';
import CommandPalette from '@/components/CommandPalette';

interface PortalCommandContextValue {
  isOpen: boolean;
  openPalette: () => void;
  closePalette: () => void;
  togglePalette: () => void;
}

const PortalCommandContext = createContext<PortalCommandContextValue | null>(null);

export function PortalCommandProvider({ children }: { children: React.ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);

  const openPalette = useCallback(() => setIsOpen(true), []);
  const closePalette = useCallback(() => setIsOpen(false), []);
  const togglePalette = useCallback(() => setIsOpen((prev) => !prev), []);

  const value = useMemo(
    () => ({ isOpen, openPalette, closePalette, togglePalette }),
    [isOpen, openPalette, closePalette, togglePalette]
  );

  return (
    <PortalCommandContext.Provider value={value}>
      {children}
      <CommandPalette open={isOpen} onOpenChange={setIsOpen} />
    </PortalCommandContext.Provider>
  );
}

export function usePortalCommand(): PortalCommandContextValue {
  const ctx = useContext(PortalCommandContext);
  if (ctx) return ctx;

  // Safe fallback if a component is rendered outside PortalShell (e.g. unit tests)
  return {
    isOpen: false,
    openPalette: () => {
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('ri88:open-command-palette'));
      }
    },
    closePalette: () => {},
    togglePalette: () => {
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('ri88:open-command-palette'));
      }
    },
  };
}
