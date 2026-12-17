## Design language

* All buttons should have rounded corners (20px).
* Should follow material 3 expressive design.
* I need a clean and very premium looking UI.
* Should match the current app design language.
* Setup/onboarding controls use the shared Bubbly UI entry point:
  `Packages/Shared/Bubbly/Index.js` and `Packages/Shared/Bubbly/Bubbly.css`. Add or
  re-export setup-facing shared controls there instead of creating one-off inputs,
  dropdowns, buttons, selectors, or loaders inside `Packages/Setup`.
* Feels like a macOS native app — no browser chrome, no tooltips, no visible DOM artifacts
* No visible HTML — users should never know it's a web page

## Typography, glass and motion

* Use the original `--font-family` stack throughout, including headings. Keep the
  greeting light at weight 420 and panel titles at 440 with their close letter spacing.
* Keep the lavender background visible through the dock, composer and cards. Use
  `--glass-sheen` over `--glass-fill` and the shared glass shadows in
  `Packages/Shared/Common/Common.css`. Reserve backdrop blur for floating surfaces.
* Use `--color-accent-ink` for text and icons and `--color-accent-solid` behind white text.
* Animate position with transforms. Reveal a conversation as a unit so the time to
  read the latest message stays the same regardless of history length.
* Use a soft top highlight and a short shadow. Keep the glass still as the pointer
  moves. Let only the hovered control respond.
* Give existing controls soft, continuous corners and a gentle spring on release.
  Keep their layout and hit areas stable. Avoid decorative characters.
* Respect both the operating system's reduced motion preference and the app setting.
