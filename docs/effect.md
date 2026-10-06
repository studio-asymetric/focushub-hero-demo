# Focus Hub hero

The page is a Slovak landing hero. The copy sits on the left. The picture on the right is a soft color field seen through a slowly turning glass pie, with a small white orb where the cuts meet.

Live site: https://focushub-hero-demo.vercel.app/

The picture is one fullscreen shader in Three.js. There is no 3D mesh of balls. Each “ball” is a soft gaussian blob in a 2D field, and the pie decides which part of that field each pixel shows.

## What you see

- Paper background `#f3efe8`, ink `#241c18`.
- Seven blobs. Four of them are the colored balls. The other three are a faint haze that keeps the glass from going empty.
- Seven uneven wedges. They breathe on their own and the whole pie turns slowly. Thin white seams mark the cuts.
- A fine white frost over everything, like sand on glass.
- A small white orb, fixed at the hub, where the seams meet.
- Moving the cursor eases the four balls along fixed rules. They do not orbit.
- Clicking the orb flashes the balls white, fades them out, then brings them back one by one in a new mix of the same palette. They reappear off to the side and only then ease toward the cursor.

`prefers-reduced-motion` turns the motion off. A click in that mode swaps the color mix immediately and leaves the balls where they are.

## How a frame is drawn

`src/main.js` runs two fullscreen passes every frame. Both use the same vertex shader: a 2×2 plane that covers the screen, `gl_Position = position.xy`.

1. **Noise pass** (`src/shaders/noise.glsl`). Simplex noise, two octaves, drawn into a 256×256 target. The texture is stored in linear color so the values are not gamma-decoded. The mist shader samples it as a small domain warp, so the field drifts without the wedges falling apart. Warp strength is `uWarp` (0.12).
2. **Mist pass** (`src/shaders/mist.glsl`). This is the picture.

Pixel ratio is capped at 1.75. The renderer outputs sRGB and does no extra tone mapping. Colors in JavaScript are Three.js colors, which are linear, and the shader writes the final sRGB pixel.

The hub of the pie is not the middle of the window. On a wide screen it sits 16% of the width to the right of center and 2% of the height up, so the glass occupies the right side and the type stays clear. Under 860px the hub is centered and lifted. `uFieldScale` is `min(width, height)` times 0.72 on desktop and 0.86 on small screens. Pointer position is converted into that same space: pixels from the hub, divided by the field scale, with y pointing up.

## The mist

Each blob is a gaussian. Its shape is a `vec4`: tightness in x, tightness in y, a slow rotation, and a weight. A higher tightness makes a smaller ball. The four heroes are tight enough to read as separate masses. The three haze blobs are wide and light.

Color at a pixel is a weighted average of the paper and every blob that reaches it:

```
color = sum(blobColor * gaussian) / sum(gaussian)
```

The paper starts with a weight of 0.5, so where the blobs fade you see the page, not a hard edge. Overlap mixes the colors. That is why a wedge can look coral on one side and pale on the other: the slice is sampling a different part of the same field.

The palette, in order, is:

| Index | Hex       | Role                          |
| ----- | --------- | ----------------------------- |
| 0     | `#ff5a2c` | coral                         |
| 1     | `#ff3f66` | rose                          |
| 2     | `#ffc14d` | gold                          |
| 3     | `#ee6d98` | pink                          |
| 4     | `#ffd7c2` | pale peach, usually haze      |
| 5     | `#ff8a50` | warm orange, usually haze     |
| 6     | `#ff7444` | softer coral, usually haze    |

`mix` in a ratio pulls a color toward the paper before it is stored. The first mix is coral-led. Later clicks change which color leads and how heavy each blob is. The hex values stay inside this list.

## The pie

For every pixel, the shader measures the angle around the hub and adds a slow spin (`uTime * 0.08`). That angle picks one of seven slices.

Slice widths start from `WEIGHTS` in `src/main.js` and are renormalized every frame. Each slice also has its own phase, speed, and swing, so the wedges grow and shrink independently. The speed is already divided by three, which is why the breathing is slow. The spin of the whole pie is separate from that breathing.

Inside a slice, `uSpread` (2.05) stretches how far across the field the slice looks, and `uRadial` (0.34) shifts the sample radius from one edge of the slice to the other. One edge of a cut reads richer, the other paler. The stretch eases in over the first 22 pixels so the center does not tear.

The seam is a hairline. It is the distance to the nearest slice edge, tightened to about 0.65 pixels, drawn as white after the color and before the hub, so the lines run into the orb instead of across it.

Blob positions live in the field, then the pie samples that field. The follow positions are rotated by the same `0.08` spin before they are placed, so a ball that should sit to the right of the cursor keeps sitting there while the wedges turn. The placement itself is continuous. It is not passed back through the slice remap, which is discontinuous and used to make the balls jump from one wedge to the next.

## Frost

`frost()` hashes the pixel coordinate at a few cell sizes and keeps only the bright half of that grain. Those specks are mixed toward white. The result is a light, mostly white sand over the gradients, not a dark film grain and not a cloudy breakup of the color.

## Following the cursor

Only the first four blobs follow. Their targets are fixed equations of the pointer, in field space:

| Ball | Equation                         | Ease rate |
| ---- | -------------------------------- | --------- |
| 0    | `(x, y)` follows the cursor      | 1.8       |
| 1    | `(-x, -y)` the opposite side     | 1.55      |
| 2    | `(y, x)` axes swapped            | 1.35      |
| 3    | `(-y, -x)` the reverse of that   | 1.2       |

Each frame a ball moves toward its target by `1 - exp(-rate * dt)`. A smaller rate takes longer. These rates are half of the earlier ones, so the glide lasts about twice as long. The lead still arrives first.

The equations do not change with time, and they do not spin with the wedges. A move to the right always sends the rose ball left, the gold ball up, and the pink ball down.

The hub’s highlight uses a quicker ease (rate 4.2) on the same pointer. The orb itself never leaves the hub. When the cursor is near, the core brightens and the hotspot leans a few pixels toward the pointer.

## The hub

The orb is drawn in pixel space at the hub, on top of the seams and under the frost. It is a soft body, a tighter core, and a short halo. The body radius breathes between 12 and 17 pixels. A click also flashes the core and sends a small white ring outward, about 72 pixels per second, fading within a second. The ring is local. It is not a full-screen ripple.

The clickable target is the `.hub` button, placed on the hub by `resize()`. It is invisible. Links and the call to action are separate, so a click on those does not fire the orb.

## Clicking the center

`uClick` is the age of the current click, in seconds. It sits at 8 while idle, which the shader treats as “finished.” A click sets it back to 0. The whole ball sequence is 1.5 seconds:

| Time        | What happens                                                                 |
| ----------- | ---------------------------------------------------------------------------- |
| 0.00–0.10   | Balls are still visible and mixed toward white.                             |
| 0.10–0.30   | They fade out. The fade is white, so the old colors do not linger.          |
| 0.30–0.48   | Everything is off. The paper shows through the glass. The orb stays.        |
| 0.48 onward | Blobs return one by one. Blob `n` starts at `0.48 + n * 0.143` and fades in over 0.16 seconds. The last one finishes at 1.5 seconds. |

While a blob is still off, the shader keeps showing its current color. As it wakes, it switches to `uNext` and `uNextWeight`. At 1.5 seconds JavaScript copies that next mix into the current colors, so the following frames are stable.

There are four mixes in `RATIOS`. Each entry is a palette index, a paper mix, and a weight. Clicks cycle them: coral-led, gold-led, pink-led, rose-led, then back. A click during a sequence commits the mix that was in progress, then starts the next one.

The cursor is on the hub during that click, so the follow targets are all near zero. If the balls woke up there, they would all appear in the center. Instead, as each of the four heroes starts to appear, its position is set to a side offset in `ENTRANCE` (right, left, up, down). The same ease that follows the cursor then carries it from that offset toward wherever the pointer is. The jump is invisible because it happens at the start of the fade-in.

## Page, preview, and files

The HTML is the Focus Hub line: headline, lede, and the community link to https://focus-hub.com/. A left scrim keeps the type readable on desktop. Under 860px the scrim sits at the bottom. The nav hides under 980px.

`public/og.jpg` is the share image (1024×630). Open Graph and Twitter tags in `index.html` point at `https://focushub-hero-demo.vercel.app/og.jpg`, which is what WhatsApp and similar apps read. The site is deployed on Vercel from the GitHub repo.

| File                         | Role                                              |
| ---------------------------- | ------------------------------------------------- |
| `index.html`                 | Copy, hub button, share tags                     |
| `src/style.css`              | Paper, type, scrim, hub hit area                 |
| `src/main.js`                | Renderer, pointer, easing, color mixes, click    |
| `src/shaders/vertex.glsl`    | Fullscreen quad                                   |
| `src/shaders/noise.glsl`     | Domain-warp texture                               |
| `src/shaders/mist.glsl`      | Pie, mist, frost, seams, hub                      |
| `public/og.jpg`              | Link preview                                      |

Run it locally with `npm install` and `npm run dev` (Vite, port 5173). `npm run build` writes the static site Vercel publishes.
