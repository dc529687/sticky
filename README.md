# Sticky

A minimalist three-circle Venn diagram sticky-note canvas deployed on Cloudflare Workers at [sticky.dc529687.workers.dev](https://sticky.dc529687.workers.dev).

## Features

- **Soft white Venn canvas**: Serene `#FAF9F6` page with three large, fixed overlapping circles in whisper-soft pastel washes and no clutter, menus, or settings.
- **Pop-up pastel sticky pads**: Click anywhere inside a circle or overlap to open a region-tinted pastel sticky pad, write your thought, and send it off as it shrinks into a compact, readable sticky note where you clicked.
- **Strictly ephemeral per tab**: Every visitor and every new tab starts with its own blank, in-memory board with zero server or browser persistence — closing the tab clears it permanently unless you save a screenshot.
- **Tactile note placement**: Reposition placed sticky notes by dragging them anywhere on the diagram, or click a note to reopen and edit it.
- **Minimal top-right tools**: Only two icons live on the canvas — a **dustpan** to sweep the board clean and a **camera** to download a high-DPI PNG screenshot without the UI buttons.

## Controls

| Input | Action |
| --- | --- |
| Click inside a circle | Pop up a pastel sticky pad |
| `Enter` | Send sticky note onto the diagram |
| `Shift` + `Enter` | Insert a new line |
| `Esc` | Dismiss sticky pad |
| Click placed sticky | Reopen note to edit (clear text to delete) |
| Drag placed sticky | Reposition note on the canvas |
| Dustpan icon | Clear all sticky notes |
| Camera icon | Save high-DPI PNG screenshot |

## Deployment

Deployed to Cloudflare Workers (`npx wrangler deploy`) from the `main` branch.
