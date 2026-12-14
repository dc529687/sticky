# sticky

An ephemeral, minimalist three-circle Venn diagram canvas for dropping pastel sticky-note thoughts.

- **Blank slate per tab**: Every visitor and every new tab gets its own independent, in-memory board with zero server or browser persistence. Closing a tab clears it permanently unless you save a screenshot.
- **Minimal interface**: Just a soft white page, three overlapping circles, a **clear** dustpan icon, and a **screenshot** camera icon in the top right.
- **Tactile pastel stickies**: Click anywhere inside a circle (or overlap) to pop up a pastel sticky pad, write your thought, and send it off onto the diagram.

## Local Preview

```bash
python3 -m http.server 8787 --directory public
```

Then open `http://localhost:8787`.

## Live

Deployed on Cloudflare Workers at `https://sticky.dc529687.workers.dev`.
