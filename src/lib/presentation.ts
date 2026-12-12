import type { Dataset, FitModel } from '../types';
import type { SuccessfulFit } from './math';
import { formatMeasurement, formatR2, isFiniteNumber } from './format';

export interface CoefficientView {
  label: string;
  symbol: string;
  value: string;
  unit: string;
  note?: string;
}

export interface FitPresentation {
  equationTex: string;
  coefficients: CoefficientView[];
  meta: Array<{ label: string; value: string }>;
  methodTex: string;
  methodIntro: string;
  weightedLabel: string;
}

const MODEL_NAMES: Record<FitModel, string> = {
  linear: 'Linear',
  proportional: 'Proportional',
  exponential: 'Exponential',
  power: 'Power law',
  logarithmic: 'Logarithmic',
};

export function modelName(model: FitModel): string {
  return MODEL_NAMES[model];
}

function simpleSymbol(name: string, fallback: string): string {
  const trimmed = name.trim();
  if (!trimmed) return fallback;
  if (/^[A-Za-z][A-Za-z0-9]*$/.test(trimmed)) return `\\mathrm{${trimmed}}`;
  return fallback;
}

function ratioUnit(yUnit: string, xUnit: string): string {
  const y = yUnit.trim();
  const x = xUnit.trim();
  if (y && x) return `${y} / ${x}`;
  if (y) return y;
  if (x) return `1 / ${x}`;
  return '';
}

function reciprocalUnit(xUnit: string): string {
  const x = xUnit.trim();
  return x ? `1 / ${x}` : '';
}

function finiteOrNull(value: number | null | undefined): number | null {
  return isFiniteNumber(value) ? value : null;
}

function measurementTex(value: number, uncertainty: number | null | undefined): string {
  return formatMeasurement(value, finiteOrNull(uncertainty)).tex;
}

function groupedMeasurementTex(value: number, uncertainty: number | null | undefined): string {
  return `\\left(${measurementTex(value, uncertainty)}\\right)`;
}

function measurementPlain(value: number, uncertainty: number | null | undefined): string {
  return formatMeasurement(value, finiteOrNull(uncertainty)).plain;
}

function signedTermTex(value: number, uncertainty: number | null | undefined): string {
  if (value < 0) {
    return `- ${groupedMeasurementTex(Math.abs(value), uncertainty)}`;
  }
  return `+ ${groupedMeasurementTex(value, uncertainty)}`;
}

export function buildFitPresentation(fit: SuccessfulFit, dataset: Dataset): FitPresentation {
  const y = simpleSymbol(dataset.yName, 'y');
  const x = simpleSymbol(dataset.xName, 'x');
  const yUnit = dataset.yUnit;
  const xUnit = dataset.xUnit;
  const a = fit.coefficients.a;
  const b = fit.coefficients.b;
  const A = fit.coefficients.A;
  const sigmaA = fit.uncertainties.a ?? null;
  const sigmaB = fit.uncertainties.b ?? null;
  const sigmaAmplitude = fit.uncertainties.A ?? null;
  let equationTex = '';
  let coefficients: CoefficientView[] = [];

  if (fit.model === 'linear' && isFiniteNumber(a) && isFiniteNumber(b)) {
    equationTex = `${y} = ${groupedMeasurementTex(a, sigmaA)}\\,${x} ${signedTermTex(b, sigmaB)}`;
    coefficients = [
      {
        label: 'Slope',
        symbol: 'a',
        value: measurementPlain(a, sigmaA),
        unit: ratioUnit(yUnit, xUnit),
      },
      {
        label: 'Intercept',
        symbol: 'b',
        value: measurementPlain(b, sigmaB),
        unit: yUnit.trim(),
      },
    ];
  } else if (fit.model === 'proportional' && isFiniteNumber(a)) {
    equationTex = `${y} = ${groupedMeasurementTex(a, sigmaA)}\\,${x}`;
    coefficients = [
      {
        label: 'Proportionality constant',
        symbol: 'a',
        value: measurementPlain(a, sigmaA),
        unit: ratioUnit(yUnit, xUnit),
      },
    ];
  } else if (fit.model === 'exponential' && isFiniteNumber(A) && isFiniteNumber(b)) {
    equationTex = `${y} = ${groupedMeasurementTex(A, sigmaAmplitude)}\\,e^{\\left(${measurementTex(b, sigmaB)}\\right)${x}}`;
    coefficients = [
      {
        label: 'Amplitude',
        symbol: 'A',
        value: measurementPlain(A, sigmaAmplitude),
        unit: yUnit.trim(),
      },
      {
        label: 'Rate constant',
        symbol: 'b',
        value: measurementPlain(b, sigmaB),
        unit: reciprocalUnit(xUnit),
        note: 'per unit of x',
      },
    ];
  } else if (fit.model === 'power' && isFiniteNumber(A) && isFiniteNumber(b)) {
    equationTex = `${y} = ${groupedMeasurementTex(A, sigmaAmplitude)}\\,${x}^{\\left(${measurementTex(b, sigmaB)}\\right)}`;
    coefficients = [
      {
        label: 'Coefficient',
        symbol: 'A',
        value: measurementPlain(A, sigmaAmplitude),
        unit: yUnit.trim(),
      },
      {
        label: 'Exponent',
        symbol: 'b',
        value: measurementPlain(b, sigmaB),
        unit: '',
        note: 'dimensionless',
      },
    ];
  } else if (fit.model === 'logarithmic' && isFiniteNumber(a) && isFiniteNumber(b)) {
    equationTex = `${y} = ${groupedMeasurementTex(a, sigmaA)}\\,\\ln\\!\\left(${x}\\right) ${signedTermTex(b, sigmaB)}`;
    coefficients = [
      {
        label: 'Logarithm coefficient',
        symbol: 'a',
        value: measurementPlain(a, sigmaA),
        unit: yUnit.trim(),
      },
      {
        label: 'Constant',
        symbol: 'b',
        value: measurementPlain(b, sigmaB),
        unit: yUnit.trim(),
      },
    ];
  } else {
    equationTex = '\\text{Fit unavailable}';
  }

  const method = methodFor(fit);
  return {
    equationTex,
    coefficients,
    meta: [
      { label: 'R²', value: formatR2(fit.rSquared) },
      { label: 'Points', value: String(fit.pointsUsed) },
      { label: 'd.o.f.', value: String(Math.max(0, fit.dof)) },
      { label: 'Method', value: fit.weighted ? 'Weighted' : 'Ordinary' },
    ],
    methodTex: method.tex,
    methodIntro: method.intro,
    weightedLabel: fit.weighted ? 'Weighted fit' : 'Unweighted fit',
  };
}

function methodFor(fit: SuccessfulFit): { tex: string; intro: string } {
  if (fit.model === 'exponential') {
    return {
      intro:
        'The exponential model is linearised by taking the natural logarithm. With y-errors, the transformed uncertainty is σ(ln y) = σy / y. Parameter uncertainties are approximate.',
      tex: String.raw`\begin{aligned}
\ln y &= \ln A + bx \\
\sigma_{\ln y} &= \frac{\sigma_y}{y}
\end{aligned}`,
    };
  }
  if (fit.model === 'power') {
    return {
      intro:
        'Both variables are logged, turning the power law into a straight line. The displayed R² is evaluated back in the original x–y space. Parameter uncertainties are approximate.',
      tex: String.raw`\begin{aligned}
\ln y &= \ln A + b\ln x \\
\sigma_{\ln y} &= \frac{\sigma_y}{y}
\end{aligned}`,
    };
  }
  if (fit.model === 'logarithmic') {
    return {
      intro:
        'The logarithmic model is a straight-line fit of y against ln x. Only points with x > 0 can be used.',
      tex: String.raw`\begin{aligned}
u &= \ln x, \qquad y=au+b
\end{aligned}`,
    };
  }
  if (fit.model === 'proportional') {
    if (fit.weighted) {
      return {
        intro:
          'A proportional fit through the origin, weighted by the inverse variance of each y measurement.',
        tex: String.raw`\begin{aligned}
a &= \frac{\sum w_i x_i y_i}{\sum w_i x_i^2}, &
w_i &= \frac{1}{\sigma_i^2}
\end{aligned}`,
      };
    }
    return {
      intro: 'A proportional fit through the origin by ordinary least squares.',
      tex: String.raw`\begin{aligned}
a &= \frac{\sum x_i y_i}{\sum x_i^2}, & y&=ax
\end{aligned}`,
    };
  }

  if (fit.weighted) {
    return {
      intro:
        'Weighted least squares. Each point is weighted by wᵢ = 1/σᵢ², so more precise measurements pull the line more strongly.',
      tex: String.raw`\begin{aligned}
w_i &= \frac{1}{\sigma_i^2}, & S &= \sum w_i, & S_x &= \sum w_i x_i \\
S_{xx} &= \sum w_i x_i^2, & S_{xy} &= \sum w_i x_i y_i, & \Delta &= S S_{xx}-S_x^2 \\[4pt]
a &= \frac{S S_{xy}-S_xS_y}{\Delta}, & b &= \frac{S_{xx}S_y-S_xS_{xy}}{\Delta} \\[4pt]
\sigma_a &= \sqrt{\frac{S}{\Delta}}, & \sigma_b &= \sqrt{\frac{S_{xx}}{\Delta}}
\end{aligned}`,
    };
  }
  return {
    intro:
      'Ordinary least squares. The uncertainties in a and b are estimated from the scatter of the points around the fitted line.',
    tex: String.raw`\begin{aligned}
a &= \frac{\sum (x_i-\bar x)(y_i-\bar y)}{\sum (x_i-\bar x)^2}, &
b &= \bar y-a\bar x \\[4pt]
\sigma_a &= \sqrt{\frac{1}{n-2}\frac{\sum (y_i-\hat y_i)^2}{\sum (x_i-\bar x)^2}}, &
\sigma_b &= \sqrt{\frac{\sum (y_i-\hat y_i)^2}{n-2}\left(\frac{1}{n}+\frac{\bar x^2}{\sum (x_i-\bar x)^2}\right)}
\end{aligned}`,
  };
}

export function formulaForModel(model: FitModel): string {
  switch (model) {
    case 'linear':
      return 'y = ax + b';
    case 'proportional':
      return 'y = ax';
    case 'exponential':
      return 'y = Ae^{bx}';
    case 'power':
      return 'y = Ax^b';
    case 'logarithmic':
      return 'y = a\\ln x + b';
    default:
      return '';
  }
}
