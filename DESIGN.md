---
version: alpha
name: "Shaurmek"
description: "Design system for Shaurmek – shawarma inventory, batch expiry, stop-list, and hot-offers web app."
colors:
  primary: "#2B1F1B"
  background-canvas: "#FAF5EA"
  surface-card: "#FFFDF7"
  surface-muted: "#F3ECE0"
  foreground-primary: "#2D2620"
  foreground-secondary: "#5E554B"
  foreground-muted: "#8C8274"
  border-subtle: "#E7DFCF"
  border-strong: "#D2C7B2"
  border-divider: "#C4B8A0"
  border-header: "#D2C7B3"
  brand-amber: "#FFA81F"
  brand-tomato: "#F0432A"
  brand-herb: "#22A45D"
  brand-plum: "#7B2D8E"
  brand-ink: "#2B1F1B"
  status-fresh: "#1B7A43"
  status-fresh-bg: "#E8F4E9"
  status-expiring: "#A85B06"
  status-expiring-bg: "#FDF2DA"
  status-critical: "#C53022"
  status-critical-bg: "#FCE9E4"
  status-expired: "#6E675E"
  status-expired-bg: "#EFEBE1"
typography:
  sans:
    fontFamily: "Google Sans"
  mono:
    fontFamily: "JetBrains Mono"
  display:
    fontFamily: "Google Sans"
    fontSize: "28px"
    lineHeight: "34px"
    fontWeight: 600
    letterSpacing: "-0.02em"
  heading-lg:
    fontFamily: "Google Sans"
    fontSize: "22px"
    lineHeight: "28px"
    fontWeight: 600
    letterSpacing: "-0.015em"
  heading-md:
    fontFamily: "Google Sans"
    fontSize: "18px"
    lineHeight: "24px"
    fontWeight: 600
  heading-sm:
    fontFamily: "Google Sans"
    fontSize: "15px"
    lineHeight: "20px"
    fontWeight: 600
  body:
    fontFamily: "Google Sans"
    fontSize: "14px"
    lineHeight: "20px"
    fontWeight: 400
  body-sm:
    fontFamily: "Google Sans"
    fontSize: "13px"
    lineHeight: "18px"
    fontWeight: 400
  caption:
    fontFamily: "Google Sans"
    fontSize: "12px"
    lineHeight: "16px"
    fontWeight: 500
    letterSpacing: "0.01em"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "24px"
  xxl: "32px"
  xxxl: "48px"
rounded:
  sm: "6px"
  md: "10px"
  lg: "12px"
  xl: "16px"
  xxl: "24px"
  full: "9999px"
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.surface-card}"
    typography: "{typography.heading-sm}"
    rounded: "{rounded.lg}"
    height: "40px"
    padding: "0 16px"
  button-secondary:
    backgroundColor: "{colors.surface-card}"
    textColor: "{colors.foreground-primary}"
    typography: "{typography.heading-sm}"
    rounded: "{rounded.lg}"
    height: "40px"
    padding: "0 14px"
  card:
    backgroundColor: "{colors.surface-card}"
    textColor: "{colors.foreground-primary}"
    rounded: "{rounded.xl}"
    padding: "16px"
  input:
    backgroundColor: "{colors.surface-card}"
    textColor: "{colors.foreground-primary}"
    typography: "{typography.body}"
    rounded: "{rounded.md}"
    height: "40px"
    padding: "0 12px"
---

# Design System

## Overview
Design system for **Shaurmek** – an operational web application for monitoring shawarma kitchen inventory, batch expiration dates (FEFO), automatic stop-lists, and hot-offer dish recommendations. It pairs a calm, warm-neutral light workspace with high-clarity status coding derived from the Shaurmek brand palette (`logo/*.svg`).

## Colors
- **Neutral canvas & cards**: Use `background-canvas` as the application backdrop and `surface-card` with `border-subtle` for operational panels, tables, and dish cards. Use `surface-muted` for secondary table headers, grouped toolbars, and inactive states.
- **Brand accents**: `brand-ink` anchors primary CTA buttons and wordmarks; `brand-amber`, `brand-tomato`, `brand-herb`, and `brand-plum` come from the Shaurmek emblem and mark highlights, charts, and Hot Offers indicators.
- **Warehouse & expiry semantics**: Pair foreground and tinted background tokens consistently across all screens:
  - `FRESH`: `status-fresh` on `status-fresh-bg`
  - `EXPIRING_SOON`: `status-expiring` on `status-expiring-bg`
  - `CRITICAL`/`STOP-LIST`: `status-critical` on `status-critical-bg`
  - `EXPIRED`/`DEPLETED`: `status-expired` on `status-expired-bg`

## Themes

### 1. Clean Light (Warm Night-Light)
Solid high-contrast warm ivory surfaces (`background-canvas` `#FAF5EA` + `surface-card` `#FFFDF7`), crisp borders (`border-subtle` `#E7DFCF`, header/divider contrast borders), and zero backdrop blur overhead. Optimized for comfortable all-day reading on bright kitchen displays, POS cashiers, and dense inventory tables.

## Typography
- **UI typeface**: Use `Google Sans` (`sans`) across navigation, headings, buttons, and labels, with system sans fallback.
- **Tabular & technical data**: Use `JetBrains Mono` (`mono`) with `font-variant-numeric: tabular-nums` for ingredient quantities (`g`, `ml`, `pcs`), batch IDs, timestamps, and live expiry countdowns so columns align vertically during real-time updates.

## Layout
- **Spacing scale**: Build all padding, gaps, and margins on a 4px/8px grid (`xs` through `xxxl`). Standard card padding is `lg` (16px) or `xl` (24px); compact table cells use `sm` (8px) vertical/`md` (12px) horizontal padding.
- **Responsive breakpoints**: Align with Tailwind CSS defaults – `640px` (`sm`), `768px` (`md`), `1024px` (`lg`), `1280px` (`xl`), `1536px` (`2xl`).
- **App Shell**: Fixed or floating left sidebar (`260px` desktop, collapsible bottom sheet on mobile) + sticky topbar (`56px`–`64px`) + scrollable workspace (`max-w-[1440px]`).

## Elevation & Depth
- **Clean Light**: Separate layers primarily via `border-subtle` and restrained shadow steps (`0 1px 2px rgba(38, 25, 29, 0.04)` for cards; `0 8px 24px rgba(38, 25, 29, 0.08)` for popovers, drawers, and modals).

## Shapes
- **Consistent corner hierarchy**:
  - Inputs, select controls, and status tags: `rounded.md` (`10px`) or `rounded.sm` (`6px`) for compact badges.
  - Primary and secondary buttons: `rounded.lg` (`12px`).
  - Dashboard cards, dish cards, and modal panels: `rounded.xl` (`16px`).
  - Floating toolbars, popovers, and pill switches: `rounded.xxl` (`24px`) or `rounded.full` (`9999px`).

## Components
- **Iconography**: Use [**Rune Icons**](https://github.com/Runeicons/runeicons) (`runeicons-react`) exclusively in **Normal (Outline)** style with a uniform `1.5px`–`1.75px` stroke width (`16px` inside buttons/badges, `20px` in navigation, `24px` in section headers).
- **Buttons**: Minimum `40px` height (`44px` on cashier/touch screens) for comfortable tapping in kitchen conditions.
- **Custom Select Dropdowns**: Use portal-rendered custom dropdown menus styled with `surface-card`, `border-strong`, `rounded.xl`, full keyboard navigation (`ArrowUp`, `ArrowDown`, `Enter`, `Escape`), and outside-click dismissal – avoid unstyled native browser `<select>` popups.
- **Numeric Steppers**: Pair numeric fields with integrated `−`/`+` buttons, monospace `tabular-nums` alignment, unit suffixes, and mouse-wheel increment/decrement without scrolling the page.
- **Mobile Gestures & Sheets**: Attach `1:1` pointer-driven swipe-to-dismiss gestures with rubber-band edge resistance and interruptible CSS transitions (swipe down on bottom sheets, swipe right on drawers and toasts), paired with backdrop click-outside and `Escape` dismissal.
- **Status Badges & Expiry Bars**: Combine color + icon + text label (e.g., `"2ч 15м"` with `status-critical` badge and proportional remaining-TTL bar) – never rely on color alone.
- **Stop-list Dish Cards**: Dimmed surface (`opacity-75`), disabled add action, and an explicit pill listing missing ingredients.

## Do's and Don'ts
- **Do** keep numeric stock quantities and expiry countdowns in `tabular-nums` on solid high-contrast surfaces.
- **Don't** mix Rune Icons styles (`Fill`, `Duotone`, `Pixelated`, `Glass`) with `Normal/Outline` in the main UI.
- **Don't** communicate expiry or stop-list state by color alone without a text label or icon.
