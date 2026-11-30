# CelebrateHub design system

Light, warm-neutral UI with one brand colour. Source of truth for code:
`src/theme/colors.ts`, `src/theme/eventThemes.ts`, `src/theme/layout.ts` and the
matching Tailwind tokens in `tailwind.config.js`.

## Principles

- **One accent per screen.** Rani pink (`brand`) marks the main action. Everything else is neutral.
- **Flat, not glowing.** Cards are white with a 1px hairline border. No coloured shadows, glows or blur blobs.
- **Sentence case** for every label, title and button ("Add guest", not "Add Guest"). No ALL-CAPS labels.
- **Plain words.** Customers see "vendor", "enquiry", "booking", never "provider", "lead", "billing engine".
- **No emoji in UI chrome.** Use Feather icons via `AppIcon` / `IconTile`. Emoji are fine inside outgoing share messages (WhatsApp invites).
- **Status is never colour-only.** Always pair a status colour with a text label (`StatusTag`).
- **Minimum text size 12px**, body 14–16px, touch targets ≥ 44px.

## Colour tokens

| Token | Hex | Tailwind | Use |
|---|---|---|---|
| canvas | `#F6F5F2` | `bg-canvas` | Screen background |
| surface | `#FFFFFF` | `bg-surface` | Cards, inputs, sheets |
| surface muted | `#F1EFEB` | `bg-surface-muted` | Icon tiles, subtle fills |
| line | `#E6E3DD` | `border-line` | Card borders, dividers |
| line strong | `#D6D2CA` | `border-line-strong` | Input and secondary-button borders |
| ink | `#18171C` | `text-ink` | Primary text, ink buttons, selected chips |
| ink 2 | `#5F5C66` | `text-ink-2` | Secondary text |
| ink 3 | `#8E8B95` | `text-ink-3` | Hints, timestamps |
| brand | `#D23A5F` | `bg-brand` | Primary button, links, unread dots |
| brand pressed | `#B42E4F` | `bg-brand-pressed` | Pressed primary |
| brand soft | `#FBE9EE` | `bg-brand-soft` | Avatars, selected tiles |
| marigold | `#E9A23B` | `text-marigold` | Ratings / stars only |

Status (bg / text / border):

| Status | Background | Text | Border |
|---|---|---|---|
| success | `#E6F4EC` | `#1E7F55` | `#C5E6D3` |
| warning | `#FDF3DE` | `#8F5D00` | `#F2DDA8` |
| error | `#FCEBEE` | `#C0354F` | `#F5C6D0` |
| info | `#EAF0FC` | `#2D5BBF` | `#C9D7F4` |

Event types only tint small accents (date block, hero icon), see `eventThemes.ts`.

## Components (use these instead of hand-styling)

| Component | File | Notes |
|---|---|---|
| `Screen`, `ScreenScroll`, `ScreenHeader` | `components/ui/layout.tsx` | Page shell, gutters (20px), back button, large titles |
| `Card`, `ListRow`, `SectionHeader` | `components/ui/layout.tsx` | Grouped settings/navigation lists |
| `StatTile`, `Avatar`, `EmptyState`, `LoadingState`, `Notice`, `Divider` | `components/ui/layout.tsx` | |
| `Segmented`, `Chip` | `components/ui/layout.tsx` | Selected chip = ink fill + white text |
| `Button` | `components/ui/Button.tsx` | `primary` (brand), `ink`, `secondary`, `soft`, `ghost`, `danger` |
| `FormInput` | `components/ui/FormInput.tsx` | Label above, 52px height, ink focus border, inline error |
| `Sheet` | `components/ui/Sheet.tsx` | Bottom sheet for short forms |
| `StatusTag` | `components/ui/StatusTag.tsx` | `success`, `warning`, `error`, `info`, `neutral`, `brand` |
| `AppIcon`, `IconTile`, `BrandMark`, `BrandLockup` | `components/ui/pro-icon.tsx` | |
| `GoogleButton` | `components/auth/GoogleButton.tsx` | Full Google sign-in flow |
| `EventCard`, `DateBlock` | `components/events/EventCard.tsx` | |

## Sizes

- Radius: 8 (tags), 12 (inputs, buttons), 16 (cards), 20 (hero panels, sheets).
- Buttons: 38 (sm), 48 (md), 54 (lg).
- Spacing scale: 4, 8, 12, 16, 20, 24, 32.
