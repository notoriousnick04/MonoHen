# MonoHen

Minimal PS4 12.00 GoldHEN host.

Live: https://notoriousnick04.github.io/MonoHen/

Uses the Wobkot + Lapse chain and GoldHEN from [WebKitty](https://github.com/ArabPixel/WebKitty). AGPL-3.0 — see `LICENSE`.

## Themes

Seven built-in themes, selectable from the topbar. The default is **Glyph**, the Nothing OS palette from [glyph-rice](https://github.com/notoriousnick04/glyph-rice): black, white dots, one red. The choice is kept in `localStorage` and works offline with the rest of the AppCache.

Add a theme by appending an `html[data-theme="id"]` variable block to `themes.css` and an entry to `THEMES` in `app.js`. The wordmark uses a subset of [Doto](https://github.com/oliverlalan/Doto); its OFL license is in `fonts/OFL.txt`.
