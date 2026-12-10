# KARO brand assets

- Original supplied image: `karo-original.png` in this directory.
- Corrected transparent logo: `../../public/branding/karo-logo.png` (1881 × 836 PNG).
- Browser icon: `../../public/branding/favicon.svg`.
- Shared logo component: `../../src/BrandLogo.jsx`.
- Brand styles: `../../src/branding.css`; administrator workspace styles: `../../src/admin-theme.css`.

The corrected logo contains exactly four aces, one of each suit: black spade, pink heart, black club and pink diamond. It was edited with the built-in imagegen tool, then copied into the project. No external publishing was performed.

The primary public-site action color is `#d00063` with white text. The supplied bright pink is retained in the logo. The administrator workspace uses a quieter `#bf165b` for primary actions, neutral gray surfaces, slate text, a white sidebar and neutral selection with a narrow pink indicator. Green communicates confirmed/active states, amber indicates pending work and red indicates errors. Compact table spacing is retained, with alternating row backgrounds and sticky action controls during horizontal scrolling. The dashboard provides direct shortcuts for availability requests, unsettled lessons and the student list.

## Final imagegen prompt

Use case: precise-object-edit. Edit target: provided KARO driving school logo. Preserve the original identity very closely: slanted bold black KARO wordmark, Polish subtitle exactly 'SZKOŁA JAZDY', hot pink crown and speed strokes, black/hot pink racing chequerboard. Correct the fan of playing cards on the right: there MUST be EXACTLY FOUR cards total, representing the four different aces, one each: black spade ace A♠, hot pink heart ace A♥, black club ace A♣, hot pink diamond ace A♦. Remove the duplicate fifth card. Each card's small corner suit and large central suit MUST match each other. The fourth ace is a DIAMOND, not another spade or club. Keep cards white opaque with black outlines, fan layout, crisp flat graphic aesthetic. Preserve the wordmark and crown proportions. No new words, no additional cards or symbols. Deliver one wide tightly framed logo, minimal transparent margins, actual transparent background outside the logo; white card interiors must remain opaque. Final asset intended for website header and login. High resolution, sharp clean edges. Save a local output file and return its path.

## Visual preview

While Vite runs, `/tests/preview-admin.html` is an isolated visual fixture for administrator layout checks. It uses fictional data and intercepts API requests; writes are disabled. It is not part of the production build. The public page and administrator fixture were checked at desktop and phone widths.
