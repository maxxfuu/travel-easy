export const PIN_RED = "#ea4335"
export const PIN_RED_DARK = "#b31412"
export const ROUTE_BLUE = "#1a73e8"

export type PinOptions = { selected?: boolean; pending?: boolean; /** A suggested place to stay. */ stay?: boolean; /** Found by Sky: glass in a polished metal rim, like the box for writing to it. */ spot?: boolean; label?: number; /** Whose pin it is, for when it's removed. */ placeId?: string }

export const pinSize = (opts: PinOptions) => (opts.selected ? 42 : 34)

/** SVG markup for a Google-style red pin; shows a stop number in the head when given one. */
export function pinMarkup(opts: PinOptions = {}) {
  const size = pinSize(opts)
  if (opts.spot) return spotMarkup(size, opts.selected)
  const fill = opts.pending ? "#5f6368" : opts.stay ? ROUTE_BLUE : PIN_RED
  const stroke = opts.pending ? "#3c4043" : opts.stay ? "#0b4ea2" : PIN_RED_DARK
  const head =
    opts.label !== undefined
      ? `<text x="12" y="13.4" text-anchor="middle" font-size="${opts.label > 9 ? 6.5 : 8}" font-weight="700" fill="#fff" font-family="system-ui, sans-serif">${opts.label}</text>`
      : `<circle cx="12" cy="9.6" r="3" fill="${stroke}"/>`
  return `
    <div ${opts.placeId && /^[\w-]+$/.test(opts.placeId) ? `data-poof="pin:${opts.placeId}"` : ""} class="te-pin ${opts.pending ? "te-pin--pending" : ""} ${opts.selected ? "te-pin--selected" : ""}">
      <svg width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true" style="display:block">
        <path d="M12 1.6C7.7 1.6 4.3 5 4.3 9.3c0 5.5 6.6 11.9 7.1 12.4.3.3.9.3 1.2 0 .5-.5 7.1-6.9 7.1-12.4 0-4.3-3.4-7.7-7.7-7.7z"
          fill="${fill}" stroke="${stroke}" stroke-width="0.9"/>
        ${head}
      </svg>
    </div>`
}

const SHAPE = "M12 1.6C7.7 1.6 4.3 5 4.3 9.3c0 5.5 6.6 11.9 7.1 12.4.3.3.9.3 1.2 0 .5-.5 7.1-6.9 7.1-12.4 0-4.3-3.4-7.7-7.7-7.7z"
/** Every pin brings the same gradients, so it doesn't matter which of them the names point to. */
const spotMarkup = (size: number, selected = false) => `
    <div class="te-pin te-pin--spot ${selected ? "te-pin--selected" : ""}">
      <div class="te-pin-glass" style="clip-path:path('${SHAPE}');transform:scale(${size / 24})"></div>
      <svg width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true" style="display:block;position:relative">
        <defs>
          <linearGradient id="spot-rim" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stop-color="#7391ab"/><stop offset=".16" stop-color="#fff"/><stop offset=".32" stop-color="#86a5bd"/>
            <stop offset=".48" stop-color="#f3faff"/><stop offset=".62" stop-color="#5f7f9a"/><stop offset=".78" stop-color="#dbeaf6"/><stop offset="1" stop-color="#7391ab"/>
          </linearGradient>
          <linearGradient id="spot-glass" x1=".3" y1="0" x2=".7" y2="1">
            <stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset=".45" stop-color="#e4f2fc" stop-opacity=".12"/><stop offset="1" stop-color="#a9d2f2" stop-opacity=".35"/>
          </linearGradient>
        </defs>
        <path d="${SHAPE}" fill="url(#spot-glass)"/>
        <g class="te-pin-rim" fill="none">
          <path d="${SHAPE}" stroke="#0b4d8a" stroke-opacity=".45" stroke-width="2.3"/>
          <path d="${SHAPE}" stroke="url(#spot-rim)" stroke-width="1.7"/>
        </g>
        <path d="M6.7 8.4c.4-2.3 2.1-4 4.3-4.4" fill="none" stroke="#fff" stroke-opacity=".9" stroke-width=".9" stroke-linecap="round"/>
        <circle class="te-pin-core" cx="12" cy="9.6" r="3" fill="${selected ? "#0b4ea2" : "#174a75"}"/>
      </svg>
    </div>`
