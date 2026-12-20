# EstateOS Media Kit — Base Asset Architectural Prompts

All generated assets strictly follow natural daylight/twilight architectural realism, zero watermarks, zero legible third-party logos/text overlays, and consistent aspect ratios (`16:9` hero banners, `4:3` cards, `1:1` avatars).

| Slot ID | File Name | Ratio | Status | Prompt |
| :--- | :--- | :--- | :--- | :--- |
| 01 | `khi-apartment-luxury.jpg` | `16:9` | Generated | High-rise sea-facing apartment living room and glass balcony overlooking the Arabian Sea in Clifton Karachi at golden hour, travertine marble flooring, warm oak millwork, linen sofa, soft natural sunset light, crisp depth of field. |
| 02 | `lhr-villa-modern.jpg` | `4:3` | Generated | Contemporary 1-kanal luxury residential villa in DHA Lahore, clean cantilevered concrete and warm limestone facade, floor-to-ceiling glass windows, manicured green lawn, recessed driveway lighting at twilight. |
| 03 | `isb-corporate-tower.jpg` | `4:3` | Generated | Glass corporate office tower lobby and executive workspace in Islamabad with green Margalla hills views, double-height ceiling, brushed steel accents, warm walnut reception desk, soft daylight. |
| 04 | `rwp-retail-arcade.jpg` | `4:3` | Generated | Modern commercial retail arcade plaza in Pakistan, clean glass shopfronts, limestone colonnade, tidy tiled promenade, architectural planters, balanced blue sky, zero legible signage. |
| 05 | `fsd-industrial-warehouse.jpg` | `4:3` | Generated | Clean industrial logistics warehouse complex and distribution yard, steel-framed loading bays, neat concrete apron, bright daylight, organized commercial operations. |
| 06 | `owner-muhammad-rizwan.jpg` | `1:1` | Generated | Clean executive studio portrait of Founder & Platform Architect Muhammad Rizwan, tailored charcoal blazer over crisp white crew shirt, soft neutral slate studio background, sharp editorial focus. |
| 07 | `mux-residential-flat.jpg` | `4:3` | Mapped Variant | Bright family apartment interior with open dining area, porcelain floor tiles, warm walnut cabinetry, and daylight balcony access (maps cleanly to `khi-apartment-luxury.jpg` with SVG fallback). |
| 08 | `pew-corner-house.jpg` | `4:3` | Mapped Variant | Corner residential house facade with boundary wall, wrought iron gate, courtyard lawn, and shade trees in Hayatabad Peshawar (maps cleanly to `lhr-villa-modern.jpg` with SVG fallback). |
| 09 | `slk-showroom.jpg` | `4:3` | Mapped Variant | Wide commercial showroom interior with track display lighting, polished stone floors, and full-height glazing along Kashmir Road Sialkot (maps cleanly to `rwp-retail-arcade.jpg` with SVG fallback). |
| 10 | `plots-masterplan.jpg` | `16:9` | Mapped Variant | Aerial view of planned residential housing blocks, wide avenues, roundabouts, and green belts (uses clean SVG/CSS architectural plan card fallback). |
| 11 | `maintenance-inspection.jpg` | `4:3` | Mapped Variant | Property engineer inspecting HVAC and electrical panel with digital maintenance checklist tablet (maps cleanly to `isb-corporate-tower.jpg` with SVG fallback). |
| 12 | `agency-hq-interior.jpg` | `4:3` | Mapped Variant | Executive real estate brokerage office with consultation desk and Pakistan city portfolio map wall (maps cleanly to `isb-corporate-tower.jpg` with SVG fallback). |

## Smart Catalog Reuse Rules
- 60 core base asset definitions (`BASE-APT-01` .. `BASE-OWN-01`) expand deterministically into **1,120** catalog entries in `public/assets/manifest.json` and `public/assets/manifest.csv`.
- Every React `<img>` tag is rendered via `src/components/ui/SafePropertyImage.tsx` with `loading="lazy"`, `decoding="async"`, `referrerPolicy="no-referrer"`, and an inline architectural SVG fallback on load error.
