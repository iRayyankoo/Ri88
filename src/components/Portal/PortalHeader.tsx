"use client";

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Search, Sun, Moon, Menu, X, Home, Wrench, Info, ShieldCheck, FileText } from 'lucide-react';
import Logo from '@/components/Brand/Logo';
import { useTheme } from '@/components/ThemeProvider';
import { usePortalCommand } from '@/components/Portal/PortalCommandContext';

export interface PortalHeaderProps {
  activeNav?: 'home' | 'tools' | 'about' | 'legal';
}

const ACTION_BTN_CLASS =
  'w-10 h-10 rounded-xl border border-border-subtle bg-surface-raised text-text-primary hover:border-brand-primary/60 hover:text-brand-primary inline-flex items-center justify-center transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary [&:focus:not(:focus-visible)]:outline-none';

export default function PortalHeader({ activeNav = 'home' }: PortalHeaderProps) {
  const { theme, toggleTheme } = useTheme();
  const { openPalette } = usePortalCommand();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const isDark = theme === 'dark';

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileMenuOpen(false);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [mobileMenuOpen]);

  return (
    <>
      <header className="sticky top-0 z-40 h-16 ri88-header-glass" dir="rtl">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-full flex items-center justify-between gap-4">
          {/* Start (Right in RTL): Brand + Desktop Nav */}
          <div className="flex items-center gap-5 min-w-0">
            <Link
              href="/"
              aria-label="الرئيسية — بوابة أدوات Ri88"
              className="inline-flex items-center gap-2.5 shrink-0 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
            >
              <Logo size="md" showText={false} />
              <span className="hidden sm:inline-block text-xs font-bold font-cairo text-text-muted border-r border-border-subtle pr-2.5">
                بوابة الأدوات
              </span>
            </Link>

            <nav aria-label="التنقل الرئيسي" className="hidden md:flex items-center gap-1.5">
              <Link
                href="/tools"
                className={`px-3.5 py-2 rounded-xl text-sm font-bold font-cairo transition-colors ${
                  activeNav === 'tools'
                    ? 'bg-brand-primary/12 text-brand-primary'
                    : 'text-text-muted hover:text-text-primary hover:bg-surface-raised'
                }`}
              >
                الأدوات
              </Link>
              <Link
                href="/about"
                className={`px-3.5 py-2 rounded-xl text-sm font-bold font-cairo transition-colors ${
                  activeNav === 'about'
                    ? 'bg-brand-primary/12 text-brand-primary'
                    : 'text-text-muted hover:text-text-primary hover:bg-surface-raised'
                }`}
              >
                عن المنصة
              </Link>
            </nav>
          </div>

          {/* End (Left in RTL): Uniform 40x40px Action Buttons with 10px gap */}
          <div
            data-testid="portal-header-actions"
            className="flex items-center gap-2.5 shrink-0"
          >
            <button
              type="button"
              data-header-action="search"
              onClick={openPalette}
              aria-label="البحث السريع (⌘K)"
              aria-keyshortcuts="Control+K Meta+K"
              title="بحث سريع (⌘K)"
              className={ACTION_BTN_CLASS}
            >
              <Search className="w-[18px] h-[18px]" aria-hidden="true" />
            </button>

            <button
              type="button"
              data-header-action="theme"
              onClick={toggleTheme}
              aria-label={
                isDark
                  ? 'تبديل مظهر الموقع — التبديل إلى الوضع النهاري'
                  : 'تبديل مظهر الموقع — التبديل إلى الوضع الليلي'
              }
              title={isDark ? 'الوضع النهاري' : 'الوضع الليلي'}
              className={ACTION_BTN_CLASS}
            >
              {isDark ? (
                <Sun className="w-[18px] h-[18px]" aria-hidden="true" />
              ) : (
                <Moon className="w-[18px] h-[18px]" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              data-header-action="menu"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-expanded={mobileMenuOpen}
              aria-controls="portal-mobile-drawer"
              aria-label={mobileMenuOpen ? 'إغلاق القائمة' : 'فتح القائمة'}
              className={`${ACTION_BTN_CLASS} md:hidden`}
            >
              {mobileMenuOpen ? (
                <X className="w-[18px] h-[18px]" aria-hidden="true" />
              ) : (
                <Menu className="w-[18px] h-[18px]" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div
          id="portal-mobile-drawer"
          className="fixed inset-0 z-[80] md:hidden"
          dir="rtl"
        >
          <div
            className="absolute inset-0 bg-black/50 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative mr-auto h-full w-72 max-w-[85vw] bg-surface-raised border-r border-border-subtle shadow-2xl p-5 flex flex-col gap-5">
            <div className="flex items-center justify-between border-b border-border-subtle pb-4">
              <Link
                href="/"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="الرئيسية — بوابة أدوات Ri88"
                className="inline-flex items-center gap-2"
              >
                <Logo size="sm" showText={false} />
                <span className="text-xs font-bold font-cairo text-text-muted">بوابة الأدوات</span>
              </Link>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="إغلاق القائمة"
                className={ACTION_BTN_CLASS}
              >
                <X className="w-[18px] h-[18px]" aria-hidden="true" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                openPalette();
              }}
              className="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-surface-base border border-border-subtle text-sm font-bold font-cairo text-text-primary hover:border-brand-primary/50 transition-colors"
            >
              <span className="inline-flex items-center gap-2">
                <Search className="w-4 h-4 text-brand-primary" aria-hidden="true" />
                <span>بحث سريع في الأدوات</span>
              </span>
              <span className="text-[11px] font-mono text-text-muted" dir="ltr">
                ⌘K
              </span>
            </button>

            <nav aria-label="قائمة الجوال" className="flex flex-col gap-1.5">
              <Link
                href="/"
                onClick={() => setMobileMenuOpen(false)}
                className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-bold font-cairo transition-colors ${
                  activeNav === 'home'
                    ? 'bg-brand-primary/12 text-brand-primary'
                    : 'text-text-primary hover:bg-surface-base'
                }`}
              >
                <Home className="w-4 h-4" aria-hidden="true" />
                <span>الرئيسية</span>
              </Link>
              <Link
                href="/tools"
                onClick={() => setMobileMenuOpen(false)}
                className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-bold font-cairo transition-colors ${
                  activeNav === 'tools'
                    ? 'bg-brand-primary/12 text-brand-primary'
                    : 'text-text-primary hover:bg-surface-base'
                }`}
              >
                <Wrench className="w-4 h-4" aria-hidden="true" />
                <span>دليل الأدوات</span>
              </Link>
              <Link
                href="/about"
                onClick={() => setMobileMenuOpen(false)}
                className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-bold font-cairo transition-colors ${
                  activeNav === 'about'
                    ? 'bg-brand-primary/12 text-brand-primary'
                    : 'text-text-primary hover:bg-surface-base'
                }`}
              >
                <Info className="w-4 h-4" aria-hidden="true" />
                <span>عن المنصة</span>
              </Link>
              <Link
                href="/privacy"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-bold font-cairo text-text-muted hover:text-text-primary hover:bg-surface-base transition-colors"
              >
                <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                <span>سياسة الخصوصية</span>
              </Link>
              <Link
                href="/terms"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-bold font-cairo text-text-muted hover:text-text-primary hover:bg-surface-base transition-colors"
              >
                <FileText className="w-4 h-4" aria-hidden="true" />
                <span>الشروط والأحكام</span>
              </Link>
            </nav>
          </div>
        </div>
      )}
    </>
  );
}
