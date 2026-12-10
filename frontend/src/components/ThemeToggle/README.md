# Theme Toggle

## Feature summary

The theme toggle gives visitors a way to switch between light and dark appearance throughout the forum. It is mounted at the app level, so it remains available on the landing page, sign-in and reset-password pages, and the forum pages.

The floating button stays at the bottom-right of the viewport.

### Landing page

**Light mode**

![Landing page in light mode](./screenshots/landing-light.png)

**Dark mode**

![Landing page in dark mode](./screenshots/landing-dark.png)

### Sign-in page

**Light mode**

![Sign-in page in light mode](./screenshots/sign-in-light.png)

**Dark mode**

![Sign-in page in dark mode](./screenshots/sign-in-dark.png)

## Behavior and implementation

- Clicking the button switches the page theme immediately.
- The preference is saved in `localStorage` under the `theme` key and restored on the next visit.
- When no preference has been saved, the initial theme follows the operating system's `prefers-color-scheme` setting.
- The active theme is exposed as `data-theme` on the document root; shared color and surface tokens are defined in `../../index.css`.
- The button is available to keyboard and screen-reader users, with an accessible label and pressed state.

## Relevant files

- `ThemeToggle.jsx` — button state, theme application, and preference persistence.
- `ThemeToggle.module.css` — floating button appearance and responsive positioning.
- `../../App.jsx` — app-wide mounting so the toggle is available on every route.
- `../../index.css` — light and dark theme design tokens.
