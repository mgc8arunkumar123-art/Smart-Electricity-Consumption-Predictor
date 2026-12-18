export type CurrencySymbol = '$' | '₹' | '€' | '£';

export type SeasonName = 'Winter' | 'Spring' | 'Summer' | 'Monsoon' | 'Autumn';

export type ApplianceCategory =
  | 'Cooling & Heating'
  | 'Kitchen'
  | 'Laundry'
  | 'Computing'
  | 'Lighting'
  | 'EV & Other';

export type TrendDirection = 'increasing' | 'decreasing' | 'stable';

export interface TariffSlab {
  upToUnits: number | null; // null means unlimited upper tier
  ratePerUnit: number;
}

export interface TariffSettings {
  currencySymbol: CurrencySymbol;
  fixedCharge: number;
  taxPercent: number;
  monthlyBudget: number;
  householdSize: number;
  tariffSlabs: TariffSlab[];
}

export interface ConsumptionReading {
  id: string;
  monthKey: string; // YYYY-MM
  year: number;
  month: number; // 1-12
  unitsKwh: number;
  billAmount: number;
  prevMeterReading?: number;
  currMeterReading?: number;
  season: SeasonName;
  notes: string;
}

export interface ApplianceItem {
  id: string;
  name: string;
  category: ApplianceCategory;
  wattage: number;
  hoursPerDay: number;
  quantity: number;
}

export interface EnergyPrediction {
  id: string;
  targetMonthKey: string;
  predictedKwh: number;
  predictedBill: number;
  trendDirection: TrendDirection;
  confidenceLowKwh: number;
  confidenceHighKwh: number;
  primaryDriver?: string;
  summary: string;
  recommendations: string[];
  modelSource: 'regression' | 'gemini-ai';
  createdAtIso?: string;
}

export interface RegressionAnalysis {
  targetMonthKey: string;
  predictedKwh: number;
  predictedBill: number;
  slopePerMonth: number;
  intercept: number;
  rSquared: number;
  confidenceLowKwh: number;
  confidenceHighKwh: number;
  trendDirection: TrendDirection;
  threeMonthAvg: number;
  prevThreeMonthAvg: number;
  momDeltaPercent: number | null;
  anomalyMonthKeys: string[];
}

export const BLUEPRINT_CONSTRAINTS = {
  ID_REGEX: /^[a-zA-Z0-9_-]+$/,
  MONTH_KEY_REGEX: /^[0-9]{4}-(0[1-9]|1[0-2])$/,
  MAX_NOTES_LEN: 300,
  MAX_APPLIANCE_NAME_LEN: 80,
  MAX_SUMMARY_LEN: 1200,
  MAX_SLABS: 6,
  MAX_RECOMMENDATIONS: 5,
} as const;
