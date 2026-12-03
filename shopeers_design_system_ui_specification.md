# Design System & UI Specification: Shopeers Dashboard

## 1. Overview & Design Philosophy
**Shopeers** is a modern, clean, and high-clarity B2B/B2C e-commerce analytics dashboard. The design relies on a soft neutral canvas (`#F7F8FA`) paired with elevated pure-white cards (`#FFFFFF`), rounded corners, subtle hairline borders, and high-contrast royal blue accents (`#2563EB`) to guide visual hierarchy and interactive states.

---

## 2. Color Palette

### Brand & Accent Colors
* **Primary Brand Blue:** `#2563EB` (Active navigation indicators, primary CTA buttons, primary chart lines, active bar highlights)
* **Primary Hover / Deep Blue:** `#1D4ED8` (Gradient stops, interactive hover states)
* **Brand Tint / Active Surface:** `#EFF6FF` (Active sidebar item background, light blue icon tints)

### Neutral & Surface Colors
* **App Background Canvas:** `#F7F8FA` (Main scrollable dashboard workspace)
* **Card / Sidebar Surface:** `#FFFFFF` (Elevated containers, navigation sidebar, top header)
* **Secondary Surface / Input Fill:** `#F3F4F6` (Search bar background, inactive bar chart tracks, subtle dividers)
* **Border / Hairline Divider:** `#E5E7EB` (Card outlines, table row separators, sidebar right border)

### Typography Colors
* **Primary Text:** `#111827` (Headings, primary KPI figures, active states)
* **Secondary Text:** `#6B7280` (Navigation labels, table headers, axis labels)
* **Muted / Helper Text:** `#9CA3AF` (Comparison subtitles like *"vs. last period"*, placeholders)

### Semantic & Data Visualization Colors
* **Positive / Success:**
  * Text & Icon: `#16A34A` / `#22C55E`
  * Badge Fill: `#DCFCE7` (Used for `+15.5%`, `+8.4%`, `+4.4%`, `+24.4%`, and positive revenue trends)
* **Negative / Alert:**
  * Text & Icon: `#DC2626` / `#EF4444`
  * Badge Fill: `#FEE2E2` (Used for `-10.5%` click rate and negative revenue deltas)
* **Warning / Rating:** `#F59E0B` (Star rating icons)
* **Categorical Accents (Customer Segments):**
  * Retailers: `#3B82F6` (Blue)
  * Distributors: `#22C55E` (Emerald Green)
  * Wholesalers: `#F97316` (Vibrant Orange)

---

## 3. Typography

* **Font Family:** `Inter` or `Plus Jakarta Sans` (Geometric/Neo-grotesque sans-serif with clean tabular numerals).
* **Numeric Rendering:** `font-variant-numeric: tabular-nums` is applied across all KPI metrics, table columns, and chart axes for vertical alignment.

### Type Scale
| Role | Size | Weight | Line Height | Color |
| :--- | :--- | :--- | :--- | :--- |
| **Page Title** (`Dashboard`) | `24px` (`1.5rem`) | `600` (SemiBold) | `32px` | `#111827` |
| **Hero KPI Metric** (`$446.7K`, `68%`) | `32px` (`2rem`) | `700` (Bold) | `38px` | `#111827` |
| **Standard KPI Metric** (`16.431`) | `26px` (`1.625rem`) | `700` (Bold) | `32px` | `#111827` |
| **Card Header** (`Total Profit`, `Most Day Active`) | `16px` (`1rem`) | `600` (SemiBold) | `24px` | `#111827` |
| **Sidebar / Body Text** | `14px` (`0.875rem`) | `500` (Medium) | `20px` | `#374151` / `#6B7280` |
| **Table Header** (`ID`, `NAME`, `SOLD`) | `11px` (`0.6875rem`) | `600` (SemiBold) | `16px` | `#9CA3AF` (Uppercase, `0.05em` tracking) |
| **Trend Pill / Micro Caption** | `12px` (`0.75rem`) | `600` (SemiBold) | `16px` | Semantic |

---

## 4. Layout & Spatial Architecture

### Global Shell
1. **Left Navigation Sidebar (`240px` fixed width):**
   * White background (`#FFFFFF`) with a `1px solid #E5E7EB` right border.
   * **Top Header:** Brand logo mark + `Shopeers` wordmark + sidebar collapse toggle icon.
   * **Primary Menu:** Vertical stack with `8px` spacing. Active item (`Dashboard`) features a `#EFF6FF` pill fill, `#2563EB` text/icon, and a `3px` vertical blue indicator bar flush on the left edge.
   * **Expandable Accordion (`Finances`):** Indented sub-items (`Invoices`, `Transactions`, `Reports`) connected via a subtle vertical tree line.
   * **Bottom Utility & Promo Area:** `Settings` and `Help & Support` links anchored above a rich blue-to-dark-navy gradient promotional card (*"Upgrade to Premium!"*).
2. **Top Header Bar (`64px` height):**
   * Left: Rounded pill search input (`Search anything...` with `⌘K` keyboard shortcut badge).
   * Right: Theme switcher (light/dark toggle), notification bell icon button, and circular user profile avatar.
3. **Main Workspace Grid:**
   * Padding: `24px` outer padding, `20px` grid gutter.
   * **Action Header:** Page title (`Dashboard`) on the left; utility toolbar on the right containing a Date Range Picker (`Jan 1, 2025 - Feb, 1 2025`), Timeframe Dropdown (`Last 30 days`), Secondary Button (`Add widget`), and Primary CTA (`Export` in `#2563EB`).

### Dashboard Grid Structure
* **Row 1 (4-Column Equal Grid):** 4 KPI summary cards (`Page Views`, `Visitors`, `Click`, `Orders`).
* **Row 2 & 3 (Asymmetric 2-Column Split — ~65% Left / ~35% Right):**
  * **Left Column:**
    * *Top Card:* `Total Profit` (Hero metric + smooth blue area/line chart with dashed comparison line) nested above a horizontal segmented `Customers` breakdown bar (`Retailers`, `Distributors`, `Wholesalers`).
    * *Bottom Card:* `Best Selling Products` data table.
  * **Right Column:**
    * *Top Card:* `Most Day Active` vertical bar chart (rounded pill bars, Tuesday highlighted in blue gradient with floating `8.162` tooltip/label).
    * *Middle Card:* `Repeat Customer Rate` semi-circular segmented radial gauge (`68%`, `On track for 80% target`, `Show details` outline button).
    * *Bottom Card:* `AI Assistant` widget featuring a 3D glossy blue orb visual and expand icon (`↗`).

---

## 5. Component Specifications

### Cards & Containers
* **Background:** `#FFFFFF`
* **Border Radius:** `16px` (`1rem`)
* **Border:** `1px solid #F1F5F9` (or `#E5E7EB` at 60% opacity)
* **Shadow:** `0px 1px 3px rgba(16, 24, 40, 0.03), 0px 1px 2px rgba(16, 24, 40, 0.02)`
* **Internal Padding:** `20px`

### KPI Stat Card
* **Top Row:** Metric title (`14px`, `#6B7280`) on left; `20px` blue icon (`#2563EB`) on right.
* **Middle Row:** Large metric value (`26px` Bold) aligned baseline with a rounded trend pill (`border-radius: 6px`, `padding: 2px 8px`, upward/downward triangle + percentage).
* **Bottom Row:** Muted comparison text (`vs. 14,653 last period`, `12px`, `#9CA3AF`).

### Buttons & Controls
* **Primary Button (`Export`):** Fill `#2563EB`, text `#FFFFFF`, `border-radius: 10px`, `padding: 8px 16px`, `font-size: 13px`, `font-weight: 500`.
* **Secondary / Filter Buttons (`Add widget`, Date Picker):** Fill `#FFFFFF`, border `1px solid #E5E7EB`, text `#374151`, `border-radius: 10px`, `padding: 8px 12px`.
* **Card Action Button (`Show details`):** Fill `#FFFFFF`, border `1px solid #E5E7EB`, `border-radius: 8px`, `padding: 6px 14px`, `font-size: 12px`, `font-weight: 500`.

### Data Table (`Best Selling Products`)
* **Row Height:** `56px`
* **Columns:**
  1. `ID`: Muted monospace/tabular ID (`#83009`).
  2. `NAME`: `32px × 32px` rounded square product thumbnail (`#F3F4F6` background) + truncated product title (`13px` Medium `#111827`).
  3. `SOLD`: Right/center-aligned count (`2,310 sold`).
  4. `REVENUE`: Inline circular trend arrow icon + semantic colored currency value (`#16A34A` for gains, `#DC2626` for dips).
  5. `RATING`: Amber star icon (`#F59E0B`) + rating score (`(5.0)`).

---

## 6. Data Visualization Guidelines
* **Line / Area Charts:** `2px` stroke width (`#2563EB`), vertical linear gradient fill from `rgba(37, 99, 235, 0.16)` to `rgba(37, 99, 235, 0.0)`. Historical comparison series rendered as a `1.5px` dashed line (`#CBD5E1`).
* **Bar Charts (`Most Day Active`):** Full pill-rounded tops (`border-radius: 8px`), fixed bar width (`24px`), inactive bars in `#F1F5F9`, active peak bar in vertical gradient `#3B82F6` to `#2563EB`.
* **Segmented Gauge (`Repeat Customer Rate`):** Semi-circular (`180°`) arc composed of `36` discrete rounded radial ticks—active ticks in `#22C55E` (`68%`), remaining target ticks in `#E5E7EB`.