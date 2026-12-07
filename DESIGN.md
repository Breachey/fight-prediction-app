---
name: Fight Pix
description: A bold, high-contrast workspace for following UFC cards and making pix with friends.
colors:
  primary: "#2b31b2"
  red: "#e9170d"
  pink: "#f99ead"
  black: "#050000"
  white: "#fcfbfd"
  bg-secondary: "#0d0c0e"
  bg-tertiary: "#171518"
  panel: "#111012"
  control: "#1a181b"
  field: "#080708"
  nav-active: "#1b191c"
typography:
  page:
    fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif'
    fontSize: "2rem"
    fontWeight: 800
    lineHeight: 1.1
    letterSpacing: "0.08em"
  content:
    fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif'
    fontSize: "1.5rem"
    fontWeight: 750
    lineHeight: 1.2
    letterSpacing: "0em"
  section:
    fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif'
    fontSize: "0.8rem"
    fontWeight: 750
    lineHeight: 1.2
    letterSpacing: "0.1em"
  subsection:
    fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif'
    fontSize: "1rem"
    fontWeight: 750
    lineHeight: 1.25
    letterSpacing: "0.02em"
  body:
    fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif'
    fontSize: "1rem"
  fight-display:
    fontFamily: 'Bangers, Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif'
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.15
    letterSpacing: "0.03em"
  fight-weight-alias:
    fontFamily: 'Barlow Condensed, Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif'
    fontSize: "1.6875rem"
    fontWeight: 800
    lineHeight: 1
    letterSpacing: "0.015em"
rounded:
  xs: "4px"
  sm: "8px"
  lg: "12px"
  xl: "16px"
  pill: "999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "20px"
  2xl: "24px"
  3xl: "32px"
components:
  button-default:
    backgroundColor: "{colors.control}"
    textColor: "{colors.white}"
    rounded: "{rounded.sm}"
    padding: "0.625rem 0.875rem"
  button-default-hover:
    backgroundColor: "#242125"
  button-default-active:
    backgroundColor: "{colors.panel}"
  button-sign-in:
    backgroundColor: "{colors.white}"
    textColor: "{colors.black}"
    rounded: "{rounded.sm}"
    height: "44px"
  button-sign-in-hover:
    backgroundColor: "#e9e7ea"
  button-calendar:
    backgroundColor: "{colors.black}"
    textColor: "{colors.white}"
    rounded: "{rounded.xs}"
    padding: "8px 12px"
    height: "44px"
  input-phone:
    backgroundColor: "{colors.field}"
    textColor: "{colors.white}"
    rounded: "{rounded.sm}"
    padding: "10px 11px"
    height: "44px"
  workspace-tab-active:
    backgroundColor: "{colors.nav-active}"
    textColor: "{colors.white}"
    rounded: "{rounded.sm}"
    padding: "7px 4px"
    height: "38px"
  event-status:
    textColor: "{colors.pink}"
  event-poster:
    backgroundColor: "{colors.black}"
    rounded: "{rounded.xl}"
    width: "min(100%, 408px)"
    height: "clamp(360px, 66svh, 552px)"
  fight-card:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.white}"
    rounded: "{rounded.sm}"
    padding: "12px"
---

# Fight Pix Design System

## Overview

**Creative North Star: "Focused event workspace"**

Fight Pix is bold, competitive, and easy to scan. The active event stays in view while players move between making pix, comparing standings, and reviewing highlights. Compact navigation and stable cards make repeated actions predictable during a fight night.

The logo, event posters, fighter imagery, player cards, and custom avatars carry the personality. The dark shell uses clear text, progressive disclosure, and immediate feedback so names, pix, and results stand out. [Fight Pix logo](Client/src/assets/fytpix_400x400.webp)

**Key Characteristics**

- Dark, high-contrast surfaces with compact controls and visible states.
- Red on the left and blue on the right throughout two-sided comparisons.
- Full poster artwork, readable fight cards, and a distinct avatar and player-card layer.

### Design authority

Read and follow this guide before editing client presentation code. Raise any conflict with its rules before implementing a requested change. When references disagree, use this order:

1. The Fight Pix logo, product semantics, and explicit rules in this guide.
2. Shared design tokens and heading classes in [the global stylesheet](Client/src/index.css).
3. Existing component patterns and the [implementation references](#implementation-references).
4. External inspiration for layout and interaction, such as the restraint and progressive disclosure in [Beautiful UI](https://www.beautifului.dev/).

The logo palette, dark-only identity, red-left/blue-right order, accessibility, and product workflows take precedence over external examples and framework defaults.

## Naming and copy

Use **Fight Pix** for the product, **Pix** for the fight-prediction tab, and **Prop Pix** for the side-bet tab. Use **pix** for one or more saved choices in sentences. Capitalize it at the start of a label or sentence, as in “Pix saved,” “Pix accuracy,” and “Pix twin.” Use action verbs such as choose, save, and change when telling players what to do. Apply the same terms to accessibility labels, feedback, and server-generated copy.

The workspace URL uses the stable internal value `view=picks`. Keep technical identifiers compatible with existing links, API clients, and saved data.

## Colors

### Primary

- **Persian Blue** is the right-corner accent and the shared primary color token. Pair it with readable light text or use it as a fill, border, or tint.
- **Burnt Tangerine** identifies the left corner and marks urgent or destructive states in context.

### Secondary

- **Cotton Candy** softens left-side emphasis and also serves as the shared keyboard-focus and selected-event outline color.

### Neutral

- **Black** anchors the dark-only shell. Slightly lighter charcoal tones separate cards, fields, controls, and active navigation.
- **White** carries primary text. Lower-opacity White distinguishes secondary labels and metadata when contrast allows. It also fills the sign-in submit button, paired with Black text.

### Brand palette in CSS

| Logo color | CSS property | RGB |
| --- | --- | --- |
| Cotton Candy | `--color-pink` | `249, 158, 173` |
| Burnt Tangerine | `--color-red` | `233, 23, 13` |
| Black | `--color-black` | `5, 0, 0` |
| Persian Blue | `--color-blue` | `43, 49, 178` |
| White | `--color-white` | `252, 251, 253` |

Use the logo colors or restrained alpha variations. Keep most panels neutral and use accents selectively for emphasis, hierarchy, and state. Keep small text legible by avoiding Cotton Candy or Persian Blue against similarly saturated backgrounds. Use the logo's original colors. [Global styles](Client/src/index.css)

**The Red-Left, Blue-Right Rule.** Keep fighter one and red-corner content on the left and fighter two and blue-corner content on the right. Apply the same ordering to opposing vote columns and comparison lanes at every width. Pair color with labels, icons, position, or visible selection state. [Fight styles](Client/src/Fights.css)

## Typography

The interface uses an Inter-first stack with system sans-serif fallbacks. Reserve display type for established brand moments such as the greeting or logo-adjacent treatments. Size headings to their containers and use the shared heading classes. Where practical, use one `h1` for the page topic and descend through semantic levels according to the document structure.

Use Bangers sparingly for gold fighter nicknames and Barlow Condensed ExtraBold for playful weight-class names like Jockweight. Keep fighter names, official divisions, weight limits, and fight details in the interface sans-serif.

| Role | Shared class | Treatment | Where it appears |
| --- | --- | --- | --- |
| Page | `.app-page-heading` | Heavy, uppercase, wide tracking | Sign-in, Leaderboard, Prop Pix, and Profile |
| Content | `.app-content-heading` | Strong sentence case, normal tracking | Main sections within a view |
| Section | `.app-section-heading` | Compact, muted, tracked uppercase | Events and Upcoming Fights |
| Subsection | `.app-subsection-heading` | Compact, semibold, light tracking | Panel titles and card groups |
| Fight display | `.fighter-nickname` | Bangers Regular with light tracking | Fighter nicknames |
| Fight weight alias | `.fight-weightclass-alias` | Barlow Condensed ExtraBold, uppercase | Playful weight-class names |
| Body | Inherited | Interface sans-serif | Fields, actions, fighter details, and results |

Use concise, action-oriented labels and familiar icons. Give unfamiliar icons tooltips and place validation beside the field or action that needs attention. Let self-explanatory controls stand on their labels. [Heading styles](Client/src/index.css)

## Layout

- **Mobile shell.** Design mobile first. A sticky event header sits above a fluid single-column workspace with 12px content padding. Pix, Prop Pix, Leaderboard, and Highlights sit in the fixed bottom bar. Position it above the device safe-area inset and reserve enough footer space to clear the final action.
- **Desktop shell.** At 900px, a 168px sticky left rail takes over workspace navigation and includes Stats and Profile. The main column uses a maximum width of 1120px with 30px horizontal padding.
- **Workspace context.** Keep notifications, account controls, logout, version, and admin access available without taking attention from the active event. Preserve the selected event and view in `/?event=<id>&view=picks|props|leaderboard|highlights`.
- **Events.** Center one large poster in the horizontal snap carousel. The track runs edge to edge on phones, with neighboring posters peeking in and a 408px maximum width for the active poster. Keep the event heading and season controls above the carousel, with previous and next event controls below it. The event that settles at the center updates the workspace, and browsing keeps the carousel in view. In Pix, the Fight card link jumps to the bouts. Keep the event editor admin-only, collapsed by default, and loaded when needed.
- **Fights.** Keep the two sides balanced and side by side. Display bouts in reverse chronological order, with the main event first and the earliest bout last. Search from the bottom for automatic targeting. On entry, focus the next open bout without a pix. When all pix are submitted and results have started, focus the next unfinished bout. If no result exists and there is no outstanding pix, start at the top of the page. Advance to the next missing pix only after a successful submission. When stats collapse, return the same card to the sticky-header boundary.
- **Spacing.** Use the shared 4px to 32px scale for gaps and padding. Frame repeated items and focused tools and nest cards only where the information hierarchy calls for it. Keep controls, grids, and repeated tiles dimensionally stable across hover and content changes. Use stacking, wrapping, and full-width controls where useful to fit mobile. Use responsive layout constraints and shared text sizes in place of viewport-scaled type. Keep every authenticated route within the viewport and avoid a body minimum width or page-level horizontal scrolling. On branded or object-focused first views, leave enough of the next section visible. [Shell styles](Client/src/App.css) · [Event styles](Client/src/EventSelector.css) · [Fight navigation](Client/src/utils/fightNavigation.js)

## Elevation & Depth

The interface is mostly flat. Dark surface steps and thin full borders separate regular buttons, fields, and cards. Soft shadows lift overlays such as the account menu, pix confirmation toast, and confirmation dialog. The sign-in form has its own shadow for separation from the dimmed fight photograph. The selected fighter's stronger color and shadow are local to that choice. [Shell styles](Client/src/App.css) · [Sign-in styles](Client/src/UserAuth.css) · [Fight styles](Client/src/Fights.css) · [Dialog styles](Client/src/components/ConfirmDialog.css)

Use opaque or transparent fills for ordinary controls and panels. When using a gradient, keep it subtle and blend approved red, blue, black, white, and transparent colors. Keep shadows focused on separation and avoid heavy outer glows on ordinary controls.

## Shapes

Use `--radius-xs` (4px) for utility controls and badges and `--radius-sm` (8px) for standard buttons, fields, and panels. Use `--radius-sm` for new 8px surfaces and keep `--radius-md` as the legacy alias. Reserve `--radius-lg` (12px) and `--radius-xl` (16px) for established large surfaces. Reserve the fully rounded 999px treatment for avatars, switch tracks, compact status chips, and established pill indicators. Use the compact 4px radius for standard event status badges. [Radius tokens](Client/src/index.css)

## Components

### Buttons and fields

Controls are compact and direct, with clear states. The shared button uses a dark fill, standard corners, a thin border, and 150ms color and border transitions. It lightens on hover and darkens on press. The sign-in submit button uses White with Black text, while calendar actions use Black, a light border, and a labeled icon. Use familiar, accessibly labeled icon buttons where the symbol communicates the action clearly, including notifications, save, close, expand, collapse, and navigation.

Use swatches for colors, labeled switches or checkboxes for binary settings, menus for option sets, and inputs, sliders, or steppers for numeric values. The phone field uses a visible label, dark inset fill, and a 44px minimum height. Shared keyboard focus uses a 2px Cotton Candy outline with an offset. Provide visible hover, focus, disabled, loading, empty, error, and success states. Keep pending feedback local and use optimistic updates only when the prior state can be restored reliably. [Global controls](Client/src/index.css) · [Sign-in styles](Client/src/UserAuth.css)

### Navigation and tabs

Use tabs or segmented controls for mutually exclusive views, typically with borderless styling. Workspace tabs use muted labels and a dark selected surface on mobile. Desktop rail links also accent the small icon tile for the active view. Leaderboard periods use neutral text on transparent tabs with a thin active border for state. Keep AI visibility in the footer as one persistent, labeled switch shared by Pix and all leaderboard periods. [Shell styles](Client/src/App.css) · [Leaderboard styles](Client/src/Leaderboard.css)

### Event posters and badges

Frame event artwork from the top and fade its lower edge into Black behind the event name, status, date, venue, and available card times. A selected poster gains a Cotton Candy border and a checkmark while retaining its dimensions. Give artwork-free posters the same metadata on a dark surface. [Event selector](Client/src/EventSelector.jsx) · [Event styles](Client/src/EventSelector.css)

Place the UFC calendar subscription in the signed-in footer. Provide a link that opens a calendar app and a copyable feed URL for the upcoming UFC schedule. [Footer calendar](Client/src/components/FooterCalendar.jsx)

### Fight cards and comparisons

The outer fight card is a dark, bordered panel that holds the bout metadata, two corner choices, and expandable stats. Local red and blue treatments identify the opponents. Selected, completed, and unavailable states have visible feedback alongside the corner colors. Match the same side ordering when showing votes and friend comparisons. Give like and dislike reminders labeled controls in expanded details, a persistent portrait badge when collapsed, and a brief one-shot portrait reaction. [Fight cards](Client/src/Fights.jsx) · [Friend comparison](Client/src/components/EventFriendComparison.jsx)

Show the playful weight-class name first when available. Let players switch between the playful and official names using the name button. Center the bout format directly below it, using “3 Round Bout @ 170 lbs” when both values are available. Put the card position and bout status below the bout format, and show the finish method and round when recorded. Use a championship badge for title bouts and a visible Winner badge on the winning fighter.

Center the bout heading, weight details, and fighter names. Use gold for nicknames. Below 700px, give fight cards a 4px page inset and let portraits fill their corner columns. Cap portrait height on short screens and place portraits beside fighter details when the screen is wide enough. Align matching stat sections across both corners, including when one fighter has a longer name or a nickname. Use green with a directional icon for comparable advantages, and keep neutral measurements, ties, and missing data visually neutral. The last resolved pix for a fighter uses a separate portrait badge with a win or loss label. Portrait cues can play a brief reaction on their first visible appearance. Give the moving icon time to register before it fades, and keep its badge visible with reduced motion.

### Leaderboard

Show event point totals without a point-difference badge. Event totals start at zero. Compare standings immediately before and after the latest completed fight to show event rank movement. Keep completed event, seasonal, and all-time boards stable with refresh on entry, explicit refresh, or bounded revalidation when the view regains focus. Bring the standings into view when opening the leaderboard from workspace navigation. Keep the carousel in view when changing events from it. Give rank and points consistent columns. Let player names and badges wrap beside the avatar, and keep chosen card art behind them with enough darkening for text to stay legible. Keep streak badges and rivalry cues beside the player’s name. Starting at three consecutive correct pix, let a few embers rise from the lower corners of the player's card in short, recurring bursts. Starting at two consecutive incorrect pix, let a few snow flurries drift down from the upper corners in recurring bursts. Stop both effects when the card leaves view or the tab is hidden. Keep the corner tint and streak badge with reduced motion. [Leaderboard](Client/src/Leaderboard.jsx) · [Leaderboard styles](Client/src/Leaderboard.css)

### Prop Pix

Bring Prop Pix into view when opened from workspace navigation. Keep the carousel in view when changing events from it. Use one bet column on phones and two on wide screens. Put the question and wager first, show answer choices directly on each card, and give the player a separate action to lock in their pix. Keep group votes in a disclosure after the player has voted. Show the outcome and personal result together in Results, and confirm before canceling a bet. [Prop Pix](Client/src/components/PropPix.jsx) · [Prop Pix styles](Client/src/components/PropPix.css)

### Avatars and player cards

Player-selected colors and restrained motion belong to the avatar. Keep its connected, mouthless silhouette and restrained offset shadow. Render configurable accents above patterns in their selected colors. Use the avatar configuration and renderer as the source for supported silhouettes, patterns, expressions, colors, proportions, and motion. Let avatars stand on their own in lists. Player-card art may keep its intended background.

Use a slow drift, occasional blink, and brief contextual reactions where motion adds meaning. Keep streak effects at the card perimeter. Keep Pix twin and nemesis reactions occasional and non-blocking. Reduce motion in dense lists and honor `prefers-reduced-motion` so identity and state stay legible. Keep the player-card picker compact and mobile-first, with two columns where space allows and visible cues for selected, available, and locked cards. Load card choices and unlock details when the picker opens. Apply a selection immediately and restore the prior state if saving fails. [Avatar configuration](Client/src/utils/avatarConfig.js) · [Avatar](Client/src/components/SquidAvatar.jsx) · [Avatar styles](Client/src/components/SquidAvatar.css) · [Player-card picker](Client/src/components/PlayerCardSelector.jsx)

### Motion, imagery, and performance

- Limit interface motion to purposeful changes in opacity, color, and small positions, normally 120–180ms. Selectively enable continuous avatar motion, keep it inexpensive, and honor reduced-motion preferences.
- Use recognizable real or generated bitmap imagery when users need to inspect a subject, product, venue, person, or event. Show enough detail to identify the subject. Give images explicit dimensions or a stable aspect ratio, use optimized variants, and lazy-load images below the fold.
- Mount and fetch only the active workspace view. Load Prop Pix, Leaderboard, and Highlights when opened. Keep cached content visible during revalidation and use stable skeletons on the first load.
- Pause notification and leaderboard polling while the document is hidden. Poll an unfinished event leaderboard only while that view is visible. Public responses may use session-backed stale-while-revalidate caching. Keep personalized responses in memory and clear them on logout. [Shell](Client/src/App.jsx) · [Polling policy](Client/src/utils/pollingPolicy.js) · [API cache](Client/src/utils/apiCache.js)

### Implementation references

| Area | Source |
| --- | --- |
| Logo and global tokens | [Logo](Client/src/assets/fytpix_400x400.webp), [Global styles](Client/src/index.css) |
| Mobile and desktop shell, workspace state, footer switch | [Shell](Client/src/App.jsx), [Shell styles](Client/src/App.css), [Workspace state](Client/src/utils/workspaceState.js) |
| Event strip, poster fallbacks, status, and summary | [Event selector](Client/src/EventSelector.jsx), [Event styles](Client/src/EventSelector.css) |
| Fight cards, targeting, and anchored stats | [Fight cards](Client/src/Fights.jsx), [Fight styles](Client/src/Fights.css), [Fight navigation](Client/src/utils/fightNavigation.js) |
| Leaderboard controls and player presentation | [Leaderboard](Client/src/Leaderboard.jsx), [Leaderboard styles](Client/src/Leaderboard.css) |
| Stats and profile | [Highlights](Client/src/HighlightsPage.jsx), [Highlights styles](Client/src/HighlightsPage.css), [Profile](Client/src/ProfilePage.jsx), [Profile styles](Client/src/ProfilePage.css) |
| Prop Pix | [Prop Pix](Client/src/components/PropPix.jsx), [Prop Pix styles](Client/src/components/PropPix.css) |
| Avatar configuration, rendering, and editing | [Avatar options](Client/src/utils/avatarConfig.js), [Avatar](Client/src/components/SquidAvatar.jsx), [Avatar styles](Client/src/components/SquidAvatar.css), [Customizer](Client/src/components/AvatarCustomizer.jsx), [Customizer styles](Client/src/components/AvatarCustomizer.css) |
| Player cards and selection | [Player card](Client/src/components/PlayerCard.jsx), [Player card styles](Client/src/components/PlayerCard.css), [Picker](Client/src/components/PlayerCardSelector.jsx), [Picker styles](Client/src/components/PlayerCardSelector.css) |

## Do's and Don'ts

### Do

- **Do** keep red on the left and blue on the right in every two-sided fighter, vote, or comparison layout.
- **Do** give focus, selection, availability, and results a visible cue beyond color.
- **Do** keep posters fully contained, controls dimensionally stable, and the last action clear of fixed navigation.
- **Do** reuse the logo palette, shared heading styles, and compact radius tokens.

### Don't

- **Don't** use cyan, aqua, neon, or fluorescent accents or make purple or violet a core color, dominant gradient, primary button color, or main background. Reserve yellow, gold, lime, and generic orange for established context-specific uses rather than default accents.
- **Don't** add decorative accent rails, edge strips, corner bars, or asymmetric borders unless explicitly requested. Avoid tab arcs, curved or thick decorative underlines, and capsule text buttons. Use labels, restrained surface contrast, and thin full borders for state.
- **Don't** add dominant purple or blue gradients, rainbow effects, decorative orbs, floating circles, or abstract gradient blobs. Keep selected-fighter glows and avatar effects local and avoid large-area backdrop blur on routine surfaces.
- **Don't** add hover scaling, cascading entrances, routine count-up animation, continuous glows or pulses, or broad `transition: all` rules.

### Review checklist

Before completing a visual change, verify that:

- The logo palette, corner order, shared heading hierarchy, and radius tokens are respected. Confirm any documented brand exception.
- Text and controls fit at mobile and desktop widths. Sticky headers and bottom navigation clear scroll targets and final actions.
- Posters remain fully visible and their status labels fit within narrow tiles.
- Hover, focus, disabled, loading, empty, and error states are legible. Reduced-motion mode preserves meaning and usability, including for avatars.
- Only the active secondary workspace view mounts and fetches data.
- Relevant client lint and build checks pass. Inspect the rendered result or a screenshot for meaningful layout changes.
