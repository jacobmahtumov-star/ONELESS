import React, { createContext, useContext, useEffect, useMemo } from "react";
import { getLanguageMeta, getMessages, type OnelessMessages } from "../lib/i18n";
import type { AppLanguage } from "../types";

interface I18nContextValue {
  language: AppLanguage;
  locale: string;
  shortCode: string;
  t: OnelessMessages;
  setLanguage: (lang: AppLanguage) => void;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export function I18nProvider({
  language,
  onChangeLanguage,
  children,
}: {
  language: AppLanguage;
  onChangeLanguage: (lang: AppLanguage) => void;
  children: React.ReactNode;
}) {
  const meta = getLanguageMeta(language);

  useEffect(() => {
    document.documentElement.lang = meta.code;
  }, [meta.code]);

  const value = useMemo<I18nContextValue>(
    () => ({
      language: meta.code,
      locale: meta.locale,
      shortCode: meta.shortCode,
      t: getMessages(meta.code),
      setLanguage: onChangeLanguage,
    }),
    [meta.code, meta.locale, meta.shortCode, onChangeLanguage]
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error("useI18n must be used inside I18nProvider");
  }
  return ctx;
}
