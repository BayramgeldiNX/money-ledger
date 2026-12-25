# iPhone 17 Pro design

For the 402 × 874 screen (3x; 62 px safe area at the top, 34 px at the bottom), portrait, light and dark.
The iPhone 16 Pro has the same screen and gets it too. Nothing else does: iPhone 16 (393), the big iPhones (420+),
Android phones and Windows look as before.

All of it is the last block of `src/styles.css`: `@media (min-width: 396px) and (max-width: 419px)` with
`:root[data-os="ios"]`. Light and dark differ only through the `--p17-*` tokens. The extra markup it needs is hidden everywhere else.

- **Top:** in the Home Screen app the page starts with round corners under the black strip (light only).
- **Bottom bar:** three tabs, the +, three tabs. The + is on every screen and no longer covers amounts.
- **Home:** money left, today's food limit on one line, wallets in two aligned columns. Dark keeps its card and ring.
- **Add:** one round ¥ / $ button (a tap switches), an icon grid of the 8 most-used sections of the last 90 days
  (`src/lib/sections.js`) with "All 17" for the rest, and Save with the amount always at the bottom.
  With the keyboard up, a limit warning scrolls with the form instead of covering it.
- **Report:** Income / Saved / Left in one row; bars under the sections in place of the donut (month).
- **Wallets:** "Move money" and "+ Add a wallet" within thumb reach. **Limits:** food left today is the big number.
  **Debts:** the net is the big number.
- **Settings:** a short list; a tap on a row opens it. "Save settings" shows while a row it saves is open or something is unsaved.

Nothing was removed: "Or type it", every payment method, tax and tip, and all report cards are still there.
