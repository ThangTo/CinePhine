import React, { createContext, useContext, useState, useEffect, useLayoutEffect, useCallback, useRef } from "react";
import apiRequest from "services/utils/apiRequest";
import { hexToRgbChannels } from "utils/colorUtils";

/**
 * ThemeContext - Provides theme state and methods throughout the app
 */
const ThemeContext = createContext(null);
const SAVED_THEME_KEY = "siteTheme";

/**
 * Theme definitions
 */
export const themes = {
  default: {
    name: "default",
    displayName: "Mặc định",
    colors: {
      primary: "#f97316", // Orange
      primaryHover: "#ea580c",
      background: "#000000",
      surface: "#111827",
      text: "#ffffff",
      textSecondary: "#9ca3af",
      border: "#374151",
      accent: "#6366f1",
    },
    decorations: {
      enabled: false,
      particles: false,
      animations: false,
    },
  },
  tet: {
    name: "tet",
    displayName: "Tết Nguyên Đán",
    loader: "envelope",
    colors: {
      primary: "#c81e2c", // Lucky red, kept for main buttons
      primaryHover: "#e0303c",
      primaryText: "#f5c861", // Gold for text accents
      onPrimary: "#ffffff",
      background: "#190b0e", // Lacquer red, almost black
      surface: "#241013",
      text: "#fff6ec",
      textSecondary: "#dcc0ae",
      border: "#55242a",
      accent: "#f5c24b",
    },
    decorations: {
      enabled: true,
      particles: true,
      animations: true,
      // CSS classes cho decorations
      cursorTrail: true, // Has its own mouse trail; the user's equipped effect rests meanwhile
      backgroundPattern: "tet-background",
      particleEffect: "tet-particles",
      glowEffect: "tet-glow",
    },
    // Assets cho Tết
    assets: {
      flowers: true, // Hoa đào
      firecrackers: true, // Pháo
      lanterns: true, // Lồng đèn
      goldCoins: true, // Tiền vàng
    },
  },
  christmas: {
    name: "christmas",
    displayName: "Giáng Sinh",
    loader: "snowman",
    colors: {
      primary: "#d92d3a", // Cranberry velvet buttons
      primaryHover: "#ef4452",
      primaryText: "#f6c86a", // Fairy-light gold for text accents
      onPrimary: "#ffffff",
      background: "#0a1224", // Midnight snow
      surface: "#121c33",
      text: "#f3f6fc",
      textSecondary: "#aab6cc",
      border: "#24304d",
      accent: "#f2c464",
    },
    decorations: {
      enabled: true,
      particles: true,
      animations: true,
      backgroundPattern: "christmas-background",
      particleEffect: "christmas-particles",
      glowEffect: "christmas-glow",
    },
    assets: {
      snowflakes: true,
      stars: true,
      bells: true,
    },
  },
  halloween: {
    name: "halloween",
    displayName: "Halloween",
    loader: "ghost",
    colors: {
      primary: "#ff7a1a", // Pumpkin orange
      primaryHover: "#ff8f3d",
      primaryText: "#ffa65c",
      onPrimary: "#1f0e04",
      background: "#0e0a12",
      surface: "#1a1320",
      text: "#f5ede6",
      textSecondary: "#c9b8a8",
      border: "#3a2a3f",
      accent: "#8f6bd6", // Witchy violet
    },
    decorations: {
      enabled: true,
      particles: true,
      animations: true,
      backgroundPattern: "halloween-background",
    },
  },
  newyear: {
    name: "newyear",
    displayName: "Năm Mới",
    colors: {
      primary: "#fbbf24", // Gold
      primaryHover: "#f59e0b",
      background: "#000000",
      surface: "#1a1a1a",
      text: "#ffffff",
      textSecondary: "#fbbf24",
      border: "#374151",
      accent: "#ec4899", // Pink
    },
    decorations: {
      enabled: true,
      particles: true,
      animations: true,
      backgroundPattern: "newyear-background",
      particleEffect: "newyear-particles",
      glowEffect: "newyear-glow",
    },
    assets: {
      confetti: true,
      sparkles: true,
      fireworks: true,
    },
  },
};

/**
 * Auto-detect theme based on current date
 */
export const detectThemeByDate = () => {
  const now = new Date();
  const month = now.getMonth() + 1; // 1-12
  const day = now.getDate();

  // Tết Nguyên Đán (thường vào tháng 1-2, nhưng ngày chính xác thay đổi theo lịch âm)
  // Ước tính: khoảng 20/1 - 20/2 (có thể điều chỉnh)
  if ((month === 1 && day >= 20) || (month === 2 && day <= 20)) {
    return "tet";
  }

  // Giáng Sinh: 1-31/12
  if (month === 12) {
    return "christmas";
  }

  // Năm Mới: 1-7/1
  if (month === 1 && day <= 7) {
    return "newyear";
  }

  return "default";
};

/**
 * ThemeProvider - Wraps the app and provides theme context
 */
export const ThemeProvider = ({ children }) => {
  const previewTheme = process.env.NODE_ENV === "development"
    ? new URLSearchParams(window.location.search).get("themePreview")
    : null;
  // Theme từ server (không thay đổi khi toggle). Start from the last known theme so the
  // first paint (route loader, colors) is already themed before /meta/theme answers.
  const [serverTheme, setServerTheme] = useState(() => {
    const saved = previewTheme || localStorage.getItem(SAVED_THEME_KEY);
    return Object.prototype.hasOwnProperty.call(themes, saved) ? saved : "default";
  });
  const [isThemeEnabled, setIsThemeEnabled] = useState(() => {
    // Load from localStorage, default to true
    const saved = localStorage.getItem("themeEnabled");
    return saved === null ? true : saved === "true";
  });
  const [loading, setLoading] = useState(true);
  const themeRevision = useRef(0);

  const applySavedTheme = useCallback((themeName) => {
    if (!Object.prototype.hasOwnProperty.call(themes, themeName)) return;
    themeRevision.current += 1;
    setServerTheme(themeName);
  }, []);

  // Load theme from server on mount
  useEffect(() => {
    if (previewTheme && Object.prototype.hasOwnProperty.call(themes, previewTheme)) {
      setServerTheme(previewTheme);
      setLoading(false);
      return undefined;
    }
    const loadTheme = async () => {
      const revision = themeRevision.current;
      try {
        // Try to load theme from server (public endpoint)
        const response = await apiRequest("/movies/meta/theme", {
          requiresAuth: false, // Public endpoint
        });
        const theme = response.theme || response.data?.theme;
        if (revision === themeRevision.current && theme && themes[theme]) {
          setServerTheme(theme);
        }
      } catch (error) {
        console.warn("Failed to load theme from server, using default:", error);
        // Fallback to default if server fails
        if (revision === themeRevision.current) setServerTheme("default");
      } finally {
        setLoading(false);
      }
    };

    loadTheme();

    // Poll for theme changes every 5 minutes
    const interval = setInterval(loadTheme, 5 * 60 * 1000);
    return () => clearInterval(interval);
  }, [previewTheme]);

  useEffect(() => {
    if (!previewTheme) localStorage.setItem(SAVED_THEME_KEY, serverTheme);
  }, [previewTheme, serverTheme]);

  // Toggle theme on/off
  const toggleTheme = useCallback(() => {
    const newState = !isThemeEnabled;
    setIsThemeEnabled(newState);
    localStorage.setItem("themeEnabled", newState.toString());
  }, [isThemeEnabled]);

  // Theme được áp dụng (có thể là default nếu isThemeEnabled = false)
  const currentTheme = isThemeEnabled ? serverTheme : "default";
  const theme = themes[currentTheme] || themes.default;
  const allThemes = themes;

  // Root variables also reach route fallbacks and portals outside MainLayout.
  // Layout effect: set before the first paint so the loader never shows default colors.
  useLayoutEffect(() => {
    const colors = theme.colors;
    const isDefault = currentTheme === "default";
    const tokens = {
      "--ui-primary": isDefault ? "#ffd875" : colors.primary,
      "--ui-primary-hover": isDefault ? "#fde68a" : colors.primaryHover,
      "--ui-primary-text": isDefault ? "#ffd875" : (colors.primaryText || colors.primary),
      "--ui-surface": isDefault ? "#1b1d27" : colors.surface,
      "--ui-on-primary": colors.onPrimary || "#191b24",
      "--ui-loading": isDefault ? "#f3bf1a" : (colors.primaryText || colors.primary),
    };
    const root = document.documentElement;
    const previous = Object.fromEntries(Object.keys(tokens).map((key) => [key, root.style.getPropertyValue(key)]));
    const previousTheme = root.getAttribute("data-site-theme");
    Object.entries(tokens).forEach(([key, value]) => {
      root.style.setProperty(key, hexToRgbChannels(value).replace(/,/g, ""));
    });
    root.setAttribute("data-site-theme", currentTheme);
    return () => {
      Object.entries(previous).forEach(([key, value]) => value ? root.style.setProperty(key, value) : root.style.removeProperty(key));
      if (previousTheme === null) root.removeAttribute("data-site-theme");
      else root.setAttribute("data-site-theme", previousTheme);
    };
  }, [theme, currentTheme]);

  const value = {
    theme,
    currentTheme,
    serverTheme, // Theme từ server (để kiểm tra có hiển thị nút hay không)
    isThemeEnabled,
    toggleTheme,
    applySavedTheme,
    allThemes,
    loading,
  };

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
};

/**
 * useTheme hook - Access theme context
 */
export const useTheme = () => {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error("useTheme must be used within ThemeProvider");
  }
  return context;
};

export default ThemeContext;
