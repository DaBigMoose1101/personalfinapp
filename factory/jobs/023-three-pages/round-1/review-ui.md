VERDICT: PASS

**Required changes**

None.

**Suggestions** (non-blocking)

1. packages/web/src/styles.css, `nav a`: the links keep the browser's underline, so the current page shows an underline with a 3px border close under it, and the other two look much like it. `text-decoration: none` would make the bottom border a clearer marker (bold weight and border still mean it isn't color alone).
2. packages/web/src/styles.css, `nav a`: the 0.5rem side padding indents "Home" from the app name above it. `nav ul { margin-left: -0.5rem; }` would line them up.
3. packages/web/src/styles.css, `header`: on wide screens the name and nav sit at the far left while `main` is a centred 48rem column. Giving the header's content the same column would tie the nav to the page. The name's position is older than this change, but the nav makes the gap more noticeable.

Checked by reading the markup and CSS. My headless Firefox screenshot produced no image, so I did not check the rendering myself; build.md reports a 320px, light and dark browser check.
