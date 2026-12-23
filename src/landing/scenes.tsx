import { cn } from "@/lib/utils"
import big from "./clouds/cloud-1.webp"
import small from "./clouds/cloud-2.webp"
import long from "./clouds/cloud-3.webp"

// Little views of places at different times of day, in the colours of the landing page's maps and under the clouds of its sky.

const GRASS = "#d3e9cb"
const LEAF = "#a5d2a0"
const WOOD = "#7dbb8b"
const WATER = "#9fd4f7"
const DEEP = "#6fbcf0"
const STONE = "#f6f1e7"
const SHADE = "#ddd3c1"
const RED = "#ea4335"
const DARK_RED = "#b31412"

const Cloud = ({ src, x, y, w, o = 1 }: { src: string; x: number; y: number; w: number; o?: number }) => <image href={src} x={x} y={y} width={w} opacity={o} />

/** The sky at each time of day, and what its light does to the clouds and to everything on the ground. In the dark, some of the sky shows through, which keeps them blue. */
const LIGHT = {
  day: { sky: "from-[#2ba3fb] via-[#8fd2ff] to-[#e4f5ff]", clouds: undefined, ground: undefined },
  dawn: { sky: "from-[#8fa8ee] via-[#f7b6cf] to-[#ffe6cf]", clouds: "sepia(.35) saturate(1.7) hue-rotate(-50deg)", ground: "sepia(.08) saturate(1.05)" },
  sunset: { sky: "from-[#f2643d] via-[#ff9f4f] to-[#ffe0a0]", clouds: "sepia(.75) saturate(2.4) hue-rotate(-22deg)", ground: "sepia(.28) saturate(1.2) brightness(.95)" },
  dusk: { sky: "from-[#3b2f86] via-[#b0569f] to-[#ffb27d]", clouds: "sepia(.4) saturate(2.4) hue-rotate(-75deg) opacity(.6)", ground: "brightness(.76) saturate(1.2) opacity(.94)" },
  night: { sky: "from-[#070f30] via-[#142a63] to-[#33579c]", clouds: "opacity(.26)", ground: "brightness(.5) saturate(1.3) opacity(.84)" },
}

const LAYER = "absolute inset-0 size-full"
const Layer = ({ filter, children }: { filter?: string; children: React.ReactNode }) => (
  <svg viewBox="0 0 320 210" preserveAspectRatio="xMidYMid slice" className={LAYER} style={{ filter }}>
    {children}
  </svg>
)

/** `behind` is what's in the sky past the clouds, and `lit` what shines by itself, so neither takes on the light. */
function Scene({ time, behind, clouds, lit, children }: { time: keyof typeof LIGHT; behind?: React.ReactNode; clouds: React.ReactNode; lit?: React.ReactNode; children: React.ReactNode }) {
  const { sky, clouds: onClouds, ground } = LIGHT[time]
  return (
    <div aria-hidden className={cn("relative aspect-[320/210] overflow-hidden bg-linear-to-b via-55% dark:brightness-[0.85]", sky)}>
      {behind && <Layer>{behind}</Layer>}
      <Layer filter={onClouds}>{clouds}</Layer>
      <Layer filter={ground}>{children}</Layer>
      {lit && <Layer>{lit}</Layer>}
    </div>
  )
}

const STARS = [[14, 18, 1], [38, 52, 0.7], [58, 12, 0.8], [84, 34, 1.1], [108, 16, 0.7], [128, 58, 0.8], [146, 22, 1], [206, 14, 0.8], [222, 48, 1.1], [246, 24, 0.7], [270, 66, 0.8], [296, 12, 1], [308, 46, 0.8], [24, 84, 0.8], [98, 76, 0.7], [240, 84, 0.7]]
const Stars = () => STARS.map(([x, y, r]) => <circle key={x} cx={x} cy={y} r={r} fill="#fff" opacity={0.55 + r * 0.35} />)
const Moon = ({ x, y }: { x: number; y: number }) => (
  <g>
    <circle cx={x} cy={y} r="19" fill="#fff6d6" opacity=".13" />
    <circle cx={x} cy={y} r="11" fill="#fff6d6" />
    <path d={`M${x - 4} ${y - 5}a2.500 2.500 0 1 0 .1 0M${x + 3} ${y + 2}a1.800 1.800 0 1 0 .1 0`} fill="#e9dcae" />
  </g>
)
const Sun = ({ x, y, r = 18, fill = "#fff0b8" }: { x: number; y: number; r?: number; fill?: string }) => (
  <g fill={fill}>
    <circle cx={x} cy={y} r={r * 1.900} opacity=".18" />
    <circle cx={x} cy={y} r={r * 1.400} opacity=".28" />
    <circle cx={x} cy={y} r={r} />
  </g>
)
/** Some of the windows of a Block with the same numbers, with the lights on. */
const Windows = ({ x, y, w, h }: { x: number; y: number; w: number; h: number }) => (
  <path
    d={Array.from({ length: Math.floor((w - 5) / 5) }, (_, i) => `M${x + 5 + i * 5} ${y - h + 5 + ((i * 7) % 3) * 6}V${y - 4}`).join("")}
    stroke="#ffd76e"
    strokeWidth="2.600"
    strokeDasharray="2.400 9.600"
  />
)

/** A round tree standing on `y`. */
const Tree = ({ x, y, r = 8, fill = WOOD }: { x: number; y: number; r?: number; fill?: string }) => (
  <g>
    <path d={`M${x} ${y}v${-r * 1.4}`} stroke="#9a7b5f" strokeWidth={r / 4} />
    <circle cx={x} cy={y - r * 1.8} r={r} fill={fill} />
    <path d={`M${x} ${y - r * 2.8}a${r} ${r} 0 0 1 0 ${r * 2}z`} fill="#000" opacity=".07" />
  </g>
)
const Cypress = ({ x, y, h = 26 }: { x: number; y: number; h?: number }) => <path d={`M${x} ${y - h}q${h / 4} ${h * 0.62} 0 ${h}q${-h / 4} ${-h * 0.38} 0 ${-h}z`} fill="#5fa277" />
const Pine = ({ x, y, h = 22 }: { x: number; y: number; h?: number }) => (
  <path d={`M${x} ${y - h}l${h * 0.22} ${h * 0.45}h${-h * 0.08}l${h * 0.2} ${h * 0.5}h${-h * 0.68}l${h * 0.2} ${-h * 0.5}h${-h * 0.08}z`} fill="#5fa277" />
)
const Palm = ({ x, y, h = 34 }: { x: number; y: number; h?: number }) => (
  <g fill="none" strokeLinecap="round">
    <path d={`M${x} ${y}q${h * 0.12} ${-h * 0.5} ${h * 0.04} ${-h}`} stroke="#a98562" strokeWidth="2.6" />
    <path
      d={[[-15, 6], [-13, -4], [-5, -9], [6, -9], [14, -3], [15, 7]].map(([dx, dy]) => `M${x + h * 0.04} ${y - h}q${dx * 0.5} ${dy - 5} ${dx} ${dy}`).join("")}
      stroke="#5fa277"
      strokeWidth="3.2"
    />
  </g>
)
/** A plain building with rows of windows. */
const Block = ({ x, y, w, h, fill, glass = "#ffffff" }: { x: number; y: number; w: number; h: number; fill: string; glass?: string }) => (
  <g>
    <path d={`M${x} ${y - h}h${w}v${h}h${-w}z`} fill={fill} />
    <path d={`M${x + w * 0.62} ${y - h}h${w * 0.38}v${h}h${-w * 0.38}z`} fill="#0b4d8a" opacity=".1" />
    <path d={`M${x + w / 2} ${y - h + 4}V${y - 3}`} stroke={glass} strokeWidth={w - 6} strokeDasharray="2.4 3.6" opacity=".55" />
  </g>
)

export function Taipei() {
  return (
    <Scene
      time="night"
      behind={<><Stars /><Moon x={209} y={36} /></>}
      clouds={
        <>
          <Cloud src={long} x={-60} y={22} w={210} o={0.95} />
          <Cloud src={small} x={222} y={14} w={110} o={0.85} />
        </>
      }
      lit={
        <>
          {[{ x: 22, y: 190, w: 24, h: 44 }, { x: 50, y: 190, w: 30, h: 32 }, { x: 84, y: 190, w: 22, h: 56 }, { x: 110, y: 190, w: 26, h: 36 }, { x: 214, y: 190, w: 26, h: 50 }, { x: 244, y: 190, w: 32, h: 34 }, { x: 280, y: 190, w: 22, h: 46 }].map((b) => (
            <Windows key={b.x} {...b} />
          ))}
          {Array.from({ length: 8 }, (_, i) => (
            <g key={i}>
              <path d={`M159 ${134.300 - i * 12.500}h30`} stroke="#a8ffe9" strokeWidth="1.600" />
              <path d={`M165 ${141 - i * 12.500}h18`} stroke="#ffe08a" strokeWidth="3" strokeDasharray="2 2" />
            </g>
          ))}
          <path d="M164 156h20M163 164h22" stroke="#ffe08a" strokeWidth="3" strokeDasharray="2.500 2.500" />
          <circle cx="174" cy="9" r="4.500" fill="#ff8f7a" opacity=".35" />
          <circle cx="174" cy="9" r="1.800" fill="#ff8f7a" />
        </>
      }
    >
      <path d="M0 150Q45 104 92 134T190 128 270 118 320 136V210H0z" fill="#a9d8c6" />
      <path d="M0 170Q60 132 120 158T240 152 320 160V210H0z" fill={LEAF} />
      <Block x={22} y={190} w={24} h={44} fill="#eaf1f7" glass="#8cc4ec" />
      <Block x={50} y={190} w={30} h={32} fill="#f7e3cf" glass="#d99f77" />
      <Block x={84} y={190} w={22} h={56} fill="#d9e6f2" glass="#7db6e3" />
      <Block x={110} y={190} w={26} h={36} fill="#eaf1f7" glass="#8cc4ec" />
      <Block x={214} y={190} w={26} h={50} fill="#eaf1f7" glass="#8cc4ec" />
      <Block x={244} y={190} w={32} h={34} fill="#f7e3cf" glass="#d99f77" />
      <Block x={280} y={190} w={22} h={46} fill="#d9e6f2" glass="#7db6e3" />
      {/* Taipei 101 */}
      <path d="M144 190h60v-14h-60z" fill="#8fcfc3" />
      <path d="M158 176l5-30h22l5 30z" fill="#57ac9f" />
      <path d="M174 176v-30h11l5 30z" fill="#3f9487" />
      {Array.from({ length: 8 }, (_, i) => {
        const y = 146 - i * 12.5
        return (
          <g key={i}>
            <path d={`M164 ${y}l-4 -11h28l-4 11z`} fill="#6cc0b2" />
            <path d={`M174 ${y}v-11h14l-4 11z`} fill="#479e91" />
            <path d={`M159 ${y - 11}h30v-1.500h-30z`} fill="#d5f1ea" />
          </g>
        )
      })}
      <path d="M167 46h14v-9h-14zM170 37h8v-7h-8z" fill="#57ac9f" />
      <path d="M174 30V9" stroke="#3f9487" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M0 188h320v22H0z" fill={GRASS} />
      {[12, 40, 72, 100, 130, 214, 246, 274, 306].map((x, i) => (
        <Tree key={x} x={x} y={200 + (i % 2) * 4} r={7 + (i % 3)} />
      ))}
    </Scene>
  )
}

export function Shanghai() {
  return (
    <Scene
      time="dusk"
      behind={<Sun x={40} y={122} r={15} fill="#ffd9a0" />}
      clouds={
        <>
          <Cloud src={big} x={-50} y={10} w={170} o={0.9} />
          <Cloud src={small} x={120} y={34} w={90} o={0.7} />
        </>
      }
      lit={
        <>
          {[{ x: 132, y: 168, w: 24, h: 58 }, { x: 292, y: 168, w: 22, h: 40 }, { x: 36, y: 168, w: 26, h: 36 }, { x: 6, y: 168, w: 24, h: 50 }, { x: 166, y: 168, w: 32, h: 80 }].map((b) => (
            <Windows key={b.x} {...b} />
          ))}
          <path d="M84 122h28M83.500 128h29M88 74h20" stroke="#ffd0e2" strokeWidth="2" strokeDasharray="2 2.500" />
          <path d="M209 128q16 8 32-2M211 92q14 8 30-2M214 58q12 7 26-1" stroke="#bff0ff" strokeWidth="1.800" fill="none" />
          <path d="M261 49h14" stroke="#ffe9a8" strokeWidth="1.600" />
          <circle cx="98" cy="22" r="1.800" fill="#ff9db8" />
          <path d="M92 176v26M98 176v22M182 176v28M228 176v24M268 176v20" stroke="#ffd58f" strokeWidth="3" strokeDasharray="1.500 4" opacity=".55" />
        </>
      }
    >
      <g fill="#b9def7">
        <path d="M0 168v-34h22v-14h20v26h18v-20h24v42zM120 168v-40h20v14h22v-24h18v50zM290 168v-52h30v52z" />
      </g>
      {/* Oriental Pearl Tower */}
      <g>
        <path d="M84 168l10-42M112 168l-10-42M98 168v-42" stroke="#c9849a" strokeWidth="4" />
        <path d="M94 128h8V58h-8z" fill="#dfa3b4" />
        <circle cx="98" cy="126" r="15" fill="#e0567a" />
        <path d="M98 111a15 15 0 0 1 0 30z" fill="#b93a5e" />
        <path d="M84 122h28" stroke="#f7c9d5" strokeWidth="2" />
        <circle cx="98" cy="74" r="10" fill="#e0567a" />
        <path d="M98 64a10 10 0 0 1 0 20z" fill="#b93a5e" />
        <circle cx="98" cy="52" r="4.500" fill="#e0567a" />
        <path d="M98 48V22" stroke="#b93a5e" strokeWidth="2" strokeLinecap="round" />
      </g>
      <Block x={132} y={168} w={24} h={58} fill="#eaf1f7" glass="#8cc4ec" />
      {/* Jin Mao Tower */}
      <path d="M166 168V84h4V72h4V62h4l4-14 4 14h4v10h4v12h4v84z" fill="#e8d6b4" />
      <path d="M182 168V48l4 14h4v10h4v12h4v84z" fill="#cdb68c" />
      <path d="M166 96h32M166 112h32M166 128h32M166 144h32" stroke="#fff" strokeWidth="1.500" opacity=".7" />
      {/* Shanghai Tower, turning as it rises */}
      <path d="M206 168c-2-50 4-100 12-148l20 8c4 46 6 92 2 140z" fill="#6fb9ec" />
      <path d="M226 168c8-50 2-96-2-145l14 5c4 46 6 92 2 140z" fill="#4a9bd8" />
      <path d="M209 128q16 8 32-2M211 92q14 8 30-2M214 58q12 7 26-1" stroke="#d6eefd" strokeWidth="1.600" fill="none" />
      {/* World Financial Center */}
      <path fillRule="evenodd" d="M252 168V96l6-54h20l6 54v72zM261 49l1.500 12h11l1.500-12z" fill="#a8cbe6" />
      <path d="M270 168V61h3.500L275 49v-7h3l6 54v72z" fill="#7fb0d6" />
      <Block x={292} y={168} w={22} h={40} fill="#f7e3cf" glass="#d99f77" />
      <Block x={36} y={168} w={26} h={36} fill="#f7e3cf" glass="#d99f77" />
      <Block x={6} y={168} w={24} h={50} fill="#eaf1f7" glass="#8cc4ec" />
      <path d="M0 164q80-8 160 0t160-2v14H0z" fill={WOOD} />
      <path d="M0 172h320v38H0z" fill={WATER} />
      <path d="M20 184h50M110 180h34M190 190h60M270 182h34M60 200h70M230 203h40" stroke="#fff" strokeWidth="2" strokeLinecap="round" opacity=".6" />
      <path d="M132 192h46l-6 9h-34z" fill={RED} />
      <path d="M140 192v-7h28v7z" fill="#fff" />
    </Scene>
  )
}

const HOUSES = [
  { x: 0, y: 134, w: 22, h: 36, fill: "#f8d77e" },
  { x: 22, y: 134, w: 20, h: 44, fill: "#fff" },
  { x: 42, y: 134, w: 22, h: 34, fill: "#f3a58c" },
  { x: 64, y: 134, w: 18, h: 42, fill: "#a9d4f2" },
  { x: 0, y: 172, w: 24, h: 40, fill: "#f3a58c" },
  { x: 24, y: 172, w: 20, h: 34, fill: "#a9d4f2" },
  { x: 44, y: 172, w: 22, h: 42, fill: "#f8d77e" },
  { x: 66, y: 172, w: 20, h: 36, fill: "#fff" },
  { x: 86, y: 172, w: 22, h: 30, fill: "#f3a58c" },
]

export function Porto() {
  return (
    <Scene
      time="day"
      clouds={
        <>
          <Cloud src={big} x={140} y={6} w={190} o={0.95} />
          <Cloud src={small} x={-30} y={18} w={100} o={0.75} />
        </>
      }
    >
      <path d="M150 172Q210 112 320 104V172z" fill={LEAF} />
      <path d="M0 172V88q50-10 84 4t40 80z" fill={GRASS} />
      {/* The cathedral's tower over the old town */}
      <path d="M36 92V56h16v36z" fill={STONE} />
      <path d="M44 92V56h8v36z" fill={SHADE} />
      <path d="M34 56h20l-4-6h-12zM42 50h4v-10h-4z" fill={SHADE} />
      <path d="M41 74v-7a3 3 0 0 1 6 0v7z" fill="#7a94a8" />
      {HOUSES.map(({ x, y, w, h, fill }) => (
        <g key={`${x} ${y}`}>
          <path d={`M${x} ${y - h}h${w}v${h}h${-w}z`} fill={fill} />
          <path d={`M${x + w - 5} ${y - h}h5v${h}h-5z`} fill="#0b4d8a" opacity=".1" />
          <path d={`M${x - 1.500} ${y - h}l${w / 2 + 1.500} -8 ${w / 2 + 1.500} 8z`} fill="#e07a4f" />
          <path d={`M${x + 6} ${y - h + 6}V${y - 3}M${x + w - 7} ${y - h + 6}V${y - 3}`} stroke="#5d7f98" strokeWidth="3.600" strokeDasharray="5 5" />
        </g>
      ))}
      {/* Dom Luís I bridge */}
      <g fill="none" stroke="#5b7d96">
        <path d="M112 172Q198 28 284 172" strokeWidth="6" />
        <path d="M124 172Q198 52 272 172" strokeWidth="2.500" />
        <path d="M134 92v46M152 92v23M170 92v10M226 92v10M244 92v23M262 92v46" strokeWidth="2.500" />
        <path d="M150 116v38M174 101v53M198 97v57M222 101v53M246 116v38" strokeWidth="1.600" />
        <path d="M112 156h172" strokeWidth="4" />
      </g>
      <path d="M84 86h236v6H84z" fill="#46667e" />
      <path d="M84 82.500h236" stroke="#46667e" strokeWidth="1.200" />
      {/* The metro crosses on top */}
      <path d="M196 72h50a4 4 0 0 1 4 4v7h-58v-7a4 4 0 0 1 4-4z" fill="#fff" />
      <path d="M197 76h48" stroke="#5fb4ec" strokeWidth="4" strokeDasharray="7 2.500" />
      <path d="M284 172v-80h36v80z" fill={STONE} />
      <path d="M284 172v-80h8v80z" fill={SHADE} />
      <path d="M0 170h320v40H0z" fill={DEEP} />
      <path d="M12 182h40M96 180h30M250 186h50M30 200h40M210 203h44" stroke="#fff" strokeWidth="2" strokeLinecap="round" opacity=".55" />
      {/* A rabelo, the boat that carried port */}
      <path d="M128 188q36 12 76-3l-10 14h-54z" fill="#8a5a3c" />
      <path d="M164 188v-34" stroke="#6b4530" strokeWidth="2" />
      <path d="M148 157h33q4 13-1 25h-31q4-12-1-25z" fill="#fff" />
      <path d="M150 188v-6h8v6zM174 188v-6h8v6z" fill="#c98a4e" />
    </Scene>
  )
}

export function Athens() {
  return (
    <Scene
      time="sunset"
      behind={<Sun x={48} y={112} />}
      clouds={
        <>
          <Cloud src={long} x={110} y={10} w={250} o={0.9} />
          <Cloud src={small} x={-24} y={34} w={96} o={0.75} />
        </>
      }
    >
      <path d="M0 160Q50 120 110 146T230 138 320 126V210H0z" fill="#b5dcc3" />
      {/* The Acropolis */}
      <path d="M40 178l14-44 22-14h170l24 16 16 42z" fill="#e6d6b8" />
      <path d="M196 120h50l24 16 16 42h-70z" fill="#d2bd98" />
      <path d="M64 178l10-32M110 178l6-28M150 178l-4-24M232 178l-8-32" stroke="#c7b18a" strokeWidth="2.500" strokeLinecap="round" />
      {/* The Parthenon */}
      <path d="M84 120h152v-5H84zM89 115h142v-4H89z" fill="#fff" />
      <path d="M96 111h128V72H96z" fill="#cfc0a5" />
      {Array.from({ length: 8 }, (_, i) => (
        <g key={i}>
          <path d={`M${94 + i * 17.700} 111l1-38h7l1 38z`} fill="#fdf9f0" />
          <path d={`M${99 + i * 17.700} 111v-38h3l1 38z`} fill="#e3d8c4" />
          <path d={`M${93 + i * 17.700} 74h11v-3h-11z`} fill="#fff" />
        </g>
      ))}
      <path d="M89 71h142v-9H89z" fill="#f6efe1" />
      <path d="M89 66.500h142" stroke={SHADE} strokeWidth="4" strokeDasharray="4 6" />
      <path d="M85 62h150L160 38z" fill="#fff" />
      <path d="M103 59h114L160 42z" fill={SHADE} />
      {/* The old town below */}
      <path d="M0 176h320v34H0z" fill={GRASS} />
      {[
        [8, 34, 24], [46, 30, 30], [82, 28, 20], [186, 32, 22], [222, 28, 30], [256, 36, 22], [296, 26, 30],
      ].map(([x, w, h], i) => (
        <g key={x}>
          <path d={`M${x} ${192 - h}h${w}v${h}h${-w}z`} fill="#fff" />
          <path d={`M${x + w * 0.68} ${192 - h}h${w * 0.32}v${h}h${-w * 0.32}z`} fill="#d5e4ef" />
          {i % 2 === 0 && <path d={`M${x - 2} ${192 - h}l${w / 2 + 2} -8 ${w / 2 + 2} 8z`} fill="#e58a62" />}
          <path d={`M${x + 6} ${192 - h + 6}h5v7h-5z`} fill="#3b8fd6" />
          <path d={`M${x + 15} 192v-9h6v9z`} fill="#3b8fd6" />
        </g>
      ))}
      {[40, 78, 176, 218, 290].map((x) => (
        <Cypress key={x} x={x} y={196} h={30} />
      ))}
      {[120, 144, 160].map((x, i) => (
        <Tree key={x} x={x} y={198 + i * 2} r={8} fill="#9dbf8e" />
      ))}
    </Scene>
  )
}

const Chalet = ({ x, y, s = 1 }: { x: number; y: number; s?: number }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <path d="M4 0v-20h36V0z" fill="#b97a4c" />
    <path d="M4 0v-8h36v8z" fill={STONE} />
    <path d="M4-20L22-33 40-20z" fill="#a4683d" />
    <path d="M-2-17L22-36 46-17" stroke="#6d452b" strokeWidth="4" fill="none" strokeLinejoin="round" />
    <path d="M10-18h6v6h-6zM28-18h6v6h-6zM19-28h6v5h-6z" fill="#fdf3c8" />
    <path d="M8-10.500h28" stroke={RED} strokeWidth="2.500" strokeDasharray="3 1.500" />
  </g>
)

export function Zermatt() {
  return (
    <Scene
      time="night"
      behind={<><Stars /><Moon x={228} y={34} /></>}
      clouds={
        <>
          <Cloud src={long} x={-80} y={34} w={230} o={0.9} />
          <Cloud src={small} x={236} y={20} w={100} o={0.85} />
        </>
      }
      lit={
        <>
          {[[82, 194, 1], [206, 190, 0.85], [148, 202, 1.050]].map(([x, y, s]) => (
            <g key={x} transform={`translate(${x} ${y}) scale(${s})`}>
              <circle cx="22" cy="-14" r="24" fill="#ffc861" opacity=".13" />
              <path d="M10-18h6v6h-6zM28-18h6v6h-6zM19-28h6v5h-6z" fill="#ffd76e" />
            </g>
          ))}
        </>
      }
    >
      <path d="M0 150l40-46 26 22 34-40 40 50 60 10 50-54 32 30 38-34v90H0z" fill="#c5dcee" />
      <path d="M40 104l-14 16 10-2 6 6 8-10zM100 86l-16 19 12-3 8 8 8-10zM250 92l-16 17 12-2 8 7 10-8z" fill="#fff" />
      {/* The Matterhorn */}
      <path d="M78 172l40-62 22-22 14-48 12-22 8 5 12 40 28 34 44 75z" fill="#8ea9c1" />
      <path d="M174 23l12 40 28 34 44 75h-92l8-52-14-30 6-38z" fill="#6c8aa6" />
      <path d="M154 40l12-22 8 5 12 40-10 8-6-14-4 20-10-10-8 22-8-1 14-48z" fill="#fff" />
      <path d="M174 23l12 40-10 8-6-14-2-20z" fill="#dce9f4" />
      <path d="M118 110l22-22 6 14-12 20-6-6-14 20-8-4zM214 97l20 34-10 2-10-16-6 6-8-22z" fill="#fff" opacity=".9" />
      <path d="M0 166Q70 128 150 156T320 140V210H0z" fill={LEAF} />
      <path d="M0 184Q90 158 190 178T320 170V210H0z" fill={GRASS} />
      {[14, 30, 44, 60, 262, 278, 292, 308].map((x, i) => (
        <Pine key={x} x={x} y={174 - (i % 3) * 3} h={24 + (i % 2) * 8} />
      ))}
      <Chalet x={82} y={194} />
      <Chalet x={206} y={190} s={0.85} />
      <Chalet x={148} y={202} s={1.050} />
      {[70, 136, 200, 256].map((x) => (
        <Pine key={x} x={x} y={204} h={26} />
      ))}
    </Scene>
  )
}

const ROOFS = [
  { y: 164, w: 46, h: 20 },
  { y: 140, w: 41, h: 18 },
  { y: 118, w: 36, h: 16 },
  { y: 98, w: 31, h: 15 },
  { y: 79, w: 26, h: 14 },
]

export function Kyoto() {
  return (
    <Scene
      time="dawn"
      behind={<Sun x={186} y={104} r={15} fill="#fff3e0" />}
      clouds={
        <>
          <Cloud src={big} x={150} y={14} w={190} o={0.95} />
          <Cloud src={small} x={-34} y={26} w={100} o={0.8} />
        </>
      }
    >
      <path d="M0 156Q60 100 130 132T250 116 320 134V210H0z" fill="#a9d8c6" />
      <path d="M0 176Q80 140 170 162T320 154V210H0z" fill={LEAF} />
      {/* A five-storey pagoda */}
      <path d="M92 65V26" stroke="#8a6a3c" strokeWidth="2.500" strokeLinecap="round" />
      <path d="M87 54h10M88 48h8M89 42h6" stroke="#c79a4b" strokeWidth="2.200" strokeLinecap="round" />
      {ROOFS.map(({ y, w, h }) => (
        <g key={y}>
          <path d={`M${92 - w * 0.52} ${y + 8}v${-h}h${w * 1.040}v${h}z`} fill="#c8553d" transform={`translate(0 ${h - 6})`} />
          <path d={`M92 ${y + 8}v${-h}h${w * 0.52}v${h}z`} fill="#9d3f2c" transform={`translate(0 ${h - 6})`} />
          <path d={`M${92 - w * 0.34} ${y + 8}h${w * 0.68}`} stroke="#fdf3dc" strokeWidth="5" strokeDasharray="5 3" />
          <path d={`M${92 - w} ${y + 1}q${w * 0.42} -1 ${w * 0.55} -13h${w * 0.9}q${w * 0.13} 12 ${w * 0.55} 13l-3 3h${-w * 2 + 6}z`} fill="#5b7386" />
          <path d={`M92 ${y - 12}h${w * 0.45}q${w * 0.13} 12 ${w * 0.55} 13l-3 3h${-w + 3}z`} fill="#465c6d" />
        </g>
      ))}
      <path d="M56 190h72v6H56z" fill={STONE} />
      <path d="M0 190h320v20H0z" fill={GRASS} />
      <path d="M210 210l14-22h20l14 22z" fill={STONE} />
      {/* A torii gate */}
      <path d="M206 196l4-68h8l-1 68zM251 196l-1-68h8l4 68z" fill={RED} />
      <path d="M213 196l1-68h4l-1 68zM257 196l-3-68h4l4 68z" fill={DARK_RED} />
      <path d="M200 142h68v7h-68z" fill={RED} />
      <path d="M190 120q44 8 88 0l3 9q-47 6-94 0z" fill={RED} />
      <path d="M187 115q47 9 94 0l1 6q-48 8-96 0z" fill="#3d4f5d" />
      <path d="M229 131h10v11h-10z" fill="#3d4f5d" />
      {[[22, 196, 13], [150, 200, 12], [172, 194, 9], [294, 198, 14]].map(([x, y, r]) => (
        <Tree key={x} x={x} y={y} r={r} fill="#f7b9cd" />
      ))}
    </Scene>
  )
}

export function Rio() {
  return (
    <Scene
      time="day"
      clouds={
        <>
          <Cloud src={long} x={-70} y={62} w={210} o={0.9} />
          <Cloud src={big} x={190} y={8} w={150} o={0.9} />
        </>
      }
    >
      <path d="M150 152l26-22 22 10 26-20 30 22 28-16 38 22v14H150z" fill="#a9d8c6" />
      {/* Sugarloaf and Urca, with the cable car between them */}
      <path d="M238 160c3-28 10-62 30-62s28 34 36 62z" fill={WOOD} />
      <path d="M268 98c20 0 28 34 36 62h-28c5-20 2-44-8-62z" fill="#5fa277" />
      <path d="M190 160q6-26 26-27t34 27z" fill={LEAF} />
      <path d="M216 133q22 0 34 27h-26q2-15-8-27z" fill={WOOD} />
      <path d="M216 132L267 98" stroke="#46667e" strokeWidth="1.200" />
      <path d="M239 117v4" stroke="#46667e" strokeWidth="1.200" />
      <rect x="233" y="121" width="12" height="7" rx="2.500" fill={RED} />
      <path d="M0 156h320v54H0z" fill={DEEP} />
      <path d="M130 176Q220 164 320 174V210H130z" fill={WATER} />
      <path d="M232 164h30M282 168h26M226 176h20" stroke="#fff" strokeWidth="1.800" strokeLinecap="round" opacity=".6" />
      <path d="M264 176h15l-3 4h-9zM271 175v-13l8 11z" fill="#fff" />
      <path d="M170 210Q230 180 320 184V210z" fill="#fff" opacity=".85" />
      <path d="M180 210Q240 185 320 188V210z" fill="#f7e5bd" />
      {[[258, RED], [286, "#f5b83d"]].map(([x, fill]) => (
        <g key={x} transform={`translate(${x} 205) scale(.72)`}>
          <path d="M0 0v-20" stroke="#9a7b5f" strokeWidth="1.800" />
          <path d="M-13-15a13 11 0 0 1 26 0z" fill={fill as string} />
          <path d="M-4.500-15Q-4-24 0-26 4-24 4.500-15z" fill="#fff" />
        </g>
      ))}
      {/* Corcovado */}
      <path d="M0 210V166q48-4 78-28 16-14 30-15h30q14 2 26 20 24 38 62 67z" fill={WOOD} />
      <path d="M123 123h15q14 2 26 20 24 38 62 67h-66q-10-54-37-87z" fill="#5fa277" />
      <path d="M0 210v-22q40-10 74 0t70 22z" fill={LEAF} />
      <path d="M62 160q10-8 18-16M96 146q6-4 8-10M172 180q-8-12-14-18" stroke="#fff" strokeWidth="2" strokeLinecap="round" opacity=".18" />
      {/* Christ the Redeemer */}
      <path d="M112 124v-9h22v9z" fill={SHADE} />
      <path d="M115 115v-8h16v8z" fill={STONE} />
      <path d="M123 124v-17h8v8h3v9z" fill="#c9bda6" />
      <path d="M113 107q3-24 2-46h16q-1 22 2 46z" fill="#fbf8f1" />
      <path d="M124 107q2-24 0-46h7q-1 22 2 46z" fill={SHADE} />
      <path d="M78 47l8-1.500 14-1.500h46l14 1.500 8 1.500v3.500l-9 1.500-3 9-17-1-6 7h-20l-6-7-17 1-3-9-9-1.500z" fill="#fbf8f1" />
      <path d="M124 44h22l14 1.500 8 1.500v3.500l-9 1.500-3 9-17-1-6 7h-9z" fill={SHADE} />
      <path d="M118 70q1 18-1 35M122 72q1 16 0 33M129 70q0 18 1 35M103 48l-5 9M143 48l5 9" stroke="#b8ab93" strokeWidth="1" strokeLinecap="round" fill="none" />
      <path d="M119 45v-5h8v5z" fill={SHADE} />
      <path d="M117.500 34q0-7 5.500-7t5.500 7q0 5-2 8-1.500 3-3.500 3t-3.500-3q-2-3-2-8z" fill="#fbf8f1" />
      <path d="M123 27q5.500 0 5.500 7 0 5-2 8-1.500 3-3.500 3z" fill={SHADE} />
      <Palm x={18} y={208} h={48} />
      <Palm x={42} y={210} h={36} />
      <Palm x={304} y={208} h={44} />
    </Scene>
  )
}

const Pyramid = ({ x, y, w, h }: { x: number; y: number; w: number; h: number }) => (
  <g>
    <path d={`M${x} ${y}L${x + w * 0.5} ${y - h} ${x + w} ${y}z`} fill="#f3d79b" />
    <path d={`M${x + w * 0.62} ${y}L${x + w * 0.5} ${y - h} ${x + w} ${y}z`} fill="#d9b06c" />
    {[0.25, 0.42, 0.59, 0.76].map((at) => (
      <path key={at} d={`M${x + w * 0.5 * (1 - at) + 2} ${y - h + h * at}h${w * at * 0.62 - 2}`} stroke="#e2bf7e" strokeWidth="1.500" />
    ))}
  </g>
)

export function Giza() {
  return (
    <Scene
      time="sunset"
      behind={<Sun x={266} y={92} r={24} />}
      clouds={
        <>
          <Cloud src={big} x={-40} y={16} w={170} o={0.8} />
          <Cloud src={small} x={234} y={40} w={92} o={0.85} />
        </>
      }
    >
      <path d="M0 160q80-16 160-6t160-8v64H0z" fill="#fbe9c2" />
      <Pyramid x={208} y={162} w={96} h={62} />
      <Pyramid x={102} y={168} w={156} h={112} />
      {/* The smooth casing that's left at the top of the middle one */}
      <path d="M180 56l-15.300 22 6 4 8-5 6 6 5-4z" fill="#fffaf0" />
      <Pyramid x={6} y={174} w={134} h={92} />
      <path d="M0 176Q90 156 180 174T320 166V210H0z" fill="#f4dba4" />
      <path d="M0 192Q100 176 200 190T320 186V210H0z" fill="#eacb8a" />
      {/* The Sphinx */}
      <path d="M96 200q-6-24 16-26h44v26z" fill="#d3a55f" />
      <path d="M102 200q-2-15 10-16t15 16z" fill="#bd8d49" />
      <path d="M149 174h34l4 26h-42z" fill="#dfb572" />
      <path d="M166 139q15 0 18 13l7 27q-12 4-14-4h-22q-2 8-14 4l7-27q3-13 18-13z" fill="#dcae66" />
      <path d="M147 160l7 1.500M145 167l9 1.500M143 174l10 1M185 160l-7 1.500M187 167l-9 1.500M189 174l-10 1M156 144h20" stroke="#b27f3d" strokeWidth="2" strokeLinecap="round" />
      <path d="M156 150q10-5 20 0v13q-1 10-10 12-9-2-10-12z" fill="#fae3b4" />
      <path d="M166 148q6 0 10 2v13q-1 10-10 12z" fill="#ecca8d" />
      <path d="M159 157h4M169 157h4M163 168h6" stroke="#8a5c2e" strokeWidth="1.800" strokeLinecap="round" />
      <path d="M166 158v5" stroke="#c99a58" strokeWidth="1.600" strokeLinecap="round" />
      <path d="M143 203v-10q0-4 4-4h9q4 0 4 4v10zM172 203v-10q0-4 4-4h9q4 0 4 4v10z" fill="#f3d08f" />
      <path d="M148 203v-4M154 203v-4M177 203v-4M183 203v-4" stroke="#c4954f" strokeWidth="1.200" />
      {/* Two camels on their way */}
      {[222, 256].map((x) => (
        <g key={x} transform={`translate(${x} 190)`} fill="none" stroke="#a9743f" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 0V-9M7 0V-9M17 0V-9M21 0V-9" strokeWidth="1.800" />
          <path d="M3-10h18" strokeWidth="5" />
          <path d="M22-10q5 0 5-8l4 0" strokeWidth="2.800" />
          <path d="M7-13q5-8 10 0z" fill={RED} stroke={RED} strokeWidth="1.500" />
        </g>
      ))}
      <Palm x={34} y={204} h={46} />
      <Palm x={56} y={206} h={34} />
      <Palm x={302} y={206} h={48} />
    </Scene>
  )
}

export function Agra() {
  return (
    <Scene
      time="dawn"
      behind={<Sun x={236} y={84} r={16} fill="#fff3e0" />}
      clouds={
        <>
          <Cloud src={long} x={-70} y={20} w={210} o={0.9} />
          <Cloud src={small} x={232} y={26} w={100} o={0.85} />
        </>
      }
    >
      <path d="M0 158q40-18 80-10t80-4 80 4 80 8v54H0z" fill="#a9d8c6" />
      {/* The Taj Mahal */}
      {[58, 88, 232, 262].map((x, i) => {
        const [top, w] = i % 3 ? [82, 3] : [72, 4]
        return (
          <g key={x}>
            <path d={`M${x - w} 160l1-${160 - top}h${w * 2 - 2}l1 ${160 - top}z`} fill="#fdfaf4" />
            <path d={`M${x + 0.5} 160v-${160 - top}h${w - 1.5}l1 ${160 - top}z`} fill="#dccfc4" />
            <path d={`M${x - w - 1} ${top + 26}h${w * 2 + 2}M${x - w - 1} ${top + 52}h${w * 2 + 2}M${x - w - 1} ${top}h${w * 2 + 2}`} stroke="#cdbdb2" strokeWidth="2" />
            <path d={`M${x - w} ${top - 1}q0-${w * 2} ${w}-${w * 2.6} ${w} ${w * 0.6} ${w} ${w * 2.6}z`} fill="#fdfaf4" />
          </g>
        )
      })}
      <path d="M107 160v-46l9-6h88l9 6v46z" fill="#fdfaf4" />
      <path d="M190 160v-52h14l9 6v46z" fill="#e2d6cc" />
      <path d="M142 98h36v-7h-36z" fill="#efe6dc" />
      <path d="M143 92C125 74 143 58 160 46c17 12 35 28 17 46z" fill="#fffdf8" />
      <path d="M160 46c17 12 35 28 17 46h-13c12-18 8-34-4-46z" fill="#ddd0c6" />
      <path d="M160 47V34" stroke="#c79a4b" strokeWidth="2" strokeLinecap="round" />
      {[124, 196].map((x) => (
        <g key={x}>
          <path d={`M${x - 9} 108v-8h18v8z`} fill="#efe6dc" />
          <path d={`M${x - 6} 108v-7M${x} 108v-7M${x + 6} 108v-7`} stroke="#b9a59b" strokeWidth="2.400" />
          <path d={`M${x - 9} 100q-3-10 9-17 12 7 9 17z`} fill="#fffdf8" />
          <path d={`M${x} 83q12 7 9 17h-6q3-9-3-17z`} fill="#ddd0c6" />
          <path d={`M${x} 84v-6`} stroke="#c79a4b" strokeWidth="1.400" strokeLinecap="round" />
        </g>
      ))}
      <path d="M140 160V97h40v63z" fill="#fffdf8" />
      <path d="M140 160V97h40v63" stroke="#d8c8bc" strokeWidth="1.200" fill="none" />
      <path d="M147 160v-34q2-12 13-19 11 7 13 19v34z" fill="#c9b3ab" />
      <path d="M151 160v-31q2-9 9-14 7 5 9 14v31z" fill="#a98f8b" />
      <path d="M156 160v-14q1-4 4-6 3 2 4 6v14z" fill="#7d6768" />
      {[112, 126, 183, 197].map((x) =>
        [133, 157].map((y) => <path key={`${x} ${y}`} d={`M${x} ${y}v-10q1-5 5.500-8 4.500 3 5.500 8v10z`} fill="#bfa9a2" />),
      )}
      <path d="M46 168v-8h228v8z" fill={STONE} />
      <path d="M46 168v-3h228v3z" fill={SHADE} />
      <path d="M0 168h320v42H0z" fill={GRASS} />
      {/* The long pool in front, with the dome in it */}
      <path d="M142 168h36l38 42H104z" fill={STONE} />
      <path d="M147 170h26l32 40h-90z" fill={DEEP} />
      <path d="M150 170h20l5 14q2 14-15 24-17-10-15-24z" fill="#fff" opacity=".4" />
      <path d="M144 180h12M160 190h20M134 200h18" stroke="#fff" strokeWidth="1.800" strokeLinecap="round" opacity=".6" />
      {[[134, 178, 18], [122, 190, 25], [106, 205, 34], [186, 178, 18], [198, 190, 25], [214, 205, 34]].map(([x, y, h]) => (
        <Cypress key={x} x={x} y={y} h={h} />
      ))}
      {[[18, 188, 13], [48, 184, 9], [76, 198, 10], [244, 198, 10], [274, 184, 9], [304, 188, 13]].map(([x, y, r]) => (
        <Tree key={x} x={x} y={y} r={r} />
      ))}
    </Scene>
  )
}

const TOWERS = [
  { x: 126, y: 170, w: 20, h: 40, fill: "#f7e3cf", glass: "#d99f77" },
  { x: 148, y: 170, w: 22, h: 62, fill: "#eaf1f7", glass: "#8cc4ec" },
  { x: 198, y: 170, w: 20, h: 50, fill: "#d9e6f2", glass: "#7db6e3" },
  { x: 244, y: 170, w: 22, h: 66, fill: "#f7e3cf", glass: "#d99f77" },
  { x: 296, y: 170, w: 24, h: 48, fill: "#eaf1f7", glass: "#8cc4ec" },
  { x: 4, y: 170, w: 22, h: 30, fill: "#d9e6f2", glass: "#7db6e3" },
  { x: 28, y: 170, w: 20, h: 22, fill: "#f7e3cf", glass: "#d99f77" },
]

export function NewYork() {
  return (
    <Scene
      time="dusk"
      behind={<Sun x={148} y={98} r={16} fill="#ffd9a0" />}
      clouds={
        <>
          <Cloud src={big} x={176} y={8} w={170} o={0.85} />
          <Cloud src={long} x={-90} y={40} w={190} o={0.75} />
        </>
      }
      lit={
        <>
          {TOWERS.map((b) => (
            <Windows key={b.x} {...b} />
          ))}
          <path d="M178 164V94M184 164V80M190 164V94M273 164v-60M280 164v-68M287 164v-60" stroke="#ffd76e" strokeWidth="2.200" strokeDasharray="2.400 7" />
          <path d="M276 77q4-6 8 0M274.500 83q5.500-7 11 0" stroke="#fff0b8" strokeWidth="1.400" fill="none" />
          <circle cx="106" cy="25" r="13" fill="#ffc861" opacity=".22" />
          <path d="M106 15q6 6 4 10-1 4-4 4t-4-4q-2-4 4-10z" fill="#ffd76e" />
          <path d="M136 178v22M158 178v26M184 178v24M255 178v26M280 178v20" stroke="#ffd58f" strokeWidth="3" strokeDasharray="1.500 4" opacity=".5" />
        </>
      }
    >
      <path d="M0 170v-20h20v-10h26v16h60v-18h18v-20h22v14h24v-22h26v26h28v-20h24v14h24v-22h48v62z" fill="#b9def7" />
      {TOWERS.map((b) => (
        <Block key={b.x} {...b} />
      ))}
      {/* Empire State Building */}
      <path d="M170 170v-50h4V88h4V72h12v16h4v32h4v50z" fill="#e8d6b4" />
      <path d="M186 170V72h4v16h4v32h4v50z" fill="#cdb68c" />
      <path d="M180 72v-8h8v8zM182 64v-7h4v7z" fill="#d8c39b" />
      <path d="M184 57V38" stroke="#b79f74" strokeWidth="1.800" strokeLinecap="round" />
      {/* Chrysler Building */}
      <path d="M268 170v-70h24v70z" fill="#dfe8f0" />
      <path d="M283 170v-70h9v70z" fill="#aebfce" />
      <path d="M270 100q0-14 5-18 4-6 5-22 1 16 5 22 5 4 5 18z" fill="#c3d2df" />
      <path d="M280 60q1 16 5 22 5 4 5 18h-7q1-20-3-40z" fill="#93a8ba" />
      <path d="M280 64V46" stroke="#93a8ba" strokeWidth="1.600" strokeLinecap="round" />
      <path d="M0 170h320v40H0z" fill={DEEP} />
      <path d="M130 182h34M206 178h40M270 188h36M170 198h50M240 205h40" stroke="#fff" strokeWidth="2" strokeLinecap="round" opacity=".5" />
      {/* A ferry */}
      <path d="M214 192h50l-6 9h-38z" fill="#f28a2e" />
      <path d="M222 192v-6h34v6zM230 186v-5h16v5z" fill="#fff" />
      {/* Liberty Island */}
      <path d="M18 210q6-18 40-20h44q30 2 38 20z" fill={WOOD} />
      <path d="M46 196l6-12h56l6 12z" fill="#c9b691" />
      <path d="M58 184l4-30h36l4 30z" fill="#efe2c6" />
      <path d="M84 184l-1-30h15l4 30z" fill="#cbb990" />
      <path d="M58 154h44v-5H58zM56 187h48v-4H56z" fill="#fbf3e0" />
      <path d="M69 178v-14h5v14zM78 178v-14h5v14zM87 178v-14h5v14z" fill="#9c8a66" />
      {/* The statue: the raised arm first, then the robe over it */}
      <path d="M86 78q6-14 14-36l7 2q-5 26-11 42z" fill="#8fd0bd" />
      <path d="M98 78q6-16 9-34l-3-1q-4 20-12 36z" fill="#5fa893" />
      <path d="M100 43h12l-2-5h-8zM103 38h6l1.500-6h-9z" fill="#5fa893" />
      <path d="M100 32h12v-2.500h-12z" fill="#c79a4b" />
      <path d="M62 149q4-34 6-52 1-18 8-22h12q9 4 9 20 2 24 4 54z" fill="#8fd0bd" />
      <path d="M86 149q4-40 0-74h2q9 4 9 20 2 24 4 54z" fill="#5fa893" />
      <path d="M70 145q4-26 4-44M78 146q2-20 12-44M88 146q2-14 5-26M72 92q10 8 22 0" stroke="#4c937f" strokeWidth="1.600" strokeLinecap="round" fill="none" />
      <path d="M70 78q-10 8-10 20l12 6 4-14z" fill="#8fd0bd" />
      <path d="M56 92l11-4 7 17-11 4z" fill="#b8e6d8" />
      <path d="M67 88l7 17-3 1-7-17z" fill="#5fa893" />
      <path d="M78 76v-6h8v6z" fill="#5fa893" />
      <path d="M75 60q0-7 7-7t7 7q0 6-3 9-2 3-4 3t-4-3q-3-3-3-9z" fill="#a9dfce" />
      <path d="M82 53q7 0 7 7 0 6-3 9-2 3-4 3z" fill="#6fb8a3" />
      <path d="M73 57h18v-4H73z" fill="#5fa893" />
      <path d="M74 53l-7-6M77 52l-4-9M82 52V41M87 52l4-9M90 53l7-6" stroke="#8fd0bd" strokeWidth="2" strokeLinecap="round" />
      {[[30, 206, 7], [42, 202, 6], [120, 203, 6], [132, 208, 7]].map(([x, y, r]) => (
        <Tree key={x} x={x} y={y} r={r} />
      ))}
    </Scene>
  )
}

export function Banff() {
  return (
    <Scene
      time="day"
      clouds={
        <>
          <Cloud src={big} x={-50} y={4} w={170} o={0.9} />
          <Cloud src={small} x={212} y={12} w={110} o={0.85} />
        </>
      }
    >
      {/* The Valley of the Ten Peaks */}
      <path d="M0 140V96l18-18 16 14 22-34 20 24 14-10 24 42 20-52 22-24 20 20 14 34 18-30 20-16 24 30 16-18 18 22 34 26v60z" fill="#a9c3d8" />
      <path d="M0 150v-26l30-26 22 20 26-50 14 12 12 24 24 20 20-46 20-14 18 22 18 34 22-34 22 14 24 26 48 10v40z" fill="#86a3bb" />
      <path d="M78 68l14 12 12 24 24 20 6 26H92l-4-44-12-14zM168 64l18 22 18 34 6 30h-40l4-44-10-18zM226 86l22 14 24 26 48 10v14h-80l-6-34z" fill="#6a89a3" />
      <path d="M56 58l20 24-8 4-10-10-4 12-10-6zM156 22l20 20 5 14-11-4-8 10-8-12-10 8-8-2zM246 46l18 22-8 4-10-12-8 8-10-4z" fill="#fff" />
      <path d="M78 68l14 12 4 10-10-2-6 10-6-12-8 8zM168 64l12 14-8 6-6-8-8 12-6-8-4 2zM226 86l14 9-6 7-8-5-10 9z" fill="#fff" opacity=".92" />
      <path d="M96 118l6 26M184 104l2 34M242 112l4 28M112 126l8 18" stroke="#fff" strokeWidth="2.500" strokeLinecap="round" opacity=".5" />
      {/* Forest down to the shore */}
      <path d="M0 160V134q34-4 62 14t58 12zM320 160v-32q-40 0-66 18t-64 14z" fill={WOOD} />
      <path d="M0 156q160-8 320 0v10H0z" fill="#5fa277" />
      {[4, 16, 28, 42, 56, 72, 92, 226, 244, 260, 274, 288, 302, 316].map((x, i) => (
        <Pine key={x} x={x} y={162} h={18 + ((i * 5) % 4) * 4} />
      ))}
      <path d="M0 160h320v50H0z" fill="#35bfc9" />
      <path d="M0 160h320v7q-160 8-320 0z" fill="#1f9fb0" opacity=".55" />
      <path d="M130 160l26 26 14-10 12 12 26-28z" fill="#fff" opacity=".22" />
      <path d="M60 176h44M196 174h36M110 192h30M232 190h50M176 203h44" stroke="#fff" strokeWidth="2" strokeLinecap="round" opacity=".55" />
      {/* A canoe */}
      <path d="M150 186v-8q0-4 4-4t4 4v8zM178 186v-8q0-4 4-4t4 4v8z" fill="#f5b83d" />
      <circle cx="154" cy="170" r="3.600" fill="#8a5a3c" />
      <circle cx="182" cy="170" r="3.600" fill="#8a5a3c" />
      <path d="M160 173l10 20M188 173l9 19" stroke="#8a5a3c" strokeWidth="1.800" strokeLinecap="round" />
      <path d="M130 181q6 5 14 5h48q8 0 14-5-1 14-14 14h-48q-13 0-14-14z" fill={RED} />
      <path d="M134 191q4 4 10 4h48q7 0 10-4z" fill={DARK_RED} />
      {/* The near shore */}
      <path d="M0 210v-24q30 0 48 10t34 14zM320 210v-18q-24 0-36 8t-28 10z" fill={STONE} />
      <path d="M0 210v-12q20 0 36 5t24 7zM320 210v-9q-18 0-30 9z" fill={SHADE} />
      <Pine x={16} y={200} h={62} />
      <Pine x={42} y={206} h={44} />
      <Pine x={304} y={204} h={54} />
    </Scene>
  )
}

/** A tier of the Turtle Tower standing on `y`: a wall with arches, under a roof that turns up at the ends. */
const Tier = ({ y, w, h, arches }: { y: number; w: number; h: number; arches: number }) => (
  <g>
    <path d={`M${104 - w / 2} ${y - h}h${w}v${h}h${-w}z`} fill="#efe0bd" />
    <path d={`M${104 + w * 0.2} ${y - h}h${w * 0.3}v${h}h${-w * 0.3}z`} fill="#cfba8e" />
    {Array.from({ length: arches }, (_, i) => {
      const x = 104 + (i - (arches - 1) / 2) * (w / (arches + 0.2))
      return <path key={i} d={`M${x - 3.5} ${y - 2}v${-h * 0.4}q0-4 3.500-4t3.500 4v${h * 0.4}z`} fill="#6e5b45" />
    })}
    <path d={`M${104 - w / 2 - 7} ${y - h - 4}q6 2 9-4h${w - 4}q3 6 9 4l-4 6h${-w - 6}z`} fill="#8f7a5c" />
  </g>
)

export function Hanoi() {
  return (
    <Scene
      time="sunset"
      behind={<Sun x={196} y={92} r={20} />}
      clouds={
        <>
          <Cloud src={long} x={-60} y={14} w={230} o={0.85} />
          <Cloud src={small} x={226} y={28} w={104} o={0.85} />
        </>
      }
    >
      {/* The old quarter behind the trees */}
      {[[0, 24, 44, "#f8d77e"], [24, 18, 54, "#fff"], [42, 22, 40, "#a9d4f2"], [140, 20, 42, "#f3a58c"], [160, 18, 52, "#f8d77e"], [178, 24, 38, "#fff"], [278, 20, 50, "#f8d77e"], [298, 24, 42, "#f3a58c"]].map(([x, w, h, fill]) => (
        <Block key={x as number} x={x as number} y={152} w={w as number} h={h as number} fill={fill as string} glass="#5d7f98" />
      ))}
      <path d="M0 158v-26q14-12 28-2 12-14 28-2 16-10 28 4 14-12 30 0 14-14 30-2 14-10 28 2 16-12 30 0 14-12 28 0 16-14 30-2 14-12 30 0 16-8 30 2v26z" fill={WOOD} />
      <path d="M0 150h320v60H0z" fill={DEEP} />
      <path d="M0 150h320v6q-160 6-320 0z" fill="#46667e" opacity=".25" />
      <path d="M20 168h34M150 164h40M24 190h50M132 186h40M180 202h60M60 203h30" stroke="#fff" strokeWidth="2" strokeLinecap="round" opacity=".55" />
      {/* The Turtle Tower on its island */}
      <path d="M84 182h40l-4 16H88z" fill="#efe0bd" opacity=".3" />
      <path d="M58 180q8-14 46-14t46 14q-46 8-92 0z" fill={LEAF} />
      <path d="M58 180q46 8 92 0-4 5-46 5t-46-5z" fill="#c7b18a" />
      <Tier y={170} w={54} h={24} arches={3} />
      <Tier y={140} w={42} h={18} arches={3} />
      <Tier y={116} w={24} h={16} arches={1} />
      <path d="M88 94q10-2 16-14 6 12 16 14z" fill="#8f7a5c" />
      <path d="M104 82v-8" stroke="#8f7a5c" strokeWidth="2" strokeLinecap="round" />
      <Tree x={70} y={176} r={7} />
      <Tree x={140} y={176} r={6} />
      {/* The red bridge to the temple's island */}
      <path d="M262 174q30-14 58-10v28q-40 2-58-18z" fill={LEAF} />
      <path d="M262 174q18 20 58 18v5q-46 2-58-23z" fill="#c7b18a" />
      <path d="M284 168v-22h36v22z" fill="#f8e3b8" />
      <path d="M274 148q10 0 14-13h32v13z" fill="#a8553c" />
      <path d="M292 168v-14h9v14zM308 168v-14h9v14z" fill={DARK_RED} />
      <path d="M186 184v14M206 175v22M226 171v24M246 171v18" stroke={DARK_RED} strokeWidth="3" strokeLinecap="round" />
      <path d="M170 186q56-34 110-14" stroke={RED} strokeWidth="6" fill="none" />
      <path d="M170 174q56-34 110-14" stroke={RED} strokeWidth="2.600" fill="none" />
      <path d="M170 187v-15M184 180v-15M198 174v-15M212 170v-15M226 168v-15M240 167v-15M254 168v-15M268 170v-15M280 174v-15" stroke={RED} strokeWidth="2.400" strokeLinecap="round" />
      <path d="M0 210v-10q80-10 160 0t160-4v14z" fill={GRASS} />
      {[[214, 208, 9], [300, 206, 10], [18, 208, 10]].map(([x, y, r]) => (
        <Tree key={x} x={x} y={y} r={r} fill="#f28f8f" />
      ))}
    </Scene>
  )
}
