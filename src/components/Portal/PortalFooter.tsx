"use client";

import React from 'react';
import Link from 'next/link';
import Logo from '@/components/Brand/Logo';

export default function PortalFooter() {
  return (
    <footer className="border-t border-border-subtle bg-surface-raised/70 mt-14" dir="rtl">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-md">
            <Link
              href="/"
              aria-label="الرئيسية — بوابة أدوات Ri88"
              className="inline-flex items-center gap-2.5 rounded-lg"
            >
              <Logo size="sm" showText={false} />
              <span className="text-xs font-bold font-cairo text-text-primary">
                بوابة الأدوات العربية المجانية
              </span>
            </Link>
            <p className="text-xs text-text-muted font-cairo leading-relaxed">
              جميع الأدوات مجانية 100% وتعمل محلياً داخل متصفحك — ملفاتك وبياناتك لا تغادر جهازك أبداً.
            </p>
          </div>

          <nav
            aria-label="روابط التذييل"
            className="flex flex-wrap items-center gap-x-5 gap-y-2.5 text-xs font-bold font-cairo text-text-muted"
          >
            <Link href="/" className="hover:text-brand-primary transition-colors">
              الرئيسية
            </Link>
            <Link href="/tools" className="hover:text-brand-primary transition-colors">
              الأدوات
            </Link>
            <Link href="/about" className="hover:text-brand-primary transition-colors">
              عن المنصة
            </Link>
            <Link href="/privacy" className="hover:text-brand-primary transition-colors">
              الخصوصية
            </Link>
            <a href="/privacy.html" className="hover:text-brand-primary transition-colors">
              سياسة الخصوصية (HTML)
            </a>
            <Link href="/terms" className="hover:text-brand-primary transition-colors">
              الشروط والأحكام
            </Link>
            <a
              href="https://me.ri88.org/#contact"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-brand-primary transition-colors"
            >
              تواصل معنا
            </a>
          </nav>
        </div>

        <div className="pt-5 border-t border-border-subtle/70 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-text-muted font-cairo">
          <span dir="ltr" className="font-mono">
            © 2026 Ri88 · www.ri88.org
          </span>
          <span>تطوير وتشغيل ريان الضحيان — منظومة Ri88 الرقمية</span>
        </div>
      </div>
    </footer>
  );
}
