import React, { useState, useEffect } from 'react';
import { X, UserPlus, Save, RotateCcw, Target, AlertCircle, Trash2 } from 'lucide-react';
import { PatientMember } from '../types/bloodPressure';

interface AddPatientModalProps {
  isOpen: boolean;
  onClose: () => void;
  editingPatient: PatientMember | null;
  onSave: (
    data: Omit<PatientMember, 'id' | 'userId' | 'createdAt' | 'updatedAt'>,
    existingId?: string
  ) => Promise<void>;
  onDelete?: (patientId: string) => Promise<void>;
}

const RELATIONSHIP_PRESETS = ['คุณพ่อ', 'คุณแม่', 'คู่สมรส', 'บุตร', 'ญาติ', 'ผู้ป่วยในการดูแล'];

export const AddPatientModal: React.FC<AddPatientModalProps> = ({
  isOpen,
  onClose,
  editingPatient,
  onSave,
  onDelete,
}) => {
  const [displayName, setDisplayName] = useState('');
  const [relationship, setRelationship] = useState('');
  const [age, setAge] = useState('');
  const [gender, setGender] = useState<'male' | 'female' | 'other' | 'prefer_not_to_say'>(
    'prefer_not_to_say'
  );
  const [hasHypertensionDiagnosis, setHasHypertensionDiagnosis] = useState(true);
  const [takingMedication, setTakingMedication] = useState(false);
  const [medicationList, setMedicationList] = useState('');
  const [targetSys, setTargetSys] = useState('135');
  const [targetDia, setTargetDia] = useState('85');

  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    if (editingPatient) {
      setDisplayName(editingPatient.displayName || '');
      setRelationship(editingPatient.relationship || '');
      setAge(editingPatient.age !== undefined ? String(editingPatient.age) : '');
      setGender(editingPatient.gender || 'prefer_not_to_say');
      setHasHypertensionDiagnosis(editingPatient.hasHypertensionDiagnosis ?? true);
      setTakingMedication(editingPatient.takingMedication ?? false);
      setMedicationList(editingPatient.medicationList || '');
      setTargetSys(String(editingPatient.targetSys ?? 135));
      setTargetDia(String(editingPatient.targetDia ?? 85));
    } else {
      setDisplayName('');
      setRelationship('');
      setAge('');
      setGender('prefer_not_to_say');
      setHasHypertensionDiagnosis(true);
      setTakingMedication(false);
      setMedicationList('');
      setTargetSys('135');
      setTargetDia('85');
    }
    setConfirmDelete(false);
    setErrorMsg('');
  }, [editingPatient, isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const trimmedName = displayName.trim();
    if (!trimmedName) {
      setErrorMsg('กรุณากรอกชื่อ-นามสกุล หรือชื่อเล่น');
      return;
    }

    const parsedSys = parseInt(targetSys, 10);
    const parsedDia = parseInt(targetDia, 10);
    const safeTargetSys = Number.isFinite(parsedSys) ? parsedSys : 135;
    const safeTargetDia = Number.isFinite(parsedDia) ? parsedDia : 85;

    if (safeTargetSys < 80 || safeTargetSys > 200 || safeTargetDia < 40 || safeTargetDia > 120) {
      setErrorMsg('กรุณากรอกค่าเป้าหมายในช่วง SYS 80–200 mmHg และ DIA 40–120 mmHg');
      return;
    }

    if (safeTargetDia >= safeTargetSys) {
      setErrorMsg('ค่าเป้าหมายตัวล่าง (DIA) ต้องน้อยกว่าตัวบน (SYS)');
      return;
    }

    const parsedAge = age.trim() ? parseInt(age, 10) : undefined;
    const safeAge =
      parsedAge !== undefined && Number.isFinite(parsedAge)
        ? Math.min(130, Math.max(0, parsedAge))
        : undefined;

    setIsSaving(true);
    try {
      await onSave(
        {
          displayName: trimmedName.slice(0, 100),
          relationship: relationship.trim().slice(0, 60) || undefined,
          age: safeAge,
          gender,
          hasHypertensionDiagnosis,
          takingMedication,
          medicationList: medicationList.trim().slice(0, 500) || undefined,
          targetSys: safeTargetSys,
          targetDia: safeTargetDia,
        },
        editingPatient?.id
      );
      onClose();
    } catch (err) {
      console.error(err);
      const rawMessage = err instanceof Error ? err.message : String(err || '');
      let detail = rawMessage;
      try {
        const parsed = JSON.parse(rawMessage);
        if (parsed?.error) detail = String(parsed.error);
      } catch {
        detail = rawMessage;
      }
      setErrorMsg(
        detail
          ? `ไม่สามารถบันทึกรายชื่อได้: ${detail}`
          : 'ไม่สามารถบันทึกรายชื่อได้ กรุณาลองใหม่อีกครั้ง'
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!editingPatient || !onDelete) return;
    setIsDeleting(true);
    setErrorMsg('');
    try {
      await onDelete(editingPatient.id);
      onClose();
    } catch (err) {
      console.error(err);
      setErrorMsg('ไม่สามารถลบรายชื่อได้ กรุณาลองใหม่อีกครั้ง');
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs overflow-y-auto">
      <div className="bg-white rounded-3xl w-full max-w-xl overflow-hidden card-tactile my-auto">
        {/* Header */}
        <div className="px-6 py-4 bg-[#fbf8ff] border-b border-[#181A2E]/10 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#ffb702] text-[#181A2E] flex items-center justify-center shadow-[0_3px_0_#b38000]">
              <UserPlus className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-lg font-extrabold text-[#181A2E] font-display">
                {editingPatient ? 'แก้ไขข้อมูลรายชื่อ' : 'เพิ่มรายชื่อผู้ป่วย / สมาชิกครอบครัว'}
              </h3>
              <p className="text-xs text-[#181A2E]/60">
                แยกบันทึกความดัน 7 วันและรายงานแพทย์ออกจากกันได้ชัดเจน
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-[#181A2E]/50 hover:text-[#181A2E] hover:bg-[#edecff] rounded-full transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
          <div>
            <label className="block text-xs font-bold text-[#181A2E]/80 mb-1">
              ชื่อ-นามสกุล / ชื่อเล่น *
            </label>
            <input
              type="text"
              maxLength={100}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="เช่น คุณแม่สมศรี, ลุงสมหมาย"
              className="w-full px-3.5 py-2.5 bg-white rounded-xl border-1.5 border-[#181A2E]/20 focus:border-[#b7102a] text-sm font-bold text-[#181A2E]"
              required
              autoFocus
            />
          </div>

          {/* Relationship presets */}
          <div>
            <label className="block text-xs font-bold text-[#181A2E]/80 mb-1.5">
              ความสัมพันธ์ / หมวดหมู่ (ถ้ามี)
            </label>
            <div className="flex flex-wrap gap-1.5 mb-2">
              {RELATIONSHIP_PRESETS.map((preset) => {
                const active = relationship === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setRelationship(active ? '' : preset)}
                    className={`px-2.5 py-1 text-xs font-bold rounded-lg border cursor-pointer transition ${
                      active
                        ? 'bg-[#181A2E] text-white border-[#181A2E]'
                        : 'bg-[#fbf8ff] text-[#181A2E]/75 border-[#181A2E]/15 hover:border-[#ffb702]'
                    }`}
                  >
                    {preset}
                  </button>
                );
              })}
            </div>
            <input
              type="text"
              maxLength={60}
              value={relationship}
              onChange={(e) => setRelationship(e.target.value)}
              placeholder="หรือระบุเอง เช่น คุณยาย, เพื่อนบ้าน"
              className="w-full px-3 py-2 bg-white rounded-xl border-1.5 border-[#181A2E]/20 focus:border-[#b7102a] text-xs font-semibold text-[#181A2E]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-[#181A2E]/80 mb-1">
                อายุ (ปี)
              </label>
              <input
                type="number"
                inputMode="numeric"
                min="0"
                max="130"
                value={age}
                onChange={(e) => setAge(e.target.value)}
                placeholder="เช่น 65"
                className="w-full px-3 py-2 bg-white rounded-xl border-1.5 border-[#181A2E]/20 focus:border-[#b7102a] text-sm font-semibold text-[#181A2E]"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#181A2E]/80 mb-1">
                เพศ
              </label>
              <select
                value={gender}
                onChange={(e) => setGender(e.target.value as any)}
                className="w-full px-3 py-2 bg-white rounded-xl border-1.5 border-[#181A2E]/20 focus:border-[#b7102a] text-sm font-semibold text-[#181A2E]"
              >
                <option value="male">ชาย</option>
                <option value="female">หญิง</option>
                <option value="other">อื่นๆ</option>
                <option value="prefer_not_to_say">ไม่ระบุ</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-3 bg-[#fbf8ff] rounded-xl border border-[#181A2E]/10 space-y-1.5">
              <span className="text-xs font-bold text-[#181A2E] block">ประวัติความดันสูง:</span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setHasHypertensionDiagnosis(true)}
                  className={`flex-1 py-1 text-xs font-bold rounded-lg border cursor-pointer ${
                    hasHypertensionDiagnosis
                      ? 'bg-[#181A2E] text-white border-[#181A2E]'
                      : 'bg-white text-[#181A2E]/70 border-[#181A2E]/15'
                  }`}
                >
                  เคยวินิจฉัย
                </button>
                <button
                  type="button"
                  onClick={() => setHasHypertensionDiagnosis(false)}
                  className={`flex-1 py-1 text-xs font-bold rounded-lg border cursor-pointer ${
                    !hasHypertensionDiagnosis
                      ? 'bg-[#181A2E] text-white border-[#181A2E]'
                      : 'bg-white text-[#181A2E]/70 border-[#181A2E]/15'
                  }`}
                >
                  คัดกรอง
                </button>
              </div>
            </div>

            <div className="p-3 bg-[#fbf8ff] rounded-xl border border-[#181A2E]/10 space-y-1.5">
              <span className="text-xs font-bold text-[#181A2E] block">การทานยาลดความดัน:</span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setTakingMedication(true)}
                  className={`flex-1 py-1 text-xs font-bold rounded-lg border cursor-pointer ${
                    takingMedication
                      ? 'bg-[#006948] text-white border-[#006948]'
                      : 'bg-white text-[#181A2E]/70 border-[#181A2E]/15'
                  }`}
                >
                  ทานยาประจำ
                </button>
                <button
                  type="button"
                  onClick={() => setTakingMedication(false)}
                  className={`flex-1 py-1 text-xs font-bold rounded-lg border cursor-pointer ${
                    !takingMedication
                      ? 'bg-[#181A2E] text-white border-[#181A2E]'
                      : 'bg-white text-[#181A2E]/70 border-[#181A2E]/15'
                  }`}
                >
                  ยังไม่ทานยา
                </button>
              </div>
            </div>
          </div>

          {/* Target BP */}
          <div className="p-3.5 bg-[#fff9e6] rounded-2xl border-1.5 border-[#ffe08a] space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-[#7d5800] flex items-center gap-1.5">
                <Target className="w-4 h-4 text-[#b38000]" />
                <span>เป้าหมายความดันของรายชื่อนี้ (mmHg)</span>
              </span>
              <button
                type="button"
                onClick={() => {
                  setTargetSys('135');
                  setTargetDia('85');
                }}
                className="text-[11px] font-bold text-[#7d5800] bg-white hover:bg-amber-50 px-2 py-0.5 rounded-lg border border-amber-300 flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>เกณฑ์ TSH (135/85)</span>
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-[#181A2E]/75 mb-0.5">
                  ตัวบน (SYS &lt;)
                </label>
                <input
                  type="number"
                  inputMode="numeric"
                  min="80"
                  max="200"
                  value={targetSys}
                  onChange={(e) => setTargetSys(e.target.value)}
                  className="w-full px-3 py-2 bg-white rounded-xl border-1.5 border-amber-300 text-sm font-black font-display text-[#181A2E]"
                  required
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#181A2E]/75 mb-0.5">
                  ตัวล่าง (DIA &lt;)
                </label>
                <input
                  type="number"
                  inputMode="numeric"
                  min="40"
                  max="120"
                  value={targetDia}
                  onChange={(e) => setTargetDia(e.target.value)}
                  className="w-full px-3 py-2 bg-white rounded-xl border-1.5 border-amber-300 text-sm font-black font-display text-[#181A2E]"
                  required
                />
              </div>
            </div>
          </div>

          {/* Medication List */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-xs font-bold text-[#181A2E]/80">
                รายชื่อยาประจำตัว (ถ้ามี)
              </label>
              <span className="text-[10px] text-[#181A2E]/50 font-semibold">
                {medicationList.length}/500
              </span>
            </div>
            <textarea
              rows={2}
              maxLength={500}
              value={medicationList}
              onChange={(e) => setMedicationList(e.target.value.slice(0, 500))}
              placeholder="เช่น Amlodipine 5mg เช้า, Losartan 50mg"
              className="w-full px-3 py-2 bg-white rounded-xl border-1.5 border-[#181A2E]/20 focus:border-[#b7102a] text-xs text-[#181A2E] resize-none"
            />
          </div>

          {errorMsg && (
            <div className="p-2.5 bg-red-100 text-red-900 border border-red-300 rounded-xl text-xs font-bold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-red-700 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Delete confirmation bar (edit mode only) */}
          {editingPatient && onDelete && confirmDelete && (
            <div className="p-3 bg-red-50 border-1.5 border-red-300 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
              <span className="font-bold text-red-900">
                ยืนยันลบรายชื่อ "{editingPatient.displayName}" และประวัติการวัดทั้งหมดของรายชื่อนี้?
              </span>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  disabled={isDeleting}
                  className="px-3 py-1.5 bg-white text-[#181A2E] font-bold rounded-lg border border-[#181A2E]/20 cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="button"
                  onClick={handleConfirmDelete}
                  disabled={isDeleting}
                  className="px-3 py-1.5 bg-red-700 hover:bg-red-800 text-white font-extrabold rounded-lg cursor-pointer disabled:opacity-50"
                >
                  {isDeleting ? 'กำลังลบ...' : 'ยืนยันลบ'}
                </button>
              </div>
            </div>
          )}

          {/* Footer */}
          <div className="pt-2 border-t border-[#181A2E]/10 flex items-center justify-between gap-3">
            {editingPatient && onDelete && !confirmDelete ? (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="px-3 py-2 text-xs font-bold text-red-700 hover:bg-red-50 rounded-xl flex items-center gap-1.5 cursor-pointer transition"
              >
                <Trash2 className="w-4 h-4" />
                <span>ลบรายชื่อนี้</span>
              </button>
            ) : (
              <div />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                disabled={isSaving || isDeleting}
                className="px-4 py-2 text-xs sm:text-sm font-bold text-[#181A2E]/75 border-1.5 border-[#181A2E]/20 rounded-xl hover:bg-[#f4f2ff] cursor-pointer"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                disabled={isSaving || isDeleting}
                className="px-5 py-2 text-xs sm:text-sm font-extrabold text-white bg-[#b7102a] hover:bg-[#db313f] rounded-xl btn-primary-shelf flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <Save className="w-4 h-4" />
                <span>
                  {isSaving
                    ? 'กำลังบันทึก...'
                    : editingPatient
                    ? 'บันทึกการแก้ไข'
                    : 'เพิ่มรายชื่อ'}
                </span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
