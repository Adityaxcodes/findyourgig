# Design Context & Typography

## Typography

### Master Font (Primary / Display)
- **Name**: Futura Bold
- **Font Stack**: `"Futura-Bold", "Futura", "Century Gothic", "Trebuchet MS", sans-serif`
- **Tailwind Classes**: `font-display`
- **Usage**: Headings, branding, card titles, key statements.
  > **Note**: Futura is built-in on macOS and iOS. If you have a custom font file (e.g. `Futura-Bold.ttf` or `Futura-Bold.woff2`) for cross-platform rendering (Windows/Android), place it in `client/src/app/` and let me know so we can wire it up with `next/font/local`.

### Secondary Font (Body)
- **Name**: Poppins
- **Weights**: 400 (Regular), 500 (Medium), 600 (SemiBold), 700 (Bold)
- **Source**: Google Fonts
- **Font Stack**: `'Poppins', system-ui, sans-serif`
- **Tailwind Classes**: `font-sans`, `font-body`
- **Usage**: Body copy, descriptions, nav links, buttons.
