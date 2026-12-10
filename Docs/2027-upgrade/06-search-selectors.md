# Search selectors and scrollbars

Completed locally on 11 Dec 2026. This change refines the search interface shown in the supplied screenshot.

## Design and implementation

The Search in, Category, Status, category-specific filter and Sort controls now share `ThemedSelect`. Ivory panels, burgundy hairlines and chevrons, warm hover/selection surfaces, explicit checkmarks and grouped headings replace the platform's generic blue-highlighted menus. The category picker includes a filter field and an option count.

Menus are positioned within the viewport, flip above the control when appropriate, and use available screen space on small viewports. A native popover puts them above the search dialog's clipping boundary. A CSS fallback is included for browsers without the Popover API; browser acceptance was performed in Edge, not legacy browsers.

Both the search results and option lists use an opt-in `hub-scrollbar` style: slim rounded burgundy thumbs, transparent tracks and no arrow buttons. Standard scrollbar properties cover Firefox; WebKit pseudo-elements provide the Chromium treatment. Existing intentionally hidden rails and unrelated forms are unchanged. The controls inherit the current light/dark tokens and use system colours in forced-colour mode.

The selection semantics, permitted categories, record filters, queries and RLS were not changed. Category values were compared with the native-selector baseline for both tested roles. No dependency or database migration was added.

## Keyboard and interaction

- Arrow keys open/explore choices; Enter or Space selects.
- Home/End and typeahead work for compact selectors.
- The category filter matches words in option labels, groups and descriptions.
- Escape closes the picker and restores its trigger, leaving the search dialog open.
- Tab/Shift+Tab close the picker and move to the next/previous search control.
- Outside clicks dismiss the picker. Scrolling the containing dialog dismisses it, while scrolling the options keeps it open.
- Selected options remain visible during keyboard movement without scrolling the whole dialog.

## Verification

| Check | Result |
| --- | --- |
| Node suite | 50 passed |
| Type-check and production build | Pass |
| Full lint | No errors; 14 existing warnings |
| Admin and volunteer category values | Match the native baseline exactly |
| All five selector types | Selection tested |
| Keyboard, filtering, typeahead, nested Escape, Tab and outside click | Pass |
| 390px, 768px and 1280px viewports | Picker stays inside the viewport |
| Light/dark axe checks | Zero violations in tested dialogs |
| Forced colours | Captured and inspected; system-colour styling retained |
| Scrollbars | 8px WebKit track and hidden arrow buttons verified; screenshots captured with headless scrollbar hiding disabled |
| Existing search journeys | Pass, including filters, failed-network retry and settings navigation |

The before/after images use synthetic local accounts. They are interface evidence, not hosted Auth/RLS or real-device certification. Six focused before captures complement the previously committed full route baseline; ten after captures cover the two roles, three widths, dark mode and forced colours. The updated broader search journey images remain under the previous search evidence directory.

Intentional visual differences are confined to the search controls, their option panels and the search scrollbars. The application shell, sidebar, other forms, typography and data access are unchanged.

- [Desktop category picker](../../artifacts/2027-upgrade/search-selectors/after/admin-1280.png)
- [Mobile category picker](../../artifacts/2027-upgrade/search-selectors/after/admin-390.png)
- [Dark mode](../../artifacts/2027-upgrade/search-selectors/after/admin-dark.png)
- [Browser results](../../artifacts/2027-upgrade/search-selectors/after/results.json)

Reproduce with a fixture build (`node scripts/2027/search-preview.mjs --build`), then `node scripts/2027/run-search-validation.mjs selectors-after` and `node scripts/2027/run-search-validation.mjs journeys`. Run `npm run build` afterward to restore the normal production build configuration. Nothing was deployed or changed on the hosted system.

Implementation references: [WAI-ARIA combobox pattern](https://www.w3.org/WAI/ARIA/apg/patterns/combobox/), [Popover API](https://developer.mozilla.org/en-US/docs/Web/API/Popover_API), [scrollbar colours](https://developer.mozilla.org/en-US/docs/Web/CSS/scrollbar-color).
