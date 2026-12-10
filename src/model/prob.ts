/** Small probability helpers for the trend rules. */

/** ln Γ(x), Lanczos approximation. */
function lnGamma(x: number): number {
  const c = [76.18009172947146, -86.5053203294168, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5];
  let y = x, tmp = x + 5.5;
  tmp -= (x + 0.5) * Math.log(tmp);
  let ser = 1.000000000190015;
  for (const v of c) ser += v / ++y;
  return -tmp + Math.log((2.50662827463100 * ser) / x);
}

function betaContinuedFraction(a: number, b: number, x: number): number {
  const EPS = 3e-14, FPMIN = 1e-300;
  let c = 1, d = 1 - ((a + b) * x) / (a + 1);
  if (Math.abs(d) < FPMIN) d = FPMIN;
  d = 1 / d;
  let h = d;
  for (let m = 1; m <= 200; m++) {
    const m2 = 2 * m;
    let aa = (m * (b - m) * x) / ((a + m2 - 1) * (a + m2));
    d = 1 + aa * d; if (Math.abs(d) < FPMIN) d = FPMIN;
    c = 1 + aa / c; if (Math.abs(c) < FPMIN) c = FPMIN;
    d = 1 / d; h *= d * c;
    aa = (-(a + m) * (a + b + m) * x) / ((a + m2) * (a + m2 + 1));
    d = 1 + aa * d; if (Math.abs(d) < FPMIN) d = FPMIN;
    c = 1 + aa / c; if (Math.abs(c) < FPMIN) c = FPMIN;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < EPS) break;
  }
  return h;
}

/** Regularized incomplete beta I_x(a, b): the Beta(a, b) CDF at x. */
export function betaCdf(x: number, a: number, b: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const bt = Math.exp(lnGamma(a + b) - lnGamma(a) - lnGamma(b) + a * Math.log(x) + b * Math.log(1 - x));
  return x < (a + 1) / (a + b + 2) ? (bt * betaContinuedFraction(a, b, x)) / a : 1 - (bt * betaContinuedFraction(b, a, 1 - x)) / b;
}

/** With a flat prior, P(true rate > threshold | k successes in n). */
export const probRateAbove = (k: number, n: number, threshold: number) => 1 - betaCdf(threshold, k + 1, n - k + 1);

/** Standard normal CDF. */
export function normalCdf(z: number): number {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const d = 0.3989423 * Math.exp((-z * z) / 2);
  const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return z > 0 ? 1 - p : p;
}

/** P(rate1 < rate2) for two Beta posteriors (flat priors), by normal approximation. */
export function probRateLower(k1: number, n1: number, k2: number, n2: number): number {
  const a1 = k1 + 1, b1 = n1 - k1 + 1, a2 = k2 + 1, b2 = n2 - k2 + 1;
  const m1 = a1 / (a1 + b1), m2 = a2 / (a2 + b2);
  const v1 = (a1 * b1) / ((a1 + b1) ** 2 * (a1 + b1 + 1)), v2 = (a2 * b2) / ((a2 + b2) ** 2 * (a2 + b2 + 1));
  return normalCdf((m2 - m1) / Math.sqrt(v1 + v2));
}

export function meanVar(xs: number[]): { mean: number; variance: number; n: number } {
  const n = xs.length;
  if (!n) return { mean: NaN, variance: NaN, n };
  const mean = xs.reduce((s, x) => s + x, 0) / n;
  const variance = n > 1 ? xs.reduce((s, x) => s + (x - mean) ** 2, 0) / (n - 1) : 0;
  return { mean, variance, n };
}

/** Welch z for mean(a) − mean(b). */
export function welchZ(a: number[], b: number[]): number {
  const A = meanVar(a), B = meanVar(b);
  const se = Math.sqrt(A.variance / A.n + B.variance / B.n);
  return se > 0 ? (A.mean - B.mean) / se : 0;
}
