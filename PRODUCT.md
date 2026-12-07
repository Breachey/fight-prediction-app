# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Fight Pix is built first for friends who follow UFC together. They make pix before and during an event, check how their group is doing as results come in, and revisit the card afterward. Event admins maintain the lineup and record results so the group can follow the same card.

## Product Purpose

Make every UFC card a chance for friendly competition. Fans can choose fight winners, see where their friends agree or disagree, and follow how each result changes the standings. A completed card gives the group a recap and adds to each player's season and all-time record.

## Positioning

Fight Pix brings fight predictions and friend comparisons into the same event workspace. A head-to-head comparison shows the points gap, shared and opposing pix, and which remaining fights could change the outcome. A friend's pix becomes visible after the viewer saves their own pix for that fight or the result is complete. After the card, a friends-only podium, awards, and a fight-by-fight standings replay give the group a record of how it went.

## Operating Context

- Before the event, browse the card, inspect fighter details, and save pix for fight winners. Fans can subscribe to the UFC calendar to keep track of upcoming events.
- As fights finish, check results, compare pix with a friend, and follow the event leaderboard. The selected event stays in context as users switch among Pix, Prop Pix, Leaderboard, and Highlights.
- After the event, revisit the recap and compare performance across events, seasons, and all time. Participation unlocks collectible player cards, and players can customize their avatars.

## Capabilities and Constraints

- The event catalog covers UFC. Players sign in with a phone number. Admin access covers fight-card imports, cancellations, result entry, and event finalization.
- Community and AI pix are available for comparison. One persistent AI visibility preference applies to Pix and the leaderboards.
- Prop Pix is the event workspace for group-created side bets and their outcomes. Fight-winner pix and leaderboard standings remain the core event workflow.

## Brand Commitments

Use the public-facing name **Fight Pix** and the existing logo. The [Fight Pix design system](DESIGN.md) governs presentation, including the logo palette and red-left/blue-right corner order. Call the fight-prediction tab **Pix** and the side-bet tab **Prop Pix**. Use **pix** for saved choices in player-facing copy.

## Evidence on Hand

- The [README](README.md) describes the existing workflows, calendar subscription, and event data sources. Historical fight-card exports are in [Server/scraper/fight_cards](Server/scraper/fight_cards/).
- The [client logo](Client/src/assets/fytpix_400x400.webp) and the current [friend comparison](Client/src/components/EventFriendComparison.jsx) and [event recap](Client/src/components/EventRecap.jsx) provide working references for the brand and social experience.

## Product Principles

- Make it easy to find the next fight that needs a pix and confirm that the pix was saved.
- Protect independent pix so friends can compare them fairly.
- Make it easy to see where friends disagree and how the remaining fights could change their standings.
- Give every card a useful conclusion through results and recaps, and let each card contribute to a longer record of participation.

## Accessibility & Inclusion

Support use on phones and desktops. Keep controls labeled and keyboard focus visible. Communicate states such as selected, available, and locked with more than color, and respect reduced-motion preferences.
