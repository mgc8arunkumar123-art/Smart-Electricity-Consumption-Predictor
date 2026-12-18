import type {
  ApplianceItem,
  ConsumptionReading,
  CurrencySymbol,
  RegressionAnalysis,
  SeasonName,
  TariffSettings,
  TariffSlab,
  TrendDirection,
} from '../types/energy';

export interface SlabBreakdownRow {
  label: string;
  unitsInSlab: number;
  ratePerUnit: number;
  amount: number;
}

export interface BillEstimationResult {
  energyCharge: number;
  fixedCharge: number;
  taxAmount: number;
  totalBill: number;
  effectiveRate: number;
  slabs: SlabBreakdownRow[];
}

export interface TariffPreset {
  id: string;
  name: string;
  region: string;
  fixedCharge: number;
  taxPercent: number;
  slabs: TariffSlab[];
}

export const INDIAN_TARIFF_PRESETS: TariffPreset[] = [
  {
    id: 'indian-standard',
    name: 'Standard Domestic (India)',
    region: 'Pan-India Average',
    fixedCharge: 110,
    taxPercent: 5,
    slabs: [
      { upToUnits: 100, ratePerUnit: 4.5 },
      { upToUnits: 200, ratePerUnit: 6.0 },
      { upToUnits: 400, ratePerUnit: 7.5 },
      { upToUnits: null, ratePerUnit: 8.75 },
    ],
  },
  {
    id: 'bescom',
    name: 'BESCOM (Karnataka)',
    region: 'Bengaluru / Karnataka',
    fixedCharge: 120,
    taxPercent: 9,
    slabs: [
      { upToUnits: 100, ratePerUnit: 4.75 },
      { upToUnits: 200, ratePerUnit: 6.75 },
      { upToUnits: null, ratePerUnit: 7.8 },
    ],
  },
  {
    id: 'msedcl',
    name: 'MSEDCL (Maharashtra)',
    region: 'Maharashtra Domestic',
    fixedCharge: 128,
    taxPercent: 16,
    slabs: [
      { upToUnits: 100, ratePerUnit: 4.71 },
      { upToUnits: 300, ratePerUnit: 10.29 },
      { upToUnits: 500, ratePerUnit: 14.55 },
      { upToUnits: null, ratePerUnit: 16.64 },
    ],
  },
  {
    id: 'tangedco',
    name: 'TANGEDCO (Tamil Nadu)',
    region: 'Tamil Nadu (Monthly Equiv.)',
    fixedCharge: 50,
    taxPercent: 5,
    slabs: [
      { upToUnits: 100, ratePerUnit: 0 },
      { upToUnits: 200, ratePerUnit: 2.35 },
      { upToUnits: 400, ratePerUnit: 4.7 },
      { upToUnits: 500, ratePerUnit: 6.3 },
      { upToUnits: null, ratePerUnit: 8.4 },
    ],
  },
  {
    id: 'delhi',
    name: 'Delhi Domestic (BRPL/TPDDL)',
    region: 'New Delhi',
    fixedCharge: 125,
    taxPercent: 5,
    slabs: [
      { upToUnits: 200, ratePerUnit: 3.0 },
      { upToUnits: 400, ratePerUnit: 4.5 },
      { upToUnits: 800, ratePerUnit: 6.5 },
      { upToUnits: null, ratePerUnit: 7.75 },
    ],
  },
];

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function formatCurrency(amount: number, currencySymbol: CurrencySymbol, decimals = 2): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const locale = currencySymbol === '₹' ? 'en-IN' : 'en-US';
  return `${currencySymbol}${safe.toLocaleString(locale, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}

export function formatMonthLabel(monthKey: string): string {
  const [yStr, mStr] = monthKey.split('-');
  const m = Number(mStr);
  if (!yStr || Number.isNaN(m) || m < 1 || m > 12) return monthKey;
  return `${MONTH_NAMES[m - 1]} ${yStr}`;
}

export function formatShortMonth(monthKey: string): string {
  const [yStr, mStr] = monthKey.split('-');
  const m = Number(mStr);
  if (!yStr || Number.isNaN(m) || m < 1 || m > 12) return monthKey;
  return `${MONTH_NAMES[m - 1]} '${yStr.slice(-2)}`;
}

export function inferSeason(month: number): SeasonName {
  if (month === 12 || month <= 2) return 'Winter';
  if (month >= 3 && month <= 3) return 'Spring';
  if (month >= 4 && month <= 6) return 'Summer';
  if (month >= 7 && month <= 9) return 'Monsoon';
  return 'Autumn';
}

export function getNextMonthKey(monthKey: string): string {
  const [yStr, mStr] = monthKey.split('-');
  let y = Number(yStr);
  let m = Number(mStr);
  if (Number.isNaN(y) || Number.isNaN(m)) {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  }
  m += 1;
  if (m > 12) {
    m = 1;
    y += 1;
  }
  return `${y}-${String(m).padStart(2, '0')}`;
}

export function calculateSlabBill(unitsKwh: number, settings: TariffSettings): BillEstimationResult {
  const safeUnits = Math.max(0, Number.isFinite(unitsKwh) ? unitsKwh : 0);
  const slabs: SlabBreakdownRow[] = [];
  let remaining = safeUnits;
  let prevCap = 0;
  let energyCharge = 0;

  const sortedSlabs = [...settings.tariffSlabs].sort((a, b) => {
    if (a.upToUnits === null) return 1;
    if (b.upToUnits === null) return -1;
    return a.upToUnits - b.upToUnits;
  });

  for (const slab of sortedSlabs) {
    if (remaining <= 0) break;
    const cap = slab.upToUnits;
    const bandWidth = cap === null ? remaining : Math.max(0, cap - prevCap);
    const unitsInSlab = Math.min(remaining, bandWidth);
    const amount = unitsInSlab * slab.ratePerUnit;
    const label =
      cap === null
        ? `${prevCap + 1}+ Units`
        : `${prevCap === 0 ? 0 : prevCap + 1}–${cap} Units`;

    if (unitsInSlab > 0) {
      slabs.push({
        label,
        unitsInSlab: Number(unitsInSlab.toFixed(1)),
        ratePerUnit: slab.ratePerUnit,
        amount: Number(amount.toFixed(2)),
      });
    }
    energyCharge += amount;
    remaining -= unitsInSlab;
    if (cap !== null) prevCap = cap;
  }

  const fixedCharge = settings.fixedCharge;
  const subTotal = energyCharge + fixedCharge;
  const taxAmount = subTotal * (settings.taxPercent / 100);
  const totalBill = subTotal + taxAmount;
  const effectiveRate = safeUnits > 0 ? totalBill / safeUnits : 0;

  return {
    energyCharge: Number(energyCharge.toFixed(2)),
    fixedCharge: Number(fixedCharge.toFixed(2)),
    taxAmount: Number(taxAmount.toFixed(2)),
    totalBill: Number(totalBill.toFixed(2)),
    effectiveRate: Number(effectiveRate.toFixed(2)),
    slabs,
  };
}

export function calculateApplianceMonthlyKwh(item: Pick<ApplianceItem, 'wattage' | 'hoursPerDay' | 'quantity'>): number {
  return Number(((item.wattage * item.hoursPerDay * 30 * item.quantity) / 1000).toFixed(1));
}

export function computeRegressionForecast(
  rawReadings: ConsumptionReading[],
  settings: TariffSettings
): RegressionAnalysis {
  const readings = [...rawReadings].sort((a, b) => a.monthKey.localeCompare(b.monthKey));
  const n = readings.length;

  if (n === 0) {
    const now = new Date();
    const targetMonthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const bill = calculateSlabBill(0, settings).totalBill;
    return {
      targetMonthKey,
      predictedKwh: 0,
      predictedBill: bill,
      slopePerMonth: 0,
      intercept: 0,
      rSquared: 0,
      confidenceLowKwh: 0,
      confidenceHighKwh: 0,
      trendDirection: 'stable',
      threeMonthAvg: 0,
      prevThreeMonthAvg: 0,
      momDeltaPercent: null,
      anomalyMonthKeys: [],
    };
  }

  if (n === 1) {
    const only = readings[0];
    const targetMonthKey = getNextMonthKey(only.monthKey);
    const predBill = calculateSlabBill(only.unitsKwh, settings).totalBill;
    return {
      targetMonthKey,
      predictedKwh: Math.round(only.unitsKwh),
      predictedBill: predBill,
      slopePerMonth: 0,
      intercept: only.unitsKwh,
      rSquared: 1,
      confidenceLowKwh: Math.round(only.unitsKwh * 0.9),
      confidenceHighKwh: Math.round(only.unitsKwh * 1.1),
      trendDirection: 'stable',
      threeMonthAvg: Number(only.unitsKwh.toFixed(1)),
      prevThreeMonthAvg: Number(only.unitsKwh.toFixed(1)),
      momDeltaPercent: null,
      anomalyMonthKeys: [],
    };
  }

  let sumX = 0;
  let sumY = 0;
  let sumXY = 0;
  let sumXX = 0;

  for (let i = 0; i < n; i++) {
    const y = readings[i].unitsKwh;
    sumX += i;
    sumY += y;
    sumXY += i * y;
    sumXX += i * i;
  }

  const meanX = sumX / n;
  const meanY = sumY / n;
  const denom = sumXX - sumX * meanX;
  const slope = denom !== 0 ? (sumXY - sumX * meanY) / denom : 0;
  const intercept = meanY - slope * meanX;

  let ssTot = 0;
  let ssRes = 0;
  for (let i = 0; i < n; i++) {
    const y = readings[i].unitsKwh;
    const yHat = slope * i + intercept;
    ssTot += (y - meanY) ** 2;
    ssRes += (y - yHat) ** 2;
  }
  const rSquared = ssTot > 0 ? Math.max(0, Math.min(1, 1 - ssRes / ssTot)) : 0;
  const stdError = n > 2 ? Math.sqrt(ssRes / (n - 2)) : meanY * 0.08;

  const lastReading = readings[n - 1];
  const targetMonthKey = getNextMonthKey(lastReading.monthKey);
  const targetMonthNum = Number(targetMonthKey.split('-')[1]);
  const sameMonthPrior = readings.find((r) => r.month === targetMonthNum);

  const olsNext = Math.max(0, slope * n + intercept);
  const recent3 = readings.slice(-3);
  const threeMonthAvg = recent3.reduce((acc, r) => acc + r.unitsKwh, 0) / recent3.length;

  const prior3Slice = readings.slice(-6, -3);
  const prevThreeMonthAvg =
    prior3Slice.length > 0
      ? prior3Slice.reduce((acc, r) => acc + r.unitsKwh, 0) / prior3Slice.length
      : threeMonthAvg;

  let blendedKwh = olsNext * 0.65 + threeMonthAvg * 0.35;
  if (sameMonthPrior) {
    blendedKwh = olsNext * 0.45 + sameMonthPrior.unitsKwh * 0.35 + threeMonthAvg * 0.2;
  }
  const predictedKwh = Math.max(10, Math.round(blendedKwh));
  const margin = Math.max(18, Math.round(stdError * 1.15));
  const confidenceLowKwh = Math.max(0, predictedKwh - margin);
  const confidenceHighKwh = predictedKwh + margin;

  const predictedBill = calculateSlabBill(predictedKwh, settings).totalBill;

  const rollingPctChange =
    prevThreeMonthAvg > 0 ? ((threeMonthAvg - prevThreeMonthAvg) / prevThreeMonthAvg) * 100 : 0;

  let trendDirection: TrendDirection = 'stable';
  if (slope > 4 || rollingPctChange > 4.5) {
    trendDirection = 'increasing';
  } else if (slope < -4 || rollingPctChange < -4.5) {
    trendDirection = 'decreasing';
  }

  const prevReading = readings[n - 2];
  const momDeltaPercent =
    prevReading && prevReading.unitsKwh > 0
      ? Number((((lastReading.unitsKwh - prevReading.unitsKwh) / prevReading.unitsKwh) * 100).toFixed(1))
      : null;

  const anomalyMonthKeys = readings
    .filter((r) => r.unitsKwh > meanY * 1.25)
    .map((r) => r.monthKey);

  return {
    targetMonthKey,
    predictedKwh,
    predictedBill,
    slopePerMonth: Number(slope.toFixed(2)),
    intercept: Number(intercept.toFixed(2)),
    rSquared: Number(rSquared.toFixed(2)),
    confidenceLowKwh,
    confidenceHighKwh,
    trendDirection,
    threeMonthAvg: Number(threeMonthAvg.toFixed(1)),
    prevThreeMonthAvg: Number(prevThreeMonthAvg.toFixed(1)),
    momDeltaPercent,
    anomalyMonthKeys,
  };
}

export function getDefaultTariffSettings(): TariffSettings {
  const preset = INDIAN_TARIFF_PRESETS[0];
  return {
    currencySymbol: '₹',
    fixedCharge: preset.fixedCharge,
    taxPercent: preset.taxPercent,
    monthlyBudget: 2800,
    householdSize: 4,
    tariffSlabs: preset.slabs,
  };
}

export function getSampleReadings(settings: TariffSettings): ConsumptionReading[] {
  const baseMonths: Array<{ monthKey: string; unitsKwh: number; notes: string }> = [
    { monthKey: '2026-01', unitsKwh: 245, notes: 'Winter geyser morning use & normal fan load' },
    { monthKey: '2026-02', unitsKwh: 220, notes: 'Pleasant weather, low geyser & no AC' },
    { monthKey: '2026-03', unitsKwh: 265, notes: 'Ceiling fans running overnight' },
    { monthKey: '2026-04', unitsKwh: 360, notes: 'Early summer heat, bedroom AC 4 hrs/night' },
    { monthKey: '2026-05', unitsKwh: 490, notes: 'Peak summer heatwave, dual AC usage' },
    { monthKey: '2026-06', unitsKwh: 525, notes: 'Highest summer load before monsoon onset' },
    { monthKey: '2026-07', unitsKwh: 410, notes: 'Monsoon rains cooled nights, AC reduced' },
    { monthKey: '2026-08', unitsKwh: 375, notes: 'Humid monsoon nights, ceiling fans & fridge' },
    { monthKey: '2026-09', unitsKwh: 350, notes: 'Moderate monsoon withdrawal period' },
    { monthKey: '2026-10', unitsKwh: 295, notes: 'Festive lighting & mild autumn weather' },
    { monthKey: '2026-11', unitsKwh: 255, notes: 'Comfortable evenings, AC turned off' },
    { monthKey: '2026-12', unitsKwh: 270, notes: 'Winter geyser & evening room lighting' },
  ];

  let runningMeter = 24800;
  return baseMonths.map((item, idx) => {
    const [yStr, mStr] = item.monthKey.split('-');
    const year = Number(yStr);
    const month = Number(mStr);
    const prevMeterReading = runningMeter;
    const currMeterReading = runningMeter + item.unitsKwh;
    runningMeter = currMeterReading;
    const billAmount = calculateSlabBill(item.unitsKwh, settings).totalBill;

    return {
      id: `sample_r_${idx + 1}`,
      monthKey: item.monthKey,
      year,
      month,
      unitsKwh: item.unitsKwh,
      billAmount,
      prevMeterReading,
      currMeterReading,
      season: inferSeason(month),
      notes: item.notes,
    };
  });
}

export function getSampleAppliances(): ApplianceItem[] {
  return [
    {
      id: 'sample_app_1',
      name: '1.5 Ton Inverter Split AC',
      category: 'Cooling & Heating',
      wattage: 1450,
      hoursPerDay: 4.0,
      quantity: 1,
    },
    {
      id: 'sample_app_2',
      name: 'Storage Water Geyser (15L)',
      category: 'Cooling & Heating',
      wattage: 2000,
      hoursPerDay: 0.8,
      quantity: 1,
    },
    {
      id: 'sample_app_3',
      name: 'Double-Door Refrigerator',
      category: 'Kitchen',
      wattage: 180,
      hoursPerDay: 14,
      quantity: 1,
    },
    {
      id: 'sample_app_4',
      name: 'Ceiling Fans',
      category: 'Cooling & Heating',
      wattage: 75,
      hoursPerDay: 10,
      quantity: 3,
    },
    {
      id: 'sample_app_5',
      name: 'RO Purifier & Mixer/Grinder',
      category: 'Kitchen',
      wattage: 250,
      hoursPerDay: 1.0,
      quantity: 1,
    },
    {
      id: 'sample_app_6',
      name: 'LED Tube Lights & Bulbs',
      category: 'Lighting',
      wattage: 18,
      hoursPerDay: 6,
      quantity: 6,
    },
  ];
}
