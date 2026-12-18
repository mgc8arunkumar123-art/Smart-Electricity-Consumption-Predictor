import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import {
  BLUEPRINT_CONSTRAINTS,
  type ApplianceItem,
  type ConsumptionReading,
  type EnergyPrediction,
  type TariffSettings,
} from '../types/energy';
import {
  getDefaultTariffSettings,
  getSampleAppliances,
  getSampleReadings,
} from '../utils/energyMath';
import { db, handleFirestoreError, OperationType } from './firebase';

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  return cleaned || `id_${Date.now()}`;
}

export async function ensureUserProfile(user: User): Promise<void> {
  const path = `users/${user.uid}`;
  try {
    const userRef = doc(db, 'users', user.uid);
    const snap = await getDoc(userRef);
    const displayName = (user.displayName || user.email?.split('@')[0] || 'Energy User').slice(0, 120);
    const email = (user.email || 'user@example.com').slice(0, 200);

    if (!snap.exists()) {
      await setDoc(userRef, {
        uid: user.uid,
        displayName,
        email,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchUserEnergyData(uid: string): Promise<{
  settings: TariffSettings | null;
  readings: ConsumptionReading[];
  appliances: ApplianceItem[];
  predictions: EnergyPrediction[];
}> {
  const settingsPath = `users/${uid}/settings/default`;
  const readingsPath = `users/${uid}/readings`;
  const appliancesPath = `users/${uid}/appliances`;
  const predictionsPath = `users/${uid}/predictions`;

  let settings: TariffSettings | null = null;
  try {
    const settingsSnap = await getDoc(doc(db, 'users', uid, 'settings', 'default'));
    if (settingsSnap.exists()) {
      const d = settingsSnap.data();
      settings = {
        currencySymbol: d.currencySymbol,
        fixedCharge: Number(d.fixedCharge),
        taxPercent: Number(d.taxPercent),
        monthlyBudget: Number(d.monthlyBudget),
        householdSize: Number(d.householdSize),
        tariffSlabs: Array.isArray(d.tariffSlabs) ? d.tariffSlabs : getDefaultTariffSettings().tariffSlabs,
      };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, settingsPath);
  }

  const readings: ConsumptionReading[] = [];
  try {
    const q = query(
      collection(db, 'users', uid, 'readings'),
      orderBy('monthKey', 'asc'),
      limit(60)
    );
    const snap = await getDocs(q);
    snap.forEach((docSnap) => {
      const d = docSnap.data();
      readings.push({
        id: docSnap.id,
        monthKey: d.monthKey,
        year: Number(d.year),
        month: Number(d.month),
        unitsKwh: Number(d.unitsKwh),
        billAmount: Number(d.billAmount),
        ...(typeof d.prevMeterReading === 'number' ? { prevMeterReading: d.prevMeterReading } : {}),
        ...(typeof d.currMeterReading === 'number' ? { currMeterReading: d.currMeterReading } : {}),
        season: d.season,
        notes: d.notes || '',
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, readingsPath);
  }

  const appliances: ApplianceItem[] = [];
  try {
    const q = query(collection(db, 'users', uid, 'appliances'), limit(50));
    const snap = await getDocs(q);
    snap.forEach((docSnap) => {
      const d = docSnap.data();
      appliances.push({
        id: docSnap.id,
        name: d.name,
        category: d.category,
        wattage: Number(d.wattage),
        hoursPerDay: Number(d.hoursPerDay),
        quantity: Number(d.quantity),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, appliancesPath);
  }

  const predictions: EnergyPrediction[] = [];
  try {
    const q = query(
      collection(db, 'users', uid, 'predictions'),
      orderBy('createdAt', 'desc'),
      limit(20)
    );
    const snap = await getDocs(q);
    snap.forEach((docSnap) => {
      const d = docSnap.data();
      predictions.push({
        id: docSnap.id,
        targetMonthKey: d.targetMonthKey,
        predictedKwh: Number(d.predictedKwh),
        predictedBill: Number(d.predictedBill),
        trendDirection: d.trendDirection,
        confidenceLowKwh: Number(d.confidenceLowKwh),
        confidenceHighKwh: Number(d.confidenceHighKwh),
        summary: d.summary,
        recommendations: Array.isArray(d.recommendations) ? d.recommendations : [],
        modelSource: d.modelSource,
        createdAtIso: d.createdAt?.toDate ? d.createdAt.toDate().toISOString() : undefined,
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, predictionsPath);
  }

  return { settings, readings, appliances, predictions };
}

export async function saveTariffSettings(uid: string, settings: TariffSettings): Promise<void> {
  const path = `users/${uid}/settings/default`;
  try {
    const ref = doc(db, 'users', uid, 'settings', 'default');
    const boundedSlabs = settings.tariffSlabs.slice(0, BLUEPRINT_CONSTRAINTS.MAX_SLABS).map((s) => ({
      upToUnits: s.upToUnits === null ? null : Math.max(1, Math.round(s.upToUnits)),
      ratePerUnit: Math.max(0, Number(s.ratePerUnit)),
    }));
    const payload = {
      ownerId: uid,
      currencySymbol: settings.currencySymbol,
      fixedCharge: Math.max(0, Math.min(10000, Number(settings.fixedCharge))),
      taxPercent: Math.max(0, Math.min(50, Number(settings.taxPercent))),
      monthlyBudget: Math.max(0, Math.min(1000000, Number(settings.monthlyBudget))),
      householdSize: Math.max(1, Math.min(50, Math.round(settings.householdSize))),
      tariffSlabs: boundedSlabs,
      updatedAt: serverTimestamp(),
    };
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, {
        currencySymbol: payload.currencySymbol,
        fixedCharge: payload.fixedCharge,
        taxPercent: payload.taxPercent,
        monthlyBudget: payload.monthlyBudget,
        householdSize: payload.householdSize,
        tariffSlabs: payload.tariffSlabs,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, payload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function addReadingToFirestore(
  uid: string,
  reading: Omit<ConsumptionReading, 'id'>
): Promise<ConsumptionReading> {
  const id = sanitizeId(`r_${reading.monthKey}_${Date.now()}`);
  const path = `users/${uid}/readings/${id}`;
  try {
    const payload: Record<string, unknown> = {
      ownerId: uid,
      monthKey: reading.monthKey,
      year: Math.round(reading.year),
      month: Math.round(reading.month),
      unitsKwh: Math.max(0, Math.min(100000, Number(reading.unitsKwh))),
      billAmount: Math.max(0, Math.min(10000000, Number(reading.billAmount))),
      season: reading.season,
      notes: (reading.notes || '').slice(0, BLUEPRINT_CONSTRAINTS.MAX_NOTES_LEN),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (typeof reading.prevMeterReading === 'number' && !Number.isNaN(reading.prevMeterReading)) {
      payload.prevMeterReading = Math.max(0, reading.prevMeterReading);
    }
    if (typeof reading.currMeterReading === 'number' && !Number.isNaN(reading.currMeterReading)) {
      payload.currMeterReading = Math.max(0, reading.currMeterReading);
    }
    await setDoc(doc(db, 'users', uid, 'readings', id), payload);
    return { ...reading, id };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateReadingInFirestore(
  uid: string,
  reading: ConsumptionReading
): Promise<void> {
  const path = `users/${uid}/readings/${reading.id}`;
  try {
    const payload: Record<string, unknown> = {
      monthKey: reading.monthKey,
      year: Math.round(reading.year),
      month: Math.round(reading.month),
      unitsKwh: Math.max(0, Math.min(100000, Number(reading.unitsKwh))),
      billAmount: Math.max(0, Math.min(10000000, Number(reading.billAmount))),
      season: reading.season,
      notes: (reading.notes || '').slice(0, BLUEPRINT_CONSTRAINTS.MAX_NOTES_LEN),
      updatedAt: serverTimestamp(),
    };
    if (typeof reading.prevMeterReading === 'number' && !Number.isNaN(reading.prevMeterReading)) {
      payload.prevMeterReading = Math.max(0, reading.prevMeterReading);
    }
    if (typeof reading.currMeterReading === 'number' && !Number.isNaN(reading.currMeterReading)) {
      payload.currMeterReading = Math.max(0, reading.currMeterReading);
    }
    await updateDoc(doc(db, 'users', uid, 'readings', reading.id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteReadingInFirestore(uid: string, readingId: string): Promise<void> {
  const path = `users/${uid}/readings/${readingId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'readings', readingId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function addApplianceToFirestore(
  uid: string,
  appliance: Omit<ApplianceItem, 'id'>
): Promise<ApplianceItem> {
  const id = sanitizeId(`app_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`);
  const path = `users/${uid}/appliances/${id}`;
  try {
    const cleanName = appliance.name.trim().slice(0, BLUEPRINT_CONSTRAINTS.MAX_APPLIANCE_NAME_LEN) || 'Appliance';
    await setDoc(doc(db, 'users', uid, 'appliances', id), {
      ownerId: uid,
      name: cleanName,
      category: appliance.category,
      wattage: Math.max(1, Math.min(50000, Number(appliance.wattage))),
      hoursPerDay: Math.max(0, Math.min(24, Number(appliance.hoursPerDay))),
      quantity: Math.max(1, Math.min(100, Math.round(appliance.quantity))),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return { ...appliance, id, name: cleanName };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteApplianceInFirestore(uid: string, applianceId: string): Promise<void> {
  const path = `users/${uid}/appliances/${applianceId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'appliances', applianceId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function savePredictionToFirestore(
  uid: string,
  prediction: Omit<EnergyPrediction, 'id'>
): Promise<EnergyPrediction> {
  const id = sanitizeId(`pred_${prediction.targetMonthKey}_${Date.now()}`);
  const path = `users/${uid}/predictions/${id}`;
  try {
    const recs = prediction.recommendations
      .slice(0, BLUEPRINT_CONSTRAINTS.MAX_RECOMMENDATIONS)
      .map((r) => r.slice(0, 220))
      .filter(Boolean);
    if (recs.length === 0) {
      recs.push('Monitor peak evening cooling and heating hours.');
    }
    const cleanSummary = prediction.summary.slice(0, BLUEPRINT_CONSTRAINTS.MAX_SUMMARY_LEN) || 'Forecast generated.';

    await setDoc(doc(db, 'users', uid, 'predictions', id), {
      ownerId: uid,
      targetMonthKey: prediction.targetMonthKey,
      predictedKwh: Math.max(0, Math.min(100000, Number(prediction.predictedKwh))),
      predictedBill: Math.max(0, Math.min(10000000, Number(prediction.predictedBill))),
      trendDirection: prediction.trendDirection,
      confidenceLowKwh: Math.max(0, Math.min(100000, Number(prediction.confidenceLowKwh))),
      confidenceHighKwh: Math.max(0, Math.min(100000, Number(prediction.confidenceHighKwh))),
      summary: cleanSummary,
      recommendations: recs,
      modelSource: prediction.modelSource,
      createdAt: serverTimestamp(),
    });
    return { ...prediction, id, summary: cleanSummary, recommendations: recs };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function seedSampleDataForUser(uid: string): Promise<void> {
  const path = `users/${uid}/readings`;
  try {
    const defaults = getDefaultTariffSettings();
    const readings = getSampleReadings(defaults);
    const appliances = getSampleAppliances();

    await saveTariffSettings(uid, defaults);

    const batch = writeBatch(db);
    for (const r of readings) {
      const ref = doc(db, 'users', uid, 'readings', sanitizeId(r.id));
      batch.set(ref, {
        ownerId: uid,
        monthKey: r.monthKey,
        year: r.year,
        month: r.month,
        unitsKwh: r.unitsKwh,
        billAmount: r.billAmount,
        ...(typeof r.prevMeterReading === 'number' ? { prevMeterReading: r.prevMeterReading } : {}),
        ...(typeof r.currMeterReading === 'number' ? { currMeterReading: r.currMeterReading } : {}),
        season: r.season,
        notes: r.notes,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    for (const a of appliances) {
      const ref = doc(db, 'users', uid, 'appliances', sanitizeId(a.id));
      batch.set(ref, {
        ownerId: uid,
        name: a.name,
        category: a.category,
        wattage: a.wattage,
        hoursPerDay: a.hoursPerDay,
        quantity: a.quantity,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
