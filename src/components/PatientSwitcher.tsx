import React from 'react';
import { Users, UserPlus, Edit3, Target } from 'lucide-react';
import { PatientMember, UserProfile } from '../types/bloodPressure';

interface PatientSwitcherProps {
  ownerProfile: UserProfile | null;
  patients: PatientMember[];
  selectedPatientId: string; // 'primary' or PatientMember.id
  onSelectPatient: (patientId: string) => void;
  onAddPatient: () => void;
  onEditActivePatient: () => void;
}

export const PatientSwitcher: React.FC<PatientSwitcherProps> = ({
  ownerProfile,
  patients,
  selectedPatientId,
  onSelectPatient,
  onAddPatient,
  onEditActivePatient,
}) => {
  const isOwnerSelected = selectedPatientId === 'primary';
  const activePatient = isOwnerSelected
    ? null
    : patients.find((p) => p.id === selectedPatientId) || null;

  const activeName = isOwnerSelected
    ? ownerProfile?.displayName || 'ฉัน (เจ้าของบัญชี)'
    : activePatient?.displayName || 'ผู้รับการตรวจ';
  const activeTargetSys = (isOwnerSelected ? ownerProfile?.targetSys : activePatient?.targetSys) ?? 135;
  const activeTargetDia = (isOwnerSelected ? ownerProfile?.targetDia : activePatient?.targetDia) ?? 85;
  const activeAge = isOwnerSelected ? ownerProfile?.age : activePatient?.age;
  const activeRelationship = isOwnerSelected ? 'เจ้าของบัญชี' : activePatient?.relationship || 'รายชื่อเพิ่มเติม';

  return (
    <section
      className={`rounded-3xl p-4 sm:p-5 card-tactile space-y-3 transition-colors ${
        isOwnerSelected
          ? 'bg-white'
          : 'bg-gradient-to-r from-[#fff9e6] to-white border-[#ffb702]/60'
      }`}
    >
      {/* Active person banner & actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 font-display font-black text-base uppercase ${
              isOwnerSelected
                ? 'bg-[#181A2E] text-white'
                : 'bg-[#ffb702] text-[#181A2E] shadow-[0_3px_0_#b38000]'
            }`}
          >
            {activeName.charAt(0) || <Users className="w-5 h-5" />}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-black uppercase tracking-wider text-[#181A2E]/60">
                กำลังบันทึกข้อมูลให้:
              </span>
              <span
                className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full border ${
                  isOwnerSelected
                    ? 'bg-[#f4f2ff] text-[#181A2E] border-[#181A2E]/15'
                    : 'bg-[#ffb702]/25 text-[#7d5800] border-[#ffb702]/60'
                }`}
              >
                {activeRelationship}
              </span>
              {activeAge ? (
                <span className="text-[11px] font-semibold text-[#181A2E]/60">
                  {activeAge} ปี
                </span>
              ) : null}
            </div>
            <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
              <h2 className="font-display font-extrabold text-base sm:text-lg text-[#181A2E] truncate">
                {activeName}
              </h2>
              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#006948]">
                <Target className="w-3 h-3" />
                เป้า &lt; {activeTargetSys}/{activeTargetDia} mmHg
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onEditActivePatient}
            className="px-3 py-2 text-xs font-extrabold text-[#181A2E] bg-[#fbf8ff] hover:bg-[#edecff] rounded-xl border-1.5 border-[#181A2E]/20 btn-secondary-shelf flex items-center gap-1.5 cursor-pointer"
          >
            <Edit3 className="w-3.5 h-3.5 text-[#181A2E]/70" />
            <span>แก้ไขข้อมูลคนนี้</span>
          </button>

          <button
            type="button"
            onClick={onAddPatient}
            className="px-3.5 py-2 text-xs font-extrabold text-white bg-[#181A2E] hover:bg-[#2d2f44] rounded-xl shadow-[0_3px_0_#000000] active:translate-y-[1px] flex items-center gap-1.5 cursor-pointer transition"
          >
            <UserPlus className="w-3.5 h-3.5 text-[#ffb702]" />
            <span>+ เพิ่มรายชื่อ</span>
          </button>
        </div>
      </div>

      {/* Patient Selector Pills */}
      <div className="flex items-center gap-2 overflow-x-auto pb-0.5 pt-2 border-t border-[#181A2E]/10">
        <span className="text-[11px] font-bold text-[#181A2E]/50 flex items-center gap-1 shrink-0 pr-1">
          <Users className="w-3.5 h-3.5" />
          รายชื่อ ({1 + patients.length}):
        </span>

        {/* Primary owner pill */}
        <button
          type="button"
          onClick={() => onSelectPatient('primary')}
          className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border-1.5 whitespace-nowrap cursor-pointer transition shrink-0 flex items-center gap-1.5 ${
            isOwnerSelected
              ? 'bg-[#b7102a] text-white border-[#b7102a] shadow-[0_2px_0_#8f0d20]'
              : 'bg-[#fbf8ff] text-[#181A2E]/80 border-[#181A2E]/15 hover:border-[#b7102a] hover:bg-white'
          }`}
        >
          <span>{ownerProfile?.displayName || 'ฉัน'}</span>
          <span
            className={`text-[10px] font-bold ${
              isOwnerSelected ? 'text-white/80' : 'text-[#181A2E]/45'
            }`}
          >
            (หลัก)
          </span>
        </button>

        {/* Additional patient pills */}
        {patients.map((patient) => {
          const isSelected = selectedPatientId === patient.id;
          return (
            <button
              key={patient.id}
              type="button"
              onClick={() => onSelectPatient(patient.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border-1.5 whitespace-nowrap cursor-pointer transition shrink-0 flex items-center gap-1.5 ${
                isSelected
                  ? 'bg-[#ffb702] text-[#181A2E] border-[#b38000] shadow-[0_2px_0_#b38000]'
                  : 'bg-[#fbf8ff] text-[#181A2E]/80 border-[#181A2E]/15 hover:border-[#ffb702] hover:bg-white'
              }`}
            >
              <span>{patient.displayName}</span>
              {patient.relationship && (
                <span
                  className={`text-[10px] font-bold ${
                    isSelected ? 'text-[#181A2E]/75' : 'text-[#181A2E]/45'
                  }`}
                >
                  ({patient.relationship})
                </span>
              )}
            </button>
          );
        })}

        {patients.length === 0 && (
          <span className="text-[11px] text-[#181A2E]/50 italic whitespace-nowrap">
            กดปุ่ม "+ เพิ่มรายชื่อ" เพื่อแยกบันทึกข้อมูลคุณพ่อ คุณแม่ หรือญาติได้
          </span>
        )}
      </div>
    </section>
  );
};
