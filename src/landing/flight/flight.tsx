import { lazy, Suspense, useRef, type ReactNode } from "react"
import { motion, useReducedMotion, useTransform } from "motion/react"
import { usePull } from "./pull"

const Scene = lazy(() => import("./scene"))

/** The scene's soft top edge, which overlaps the bottom of the page. */
const SEAM = 40

/** A secret under the page: keep pushing past the bottom and it lifts to show a plane flying from sunset into night. */
export function Flight({ children }: { children: ReactNode }) {
  const { lift, flight, near, open } = usePull()
  const still = useReducedMotion() ?? false
  const scene = useRef<HTMLDivElement>(null)
  const y = useTransform(lift, (v) => (still ? 0 : -v * Math.max(0, (scene.current?.offsetHeight ?? 0) - SEAM)))
  return (
    <>
      <motion.div style={{ y }}>{children}</motion.div>
      {near && (
        <Suspense>
          <Scene ref={scene} lift={lift} flight={flight} open={open} still={still} />
        </Suspense>
      )}
    </>
  )
}
