/**
 * Mixing-recipe material computation.
 *
 * One mixing cycle consumes a fixed recipe of stone dust + fly ash + cement
 * and produces a fixed number of bricks. For X bricks produced, the number of
 * mixing cycles = ceil(X / bricksPerCycle) (a fractional cycle cannot happen).
 *
 * Units: stone dust and fly ash are entered by suppliers in "dhama"
 * (1 dhama stone dust = stoneDhamaKg kg, 1 dhama fly ash = flyAshDhamaKg kg).
 * Quantities are stored/computed in TONNES on the cost sheet.
 */

export type MixMode = "RECORDED" | "PRESET_1" | "PRESET_2" | "MANUAL"

export type MixRecipe = {
  stoneDhama: number
  flyAshDhama: number
  cementKg: number
  bricksPerCycle: number
}

export type MixResult = {
  mode: MixMode
  cycles: number
  stoneDhama: number
  flyAshDhama: number
  cementBags: number
  stoneTonnes: number
  flyAshTonnes: number
}

export const DEFAULT_PRESET_1: MixRecipe = {
  stoneDhama: 12,
  flyAshDhama: 15,
  cementKg: 25,
  bricksPerCycle: 140,
}

export const DEFAULT_PRESET_2: MixRecipe = {
  stoneDhama: 11,
  flyAshDhama: 15,
  cementKg: 25,
  bricksPerCycle: 130,
}

export function dhamaToTonnes(dhama: number, kgPerDhama: number): number {
  return (dhama * kgPerDhama) / 1000
}

/**
 * Compute the material quantities for a day's production given a mixing mode.
 * Returns null for RECORDED mode (quantities are entered manually on the
 * sheet) or when inputs are missing/invalid.
 */
export function computeMixMaterials(
  mode: MixMode,
  units: number,
  recipe: MixRecipe,
  kgPerDhama: { stone: number; flyAsh: number }
): MixResult | null {
  if (mode === "RECORDED") return null
  if (!units || units <= 0) return null
  if (recipe.bricksPerCycle <= 0 || recipe.stoneDhama <= 0 || recipe.flyAshDhama <= 0) return null
  if (kgPerDhama.stone <= 0 || kgPerDhama.flyAsh <= 0) return null

  const cycles = Math.ceil(units / recipe.bricksPerCycle)
  const stoneDhama = cycles * recipe.stoneDhama
  const flyAshDhama = cycles * recipe.flyAshDhama
  const cementBags = (cycles * recipe.cementKg) / 50

  return {
    mode,
    cycles,
    stoneDhama: Math.round(stoneDhama * 100) / 100,
    flyAshDhama: Math.round(flyAshDhama * 100) / 100,
    cementBags: Math.round(cementBags * 100) / 100,
    stoneTonnes: Math.round(dhamaToTonnes(stoneDhama, kgPerDhama.stone) * 1000) / 1000,
    flyAshTonnes: Math.round(dhamaToTonnes(flyAshDhama, kgPerDhama.flyAsh) * 1000) / 1000,
  }
}
