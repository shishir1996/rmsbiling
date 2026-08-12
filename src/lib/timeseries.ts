export type ModelId = "auto" | "naive" | "ma3" | "ses" | "holt" | "regression"

export const MODEL_LABELS: Record<Exclude<ModelId, "auto">, string> = {
  naive: "Last day",
  ma3: "3-day average",
  ses: "Exponential smoothing",
  holt: "Holt linear trend",
  regression: "Linear regression",
}

export type SeriesForecast = {
  forecast: number
  mae: number
  residualStd: number
  low: number
  high: number
  model: Exclude<ModelId, "auto">
  points: number
}

type Predictor = (train: number[]) => (h: number) => number

const predictors: Record<Exclude<ModelId, "auto">, Predictor> = {
  naive: (t) => () => t[t.length - 1],
  ma3: (t) => () => t.slice(-3).reduce((a, b) => a + b, 0) / Math.min(3, t.length),
  ses: (t) => {
    const alpha = 0.5
    let level = t[0]
    for (let i = 1; i < t.length; i++) level = alpha * t[i] + (1 - alpha) * level
    return () => level
  },
  holt: (t) => {
    const alpha = 0.5
    const beta = 0.3
    let level = t[0]
    let trend = t.length > 1 ? t[1] - t[0] : 0
    for (let i = 1; i < t.length; i++) {
      const nextLevel = alpha * t[i] + (1 - alpha) * (level + trend)
      trend = beta * (nextLevel - level) + (1 - beta) * trend
      level = nextLevel
    }
    return (h) => level + h * trend
  },
  regression: (t) => {
    const n = t.length
    let sx = 0
    let sy = 0
    let sxy = 0
    let sxx = 0
    for (let i = 0; i < n; i++) {
      sx += i
      sy += t[i]
      sxy += i * t[i]
      sxx += i * i
    }
    const denom = n * sxx - sx * sx
    const slope = denom !== 0 ? (n * sxy - sx * sy) / denom : 0
    const intercept = denom !== 0 ? (sy - slope * sx) / n : sy / n
    return (h) => intercept + slope * (n - 1 + h)
  },
}

const modelIds = Object.keys(predictors) as Exclude<ModelId, "auto">[]

function holdoutMae(v: number[], id: Exclude<ModelId, "auto">): number {
  const n = v.length
  if (n < 3) return Infinity
  const split = Math.max(1, Math.min(n - 1, Math.floor(n * 0.7)))
  const train = v.slice(0, split)
  const test = v.slice(split)
  const predict = predictors[id](train)
  let err = 0
  for (let i = 0; i < test.length; i++) err += Math.abs(test[i] - predict(i))
  return err / test.length
}

function pickBest(v: number[]): Exclude<ModelId, "auto"> {
  let best = "naive" as Exclude<ModelId, "auto">
  let bestMae = Infinity
  for (const id of modelIds) {
    const mae = holdoutMae(v, id)
    if (mae < bestMae) {
      bestMae = mae
      best = id
    }
  }
  return best
}

export function predictSeries(raw: number[], model: ModelId = "auto"): SeriesForecast {
  const v = raw.filter((x) => Number.isFinite(x) && x >= 0)
  if (v.length === 0)
    return { forecast: 0, mae: 0, residualStd: 0, low: 0, high: 0, model: "naive", points: 0 }
  if (v.length === 1)
    return { forecast: v[0], mae: 0, residualStd: 0, low: v[0], high: v[0], model: "naive", points: 1 }

  const id = model === "auto" ? pickBest(v) : (modelIds.includes(model as any) ? (model as Exclude<ModelId, "auto">) : "naive")
  const predict = predictors[id](v)
  const forecast = Math.max(0, predict(1))

  const n = v.length
  const split = Math.max(1, Math.min(n - 1, Math.floor(n * 0.7)))
  const train = v.slice(0, split)
  const test = v.slice(split)
  const trainPredict = predictors[id](train)
  let mae = 0
  const residuals: number[] = []
  for (let i = 0; i < test.length; i++) {
    const p = trainPredict(i)
    const e = test[i] - p
    residuals.push(e)
    mae += Math.abs(e)
  }
  mae = test.length > 0 ? mae / test.length : 0
  const mean = residuals.reduce((a, b) => a + b, 0) / Math.max(residuals.length, 1)
  const variance =
    residuals.length > 0
      ? residuals.reduce((a, b) => a + (b - mean) * (b - mean), 0) / residuals.length
      : 0
  const residualStd = Math.sqrt(variance)

  const low = Math.max(0, forecast - residualStd * 1.28)
  const high = forecast + residualStd * 1.28

  return { forecast, mae, residualStd, low, high, model: id, points: v.length }
}
