import { useCallback, useEffect, useState } from "react";

import { trackEvent } from "@/lib/analytics";
import { getCurrentTheme, transitionToTheme, type AppTheme } from "@/lib/theme";

export function useTheme() {
  const [theme, setThemeState] = useState<AppTheme>(() => getCurrentTheme());

  useEffect(() => {
    const root = document.documentElement;
    const observer = new MutationObserver(() => {
      setThemeState(getCurrentTheme());
    });
    observer.observe(root, { attributes: true, attributeFilter: ["class", "data-color-theme"] });
    return () => observer.disconnect();
  }, []);

  const setTheme = useCallback((nextTheme: AppTheme) => {
    const previous = getCurrentTheme();
    setThemeState(nextTheme);
    transitionToTheme(nextTheme);
    if (previous !== nextTheme) {
      trackEvent("theme_change", { theme: nextTheme });
    }
  }, []);

  return { theme, setTheme };
}
