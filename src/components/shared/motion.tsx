"use client"

import { motion, useReducedMotion, type Variants } from "motion/react"
import type { ComponentProps, ReactNode } from "react"

const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1]

export const fadeUp: Variants = {
  hidden: { opacity: 0, y: 14 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.4, ease: EASE } },
}

export const fadeIn: Variants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1, transition: { duration: 0.35, ease: "easeOut" } },
}

export const scaleIn: Variants = {
  hidden: { opacity: 0, scale: 0.96 },
  visible: { opacity: 1, scale: 1, transition: { duration: 0.35, ease: EASE } },
}

export function staggerContainer(
  stagger = 0.06,
  delayChildren = 0
): Variants {
  return {
    hidden: {},
    visible: { transition: { staggerChildren: stagger, delayChildren } },
  }
}

type StaggerGroupProps = {
  children: ReactNode
  className?: string
  stagger?: number
  delayChildren?: number
} & Omit<ComponentProps<typeof motion.div>, "children" | "variants">

export function StaggerGroup({
  children,
  className,
  stagger = 0.06,
  delayChildren = 0,
  ...props
}: StaggerGroupProps) {
  const reduce = useReducedMotion()
  if (reduce) return <div className={className}>{children}</div>
  return (
    <motion.div
      variants={staggerContainer(stagger, delayChildren)}
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, margin: "-40px" }}
      className={className}
      {...props}
    >
      {children}
    </motion.div>
  )
}

type StaggerItemProps = {
  children: ReactNode
  className?: string
} & Omit<ComponentProps<typeof motion.div>, "children" | "variants">

export function StaggerItem({ children, className, ...props }: StaggerItemProps) {
  const reduce = useReducedMotion()
  if (reduce) return <div className={className}>{children}</div>
  return (
    <motion.div variants={fadeUp} className={className} {...props}>
      {children}
    </motion.div>
  )
}

type FadeInProps = {
  children: ReactNode
  className?: string
  delay?: number
  y?: number
  once?: boolean
} & Omit<ComponentProps<typeof motion.div>, "children" | "initial" | "whileInView">

export function FadeIn({
  children,
  className,
  delay = 0,
  y = 14,
  once = true,
  ...props
}: FadeInProps) {
  const reduce = useReducedMotion()
  if (reduce) return <div className={className}>{children}</div>
  return (
    <motion.div
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once, margin: "-40px" }}
      transition={{ duration: 0.4, delay, ease: EASE }}
      className={className}
      {...props}
    >
      {children}
    </motion.div>
  )
}

type MotionCardProps = {
  children: ReactNode
  className?: string
  delay?: number
} & Omit<ComponentProps<typeof motion.div>, "children" | "variants">

export function MotionCard({ children, className, delay = 0, ...props }: MotionCardProps) {
  const reduce = useReducedMotion()
  if (reduce) return <div className={className}>{children}</div>
  return (
    <motion.div
      variants={fadeUp}
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, margin: "-40px" }}
      transition={{ delay }}
      className={className}
      {...props}
    >
      {children}
    </motion.div>
  )
}
