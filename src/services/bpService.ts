import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  limit,
  onSnapshot,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { BPRecord, MonitoringSession, PatientMember, UserProfile } from '../types/bloodPressure';
import { calculateSessionAverage, classifyTSH } from '../utils/tshGuidelines';
import { addDaysYMD, getTodayYMD } from '../utils/dateUtils';

const GUEST_DISPATCH_EVENT = 'tsh_guest_records_updated';

// Helper for local guest storage
function isGuestUser(userId: string): boolean {
  return userId.startsWith('guest_');
}

// Firestore rejects objects containing `undefined` field values
function stripUndefined<T extends Record<string, unknown>>(obj: T): T {
  const cleaned: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(obj)) {
    if (value !== undefined) {
      cleaned[key] = value;
    }
  }
  return cleaned as T;
}

// User Profile Service
export async function getUserProfile(uid: string): Promise<UserProfile | null> {
  if (isGuestUser(uid)) {
    const raw = localStorage.getItem(`tsh_profile_${uid}`);
    return raw ? JSON.parse(raw) : null;
  }

  const path = `users/${uid}`;
  try {
    const docSnap = await getDoc(doc(db, 'users', uid));
    if (docSnap.exists()) {
      return docSnap.data() as UserProfile;
    }
    return null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveUserProfile(profile: UserProfile): Promise<void> {
  if (isGuestUser(profile.uid)) {
    localStorage.setItem(`tsh_profile_${profile.uid}`, JSON.stringify(profile));
    return;
  }

  const path = `users/${profile.uid}`;
  try {
    const docRef = doc(db, 'users', profile.uid);
    const payload = stripUndefined({
      ...profile,
      updatedAt: new Date().toISOString(),
    });
    await setDoc(docRef, payload, { merge: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// Patient Members Service (Additional family members / patients under same account)
export async function getPatients(userId: string): Promise<PatientMember[]> {
  if (isGuestUser(userId)) {
    const raw = localStorage.getItem(`tsh_patients_${userId}`);
    const list: PatientMember[] = raw ? JSON.parse(raw) : [];
    return list.sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || ''));
  }

  const path = `users/${userId}/patients`;
  try {
    const q = query(collection(db, 'users', userId, 'patients'), orderBy('createdAt', 'asc'), limit(50));
    const snapshot = await getDocs(q);
    return snapshot.docs.map(d => ({ id: d.id, ...d.data() } as PatientMember));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createPatient(
  userId: string,
  data: Omit<PatientMember, 'id' | 'userId' | 'createdAt' | 'updatedAt'>
): Promise<PatientMember> {
  const patientId = 'patient_' + Date.now();
  const now = new Date().toISOString();
  const newPatient = stripUndefined({
    id: patientId,
    userId,
    displayName: data.displayName.trim().slice(0, 100),
    relationship: data.relationship ? data.relationship.trim().slice(0, 60) : undefined,
    age: data.age,
    gender: data.gender || 'prefer_not_to_say',
    hasHypertensionDiagnosis: data.hasHypertensionDiagnosis ?? true,
    takingMedication: data.takingMedication ?? false,
    medicationList: data.medicationList ? data.medicationList.trim().slice(0, 500) : undefined,
    targetSys: data.targetSys ?? 135,
    targetDia: data.targetDia ?? 85,
    createdAt: now,
    updatedAt: now,
  }) as PatientMember;

  if (isGuestUser(userId)) {
    const current = await getPatients(userId);
    localStorage.setItem(`tsh_patients_${userId}`, JSON.stringify([...current, newPatient]));
    return newPatient;
  }

  const path = `users/${userId}/patients/${patientId}`;
  try {
    await setDoc(doc(db, 'users', userId, 'patients', patientId), newPatient);
    return newPatient;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updatePatient(
  userId: string,
  patientId: string,
  updates: Omit<PatientMember, 'id' | 'userId' | 'createdAt' | 'updatedAt'>
): Promise<PatientMember> {
  const updatedAt = new Date().toISOString();
  const payload = stripUndefined({
    displayName: updates.displayName.trim().slice(0, 100),
    relationship: (updates.relationship || '').trim().slice(0, 60),
    age: updates.age,
    gender: updates.gender || 'prefer_not_to_say',
    hasHypertensionDiagnosis: updates.hasHypertensionDiagnosis ?? true,
    takingMedication: updates.takingMedication ?? false,
    medicationList: (updates.medicationList || '').trim().slice(0, 500),
    targetSys: updates.targetSys ?? 135,
    targetDia: updates.targetDia ?? 85,
    updatedAt,
  });

  if (isGuestUser(userId)) {
    const current = await getPatients(userId);
    const updatedList = current.map(p => (p.id === patientId ? { ...p, ...payload } : p));
    localStorage.setItem(`tsh_patients_${userId}`, JSON.stringify(updatedList));
    const found = updatedList.find(p => p.id === patientId);
    return found || ({ id: patientId, userId, ...payload } as PatientMember);
  }

  const path = `users/${userId}/patients/${patientId}`;
  try {
    await updateDoc(doc(db, 'users', userId, 'patients', patientId), payload);
    return { id: patientId, userId, ...payload } as PatientMember;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deletePatient(
  userId: string,
  patientId: string,
  patientSessions: MonitoringSession[] = []
): Promise<void> {
  if (isGuestUser(userId)) {
    const currentPatients = await getPatients(userId);
    localStorage.setItem(
      `tsh_patients_${userId}`,
      JSON.stringify(currentPatients.filter(p => p.id !== patientId))
    );
    const allSessions = await getSessions(userId);
    const removeIds = new Set(patientSessions.map(s => s.id));
    allSessions.forEach(s => {
      if (s.patientId === patientId) removeIds.add(s.id);
    });
    localStorage.setItem(
      `tsh_sessions_${userId}`,
      JSON.stringify(allSessions.filter(s => !removeIds.has(s.id)))
    );
    removeIds.forEach(sid => localStorage.removeItem(`tsh_records_${userId}_${sid}`));
    return;
  }

  const path = `users/${userId}/patients/${patientId}`;
  try {
    // Delete associated records & sessions in safe chunks
    for (const sess of patientSessions) {
      const recs = await getRecords(userId, sess.id);
      const batch = writeBatch(db);
      recs.forEach(rec => {
        if (rec.id) {
          batch.delete(doc(db, 'users', userId, 'records', rec.id));
        }
      });
      batch.delete(doc(db, 'users', userId, 'sessions', sess.id));
      await batch.commit();
    }
    await deleteDoc(doc(db, 'users', userId, 'patients', patientId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// Monitoring Session Service
export async function getSessions(userId: string): Promise<MonitoringSession[]> {
  if (isGuestUser(userId)) {
    const raw = localStorage.getItem(`tsh_sessions_${userId}`);
    return raw ? JSON.parse(raw) : [];
  }

  const path = `users/${userId}/sessions`;
  try {
    const q = query(collection(db, 'users', userId, 'sessions'), orderBy('startDate', 'desc'), limit(100));
    const snapshot = await getDocs(q);
    return snapshot.docs.map(d => ({ id: d.id, ...d.data() } as MonitoringSession));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createMonitoringSession(
  userId: string,
  title: string = 'โปรแกรมบันทึกความดัน 7 วัน (TSH Protocol)',
  startDateStr?: string,
  patientId?: string
): Promise<MonitoringSession> {
  const sessionId = 'session_' + Date.now();
  const safeStartDate = startDateStr && /^\d{4}-\d{2}-\d{2}$/.test(startDateStr) ? startDateStr : getTodayYMD();
  const safeEndDate = addDaysYMD(safeStartDate, 6);

  const newSession = stripUndefined({
    id: sessionId,
    userId,
    patientId: patientId && patientId !== 'primary' ? patientId : undefined,
    title,
    startDate: safeStartDate,
    endDate: safeEndDate,
    status: 'in_progress',
    completedReadingsCount: 0,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  }) as MonitoringSession;

  if (isGuestUser(userId)) {
    const current = await getSessions(userId);
    localStorage.setItem(`tsh_sessions_${userId}`, JSON.stringify([newSession, ...current]));
    return newSession;
  }

  const path = `users/${userId}/sessions/${sessionId}`;
  try {
    await setDoc(doc(db, 'users', userId, 'sessions', sessionId), newSession);
    return newSession;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateSessionMetrics(
  userId: string,
  sessionId: string,
  metrics: Partial<MonitoringSession>
): Promise<void> {
  if (isGuestUser(userId)) {
    const sessions = await getSessions(userId);
    const updated = sessions.map(s => s.id === sessionId ? { ...s, ...metrics, updatedAt: new Date().toISOString() } : s);
    localStorage.setItem(`tsh_sessions_${userId}`, JSON.stringify(updated));
    return;
  }

  const path = `users/${userId}/sessions/${sessionId}`;
  try {
    await updateDoc(doc(db, 'users', userId, 'sessions', sessionId), {
      ...metrics,
      updatedAt: new Date().toISOString(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateSessionStartDate(
  userId: string,
  sessionId: string,
  newStartDate: string,
  existingRecords: BPRecord[] = []
): Promise<{ startDate: string; endDate: string; updatedAt: string }> {
  const safeStart = /^\d{4}-\d{2}-\d{2}$/.test(newStartDate) ? newStartDate : getTodayYMD();
  const newEndDate = addDaysYMD(safeStart, 6);
  const updatedAt = new Date().toISOString();

  if (isGuestUser(userId)) {
    const sessions = await getSessions(userId);
    const updatedSessions = sessions.map((s) =>
      s.id === sessionId ? { ...s, startDate: safeStart, endDate: newEndDate, updatedAt } : s
    );
    localStorage.setItem(`tsh_sessions_${userId}`, JSON.stringify(updatedSessions));

    const recKey = `tsh_records_${userId}_${sessionId}`;
    const rawRecs = localStorage.getItem(recKey);
    if (rawRecs) {
      const list: BPRecord[] = JSON.parse(rawRecs);
      const updatedRecs = list.map((r) => ({
        ...r,
        date: addDaysYMD(safeStart, r.dayIndex - 1),
        updatedAt,
      }));
      localStorage.setItem(recKey, JSON.stringify(updatedRecs));
      window.dispatchEvent(
        new CustomEvent(GUEST_DISPATCH_EVENT, { detail: { userId, sessionId } })
      );
    }
    return { startDate: safeStart, endDate: newEndDate, updatedAt };
  }

  const sessionPath = `users/${userId}/sessions/${sessionId}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', userId, 'sessions', sessionId), {
      startDate: safeStart,
      endDate: newEndDate,
      updatedAt,
    });

    existingRecords.forEach((rec) => {
      if (rec.id && rec.sessionId === sessionId) {
        const expectedDate = addDaysYMD(safeStart, rec.dayIndex - 1);
        if (rec.date !== expectedDate) {
          batch.update(doc(db, 'users', userId, 'records', rec.id), {
            date: expectedDate,
            updatedAt,
          });
        }
      }
    });

    await batch.commit();
    return { startDate: safeStart, endDate: newEndDate, updatedAt };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, sessionPath);
  }
}

// BP Records Service
export async function getRecords(userId: string, sessionId?: string): Promise<BPRecord[]> {
  if (isGuestUser(userId)) {
    const raw = localStorage.getItem(`tsh_records_${userId}_${sessionId || 'all'}`);
    const records: BPRecord[] = raw ? JSON.parse(raw) : [];
    return records.sort((a, b) => {
      if (a.dayIndex !== b.dayIndex) return a.dayIndex - b.dayIndex;
      return a.period === 'morning' ? -1 : 1;
    });
  }

  const path = `users/${userId}/records`;
  try {
    let q = query(
      collection(db, 'users', userId, 'records'),
      orderBy('dayIndex', 'asc'),
      orderBy('period', 'asc'),
      limit(200)
    );
    if (sessionId) {
      q = query(
        collection(db, 'users', userId, 'records'),
        where('sessionId', '==', sessionId),
        limit(30)
      );
    }
    const snapshot = await getDocs(q);
    const records = snapshot.docs.map(d => ({ id: d.id, ...d.data() } as BPRecord));
    return records.sort((a, b) => {
      if (a.dayIndex !== b.dayIndex) return a.dayIndex - b.dayIndex;
      return a.period === 'morning' ? -1 : 1;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function subscribeToRecords(
  userId: string,
  sessionId: string,
  onUpdate: (records: BPRecord[]) => void,
  onError?: (error: unknown) => void
) {
  if (isGuestUser(userId)) {
    const emitLocal = () => {
      const raw = localStorage.getItem(`tsh_records_${userId}_${sessionId}`);
      const list: BPRecord[] = raw ? JSON.parse(raw) : [];
      list.sort((a, b) => {
        if (a.dayIndex !== b.dayIndex) return a.dayIndex - b.dayIndex;
        return a.period === 'morning' ? -1 : 1;
      });
      onUpdate(list);
    };

    // Emit initial
    emitLocal();

    const listener = (e: any) => {
      if (e.detail?.userId === userId && e.detail?.sessionId === sessionId) {
        emitLocal();
      }
    };
    window.addEventListener(GUEST_DISPATCH_EVENT, listener);

    return () => {
      window.removeEventListener(GUEST_DISPATCH_EVENT, listener);
    };
  }

  const path = `users/${userId}/records`;
  const q = query(collection(db, 'users', userId, 'records'), where('sessionId', '==', sessionId));

  return onSnapshot(
    q,
    (snapshot) => {
      const records = snapshot.docs.map(d => ({ id: d.id, ...d.data() } as BPRecord));
      records.sort((a, b) => {
        if (a.dayIndex !== b.dayIndex) return a.dayIndex - b.dayIndex;
        return a.period === 'morning' ? -1 : 1;
      });
      onUpdate(records);
    },
    (err) => {
      if (onError) onError(err);
      handleFirestoreError(err, OperationType.GET, path);
    }
  );
}

export async function saveBPRecord(record: BPRecord): Promise<void> {
  const recordId = record.id || `rec_${record.dayIndex}_${record.period}_${Date.now()}`;
  const cleanRecord = stripUndefined({
    ...record,
    id: recordId,
    updatedAt: new Date().toISOString(),
  }) as BPRecord;

  if (isGuestUser(record.userId)) {
    const key = `tsh_records_${record.userId}_${record.sessionId}`;
    const raw = localStorage.getItem(key);
    let list: BPRecord[] = raw ? JSON.parse(raw) : [];
    const existingIndex = list.findIndex(r => r.id === recordId || (r.dayIndex === record.dayIndex && r.period === record.period));
    if (existingIndex >= 0) {
      list[existingIndex] = cleanRecord;
    } else {
      list.push(cleanRecord);
    }
    localStorage.setItem(key, JSON.stringify(list));
    window.dispatchEvent(new CustomEvent(GUEST_DISPATCH_EVENT, { detail: { userId: record.userId, sessionId: record.sessionId } }));
    return;
  }

  const path = `users/${record.userId}/records/${recordId}`;
  try {
    await setDoc(doc(db, 'users', record.userId, 'records', recordId), cleanRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteBPRecord(userId: string, recordId: string, sessionId?: string): Promise<void> {
  if (isGuestUser(userId)) {
    if (sessionId) {
      const key = `tsh_records_${userId}_${sessionId}`;
      const raw = localStorage.getItem(key);
      if (raw) {
        const list: BPRecord[] = JSON.parse(raw);
        const filtered = list.filter(r => r.id !== recordId);
        localStorage.setItem(key, JSON.stringify(filtered));
        window.dispatchEvent(new CustomEvent(GUEST_DISPATCH_EVENT, { detail: { userId, sessionId } }));
      }
    }
    return;
  }

  const path = `users/${userId}/records/${recordId}`;
  try {
    await deleteDoc(doc(db, 'users', userId, 'records', recordId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// Seed complete Demo 7-Day Protocol
export async function seedDemo7DayData(userId: string, sessionId: string, startDateStr: string) {
  const patternData: Array<{
    day: number;
    mSys1: number; mDia1: number; mPulse1: number;
    mSys2: number; mDia2: number; mPulse2: number;
    eSys1: number; eDia1: number; ePulse1: number;
    eSys2: number; eDia2: number; ePulse2: number;
    symptomsM?: string; symptomsE?: string;
  }> = [
    // Day 1 (Familiarization / adjustment day)
    { day: 1, mSys1: 146, mDia1: 92, mPulse1: 78, mSys2: 142, mDia2: 89, mPulse2: 76, eSys1: 138, eDia1: 86, ePulse1: 74, eSys2: 135, eDia2: 84, ePulse2: 73, symptomsM: 'ตื่นเต้นเล็กน้อย เริ่มวัดวันแรก' },
    // Day 2
    { day: 2, mSys1: 139, mDia1: 88, mPulse1: 72, mSys2: 136, mDia2: 86, mPulse2: 71, eSys1: 132, eDia1: 84, ePulse1: 70, eSys2: 130, eDia2: 82, ePulse2: 69 },
    // Day 3
    { day: 3, mSys1: 141, mDia1: 89, mPulse1: 75, mSys2: 137, mDia2: 86, mPulse2: 74, eSys1: 129, eDia1: 83, ePulse1: 72, eSys2: 127, eDia2: 81, ePulse2: 71, symptomsM: 'ปวดตึงท้ายทอยเล็กน้อย' },
    // Day 4
    { day: 4, mSys1: 138, mDia1: 87, mPulse1: 73, mSys2: 135, mDia2: 85, mPulse2: 72, eSys1: 128, eDia1: 82, ePulse1: 68, eSys2: 126, eDia2: 80, ePulse2: 68 },
    // Day 5
    { day: 5, mSys1: 142, mDia1: 88, mPulse1: 76, mSys2: 138, mDia2: 86, mPulse2: 75, eSys1: 133, eDia1: 85, ePulse1: 74, eSys2: 131, eDia2: 83, ePulse2: 73, symptomsM: 'นอนดึก หลับไม่สนิท' },
    // Day 6
    { day: 6, mSys1: 136, mDia1: 85, mPulse1: 71, mSys2: 134, mDia2: 84, mPulse2: 70, eSys1: 127, eDia1: 81, ePulse1: 69, eSys2: 125, eDia2: 79, ePulse2: 68 },
    // Day 7
    { day: 7, mSys1: 135, mDia1: 85, mPulse1: 70, mSys2: 133, mDia2: 83, mPulse2: 69, eSys1: 126, eDia1: 80, ePulse1: 67, eSys2: 124, eDia2: 78, ePulse2: 67 },
  ];

  for (const item of patternData) {
    const dateStr = addDaysYMD(startDateStr, item.day - 1);

    // Morning
    const mAvg = calculateSessionAverage(
      { sys: item.mSys1, dia: item.mDia1, pulse: item.mPulse1 },
      { sys: item.mSys2, dia: item.mDia2, pulse: item.mPulse2 }
    );
    const mRecord: BPRecord = {
      id: `demo_${sessionId}_d${item.day}_morning`,
      userId,
      sessionId,
      dayIndex: item.day,
      period: 'morning',
      date: dateStr,
      measuredAt: '07:15',
      sys1: item.mSys1, dia1: item.mDia1, pulse1: item.mPulse1,
      sys2: item.mSys2, dia2: item.mDia2, pulse2: item.mPulse2,
      avgSys: mAvg.avgSys,
      avgDia: mAvg.avgDia,
      avgPulse: mAvg.avgPulse,
      category: mAvg.category,
      armUsed: 'right',
      medicationTaken: false,
      symptoms: item.symptomsM || '',
      note: 'วัดหลังตื่นนอน ปัสสาวะแล้ว ก่อนอาหารเช้าและยา',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    await saveBPRecord(mRecord);

    // Evening
    const eAvg = calculateSessionAverage(
      { sys: item.eSys1, dia: item.eDia1, pulse: item.ePulse1 },
      { sys: item.eSys2, dia: item.eDia2, pulse: item.ePulse2 }
    );
    const eRecord: BPRecord = {
      id: `demo_${sessionId}_d${item.day}_evening`,
      userId,
      sessionId,
      dayIndex: item.day,
      period: 'evening',
      date: dateStr,
      measuredAt: '20:30',
      sys1: item.eSys1, dia1: item.eDia1, pulse1: item.ePulse1,
      sys2: item.eSys2, dia2: item.eDia2, pulse2: item.ePulse2,
      avgSys: eAvg.avgSys,
      avgDia: eAvg.avgDia,
      avgPulse: eAvg.avgPulse,
      category: eAvg.category,
      armUsed: 'right',
      medicationTaken: true,
      symptoms: item.symptomsE || '',
      note: 'วัดก่อนเข้านอน นั่งพัก 10 นาที',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    await saveBPRecord(eRecord);
  }
}
