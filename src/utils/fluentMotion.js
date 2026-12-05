/**
 * fluentMotion.js
 * Catálogo centralizado de variantes y transiciones estilo
 * Microsoft Store / WinUI 3 (Fluent Design System) para Framer Motion.
 *
 * REGLAS GPU: solo se animan `transform` (x, y, scale) y `opacity`.
 * Nunca width/height/top/left/margin para evitar Reflow.
 */

// ─────────────────────────────────────────────
// CURVAS EASING OFICIALES WINUI 3
// ─────────────────────────────────────────────
export const EASE = {
  decelerate: [0.1, 0.9, 0.2, 1],   // Entradas, hover   — Fast Out Slow In
  accelerate: [0.7, 0, 1, 0.5],      // Salidas           — Slow Out Fast In
  standard:   [0.8, 0, 0.2, 1],      // Movimiento A→B
}

// ─────────────────────────────────────────────
// DURACIONES
// ─────────────────────────────────────────────
export const DUR = {
  fast:   0.167, // 167ms
  normal: 0.25,  // 250ms
  slow:   0.333, // 333ms
  page:   0.42,  // 420ms para planeo suave WinUI 3
}

// ─────────────────────────────────────────────
// SPRING PHYSICS
// ─────────────────────────────────────────────
/** Resorte reactivo para hover/tap en tarjetas */
export const cardSpring = {
  type: 'spring',
  stiffness: 400,
  damping: 18,
}

/** Resorte ágil para botones e ítems táctiles */
export const btnSpring = {
  type: 'spring',
  stiffness: 450,
  damping: 16,
}

/** Resorte fluido para el indicador de nav activo (Active Pill) */
export const navPillSpring = {
  type: 'spring',
  stiffness: 300,
  damping: 24,
}

// ─────────────────────────────────────────────
// VARIANTES DE PÁGINA (Fluent Entrance & Glide)
// ─────────────────────────────────────────────
/**
 * Usar en el wrapper de <Outlet> con <AnimatePresence mode="wait">.
 * Entrada y salida con escala y recorrido visible estilo Windows 11.
 */
export const pageVariants = {
  initial: { opacity: 0, y: 36, scale: 0.98 },
  animate: { opacity: 1, y: 0, scale: 1 },
  exit: {
    opacity: 0,
    y: -16,
    scale: 0.99,
    transition: { duration: 0.15, ease: [0.7, 0, 1, 0.5] },
  },
}

export const pageTransition = {
  duration: 0.42,
  ease: [0.1, 0.9, 0.2, 1],
}

// ─────────────────────────────────────────────
// VARIANTES DE MODAL / DRILL-IN
// ─────────────────────────────────────────────
/** Overlay semitransparente con blur */
export const overlayVariants = {
  initial: { opacity: 0 },
  animate: { opacity: 1 },
  exit:    { opacity: 0 },
}

export const overlayTransition = {
  duration: DUR.fast,
  ease: EASE.decelerate,
}

/** Transición de resorte WinUI 3 para apertura de tarjetas y modales */
export const drillInTransition = {
  type: 'spring',
  stiffness: 320,
  damping: 24,
  mass: 0.8,
}

/** Panel del modal o tarjeta expandida — Drill-In con planeo visible */
export const drillInVariants = {
  initial: { opacity: 0, scale: 0.88, y: 24 },
  animate: {
    opacity: 1,
    scale: 1,
    y: 0,
    transition: drillInTransition,
  },
  exit: {
    opacity: 0,
    scale: 0.92,
    y: 16,
    transition: { duration: 0.16, ease: [0.7, 0, 1, 0.5] },
  },
}

/** Sheet inferior en móvil (slide elástico) */
export const sheetVariants = {
  initial: { opacity: 0, y: 48, scale: 0.94 },
  animate: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: drillInTransition,
  },
  exit: {
    opacity: 0,
    y: 36,
    scale: 0.95,
    transition: { duration: 0.16, ease: [0.7, 0, 1, 0.5] },
  },
}

export const sheetTransition = drillInTransition

// ─────────────────────────────────────────────
// VARIANTES DE LISTA STAGGERED (Cascada Fluida)
// ─────────────────────────────────────────────
export const listContainerVariants = {
  initial: {},
  animate: {
    transition: { staggerChildren: 0.065, delayChildren: 0.04 },
  },
}

export const listItemTransition = {
  type: 'spring',
  stiffness: 260,
  damping: 22,
  mass: 0.9,
}

export const listItemVariants = {
  initial: { opacity: 0, y: 28, scale: 0.95 },
  animate: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: listItemTransition,
  },
  exit: {
    opacity: 0,
    x: -16,
    transition: { duration: 0.15 },
  },
}

// ─────────────────────────────────────────────
// STAGGER PARA GRILLAS (grid 2/3 cols)
// ─────────────────────────────────────────────
export const gridContainerVariants = {
  initial: {},
  animate: {
    transition: { staggerChildren: 0.065, delayChildren: 0.04 },
  },
}

export const gridItemTransition = listItemTransition

export const gridItemVariants = {
  initial: { opacity: 0, y: 28, scale: 0.95 },
  animate: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: gridItemTransition,
  },
}

// ─────────────────────────────────────────────
// HELPERS — Props de hover/tap para tarjetas y botones
// ─────────────────────────────────────────────
/** Spread en <motion.div> de tarjeta interactiva */
export const cardMotionProps = {
  whileHover: { y: -5, scale: 1.02 },
  whileTap:   { scale: 0.93 },
  transition: cardSpring,
}

/** Spread en <motion.button> o <motion.div> de botón primario */
export const btnMotionProps = {
  whileTap:   { scale: 0.90 },
  transition: btnSpring,
}

/** Spread en <motion.button> de asistencia / toggle */
export const toggleMotionProps = {
  whileTap:   { scale: 0.90 },
  transition: btnSpring,
}
