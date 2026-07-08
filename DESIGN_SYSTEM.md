# Fleur's Tales — UI Design Rules

## Why this file exists

The app grew feature-by-feature, and each new sheet/panel/dialog was styled
"by feel" instead of against a shared reference. The result — comparing the
**New Order** sheet against the **Order Details** panel — is the same kind
of information (a labeled field, a section, a header, a pill button)
rendered with different sizes, spacing, and type treatments depending on
which file it happened to be written in:

| Element | Order Details (reference) | New Order (drifted) |
|---|---|---|
| Section label | `text-2xs font-semibold uppercase tracking-[0.14em] text-muted-foreground/70` | `text-xs font-semibold text-foreground` (bold black, not uppercase) |
| Sheet title | `text-xl font-semibold tracking-tight sm:text-2xl` | `font-display text-base font-semibold tracking-[-0.015em] sm:text-lg` |
| Section wrapper | `rounded-lg bg-card px-3 py-3 ring-1 ring-border/70` | `rounded-lg bg-muted px-3 py-3` (no ring, different fill) |
| Toggle/segmented pill | `rounded-full px-3 py-1.5 text-xs font-medium` | `rounded-full px-3 py-1 text-xs` (different vertical padding) |
| Input | `h-9 rounded-sm border-transparent bg-background/80 ring-1 ring-border/50` | `h-9 rounded-sm border border-transparent bg-background` (no ring, real border instead) |

None of these differences are intentional — they're just what each file's
author reached for at the time. Multiply that across every sheet, dialog,
and card in the app and you get exactly what you're seeing: buttons, text,
and spacing that all look "close enough" but never quite match.

**Root cause:** there was no single source of truth for these tokens. Every
component reinvented its own label style, its own section wrapper, its own
button padding. This file is that source of truth going forward.

## How to use this file

**For a human:** this is the checklist to review new UI against before
merging.

**For an AI assistant (Claude Code, Cursor, etc.) generating or editing UI
in this project:** read this file before writing any component that
renders a sheet, dialog, drawer, card, form, or panel. Match the tokens
below exactly — don't introduce a new label style, spacing scale, or button
shape "because it looks fine." If a pattern you need isn't listed here, use
the closest existing one rather than inventing a new one, and add it to
this file so the next generation stays consistent.

The **Order Details panel** (`src/components/orders/OrderDetailsPanel.tsx`)
is the reference implementation. When in doubt, open that file and copy the
pattern.

---

## 1. Sheet / panel / dialog shell

```
rounded-t-[24px] sm:rounded-3xl bg-card shadow-ios-lg ring-1 ring-border/70
max-h-[92vh] sm:max-h-[84vh]
p-4 sm:p-5   (or px-5 py-4 header + separately-padded body — pick one per
              component, don't mix)
```

- Bottom sheet on mobile (slides up), centered modal-ish card on desktop.
- Always `ring-1 ring-border/70` — never a plain `border`.
- Always `shadow-ios-lg` for the outer shell, `shadow-ios-sm` for elements
  floating inside it (buttons, chips).

### 1a. Overlay wrapper (the backdrop, not the card itself)

This is the piece that was actually causing the mobile inconsistency you're
seeing — it's easy to fix the card's own classes and still get a floating
card with visible side gutters, because the gutter comes from the
**overlay**, not the card.

**Always:**
```
fixed inset-0 z-40 flex items-end justify-center bg-black/32 backdrop-blur-[2px]
sm:items-center sm:p-4
```

**Never** put `px-4 pt-4` (or any horizontal/vertical padding) on the overlay
itself outside of the `sm:` prefix. On mobile the overlay must have **zero**
padding — the card should touch all three edges (left, right, bottom) the
same way Order Details does. Padding belongs on the card's own content
(`p-4 sm:p-5`), never on the backdrop that positions it. If you need
breathing room around the centered desktop modal, that's what `sm:p-4` on
the overlay is for — it should do nothing on mobile.

Also standardize `z-40` for every sheet/dialog/drawer overlay. Mixed z-index
(`z-30` vs `z-40`) across sheets is a second source of drift — one sheet can
end up stacking behind another unexpectedly.

### 1b. Width tiers — pick one, don't invent a fourth

| Tier | Class | Use for |
|---|---|---|
| Compact | `max-w-md` | Simple confirm/edit dialogs with few fields (categories, vouchers, promo toggles) |
| Standard | `max-w-lg` | Single-item detail or read view (stock item detail, catalog product detail, customer profile) |
| Wide | `max-w-2xl` | Multi-field entry forms (new order, stock item form, catalog item form) |
| Full (exception) | `max-w-3xl` | Reserved for Order Details only — it's the one panel carrying a status stepper, activity timeline, and full order recap at once. Don't reach for `max-w-3xl` elsewhere; if a new panel feels that dense, that's a sign to trim content, not to copy the width. |

On mobile, width tier is irrelevant — every tier renders `w-full` bottom
sheet, edge-to-edge, per 1a. The tier only matters at `sm:` and up, where it
controls the centered modal's max width.



```
Eyebrow:  text-2xs font-semibold uppercase tracking-[0.14em] text-muted-foreground/70
Title:    text-xl font-semibold leading-tight tracking-tight text-foreground sm:text-2xl
Subtitle: text-xs text-muted-foreground sm:text-sm
Close (X): h-7 w-7 (or h-9 w-9 on the primary close target) rounded-full
           bg-muted text-muted-foreground ring-1 ring-border
```

- No `font-display` for sheet titles — that font is reserved for [wherever
  it's actually meant to be used; if you're not sure, don't use it here].
- Title is never bold-black-only with a tight negative tracking; use the
  tracking-tight + size scale above.

## 3. Section labels (the small uppercase caption above a field or block)

**Always:**
```
text-2xs font-semibold uppercase tracking-[0.14em] text-muted-foreground/70
```

**Never:** `text-xs font-semibold text-foreground` in title case for a
section label — that treatment reads as a value, not a label, and is what
makes forms feel inconsistent field-to-field.

## 4. Section wrapper (a grouped card of related fields)

**Default (neutral group):**
```
rounded-lg bg-card px-3 py-3 ring-1 ring-border/70
```

**Muted/soft group (for a summary strip or read-only recap):**
```
rounded-lg bg-muted/70 px-3 py-2.5 ring-1 ring-border/60
```

Pick one of these two — not `bg-muted` with no ring, not a plain `border`
instead of `ring-1`. The ring is what gives every card the same edge
treatment; a `border` reads slightly differently and breaks the pattern.

## 5. Inputs (text, textarea, number)

```
h-9 rounded-sm border-transparent bg-background/80 px-3 text-xs
outline-none ring-1 ring-border/50
placeholder:text-muted-foreground/70
focus:border-primary/50 focus:ring-2 focus:ring-primary/15
sm:text-sm
```

- `border-transparent` + `ring-1 ring-border/50` — not `border
  border-transparent` with no ring (that renders with no visible edge at
  all until focus, which is the New Order sheet's current bug).
- Textareas: same tokens, `min-h-[64px]`, plus a real `border border-border`
  instead of the ring (textareas are the one exception, matching the
  existing Order Details "Greeting card message" field).

## 6. Select dropdowns

```
h-9 rounded-sm border-transparent bg-card/80 (or bg-background/80) px-3
text-xs shadow-none ring-1 ring-border/50 sm:text-sm
```

Same ring treatment as text inputs. Don't drop the ring on selects while
keeping it on text inputs.

## 7. Buttons

**Primary (solid, dark):**
```
rounded-full bg-foreground px-3 py-1.5 text-xs font-medium text-white
shadow-ios-sm hover:bg-foreground/90
```
(Scale up padding/text size for a full-width footer CTA — e.g. `px-5 py-3
text-sm` — but keep the same shape and shadow language.)

**Destructive (outlined):**
```
rounded-full border border-destructive/30 bg-destructive/5 px-3 py-1.5
text-xs font-medium text-destructive hover:bg-destructive/10
```

**Neutral / disabled-looking (informational pill, not clickable):**
```
rounded-full bg-muted px-3 py-1.5 text-xs font-medium text-muted-foreground
ring-1 ring-border/60
```

**Segmented toggle (e.g. Pickup/Delivery, Catalog/Custom):**
```
Track:  inline-flex rounded-full border border-border bg-foreground/5 p-0.5
Option: rounded-full px-3 py-1.5 text-xs font-medium transition
Active: bg-card text-foreground shadow-ios-sm   (or bg-foreground
        text-background for a stronger active state — pick one per toggle
        group and use it everywhere that toggle pattern repeats)
```

All pill buttons use `py-1.5`, not `py-1`. This is the single most common
drift point — half the buttons in the app are 4px shorter than the other
half because of this.

## 7a. Footer / action bar (every sheet, dialog, drawer with actions)

**Order Details' footer is the reference for every popup in the app —
copy its structure, don't reinvent it per component.**

```
<section className="sticky bottom-0 z-10 flex flex-row flex-wrap items-center
  justify-between gap-2 border-t border-border/70 bg-muted/40 pb-2 pt-2 sm:pb-0">
  <div className="flex items-center gap-2">
    {/* left: secondary/tertiary actions only — Archive, Cancel edit, etc.
        Leave empty (don't remove the div) if there's nothing on the left,
        so the right-side group still gets pushed by justify-between. */}
  </div>
  <div className="flex flex-1 flex-wrap items-center justify-end gap-1">
    {/* Close is always plain text, always immediately left of the primary
        CTA — never a pill, never a chip, never bg-muted/ring: */}
    <button className="inline-flex min-h-10 cursor-pointer items-center
      justify-center px-3 text-sm font-medium text-muted-foreground
      transition hover:text-foreground sm:min-h-0 sm:text-xs">
      Close
    </button>
    {/* Primary CTA is the one solid pill, always rightmost: */}
    <button className="inline-flex min-h-10 cursor-pointer items-center
      justify-center gap-1.5 rounded-full bg-primary px-5 text-sm
      font-medium text-white shadow-ios-sm transition hover:bg-primary/90
      sm:min-h-0 sm:text-xs">
      {/* icon + label, or "Next status: X" + arrow */}
    </button>
  </div>
</section>
```

Rules:
- **Close is text-only, never a pill.** No `rounded-full`, no `bg-muted`,
  no `ring`. It's the plainest thing in the footer so it never competes
  with the primary action for attention.
- **Order matters:** Close always sits directly left of the primary CTA,
  both right-aligned. Don't put Close on the far left or the primary CTA
  on the left — that's what made Customer Profile and Order Details
  disagree before this pass.
- **One primary CTA per footer.** If there's a secondary action (Archive,
  Cancel edit), it goes in the *left* group, styled as plain text/icon+text
  — not another pill fighting the primary CTA on the right.
- Footer always has `border-t border-border/70 bg-muted/40` — a subtly grey
  surface that visually separates it from the white body, never a bare
  footer with no separator, and never a translucent background that lets
  scrolled content bleed through.
- Give the scrollable body above the footer real bottom padding
  (`pb-3` or more) so the last item never crowds the border — a tight
  `py-0.5`-style body is what caused the cramped look in earlier passes.



Use the shared `<StatusChip>` / `<FilterChip>` components from
`src/components/ui/chip.tsx` — never hand-roll a new colored pill with
`rounded-full bg-X/10 text-X px-2 py-0.5`. If the chip tool you need doesn't
support what you're building, extend `chip.tsx`, don't bypass it.

## 9. Spacing rhythm

- Between sections in a scrollable body: `space-y-3` (not `space-y-2`,
  `space-y-4`, or manual `mt-*` on every section — pick the gap-based
  spacing utility at the container level).
- Inside a section, between a label and its field: `space-y-1` to `space-y-1.5`.
- Icon-in-a-circle affordance (source/fulfillment/florist rows):
  `h-8 w-8 rounded-full bg-muted text-muted-foreground` circle, icon sized
  `h-4 w-4` inside it.

## 10. Text color hierarchy

- Primary value / heading: `text-foreground`
- Secondary / caption / label: `text-muted-foreground`
- Tertiary / de-emphasized (e.g. "optional" hints, sub-values):
  `text-muted-foreground/70`

Don't use pure black (`text-foreground` at full weight) for anything that's
meant to read as a label rather than a value — that inversion (bold black
labels, plain gray values) is exactly what makes the New Order sheet feel
different from Order Details.

---

## Before merging any new sheet / dialog / card

- [ ] Section labels are `text-2xs uppercase tracking-[0.14em]
      text-muted-foreground/70`, not bold black title-case text.
- [ ] Every section wrapper has `ring-1 ring-border/*`, not a plain
      `border`, and uses `bg-card` or `bg-muted/70` — not bare `bg-muted`.
- [ ] Every input/select has `ring-1 ring-border/50` on `border-transparent`.
- [ ] Every pill button uses `py-1.5` (not `py-1`) unless it's a full-width
      footer CTA.
- [ ] Status/payment badges use `<StatusChip>` from `chip.tsx`.
- [ ] Header title uses the `text-xl sm:text-2xl tracking-tight` scale, not
      `font-display`.
- [ ] Compare side-by-side against `OrderDetailsPanel.tsx` if anything
      feels like a judgment call.
- [ ] Footer matches §7a: `border-t border-border/70 bg-card`, Close is
      plain text (no pill) sitting immediately left of one solid primary
      CTA, both right-aligned; secondary actions (if any) live in the left
      group.

## Next step

`NewOrderSheet.tsx` is the clearest example of drift today and should be
brought in line with these rules (labels, section wrappers, input rings,
toggle padding, header style). That's a dedicated pass on its own — flag it
as a follow-up task rather than folding it into unrelated feature work, so
the diff stays reviewable.

`StockItemDetailSheet.tsx` and `CustomerProfileDrawer.tsx` have been brought
in line with the §7a footer pattern (this pass). Remaining sheets with
action footers — `StockItemFormSheet.tsx`, `CatalogItemFormSheet.tsx`,
`CatalogProductDetailSheet.tsx`, `CustomerVoucherDialog.tsx`,
`CatalogPromoFeatureDialog.tsx`, `CatalogCategoriesDialog.tsx`,
`StorefrontProductDetailSheet.tsx` — still need the same pass: check Close
is plain text (not a pill), sits left of a single primary CTA, and the
footer uses `border-t border-border/70 bg-card` with adequate body padding
above it.
