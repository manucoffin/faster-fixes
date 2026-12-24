---
"@fasterfixes/widget": patch
---

Fix the automatic Recording dropping the CSS rules a page inserts with `CSSStyleSheet.insertRule`. On a site using styled-components, Emotion or another CSS-in-JS library, a component that rendered for the first time after the Recording started had no style. The rules now reach the page and the Recording, and an invalid rule throws its `SyntaxError` to the page again. If you turned off `insertRule` injection in your library or set `captureRecording` to `false` to work around this, you can revert it.
