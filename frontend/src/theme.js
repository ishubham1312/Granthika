import { createTheme } from "@mui/material/styles"; // -----------------------------------------------------------------------------// Granthika design tokens//// One source of truth for both the MUI theme and the CSS custom properties used// by styles.css. Keeping them together means light/dark mode never drifts// between component styles and plain CSS classes.// -----------------------------------------------------------------------------

export const FONT_STACK =
  '"Plus Jakarta Sans", "Segoe UI Variable Display", "Segoe UI Variable", "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
const shared = {
  radiusSm: 8,
  radiusMd: 12,
  radiusLg: 18,
  radiusXl: 22,
  sidebarWidth: 260,
  sidebarCollapsedWidth: 80,
  statusbarHeight: 28,
  fontStack: FONT_STACK,
};

export const TOKENS = {
  light: {
    ...shared,
    bg: "#F4F6FA",
    bgAccent: "#EEF2F6",
    surface: "#FFFFFF",
    surface2: "#F8FAFC",
    surface3: "#F1F5F9",
    sidebar: "#FFFFFF",
    text: "#0F172A",
    text2: "#64748B",
    text3: "#94A3B8",
    border: "#EAECF0",
    borderStrong: "#D0D5DD",
    primary: "#2563EB",
    primaryStrong: "#1D4ED8",
    primaryHover: "#3B82F6",
    primarySoft: "#EFF6FF",
    primaryContrast: "#FFFFFF",
    accent: "#F59E0B",
    accentSoft: "#FEF3C7",
    success: "#10B981",
    successSoft: "#D1FAE5",
    warning: "#F59E0B",
    warningSoft: "#FEF3C7",
    error: "#EF4444",
    errorSoft: "#FEE2E2",
    info: "#0EA5E9",
    infoSoft: "#E0F2FE",
    inputBg: "#FFFFFF",
    menuBg: "#FFFFFF",
    navHover: "#F8FAFC",
    navActive: "#EFF6FF",
    track: "#E2E8F0",
    scrim: "rgba(15, 23, 42, 0.45)",
    tooltipBg: "#0F172A",
    tooltipText: "#F8FAFC",
    shadowSm: "0 1px 3px rgba(15, 23, 42, 0.05)",
    shadowMd: "0 4px 20px -2px rgba(15, 23, 42, 0.06)",
    shadowLg: "0 12px 32px -4px rgba(15, 23, 42, 0.08)",
    ring: "rgba(37, 99, 235, 0.2)",
    heroFrom: "#1D4ED8",
    heroTo: "#3B82F6",
    heroText: "#FFFFFF",
    heroMuted: "rgba(255, 255, 255, 0.8)",
    heroGlass: "rgba(255, 255, 255, 0.16)",
    heroGlassHover: "rgba(255, 255, 255, 0.24)",
  },
  dark: {
    ...shared,
    bg: "#0B0F19",
    bgAccent: "#0F172A",
    surface: "#111827",
    surface2: "#182234",
    surface3: "#1F293D",
    sidebar: "#0D1424",
    text: "#F8FAFC",
    text2: "#94A3B8",
    text3: "#64748B",
    border: "#1E293B",
    borderStrong: "#334155",
    primary: "#3B82F6",
    primaryStrong: "#2563EB",
    primaryHover: "#60A5FA",
    primarySoft: "rgba(59, 130, 246, 0.15)",
    primaryContrast: "#0B0F19",
    accent: "#F59E0B",
    accentSoft: "rgba(245, 158, 11, 0.14)",
    success: "#10B981",
    successSoft: "rgba(16, 185, 129, 0.14)",
    warning: "#F59E0B",
    warningSoft: "rgba(245, 158, 11, 0.14)",
    error: "#EF4444",
    errorSoft: "rgba(239, 68, 68, 0.14)",
    info: "#38BDF8",
    infoSoft: "rgba(56, 189, 248, 0.14)",
    inputBg: "#0D1424",
    menuBg: "#111827",
    navHover: "#182234",
    navActive: "rgba(59, 130, 246, 0.15)",
    track: "#1E293B",
    scrim: "rgba(0, 0, 0, 0.65)",
    tooltipBg: "#F8FAFC",
    tooltipText: "#0B0F19",
    shadowSm: "0 1px 3px rgba(0, 0, 0, 0.3)",
    shadowMd: "0 6px 24px -4px rgba(0, 0, 0, 0.5)",
    shadowLg: "0 16px 40px -6px rgba(0, 0, 0, 0.7)",
    ring: "rgba(59, 130, 246, 0.28)",
    heroFrom: "#1E3A8A",
    heroTo: "#2563EB",
    heroText: "#FFFFFF",
    heroMuted: "rgba(236, 238, 255, 0.72)",
    heroGlass: "rgba(255, 255, 255, 0.10)",
    heroGlassHover: "rgba(255, 255, 255, 0.18)",
  },
};

const CSS_VAR_NAMES = {
  bg: "--bg",
  bgAccent: "--bg-accent",
  surface: "--surface",
  surface2: "--surface-2",
  surface3: "--surface-3",
  sidebar: "--sidebar-bg",
  text: "--text",
  text2: "--text-2",
  text3: "--text-3",
  border: "--border",
  borderStrong: "--border-strong",
  primary: "--primary",
  primaryStrong: "--primary-strong",
  primaryHover: "--primary-hover",
  primarySoft: "--primary-soft",
  primaryContrast: "--primary-contrast",
  accent: "--accent",
  accentSoft: "--accent-soft",
  success: "--success",
  successSoft: "--success-soft",
  warning: "--warning",
  warningSoft: "--warning-soft",
  error: "--error",
  errorSoft: "--error-soft",
  info: "--info",
  infoSoft: "--info-soft",
  inputBg: "--input-bg",
  menuBg: "--menu-bg",
  navHover: "--nav-hover",
  navActive: "--nav-active",
  track: "--track",
  scrim: "--scrim",
  tooltipBg: "--tooltip-bg",
  tooltipText: "--tooltip-text",
  shadowSm: "--shadow-sm",
  shadowMd: "--shadow-md",
  shadowLg: "--shadow-lg",
  ring: "--ring",
  heroFrom: "--hero-from",
  heroTo: "--hero-to",
  heroText: "--hero-text",
  heroMuted: "--hero-muted",
  heroGlass: "--hero-glass",
  heroGlassHover: "--hero-glass-hover",
  radiusSm: "--radius-sm",
  radiusMd: "--radius-md",
  radiusLg: "--radius-lg",
  radiusXl: "--radius-xl",
  fontStack: "--font-stack",
  sidebarWidth: "--sidebar-width",
  sidebarCollapsedWidth: "--sidebar-collapsed-width",
  statusbarHeight: "--statusbar-height",
};

// Numeric layout tokens must carry a CSS unit once they leave the MUI theme.
const PX_TOKENS = new Set([
  'radiusSm',
  'radiusMd',
  'radiusLg',
  'radiusXl',
  'sidebarWidth',
  'sidebarCollapsedWidth',
  'statusbarHeight',
]);

/** Apply the design tokens to the document as CSS custom properties. */

export function applyCssTokens(mode) {
  if (typeof document === "undefined") return;
  const tokens = TOKENS[mode] || TOKENS.light;
  const root = document.documentElement;
  Object.entries(CSS_VAR_NAMES).forEach(([key, cssName]) => {
    const value = tokens[key];

    if (value !== undefined) {
      root.style.setProperty(
        cssName,
        PX_TOKENS.has(key) ? `${value}px` : String(value),
      );
    }
  });
  root.dataset.theme = mode;
  root.style.colorScheme = mode;
}

export function createAppTheme(mode = "light") {
  const p = TOKENS[mode] || TOKENS.light;
  const dark = mode === "dark";

  return createTheme({
    palette: {
      mode,
      primary: {
        main: p.primary,
        dark: p.primaryStrong,
        light: dark ? "#C4BAFF" : "#7C6BFF",
        contrastText: p.primaryContrast,
      },
      secondary: { main: p.accent, contrastText: dark ? "#0B0F1A" : "#FFFFFF" },
      background: {
        default: p.bg,
        paper: p.surface,
      },
      text: { primary: p.text, secondary: p.text2, disabled: p.text3 },
      divider: p.border,
      error: {
        main: p.error,
        light: p.errorSoft,
        contrastText: dark ? "#0B0F1A" : "#FFFFFF",
      },
      success: {
        main: p.success,
        light: p.successSoft,
        contrastText: dark ? "#0B0F1A" : "#FFFFFF",
      },
      warning: {
        main: p.warning,
        light: p.warningSoft,
        contrastText: dark ? "#0B0F1A" : "#FFFFFF",
      },
      info: {
        main: p.info,
        light: p.infoSoft,
        contrastText: dark ? "#0B0F1A" : "#FFFFFF",
      },
      action: {
        hover: p.navHover,
        selected: p.primarySoft,
        disabledBackground: p.surface2,
        focus: p.ring,
      },
    },
    shape: { borderRadius: p.radiusMd },
    spacing: 8,
    typography: {
      fontFamily: FONT_STACK,
      fontSize: 13.5,
      fontWeightLight: 300,
      fontWeightRegular: 400,
      fontWeightMedium: 600,
      fontWeightBold: 700,
      h1: {
        fontSize: 32,
        fontWeight: 800,
        letterSpacing: "-0.03em",
        lineHeight: 1.15,
      },
      h2: {
        fontSize: 26,
        fontWeight: 800,
        letterSpacing: "-0.025em",
        lineHeight: 1.2,
      },
      h3: {
        fontSize: 22,
        fontWeight: 700,
        letterSpacing: "-0.02em",
        lineHeight: 1.25,
      },
      h4: {
        fontSize: 19,
        fontWeight: 700,
        letterSpacing: "-0.015em",
        lineHeight: 1.3,
      },
      h5: {
        fontSize: 17,
        fontWeight: 700,
        letterSpacing: "-0.01em",
        lineHeight: 1.35,
      },
      h6: {
        fontSize: 15.5,
        fontWeight: 700,
        letterSpacing: "-0.01em",
        lineHeight: 1.4,
      },
      subtitle1: { fontSize: 14.5, fontWeight: 600 },
      subtitle2: { fontSize: 12.5, fontWeight: 700, letterSpacing: "0.02em" },
      body1: { fontSize: 14, lineHeight: 1.55 },
      body2: { fontSize: 13, lineHeight: 1.55 },
      caption: { fontSize: 11.5, lineHeight: 1.45 },
      overline: { fontSize: 10.5, fontWeight: 700, letterSpacing: "0.09em" },
      button: {
        textTransform: "none",
        fontSize: 13.5,
        fontWeight: 600,
        letterSpacing: 0,
      },
    },
    components: {
      MuiCssBaseline: {
        styleOverrides: {
          body: {
            backgroundColor: p.bg,
            color: p.text,
            fontFamily: FONT_STACK,
            WebkitFontSmoothing: "antialiased",
            MozOsxFontSmoothing: "grayscale",
          },
          "::selection": {
            backgroundColor: p.primary,
            color: p.primaryContrast,
          },
        },
      },
      MuiButton: {
        defaultProps: { disableElevation: true },
        styleOverrides: {
          root: {
            borderRadius: p.radiusMd,
            textTransform: "none",
            fontWeight: 600,
            fontSize: 13.5,
            letterSpacing: 0,
            minHeight: 36,
            padding: "7px 16px",
            transition:
              "background-color 160ms ease, border-color 160ms ease, color 160ms ease, box-shadow 200ms ease, transform 140ms ease",
            "&:active": { transform: "translateY(1px)" },
          },
          contained: {
            boxShadow: "none",
            "&:hover": { boxShadow: p.shadowMd },
            "&.Mui-disabled": {
              backgroundColor: p.surface3,
              backgroundImage: "none",
              color: p.text3,
              boxShadow: "none",
            },
          },
          containedPrimary: {
            backgroundColor: p.primary,
            color: p.primaryContrast,
            backgroundImage: `linear-gradient(180deg, ${p.primary} 0%, ${p.primaryStrong} 100%)`,
            "&:hover": {
              backgroundColor: p.primaryHover,
              backgroundImage: `linear-gradient(180deg, ${p.primaryHover} 0%, ${p.primary} 100%)`,
            },
          },
          outlined: {
            borderColor: p.borderStrong,
            color: p.text,
            backgroundColor: "transparent",
            "&:hover": {
              borderColor: p.primary,
              backgroundColor: p.primarySoft,
              color: dark ? p.primary : p.primaryStrong,
            },
          },
          text: {
            color: p.text2,
            "&:hover": { backgroundColor: p.navHover, color: p.text },
          },
          sizeSmall: {
            minHeight: 32,
            padding: "5px 12px",
            fontSize: 12.5,
            borderRadius: p.radiusSm,
          },
          sizeLarge: {
            minHeight: 44,
            padding: "10px 22px",
            fontSize: 14.5,
            borderRadius: 12,
          },
          startIcon: {
            marginRight: 6,
            marginLeft: 0,
            "& > *:nth-of-type(1)": { fontSize: 18 },
          },
          endIcon: {
            marginLeft: 6,
            marginRight: 0,
            "& > *:nth-of-type(1)": { fontSize: 18 },
          },
        },
      },
      MuiIconButton: {
        styleOverrides: {
          root: {
            borderRadius: p.radiusSm,
            color: p.text2,
            transition:
              "background-color 150ms ease, color 150ms ease, transform 150ms ease",
            "&:hover": { backgroundColor: p.navHover, color: p.text },
            "&.Mui-disabled": { color: p.text3 },
          },
          sizeSmall: { padding: 6 },
        },
      },
      MuiOutlinedInput: {
        styleOverrides: {
          root: {
            borderRadius: p.radiusMd,
            backgroundColor: p.inputBg,
            transition:
              "border-color 160ms ease, box-shadow 180ms ease, background-color 160ms ease",
            "& .MuiOutlinedInput-notchedOutline": {
              borderColor: p.borderStrong,
            },
            "&:hover .MuiOutlinedInput-notchedOutline": {
              borderColor: p.text3,
            },
            "&.Mui-focused": { boxShadow: `0 0 0 3px ${p.ring}` },
            "&.Mui-focused .MuiOutlinedInput-notchedOutline": {
              borderColor: p.primary,
              borderWidth: 1.5,
            },
            "&.Mui-disabled": {
              backgroundColor: p.surface2,
              "& .MuiOutlinedInput-notchedOutline": { borderColor: p.border },
            },
          },
          input: {
            padding: "10px 12px",
            fontSize: 13.5,
            "&::placeholder": { color: p.text3, opacity: 1 },
          },
          inputSizeSmall: { padding: "8px 11px", fontSize: 13 },
          notchedOutline: { borderColor: p.borderStrong },
          multiline: { padding: 0 },
        },
      },
      MuiInputLabel: {
        styleOverrides: {
          root: {
            color: p.text2,
            fontSize: 13.5,
            "&.MuiInputLabel-shrink": {
              backgroundColor: p.surface,
              padding: "0 6px",
              marginLeft: -3,
              borderRadius: 3,
              zIndex: 2,
            },
          },
          shrink: {
            fontSize: 12.5,
            backgroundColor: p.surface,
            padding: "0 6px",
            marginLeft: -3,
            borderRadius: 3,
            zIndex: 2,
          },
        },
      },
      MuiInputBase: {
        styleOverrides: {
          root: { fontSize: 13.5 },
          input: { "&::placeholder": { color: p.text3, opacity: 1 } },
        },
      },
      MuiFormControl: { styleOverrides: { root: {} } },
      MuiFormHelperText: {
        styleOverrides: {
          root: { fontSize: 11.5, marginLeft: 2, marginTop: 4 },
        },
      },
      MuiSelect: {
        styleOverrides: {
          select: { minHeight: "auto" },
          icon: { color: p.text3, transition: "transform 160ms ease" },
        },
      },
      MuiMenu: {
        styleOverrides: {
          paper: {
            backgroundColor: p.menuBg,
            borderRadius: 12,
            border: `1px solid ${p.border}`,
            boxShadow: p.shadowLg,
            padding: 6,
            marginTop: 4,
            backgroundImage: "none",
          },
          list: { padding: 0 },
        },
      },
      MuiMenuItem: {
        styleOverrides: {
          root: {
            borderRadius: p.radiusSm,
            minHeight: 38,
            fontSize: 13.5,
            gap: 10,
            padding: "8px 10px",
            transition: "background-color 130ms ease, color 130ms ease",
            "&:hover": { backgroundColor: p.navHover },
            "&.Mui-selected": {
              backgroundColor: p.primarySoft,
              color: dark ? p.primary : p.primaryStrong,
              "&:hover": { backgroundColor: p.primarySoft },
            },
          },
        },
      },
      MuiAutocomplete: {
        styleOverrides: {
          paper: {
            backgroundColor: p.menuBg,
            borderRadius: 12,
            border: `1px solid ${p.border}`,
            boxShadow: p.shadowLg,
            marginTop: 4,
            backgroundImage: "none",
          },
          listbox: { padding: 6 },
          option: {
            borderRadius: p.radiusSm,
            fontSize: 13,
            minHeight: 36,
            '&[aria-selected="true"]': {
              backgroundColor: `${p.primarySoft} !important`,
              color: dark ? p.primary : p.primaryStrong,
            },
          },
          noOptions: { fontSize: 12.5 },
        },
      },
      MuiPopover: {
        styleOverrides: {
          paper: {
            backgroundColor: p.menuBg,
            backgroundImage: "none",
            borderRadius: 12,
            border: `1px solid ${p.border}`,
            boxShadow: p.shadowLg,
          },
        },
      },
      MuiTooltip: {
        defaultProps: { arrow: true, enterDelay: 380, enterNextDelay: 120 },
        styleOverrides: {
          tooltip: {
            backgroundColor: p.tooltipBg,
            color: p.tooltipText,
            fontSize: 11.5,
            fontWeight: 500,
            borderRadius: p.radiusSm,
            padding: "6px 10px",
            boxShadow: p.shadowMd,
          },
          arrow: { color: p.tooltipBg },
        },
      },
      MuiPaper: { styleOverrides: { root: { backgroundImage: "none" } } },
      MuiDialog: {
        styleOverrides: {
          paper: {
            borderRadius: p.radiusXl,
            border: `1px solid ${p.border}`,
            boxShadow: p.shadowLg,
            backgroundColor: p.surface,
            backgroundImage: "none",
          },
        },
      },
      MuiBackdrop: {
        styleOverrides: {
          root: { backgroundColor: p.scrim, backdropFilter: "blur(3px)" },
          invisible: { backgroundColor: "transparent", backdropFilter: "none" },
        },
      },
      MuiDialogTitle: {
        styleOverrides: {
          root: {
            fontSize: 18,
            fontWeight: 700,
            letterSpacing: "-0.02em",
            padding: "20px 24px 8px",
          },
        },
      },
      MuiDialogContent: {
        styleOverrides: {
          root: { padding: "8px 24px 16px" },
          dividers: {
            borderTop: `1px solid ${p.border}`,
            borderBottom: `1px solid ${p.border}`,
            padding: "18px 24px",
          },
        },
      },
      MuiDialogActions: {
        styleOverrides: { root: { padding: "10px 20px 18px", gap: 8 } },
      },
      MuiTabs: {
        styleOverrides: {
          root: { minHeight: 40 },
          indicator: { height: 3, borderRadius: 3, backgroundColor: p.primary },
          scrollButtons: { color: p.text2 },
        },
      },
      MuiTab: {
        styleOverrides: {
          root: {
            textTransform: "none",
            minHeight: 40,
            minWidth: 0,
            fontWeight: 600,
            fontSize: 13,
            color: p.text2,
            padding: "8px 14px",
            transition: "color 150ms ease, background-color 150ms ease",
            "&:hover": { color: p.text },
            "&.Mui-selected": { color: dark ? p.primary : p.primaryStrong },
          },
        },
      },
      MuiTableContainer: {
        styleOverrides: {
          root: {
            borderRadius: 12,
            border: `1px solid ${p.border}`,
            backgroundColor: p.surface,
          },
        },
      },
      MuiTable: {
        styleOverrides: {
          root: { borderCollapse: "separate", borderSpacing: 0 },
        },
      },
      MuiTableHead: {
        styleOverrides: {
          root: {
            "& .MuiTableCell-root": {
              backgroundColor: p.surface2,
              color: p.text2,
              fontSize: 11.5,
              fontWeight: 700,
              textTransform: "uppercase",
              letterSpacing: "0.04em",
              borderBottom: `1px solid ${p.border}`,
              whiteSpace: "nowrap",
            },
          },
        },
      },
      MuiTableCell: {
        styleOverrides: {
          root: {
            fontSize: 13,
            borderBottom: `1px solid ${p.border}`,
            padding: "10px 14px",
            color: p.text,
          },
          sizeSmall: { padding: "7px 12px", fontSize: 12.5 },
        },
      },
      MuiTableRow: {
        styleOverrides: {
          root: {
            transition: "background-color 120ms ease",
            "&:hover": { backgroundColor: p.navHover },
            "&:last-child td": { borderBottom: 0 },
          },
        },
      },
      MuiChip: {
        styleOverrides: {
          root: {
            borderRadius: 999,
            fontWeight: 600,
            fontSize: 11.5,
            height: 24,
          },
          sizeSmall: { height: 22, fontSize: 11 },
          label: { paddingLeft: 9, paddingRight: 9 },
          outlined: { borderColor: p.borderStrong },
          filled: { backgroundColor: p.surface2 },
        },
      },
      MuiAlert: {
        styleOverrides: {
          root: {
            borderRadius: p.radiusMd,
            fontSize: 13,
            border: "1px solid transparent",
            padding: "8px 14px",
          },
          standardError: {
            backgroundColor: p.errorSoft,
            color: p.error,
            borderColor: p.errorSoft,
          },
          standardSuccess: {
            backgroundColor: p.successSoft,
            color: p.success,
            borderColor: p.successSoft,
          },
          standardWarning: {
            backgroundColor: p.warningSoft,
            color: p.warning,
            borderColor: p.warningSoft,
          },
          standardInfo: {
            backgroundColor: p.infoSoft,
            color: p.info,
            borderColor: p.infoSoft,
          },
          icon: { fontSize: 19, marginRight: 8, padding: 0 },
          message: { padding: "2px 0" },
        },
      },
      MuiCheckbox: {
        styleOverrides: {
          root: {
            color: p.text3,
            borderRadius: 6,
            transition: "color 140ms ease",
            "&.Mui-checked": { color: p.primary },
          },
        },
      },
      MuiRadio: {
        styleOverrides: {
          root: { color: p.text3, "&.Mui-checked": { color: p.primary } },
        },
      },
      MuiSwitch: {
        styleOverrides: {
          root: { width: 40, height: 24, padding: 0 },
          switchBase: {
            padding: 3,
            "&.Mui-checked": {
              transform: "translateX(16px)",
              color: "#FFFFFF",
            },
            "&.Mui-checked + .MuiSwitch-track": {
              backgroundColor: p.primary,
              opacity: 1,
            },
          },
          thumb: {
            width: 18,
            height: 18,
            boxShadow: "0 1px 3px rgba(0,0,0,0.25)",
          },
          track: {
            borderRadius: 12,
            backgroundColor: p.borderStrong,
            opacity: 1,
          },
        },
      },
      MuiDivider: { styleOverrides: { root: { borderColor: p.border } } },
      MuiAvatar: {
        styleOverrides: { root: { fontSize: 14, fontWeight: 700 } },
      },
      MuiSkeleton: {
        styleOverrides: {
          root: { backgroundColor: p.surface3, borderRadius: 8 },
        },
      },
      MuiCircularProgress: { defaultProps: { thickness: 4.5 } },
      MuiFormControlLabel: {
        styleOverrides: { label: { fontSize: 13, color: p.text } },
      },
      MuiInputAdornment: { styleOverrides: { root: { color: p.text3 } } },
      MuiListSubheader: {
        styleOverrides: {
          root: {
            backgroundColor: p.menuBg,
            color: p.text3,
            fontSize: 10.5,
            fontWeight: 700,
            letterSpacing: "0.08em",
            textTransform: "uppercase",
            lineHeight: "28px",
          },
        },
      },
    },
  });
}

export default createAppTheme("light");
