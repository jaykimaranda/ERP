# Reusable UI prompt: clean, mobile-first business app

**How to use it:** fill in the blanks in section 1, then copy everything below the line into a new chat with an AI coding tool, in an empty folder. Delete any section you don't need.

---

You are building the user interface of a web app. Follow this whole brief. The sizes, colors and timings are exact, so use them as written and don't swap in your own style.

## 1. Fill in

- **App name:** [APP NAME]
- **What it is, in one sentence:** [WHAT THE APP DOES]
- **Who uses it:** [USERS]
- **Pages, the first one is the dashboard (at most 5 in the main menu):** [PAGES]
- **Less used pages, such as admin pages:** [ADMIN PAGES, or "none"]
- **What each list shows:** [RECORDS AND THEIR FIELDS]
- **Statuses and their meaning (good, soon, bad, normal, off):** [STATUSES]
- **Key numbers on the dashboard (3 to 5):** [KEY NUMBERS]
- **Main color, for buttons and text:** [MAIN COLOR, or "keep navy #14284b"]
- **Accent color, for links, focus and the chart:** [ACCENT COLOR, or "keep blue #2f66d8"]
- **Currency and date style:** [CURRENCY], [DATE STYLE, such as "Dec 30, 2026"]
- **Data:** [SAMPLE DATA ONLY, or the database to use]

If a blank is still empty, choose a sensible answer, say what you chose, and continue.

## 2. The feel

- Calm, clean and businesslike: a pale blue-gray page, white cards, dark navy text, thin borders, almost square corners.
- **Mobile first.** Design for a 375px phone, then add room for wider screens. It must also work at 320px. The page never scrolls sideways.
- Color has a meaning. Use it for status, links and the one main button, not for decoration.
- No gradients, no glass effects, no big hero, no emoji, no decorative icons. No shadows on cards. Only things that float (menus, side panels, messages) have a shadow.
- One main (filled) button per area. Everything else is outlined or plain.
- Plain, short words. A button says what it does: "Add product", not "Submit".

## 3. Stack and setup

Next.js (App Router), React, TypeScript, Tailwind CSS 4, shadcn/ui on Base UI (style `base-nova`), lucide-react icons, Recharts, react-day-picker, Inter font. Don't add an animation library. CSS is enough.

```bash
npx create-next-app@latest my-app --ts --tailwind --eslint --app --src-dir --import-alias "@/*" --yes
cd my-app
npx shadcn@latest init --defaults
npx shadcn@latest add button card input label badge table tabs select dialog sheet sidebar chart calendar --yes
```

Check the current docs if a command has changed. Then:

1. Load Inter with `next/font/google` as `Inter({ variable: "--font-sans", subsets: ["latin"] })`, and put `inter.variable` and `antialiased` on `<html>`. Remove the starter's Geist fonts and the `flex flex-col` on `<body>`, and set `--font-mono: ui-monospace, monospace` in `@theme inline`. Wrap the app in `TooltipProvider`. Replace the starter page.
2. Set the viewport to `{ viewportFit: "cover", themeColor: "#edf1f8" }`.
3. Put the colors and animations below in `src/app/globals.css`.
4. Make the changes to the shadcn files listed at the start of section 6. They are your files, so edit them directly.

## 4. Colors, corners and type

Replace the `:root` values in `globals.css`. Keep the `@import` lines and the `@theme inline` block that shadcn made.

```css
:root {
  --background: #edf1f8;            /* page */
  --foreground: #14284b;            /* text */
  --card: #ffffff;
  --card-foreground: #14284b;
  --popover: #ffffff;
  --popover-foreground: #14284b;
  --primary: #14284b;               /* main button: MAIN COLOR */
  --primary-foreground: #ffffff;
  --secondary: #eef2f8;
  --secondary-foreground: #14284b;
  --muted: #f3f6fa;                 /* hover */
  --muted-foreground: #58667d;      /* quiet text */
  --accent: #eaf0fb;                /* pressed, chosen */
  --accent-foreground: #14284b;
  --border: #e1e7f0;
  --input: #d5dde9;                 /* box borders */
  --ring: #2f66d8;                  /* focus, links, current page: ACCENT COLOR */
  --radius: 0.25rem;

  /* Status: a text color and a soft background each */
  --success: #126b42;      --success-soft: #e4f3eb;
  --warning: #8a4b00;      --warning-soft: #fdeecb;
  --destructive: #b42318;  --destructive-soft: #fbe9e7;
  --info: #2450b2;         --info-soft: #e6eefc;

  --chart-1: #2f66d8; --chart-2: #14284b; --chart-3: #15764a; --chart-4: #58667d; --chart-5: #a5b4cb;

  --sidebar: #ffffff;
  --sidebar-foreground: #14284b;
  --sidebar-primary: #14284b;
  --sidebar-primary-foreground: #ffffff;
  --sidebar-accent: #eaf0fb;
  --sidebar-accent-foreground: #14284b;
  --sidebar-border: #e1e7f0;
  --sidebar-ring: #2f66d8;
}
```

Add the new names to `@theme inline`, so that classes such as `bg-success-soft` work:

```css
  --color-destructive-soft: var(--destructive-soft);
  --color-success: var(--success);
  --color-success-soft: var(--success-soft);
  --color-warning: var(--warning);
  --color-warning-soft: var(--warning-soft);
  --color-info: var(--info);
  --color-info-soft: var(--info-soft);
```

If I gave another main or accent color, change `--primary`, `--foreground`, `--ring`, `--chart-1` and the sidebar values to match, and retint the pale colors slightly. Leave the status colors alone. Normal text must keep a contrast of at least 4.5 to 1. This is a light theme only. Don't add a dark mode unless I ask.

**One status rule for the whole app.** The word always stays beside the color.

| Meaning | Colors | Examples |
|---|---|---|
| Good or done | success on success-soft | Paid, Completed |
| Needs attention soon | warning on warning-soft | Running low, Due soon |
| Late, blocked or failed | destructive on destructive-soft | Late, Failed |
| A normal step | info on info-soft | New, In progress |
| No longer in use | muted-foreground on secondary | Cancelled, Archived |

A status badge is `inline-flex rounded-sm px-1.5 py-0.5 text-xs font-medium whitespace-nowrap transition-colors duration-300`.

**Corners:** the base is 4px (`rounded-lg`). Cards and dialogs are 5.6px (`rounded-xl`), menu items 3.2px (`rounded-md`), badges 2.4px (`rounded-sm`).

**Borders:** cards have no border and no shadow, only `ring-1 ring-foreground/10`. Lines between rows use `--border`.

**Type (Inter):**

| Use | Size | Weight |
|---|---|---|
| Page title | 20px, tight letter spacing | 600 |
| Key number | 20px, 24px from a 375px screen, tight | 600 |
| Dialog and panel title | 16px | 600 |
| Card title | 14px | 600 |
| Phone row title and value | 15px | 500 |
| Body and buttons | 14px | 400, buttons 500 |
| Field labels | 13px | 500 |
| Table text | 13px | 400, first column 500 |
| Page description, row details, help and errors | 13px | 400 |
| Table headers, small notes, badges | 12px | 400, badges 500 |
| Bottom bar labels | 11px | 400, current page 600 |

Text inside inputs and dropdowns is **16px on phones**, so iPhones don't zoom in, and 14px from 768px. Use `tabular-nums` for numbers in lists and tables. Right-align number columns.

## 5. Layout

**Frame**

- **Phone (below 768px):** a bottom bar fixed to the screen, with up to 5 equal items. White, top border, 56px high plus `env(safe-area-inset-bottom)`. Each item is a 20px icon above a one-word label. The current page is in the accent color and semibold, others are muted.
- **768px and wider:** a white sidebar, 14.5rem (232px) wide, full height and sticky, with a right border. The app name (16px, semibold) sits in a 64px header with a bottom border. The menu uses icon and full label. The current page has the `--accent` background. Admin pages go in their own small group with a label.
- **Content:** `mx-auto w-full max-w-7xl`, 16px padding and 12px between blocks on phones, 24px padding and 16px between blocks from 768px. On phones, leave `calc(5rem + env(safe-area-inset-bottom))` at the bottom so the bar never covers anything.
- Admin pages that don't fit in the bottom bar open from a button in the dashboard header on phones.

**Page header, the same on every page:** title and a short description on the left. On the right, a notification bell (if the app needs one) and one main button, such as "+ Add". Keep it on one line, also on phones.

**Dashboard**

1. Key number cards: 2 columns on phones with the first card across both, 3 columns from 1024px, 5 from 1280px. Each card has a 13px muted label, the number, and a 12px note colored by status. The whole card links to the page behind the number, with `hover:bg-muted active:bg-accent`.
2. One chart card (two thirds wide from 1024px) beside one short list card (one third).
3. Three short list cards side by side from 1024px, stacked on phones. Each shows 5 rows, a "View all" link in the accent color, and says how many more there are.
4. A recent activity list, if the app has one: a round 28px badge with initials, "who did what", a detail line, and the time on the right.

**Chart:** single-color bars in `--chart-1`, at most 24px wide, 4px rounded tops, 240px high. Horizontal grid lines only, no axis lines, round axis numbers such as $0, $10K, $20K. A tooltip shows the exact value. Add a hidden table with the same numbers for screen readers.

## 6. How each part behaves

**Change these shadcn files first** (in `src/components/ui/`). Without this, the app looks and moves like plain shadcn.

- **`button.tsx`:** replace `transition-all` with `transition-[color,background-color,border-color,box-shadow,opacity,scale] duration-150`, and `active:not-aria-[haspopup]:translate-y-px` with `active:not-aria-[haspopup]:scale-[0.97]`. Default size `h-11 md:h-8`, `icon-sm` size `size-11 md:size-7`.
- **`input.tsx`:** `h-11 md:h-8`. Keep `text-base md:text-sm`.
- **`select.tsx`:** trigger `text-base md:text-sm`, and `data-[size=default]:h-11 md:data-[size=default]:h-8`. Items `py-2.5 pr-8 pl-2.5 text-base md:py-1.5 md:text-sm`. Arrow icon gets `transition-transform duration-150 in-data-popup-open:rotate-180`. Open the list with `alignItemWithTrigger={false}` and `align="start"`, otherwise it covers the box and doesn't animate.
- **`tabs.tsx`:** list height `h-11`, `md:h-8`, plus `relative isolate`. Remove `data-active:bg-background` from the tab. Add this as the last child of the list, so that one pill slides between the tabs:

  ```tsx
  <TabsPrimitive.Indicator className="absolute top-(--active-tab-top) left-0 -z-10 h-(--active-tab-height) w-(--active-tab-width) translate-x-(--active-tab-left) rounded-md bg-card shadow-sm transition-[translate,width] duration-200 ease-out" />
  ```

- **`dialog.tsx`:** backdrop `bg-black/20 duration-150` with no blur, and `forceRender` on it, so that a question on top of a form also dims the form. Popup `duration-150 ease-out`.
- **`sheet.tsx`:** backdrop `bg-black/20 duration-200` with no blur. On the popup, replace `transition duration-200 ease-in-out` with `transition-[translate,opacity] duration-250 ease-[cubic-bezier(0.2,0.8,0.2,1)] data-ending-style:duration-150`.
- **Row menus, suggestions, info tips and messages:** use Base UI's `Menu`, `Autocomplete`, `Popover` and `Toast` directly. The small popups share these classes: `origin-(--transform-origin) transition-[scale,opacity] duration-100 data-starting-style:scale-95 data-starting-style:opacity-0 data-ending-style:scale-95 data-ending-style:opacity-0`.

**Touch size:** buttons, inputs, dropdowns and tabs are 44px high on phones and 32px from 768px (`h-11 md:h-8`). Icon-only buttons are 44px square on phones and always have an `aria-label`. Small icons get an invisible larger tap area.

**Focus and errors:** `focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50`. A box with an error has a red border and a soft red ring.

**Lists.** Build one shared list component and use it on every page.

- **Phone:** rows, not a table. Left: title (one line, cut with "...") and a muted detail line. Right: the main value, with the status badge under it. Padding 16px sides, 12px top and bottom, thin lines between rows. Tapping the row opens it and it turns `--accent` while pressed.
- **768px and wider:** a table with 12px muted headers, 10px row padding and a soft hover. Less important columns only appear from 1280px. The whole row can be clicked, and the first cell is a real button so the keyboard works too.
- **Row menu:** a "⋯" button at the end of the row with 2 to 4 actions, each with an icon. Delete is last and red.
- **Toolbar above the list:** a search box with a search icon, and one status dropdown (160px). On phones they share one row.
- **Paging:** 10 per page by default, with a dropdown for 10, 20, 50 or 100. Show "1-10 of 35", "Page 1 of 4", and Previous and Next buttons. Hide it when there are 10 items or fewer. Go back to page 1 when the search or filter changes. If the top of the list is out of view, scroll it back after changing page.
- **Empty states:** a white card with centered, muted text that says exactly why it is empty, such as: No products match "lamp" under Archived. Add a "Show all" button when a search or filter is on. No drawings.

**Dropdowns:** never use the browser's own list. Use the app's Select so the open list has the same font and colors. It opens under the box, starts at its left edge and is at least as wide. Items are 16px with 10px padding on phones, 14px with 6px padding from 768px, and the chosen one has a check mark. If people may add an option, put "+ Add new" at the bottom, always in view. It turns the dropdown into a text box with an X to go back.

**Text boxes with suggestions:** same look as the dropdown list, showing earlier entries while typing.

**Forms**

- They open in a dialog. Labels are above the boxes. Use two columns for short fields. One full-width main button at the bottom.
- Ask only for what is needed. Fill in sensible defaults.
- Error messages wait until the first try to save. After that they update while typing. Each one sits under its box, says how to fix it ("Enter a selling price."), and the first box with an error gets the focus. Never use the browser's own error bubbles.
- Money accepts cents and tidies 12.5 to 12.50 when you leave the box. Use `inputMode="decimal"` or `"numeric"` so phones show the number keyboard.
- If something was typed and not saved, closing asks "Close without saving?" with "Keep editing" and "Close". Do this on **every** form.
- If a value looks wrong but is allowed, ask first instead of blocking.

**Dialogs:** centered, at most 512px wide for forms and 384px for questions, 16px from the screen edge on phones, 16px padding, at most the screen height minus 32px and then they scroll. Backdrop is black at 20%. A question has a clear title, one sentence about what happens, and two equal buttons that name the action ("Keep it" and "Delete"), not "Yes" and "No". Only a step that can't be undone gets a red button.

**Side panel for details:** opens from the right, full width on phones and at most 448px from 640px. A fixed header with the title, status badge and code, a scrolling middle, and a fixed footer with the actions. Show facts in two columns: 12px muted label above a medium-weight value. Then the history as a simple list.

**Calendar and date range:** use the app's own calendar in the app's font, with weeks starting on Monday and always six rows, so the arrows never move. Days are 40px high on phones and 32px from 768px. The first and last day are filled with the main color, the days between use `--accent`. Offer quick choices above it (Today, Last 7 days, This month), and show the chosen range in words below it. Future days can't be picked when they make no sense.

**Info tips:** a small "i" (14px) beside a word that needs explaining. It opens by tap, mouse and keyboard, because phones have no hover. Dark navy box, white 13px text, at most 256px wide, one or two short sentences. Use a popover, not a hover-only tooltip.

**Messages after a change:** close the form or panel, go back to the list, mark the changed row, and show one message at the bottom: navy, white text, at most 384px wide, above the bottom bar. It says what changed ("Desk lamp updated", "Stock 10 to 25") and has an **Undo** button when that is possible. It disappears after 7 seconds, only one shows at a time, and it goes away when the page changes. Don't use a message for errors in a form.

**Notifications:** a bell with a red count badge, at most "99+". It opens the side panel with a list. Unread items have a blue dot and semibold text. Tapping one marks it as read and opens the record. Add "Mark all as read".

**Tabs:** a gray bar with a white pill behind the chosen tab. Full width on phones, as wide as needed from 768px.

## 7. Animations

Motion is short and only shows what changed. Nothing moves just to look nice, nothing loops, and nothing delays the user. Only animate opacity, position, scale and color.

Add this to `globals.css`:

```css
@theme {
  --animate-enter: enter-page 160ms ease-out;
  --animate-pop: pop 300ms ease-out;
  --animate-flash: flash 1800ms ease-out;
  --animate-arrive: arrive 1200ms ease-out;

  @keyframes enter-page {
    from { opacity: 0; transform: translateY(4px); }
  }
  @keyframes pop {
    from { transform: scale(0.4); }
    60% { transform: scale(1.25); }
  }
  /* Marks a row whose values have just changed. */
  @keyframes flash {
    from, 55% { background-color: var(--info-soft); }
  }
  /* A new row slides in quickly, then its highlight fades. */
  @keyframes arrive {
    from { opacity: 0; transform: translateY(-6px); background-color: var(--info-soft); }
    20% { opacity: 1; transform: none; background-color: var(--info-soft); }
    60% { background-color: var(--info-soft); }
  }
}

/* People who turn on "reduce motion" on their device get no movement. */
@media (prefers-reduced-motion: reduce) {
  *, ::before, ::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
  }
}
```

| What | Motion | Time and easing |
|---|---|---|
| Page opens | Each block fades in and rises 4px (`*:animate-enter` on the content wrapper), all together | 160ms ease-out |
| Button pressed | Shrinks to 97%, but not buttons that open a menu | 150ms |
| Bottom bar item pressed | Shrinks to 95% | 150ms |
| Hover and focus colors | Color fades | 150ms |
| Dialog | Fades and grows from 95%, and the reverse when closing | 150ms ease-out |
| Dialog backdrop | Fades | 150ms |
| Side panel opens | Slides 40px from the right and fades in | 250ms `cubic-bezier(0.2, 0.8, 0.2, 1)` |
| Side panel closes | Slides 40px back and fades out | 150ms, same easing |
| Side panel backdrop | Fades | 200ms |
| Dropdown list | Fades, grows from 95% and moves 8px away from its box | 100ms |
| Dropdown arrow | Turns 180 degrees while open | 150ms |
| Row menu, suggestions, info tip | Fade and grow from 95%, starting at the button | 100ms |
| Info tip on hover | Waits before opening, taps open at once | 150ms wait |
| Tabs | The white pill slides to the chosen tab | 200ms ease-out |
| Message at the bottom | Rises 12px and fades in, fades out | 200ms ease-out |
| Row that changed | Soft blue background, held, then fades (`animate-flash`) | 1800ms ease-out |
| New row | Slides down 6px, soft blue, then fades (`animate-arrive`) | 1200ms ease-out |
| New notification | The count badge pops to 125% and back (`animate-pop`) | 300ms ease-out |
| Status badge changes | Color fades | 300ms |
| Form error appears | Fades in and rises 4px (`animate-enter`) | 160ms ease-out |
| Chart | Bars grow once | 400ms ease-out |

Rules for the "new" and "changed" animations:

- Each plays **once**. Keep the id of the row in state and clear it in `onAnimationEnd`, so it doesn't play again when the user comes back to the page.
- If the new row is further down the page, wait until it scrolls into view (IntersectionObserver) before playing it.
- Keep the panel's content in place while it slides away, so it doesn't go blank. Keep the record's id and only change `open`.
- Set the chart to `isAnimationActive="auto"`, so it also respects reduced motion.

## 8. How to build it

- Put shared parts in `src/components/app/`: page header, list, paging, toolbar, dropdown, form and fields, confirm question, detail panel, status badge, info tip, date filter and messages. Pages only combine them. Never build a second version of the same thing.
- Keep rules and calculations in plain functions in `src/lib/`, separate from the screens. Work out totals from the records instead of storing them twice.
- Use realistic sample data, enough to need paging (more than 10 items) and to show every status.
- Use real buttons, links, labels and headings. Everything must work with the keyboard.

Build in this order: setup, colors and frame, shared parts, one full list page, the other pages, then the dashboard.

## 9. Before you say it is done

- Look at every page at 320, 375, 768 and 1280px wide. Nothing overlaps, is cut off or scrolls sideways.
- Try the main flow: add, edit, search, filter, change page, undo, delete.
- Try an empty search, a very long name, and a wrong value in each form.
- Turn on reduced motion and check that nothing moves.
- Lint and build pass, and the browser console shows no errors.

Then tell me in plain words what works, what is only sample data, and anything you were not able to check.

## 10. Example of section 1 filled in

This only shows how to fill in the blanks. Don't build it.

- **App name:** Small ERP
- **What it is:** Tracks products, orders and payments for a small business.
- **Who uses it:** The owner and a few staff, mostly on their phones.
- **Pages:** Dashboard, Products, Sales, Buying, Invoices
- **Less used pages:** Log Activity
- **What each list shows:** Products: name, SKU, price, stock, status. Sales: order number, customer, ship by date, status, total.
- **Statuses:** good: In stock, Paid. Soon: Low stock. Bad: Out of stock, Late. Normal: New, Packing. Off: Cancelled, Archived.
- **Key numbers:** Sales this month, Low on stock, Open orders, Customers owe you, You owe suppliers
- **Main color:** keep navy #14284b
- **Accent color:** keep blue #2f66d8
- **Currency and date style:** US dollars, Dec 30, 2026
- **Data:** sample data only
