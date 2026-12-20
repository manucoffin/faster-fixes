---
"@fasterfixes/core": patch
"@fasterfixes/widget": patch
---

Fix the Widget not starting when the browser blocks site data. Reading the Reviewer token threw on `localStorage`, so neither an invited Reviewer nor a visitor of an Open origin got a Widget, and the token stayed in the URL. The Widget now starts, and the Reviewer is recognised for as long as the page is open.
