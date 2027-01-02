---
name: Fieldbook Spec — Blog Asset Design Language
description: Theme-independent visual system and AI production guide for technical diagrams, post covers, and Open Graph cards on byoverhaul.com.
scope: blog-assets
theme_independent: true
delivery: Tiptap CMS + self-hosted RustFS
---

# Blog Asset Design Guide: Fieldbook Spec

## 1. Strategy & Creative North Star

**Creative North Star: "The Editorial Drafting Plate"**

Every visual on the `byoverhaul.com` blog—whether explaining distributed systems, backend performance, or AI agent architectures—belongs to one consistent visual family: a **warm, tactile 2D orthographic drafting plate**. It borrows the schematic clarity of interactive engineering notebooks (`learnsystem.design`) and enforces Swiss editorial restraint so AI-generated diagrams stay crisp, legible, and repeatable across dozens of posts.

### Why Theme-Independent?

The site ships four distinct public themes (`terminal`, `cutaway`, `ruko`, and `sawah`), each with light and dark modes, and the live theme can change in the admin without a rebuild. Blog imagery **must never depend on the active site theme**:

1. **One RustFS URL per asset:** Tiptap stores one `src` per image node. Dual light/dark variants double asset generation, storage, and QA while breaking in RSS readers and social previews that ignore site CSS.
2. **Self-contained figure-ground separation:** Every diagram sits on an **opaque, hairline-framed warm paper plate** (`#FAF7F2` with a `1px` `#DDD5C7` frame). On dark themes (`cutaway`, `terminal` dark, `ruko` night, `sawah` night), it reads like a clean printed specimen plate; on light themes, the warm paper ground and frame separate it crisply from the page without needing drop shadows or theme CSS overrides.
3. **Never ship transparent diagram canvases:** Transparent backgrounds immediately fail contrast on `terminal` Carbon, `cutaway` Slate, `ruko` Indigo Night, and `sawah` Deep Teal.

---

## 2. AI Production Pipeline & File Formats

### Code-First AI over Diffusion Images

**Do not use raster image generators (FLUX.2, Midjourney, Nano Banana) or AI video/GIF tools to generate technical diagrams.** Diffusion models warp parallel strokes, hallucinate 10px monospace labels, drift off exact HEX tokens, and create heavy, blurry looping GIFs (300 KB–2 MB).

Instead, use a **Code-First AI pipeline**: an LLM authors **self-contained `.svg` files** against the locked tokens and primitives in this guide, then uploads them to **RustFS** for embedding in Tiptap.

### Format Matrix

| Asset Type | Authoring Source | Upload Format (RustFS) | Dimensions / `viewBox` | Motion |
| --- | --- | --- | --- | --- |
| **In-article diagram (standard 16:9)** | LLM-generated standalone `.svg` | `.svg` (4–18 KB) | `0 0 736 414` | Single-channel CSS `@keyframes` |
| **In-article diagram (deep stack 16:10)** | LLM-generated standalone `.svg` | `.svg` (5–22 KB) | `0 0 736 460` | Single-channel CSS `@keyframes` |
| **In-article inline strip (~2.6:1)** | LLM-generated standalone `.svg` | `.svg` (3–10 KB) | `0 0 736 280` | Optional single-channel CSS |
| **Blog cover / hero banner (2:1)** | LLM-generated `.svg` (or HTML→WebP) | `.svg` or `@2x .webp` (`1472×736`) | `0 0 1200 600` | Static (or subtle flow if `.svg`) |
| **Open Graph social card** | HTML/SVG template rendered via headless Chromium / Resvg | **`.png`** (required by X, LinkedIn, Slack, Discord) | `1200×630` (`1.905:1`) | Static only |

> **Why standalone `.svg` inside `<img src="https://...">` works:**
> Modern browsers execute embedded CSS `@keyframes` and honor `@media (prefers-reduced-motion: no-preference)` inside an `.svg` loaded via `<img>`, while completely blocking JavaScript—making it XSS-safe for CMS content, infinitely sharp on Retina displays, and 20×–100× lighter than a GIF.

### When Raster Image AI Is Allowed (Rare Exception)

If a post cover ever calls for an editorial illustration (e.g., an abstract metaphor rather than a technical schematic), generate **textless artwork only** with FLUX.2/Nano Banana, crop it cleanly inside a Fieldbook framed plate, and overlay all titles, labels, and callouts programmatically in SVG/HTML before exporting to `@2x .webp` or `.png`. Never let an image generator render typography or diagram arrows.

---

## 3. Color System & Chromatic Restraint

Every text/label color below is verified against **WCAG 2.1 AA (≥ 4.5:1)** on the `#FAF7F2` Warm Paper ground and `#FFFFFF` Card White surfaces.

### Surface & Structural Tokens

| Token | Hex / Value | Contrast on Paper | Role |
| --- | --- | --- | --- |
| `--fb-paper` | `#FAF7F2` | — | Opaque plate canvas (mandatory root `<rect>`) |
| `--fb-card` | `#FFFFFF` | — | Default neutral component face (services, nodes) |
| `--fb-bay` | `#F1ECE2` | — | Recessed container / cluster / host boundary |
| `--fb-frame` | `#DDD5C7` | — | `1px` outer plate border & internal dividers |
| `--fb-grid` | `rgba(31, 26, 20, 0.12)` | — | `12px` dot-grid drafting background (`r="0.9"`) |
| `--fb-shadow` | `rgba(70, 48, 26, 0.20)` | — | Hard `+3px, +3px` offset shadow (`.sh`) — never blurred |
| `--fb-ink` | `#1F1A14` | `16.16:1` (AAA) | Primary strokes (`1.5px`), node titles, leader dots |
| `--fb-ink-muted` | `#5E554A` | `6.84:1` (AA) | Captions, `FIG.` index, secondary annotations |

### Signal & Semantic Accents

Each semantic role pairs a **full-strength stroke/label hue** with a **matching pastel node fill** (keeping `#1F1A14` ink at `≥ 14.7:1` AAA inside every tinted box).

| Role | Stroke & Label Hex | Contrast on Paper | Tinted Fill Hex | Use For |
| --- | --- | --- | --- | --- |
| **Active Signal (Flow)** | `#B84A0E` (Burnt Vermilion) | `4.88:1` (AA) | `#F8ECE4` | **Primary animated path**, focal packet, key takeaway callout |
| **Compute / Storage** | `#2E5FA1` (Drafting Cobalt) | `6.01:1` (AA) | `#EBF1F9` | Application servers, databases, API gateways, deterministic services |
| **Cache / Healthy / Hit** | `#1F6E4E` (Field Green) | `5.78:1` (AA) | `#E8F4EE` | Cache hits, verified states, optimal path, throughput gains |
| **Queue / State / Limit** | `#9A6608` (Ochre Gold) | `4.59:1` (AA) | `#F9F1E1` | Message queues, buffers, rate limits, pending work, context windows |
| **Error / Eviction / Bottleneck** | `#B63A2B` (Terracotta Red) | `5.41:1` (AA) | `#F9EAE8` | Cache eviction, timeouts, dropped requests, overloaded nodes |
| **AI / Probabilistic / Vector** | `#74447E` (Muted Plum) | `6.85:1` (AA) | `#F2EBF4` + hatch | LLMs, embedding models, vector indexes, agent reasoning steps |

### Named Color Rules

1. **The 75 / 20 / 5 Chromatic Restraint Rule:** At least **75%** of every diagram must remain neutral (`#FAF7F2` paper, `#FFFFFF` card, `#F1ECE2` bay, `#1F1A14` ink). Use **at most 2–3 semantic accents** in any single diagram—never all five at once. Reserve **Burnt Vermilion (`#B84A0E`)** strictly for the one active flow or focal lesson (~5% of area).
2. **No Color-Only Encoding (WCAG 1.4.1):** Color never carries meaning alone. Pair semantic hues with a second cue:
   - Active flow = Burnt Vermilion **+ animated dashed stroke**
   - AI / probabilistic node = Muted Plum **+ 45° diagonal micro-hatch**
   - Evicted / failed state = Terracotta Red **+ dashed border or `×` mark**
   - Storage = Cobalt **+ cylinder geometry**

---

## 4. Typography & Font Isolation

### Typefaces (All SIL Open Font License 1.1)

- **Technical Labels, Callouts, Metrics & Captions (Primary inside diagrams):**
  - Rendered exports (PNG/WebP/OG): `'JetBrains Mono', ui-monospace, 'SF Mono', Menlo, Consolas, monospace`
  - Standalone `<img src="...svg">`: `ui-monospace, 'SF Mono', Menlo, Monaco, Consolas, monospace`
- **Display Titles (Post Covers & Open Graph Cards only):**
  - Rendered exports: `'IBM Plex Sans', system-ui, -apple-system, 'Segoe UI', sans-serif`

> **Production Catch — SVG Font Isolation inside `<img>`:**
> Browsers block external `@font-face` and Google Font requests inside an `.svg` loaded via `<img src="...">` for privacy/sandboxing. Therefore:
> - **In-article standalone `.svg` files** MUST rely on the clean OS monospace stack (`ui-monospace, 'SF Mono', Menlo, Consolas, monospace`) and leave **~15% horizontal text breathing room** so minor metric differences across macOS/Linux/Windows never clip labels.
> - **Covers & `1200×630` OG cards** render through a local headless export step (Playwright/Chromium or Resvg) where bundled `IBM Plex Sans` + `JetBrains Mono` load cleanly and bake into `.png` / `.webp`.

### Type Scale

| Role | Size | Weight | Case & Tracking | Color |
| --- | --- | --- | --- | --- |
| **Plate Index (`FIG. 01`)** | `10px` | `700` | Uppercase, `+0.08em` | `#B84A0E` or `#5E554A` |
| **Plate Caption** | `11px` | `500` | Lowercase (`topic · takeaway`) | `#5E554A` |
| **Node Primary Label** | `11.5px`–`12px` | `600` | Title or lowercase technical term | `#1F1A14` |
| **Node Sub-label / Spec** | `9.5px`–`10px` | `400` | Lowercase (`p99 42ms`, `k=5`) | `#5E554A` |
| **Callout Annotation** | `10px` | `500` | Lowercase, 1–4 words max | `#1F1A14` (or semantic hue) |
| **Cover / OG Headline** | `44px`–`52px` | `700` | Sentence case, `-0.025em`, `1.12` leading | `#1F1A14` |
| **Cover / OG Eyebrow** | `13px` | `600` | Uppercase, `+0.1em` | `#B84A0E` |

### Copy Discipline Inside Diagrams

- Keep every node label to **1–3 words** (`load balancer`, `reranker`, `pgvector`).
- Keep callout annotations to **1–4 words** (`hit 94%`, `evict oldest`, `tool call`).
- Never put full explanatory sentences inside a diagram; explain in the surrounding article prose or `<figcaption>`.

---

## 5. Layout, Grid & Aspect Ratios

All four site themes cap blog article prose at **`46rem` (`736px` at 16px root)** ([BlogPost.astro:119](/home/overhaul/Personal/me/web/src/themes/terminal/BlogPost.astro:119)). Designing diagram `viewBox` coordinates natively at **`736px` width** guarantees `1:1` stroke fidelity on desktop—a `1.5px` SVG stroke actually renders at `1.5px` CSS pixels without awkward downscaling.

### Standard Plate Anatomy (`736 × 414`)

```text
+-------------------------------------------------------------------+
| [16px safe padding]                                               |
| FIG. 01  ·  least connections · route to the shortest queue       |  <- 28px header rail
| ----------------------------------------------------------------- |  <- optional hairline
| . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . |
| .                                                               . |
| .   [Input] ---> [Component A] ====> [Component B] ---> [Out]   . |  <- 12px dot-grid stage
| .                     |                    ^                    . |     (min 24px gutters)
| .                  callout              callout                 . |
| .                                                               . |
+-------------------------------------------------------------------+
  ^ 1px #DDD5C7 outer frame, rx="8", opaque #FAF7F2 fill
```

### Spatial & Alignment Rules

1. **Snap to the `12px` grid (or `4px` sub-grid):** Place box origins (`x`, `y`) and dimensions (`width`, `height`) on multiples of `4px` so connectors align horizontally and vertically without jagged 1px kinks.
2. **Reading direction:**
   - **Left → Right** for request lifecycles, data pipelines, and agent loops.
   - **Top → Bottom** for architectural layers, protocol stacks, and call hierarchies.
   - **Side-by-Side Split** (two recessed `#F1ECE2` bays with a vertical dashed divider) for *Before vs. After*, *Naive vs. Optimized*, or *Sync vs. Async* comparisons.
3. **Breathing room:** Maintain at least **`24px` whitespace** around every major node cluster and **`16px` safe margin** inside the plate border. Never let text touch a border or cross a flow arrow.
4. **Node budget:** Aim for **3–7 primary nodes** per diagram. If a concept needs 12+ boxes, split it into two sequential figures (`FIG. 01` overview, `FIG. 02` zoom-in).

### Cover Banner (`1200×600`) & Open Graph Card (`1200×630`)

- **Split asymmetric layout (60 / 40):**
  - **Left 58%:** Eyebrow tag (`SYSTEMS · 2027` or `AI ENGINEERING`), crisp 2–3 line `IBM Plex Sans` Bold headline, concise 1-line subtitle, and bottom-left author signature (`byoverhaul.com · Rifki Fajar Ramadhani`).
  - **Right 42%:** A live cropped Fieldbook schematic motif illustrating the article's core mechanism (4–5 primitives max, high clarity at small thumbnail sizes).
- **Safe area for OG crops:** Keep all text and focal graphics inside an **`80px` horizontal / `60px` vertical margin** so X, LinkedIn, Slack, and WhatsApp center-crops never slice off characters.

---

## 6. Geometry & Component Primitive Catalog

Every diagram is built from this fixed vocabulary of flat **2D orthographic primitives**. Never mix isometric 3D cubes, glossy icons, or sketchy hand-drawn strokes into the system.

### Stroke & Shadow Specs

| Class | Property | Spec |
| --- | --- | --- |
| `.sh` | Hard offset shadow | Translated `+3px, +3px`, `fill: rgba(70, 48, 26, 0.20)`, `stroke: none` (exact duplicate shape behind the node) |
| `.o` / `.oi` | Primary outline / recessed bay | `stroke: #1F1A14`, `stroke-width: 1.5`, `stroke-linejoin: round`, `rx: 6` |
| `.ln` | Structural connector | `stroke: #1F1A14`, `stroke-width: 1.5`, `stroke-linecap: round`, `fill: none` |
| `.th` | Internal detail / inactive path | `stroke: #1F1A14`, `stroke-width: 1`, `opacity: 0.75`, `fill: none` |
| `.ac` | Active flow path | `stroke: #B84A0E`, `stroke-width: 2`, `stroke-dasharray: 5 5`, `stroke-linecap: round` |
| `.lead` | Callout leader line | `stroke: #1F1A14`, `stroke-width: 0.85`, `opacity: 0.75`, ends with `.dot` (`r="2"`) |

### Standard Primitives (Software Engineering + AI)

1. **Request / Token / Event Packet:** Small `12×12px` square (`rx="2"`) with `+2px/+2px` shadow, tinted in Cobalt, Ochre, or Plum to show discrete payloads entering a pipeline.
2. **Service / API / Worker Node:** Rounded rectangle (`rx="6"`, `1.5px` stroke, `+3px` shadow) with an internal top divider or 2 minimalist `1px` rack/text bars and a `2.2px` status dot—no verbose clip-art icons.
3. **Cluster / Host / Server Rack:** Recessed `#F1ECE2` outer container (`rx="6"`, `+3px` shadow) housing 2–4 stacked horizontal blade cards (`rx="3"`, `height: 28–32px`).
4. **Database / Durable Store:** Classic flat 2D orthographic cylinder (top ellipse `ry="7"`, vertical walls, bottom arc, `+3px` shadow), tinted Cobalt (`#EBF1F9` fill / `#2E5FA1` stroke).
5. **Cache / Ordered Slot Array:** Recessed container holding 4–5 equal vertical tiles (`rx="3"`), ordered left-to-right (newest → oldest). Evicted slot uses dashed Terracotta outline (`stroke-dasharray: 3 3`) with a rotated falling tile below it.
6. **Hash Ring / Partition Wheel:** `r="56–64px"` segmented ring (`stroke-width: 7`, `stroke-linecap: butt`) with perimeter node markers and `2px` key dots along the outer orbit.
7. **Probabilistic AI / LLM / Reasoning Node:** Rounded rectangle (`rx="6"`, `#74447E` Plum stroke, `#F2EBF4` fill) overlaid with a **45° diagonal hairline hatch (`url(#ai-hatch)`)** plus a tiny 4-point geometric diamond/spark glyph (`6px`) in the top-right corner. The diagonal hatch visually separates *non-deterministic AI inference* from *deterministic code* at a glance—even in greyscale.
8. **Vector Store / Embedding Index:** Database cylinder paired with a subtle 3×3 dot-cluster matrix (`r="1.4"`) on its front face in Plum `#74447E`.
9. **Agent Loop / Tool Call Feedback:** Orthogonally routed return arc (`Q` corners with `6px` fillet radius) looping from Tool Execution back to the hatched AI node, labeled with iteration or stop condition (`max 3 steps`).
10. **Error / Dropped / Bottleneck Indicator:** Dashed Terracotta border (`#B63A2B`, `stroke-dasharray: 4 3`) and a crisp `8×8px` `×` cross (`stroke-width: 1.9`).

---

## 7. Motion & Reduced-Motion Spec

Motion explains **direction and causality**—never decoration.

- **One Primary Motion Channel:** Only the `.flow` active path animates (`stroke-dashoffset` shifting `-20px` over `2.8s linear infinite` to match `stroke-dasharray: 5 5` seamlessly with zero jump).
- **Optional Secondary Pulse (Max 1–2 dots):** An active node's status dot (`.pulse`) may gently oscillate `opacity: 1 → 0.45 → 1` over `2.4s ease-in-out infinite`.
- **Hard Bans:** No bouncing boxes, no spinning gears, no sliding cards, no flashing backgrounds, no simultaneous multi-speed animations fighting for attention.
- **Reduced Motion (Mandatory):** Every `<style>` block inside an animated SVG MUST wrap animations inside `@media (prefers-reduced-motion: no-preference)`. Static frame 1 must communicate the complete diagram—arrowhead/dot direction and dashed flow line remain legible when paused.

```css
@media (prefers-reduced-motion: no-preference) {
  .flow { animation: fb-flow 2.8s linear infinite; }
  .pulse { animation: fb-pulse 2.4s ease-in-out infinite; }
}
@keyframes fb-flow { to { stroke-dashoffset: -20; } }
@keyframes fb-pulse { 50% { opacity: 0.45; } }
```

---

## 8. RustFS Storage & Tiptap Integration Rules

The CMS implements media uploads, `BlogImage` figure nodes, and cover/OG asset
attachments across [editor-extensions.ts](../web/src/admin/posts/editor-extensions.ts),
[post-extensions.ts](../api/src/posts/post-extensions.ts),
[post-content.ts](../api/src/posts/post-content.ts), and
[asset-inspector.ts](../api/src/assets/asset-inspector.ts) (see
[STORAGE.md](./STORAGE.md) for deployment and gateway setup):

### RustFS Object Naming, Delivery & Headers

```text
assets/[<STORAGE_PREFIX>/]blog/<uuid>.svg
assets/[<STORAGE_PREFIX>/]blog/<uuid>.webp
assets/[<STORAGE_PREFIX>/]blog/<uuid>.png
assets/[<STORAGE_PREFIX>/]blog/<uuid>.jpg
```

- **Stable first-party routes + immutable storage objects:** Posts store
  `/api/assets/<uuid>/content`. Public `GET`/`HEAD` requests verify the asset is
  `ready` in SQLite and redirect (`302`) to a short-lived SigV4 URL on the
  RustFS media origin (`https://storage.byoverhaul.com`), where objects carry
  `Cache-Control: public, max-age=31536000, immutable`.
- **Content-Type headers:** `image/svg+xml; charset=utf-8` for SVGs, `image/webp`
  for WebP covers/figures, and `image/png` or `image/jpeg` for raster figures
  and OG cards (OG cards require PNG or JPEG).
- **SVG upload security:** `inspectAsset()` runs a strict XML/SVG allowlist
  tokenizer (decoding XML entities and CSS escapes, rejecting `<!DOCTYPE>` /
  `<!ENTITY>`, non-`<?xml?>` processing instructions, disallowed elements such
  as `<script>`, `<foreignObject>`, and SMIL tags, `on*` event attributes,
  external/active URIs, and CSS `@import` / non-fragment `url()`) before writing
  to RustFS. Direct RustFS responses should also set
  `Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; sandbox`
  and `X-Content-Type-Options: nosniff` at the gateway (see
  [STORAGE.md](./STORAGE.md#operational-requirements)).

### Blog HTML & CSS Rendering Rules

- Emit explicit `width` and `height` matching the asset's intrinsic aspect ratio on every `<img>` to prevent **CLS (Cumulative Layout Shift)**, plus `loading="lazy"` and `decoding="async"` for in-article figures (`loading="eager"` for post covers).
- Apply consistent responsive figure rules (`max-width: 100%; height: auto; display: block;`) inside the `46rem` column across every theme so no theme stretches, clips, or adds conflicting double borders (`sawah` clears its default prose `img` shadow on `figure[data-blog-image] img`).
- Authors can show an in-article figure at 20–100% of the column. The image keeps its intrinsic `width` and `height` and gets an inline `width: N%`, so themes must not override the width of `figure[data-blog-image] img`. Keep diagrams with small text at their original size: a narrow figure is narrower still on phones.
- **Accessible `alt` text is mandatory:** Every `<img>` must carry a 1–2 sentence structural description of *what the diagram proves*, not just its title (e.g., *"Diagram showing a user query embedded into a vector search, retrieving top-3 chunks into an LLM prompt, with a dashed flow line indicating a cache hit that bypasses the database."*).

---

## 9. Do's and Don'ts

### Do

- **Do** start every diagram with an opaque `#FAF7F2` plate `<rect>`, `1px` `#DDD5C7` frame, and `12px` dot-grid fill.
- **Do** keep 75%+ of nodes neutral white/linen and reserve `#B84A0E` Burnt Vermilion for the single animated active flow.
- **Do** duplicate each box's geometry behind it at `+3px, +3px` with class `.sh` for the signature tactile offset shadow.
- **Do** hatch every probabilistic AI/LLM node (`url(#ai-hatch)`) so readers immediately separate deterministic code from model inference.
- **Do** validate every diagram at mobile width (`360px` wide) to ensure `10px` labels remain readable and uncluttered.

### Don't

- **Don't** use blurry CSS/SVG `feDropShadow` filters, linear color gradients, or neon glows.
- **Don't** use more than 3 semantic accent colors in one diagram.
- **Don't** draw diagonal spaghetti arrows crossing through boxes—use clean orthogonal elbows (`H`, `V`, `Q`) or gentle S-curves (`C`) in dedicated gutters.
- **Don't** rely on external Google Fonts inside standalone `.svg` files loaded via `<img>`.
- **Don't** put decorative icons, emojis, stock illustrations, or multi-sentence paragraphs inside technical schematics.

---

## 10. AI Asset Generation Kit

### A. Starter SVG Skeleton (Copy into Every Diagram Prompt)

```xml
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 736 414" width="736" height="414" role="img" aria-labelledby="t d">
  <title id="t">FIG. 01 · Short Diagram Title</title>
  <desc id="d">One-sentence accessible description of the system flow and takeaway.</desc>
  <defs>
    <pattern id="dots" width="12" height="12" patternUnits="userSpaceOnUse">
      <circle cx="2" cy="2" r="0.9" fill="#1F1A14" fill-opacity="0.12"/>
    </pattern>
    <pattern id="ai-hatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
      <line x1="0" y1="0" x2="0" y2="8" stroke="#74447E" stroke-width="1" stroke-opacity="0.22"/>
    </pattern>
    <marker id="arr" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto">
      <path d="M1 1.5 L7 4 L1 6.5" fill="none" stroke="#1F1A14" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>
    </marker>
    <marker id="arr-ac" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto">
      <path d="M1 1.5 L7 4 L1 6.5" fill="none" stroke="#B84A0E" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
    </marker>
  </defs>
  <style>
    text { font-family: ui-monospace, "SF Mono", Menlo, Monaco, Consolas, monospace; }
    .cap-idx { font-size: 10px; font-weight: 700; letter-spacing: 0.08em; fill: #B84A0E; }
    .cap { font-size: 11px; font-weight: 500; fill: #5E554A; }
    .title { font-size: 12px; font-weight: 600; fill: #1F1A14; }
    .sub { font-size: 9.5px; font-weight: 400; fill: #5E554A; }
    .lb { font-size: 10px; font-weight: 500; fill: #1F1A14; }
    .lb-a { fill: #B84A0E; }
    .lb-g { fill: #1F6E4E; }
    .lb-r { fill: #B63A2B; }
    .lb-b { fill: #2E5FA1; }
    .lb-p { fill: #74447E; }
    .sh { fill: #46301A; fill-opacity: 0.20; stroke: none; }
    .o { fill: #FFFFFF; stroke: #1F1A14; stroke-width: 1.5; stroke-linejoin: round; }
    .oi { fill: #F1ECE2; stroke: #1F1A14; stroke-width: 1.5; stroke-linejoin: round; }
    .tb { fill: #EBF1F9; stroke: #2E5FA1; stroke-width: 1.5; stroke-linejoin: round; }
    .tgr { fill: #E8F4EE; stroke: #1F6E4E; stroke-width: 1.5; stroke-linejoin: round; }
    .tg { fill: #F9F1E1; stroke: #9A6608; stroke-width: 1.5; stroke-linejoin: round; }
    .tr { fill: #F9EAE8; stroke: #B63A2B; stroke-width: 1.5; stroke-linejoin: round; }
    .tp { fill: #F2EBF4; stroke: #74447E; stroke-width: 1.5; stroke-linejoin: round; }
    .ln { fill: none; stroke: #1F1A14; stroke-width: 1.5; stroke-linecap: round; stroke-linejoin: round; }
    .th { fill: none; stroke: #1F1A14; stroke-width: 1; stroke-linecap: round; stroke-linejoin: round; stroke-opacity: 0.7; }
    .ac { fill: none; stroke: #B84A0E; stroke-width: 2; stroke-dasharray: 5 5; stroke-linecap: round; stroke-linejoin: round; }
    .lead { fill: none; stroke: #1F1A14; stroke-width: 0.85; stroke-opacity: 0.75; }
    .dot { fill: #1F1A14; stroke: none; }
    .acf { fill: #B84A0E; stroke: none; }
    @media (prefers-reduced-motion: no-preference) {
      .flow { animation: fb-flow 2.8s linear infinite; }
      .pulse { animation: fb-pulse 2.4s ease-in-out infinite; }
    }
    @keyframes fb-flow { to { stroke-dashoffset: -20; } }
    @keyframes fb-pulse { 50% { opacity: 0.45; } }
  </style>

  <!-- Opaque Warm Paper Plate + Dot Grid + Hairline Frame -->
  <rect x="0.5" y="0.5" width="735" height="413" rx="8" fill="#FAF7F2"/>
  <rect x="16" y="44" width="704" height="354" rx="4" fill="url(#dots)"/>
  <rect x="0.5" y="0.5" width="735" height="413" rx="8" fill="none" stroke="#DDD5C7" stroke-width="1"/>
  <line x1="16" y1="40" x2="720" y2="40" stroke="#DDD5C7" stroke-width="1"/>

  <!-- Header Rail -->
  <text class="cap-idx" x="20" y="27">FIG. 01</text>
  <text class="cap" x="76" y="27">· topic · concise one-line takeaway</text>

  <!-- Diagram content goes inside x=[28..708], y=[56..386] -->
</svg>
```

### B. Prompt Template — In-Article Animated Diagram (`.svg`)

```text
You are generating a standalone animated SVG technical diagram strictly following
`docs/BLOG_ASSET_DESIGN.md` ("Fieldbook Spec").

Subject: <DESCRIBE THE ARCHITECTURE / FLOW / COMPARISON>
Figure label: <FIG. 01 · topic · concise one-line takeaway>
Canvas: viewBox="0 0 736 414" (or 736 460 for deep stacks, 736 280 for compact strip)

Hard requirements:
1. Start from the exact Starter SVG Skeleton in Section 10A (opaque #FAF7F2 paper plate,
   1px #DDD5C7 frame, 12px dot-grid stage, OS monospace font stack, no external URLs, no JS).
2. Flat 2D orthographic geometry only. Duplicate every node/container behind itself at
   +3px, +3px with class="sh". Never use blurred shadows or gradients.
3. Chromatic restraint: keep 75%+ of surfaces neutral (#FFFFFF / #F1ECE2), use at most
   2-3 semantic accents from the palette, and reserve #B84A0E (.ac.flow) strictly for the
   one primary animated data/request flow path.
4. Overlay `url(#ai-hatch)` on any probabilistic AI / LLM / embedding node alongside `.tp`.
5. Keep labels 1-3 words, callouts 1-4 words with 0.85px `.lead` lines + r="2" `.dot`
   anchors. Snap coordinates to multiples of 4px with >= 24px gutters between groups so
   zero labels overlap strokes or borders.
6. Wrap all CSS `@keyframes` inside `@media (prefers-reduced-motion: no-preference)`.
7. Include meaningful `<title>` and `<desc>` elements and output ONLY the complete SVG.
```

### C. Prompt Template — Blog Cover (`1200×600`) & Open Graph Card (`1200×630`)

```text
Generate a self-contained HTML+SVG template following `docs/BLOG_ASSET_DESIGN.md`
("Fieldbook Spec") for raster export via headless Chromium at 2x resolution.

Asset type: <Post Cover 1200x600 | Open Graph 1200x630>
Eyebrow: <CATEGORY · YEAR, e.g. AI SYSTEMS · 2027>
Headline: <2-3 LINE POST TITLE>
Subtitle: <CONCISE 1-LINE SUMMARY>
Motif concept: <3-5 PRIMITIVE SCHEMATIC ILLUSTRATING THE CORE MECHANISM>
Footer mark: byoverhaul.com · Rifki Fajar Ramadhani

Layout rules:
- Opaque #FAF7F2 Warm Paper plate, 1px #DDD5C7 perimeter hairline, 12px dot grid on the
  right 42% schematic panel.
- Safe margin: 80px left/right, 60px top/bottom (nothing important outside safe zone).
- Left 58%: IBM Plex Sans Bold 46-52px headline (#1F1A14, -0.025em tracking), burnt
  vermilion #B84A0E eyebrow, muted #5E554A subtitle, JetBrains Mono footer signature.
- Right 42%: Clean static Fieldbook schematic with +3px hard shadows, <= 2 semantic hues,
  and one #B84A0E dashed flow line. Zero overlapping labels.
```

---

## 11. Pre-Upload QA Checklist

Run through these 10 checks before uploading any asset to RustFS:

1. **Opaque plate check:** Does the root `<rect>` fill `#FAF7F2` with a `1px` `#DDD5C7` border (no transparent corners/background)?
2. **Dark-page preview:** Does the framed plate read cleanly when placed over a `#141516` dark page and a `#FDFCFC` light page?
3. **Color budget:** Are `≤ 3` semantic accents used, with `#B84A0E` reserved for the single active flow/focal point?
4. **No color-only meaning:** Are AI nodes hatched, active paths dashed, and errors marked with dashed lines or `×`?
5. **Zero collisions:** Do any labels touch box strokes, cross flow arrows, or clip on a `360px` mobile viewport?
6. **Shadow consistency:** Does every elevated component have a crisp `+3px, +3px` `.sh` shadow (and zero blur filters)?
7. **Reduced motion:** When animations are disabled, does frame 1 still clearly show direction and state?
8. **SVG hygiene:** Zero `<script>`, zero `on*` handlers, zero `<foreignObject>`, zero external font/image URLs?
9. **Format & weight:** In-article `.svg` `< 25 KB`; OG card exported as `1200×630` `.png` `< 250 KB`?
10. **Metadata:** Explicit `width`/`height` attributes and descriptive 1–2 sentence `alt` text ready for Tiptap?
