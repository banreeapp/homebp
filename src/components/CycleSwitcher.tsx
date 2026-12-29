import React, { useState, useEffect, useCallback } from 'react';
import {
  Calendar,
  Plus,
  Table2,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  ChevronDown,
  ChevronUp,
  ArrowRightLeft,
} from 'lucide-react';
import { BPRecord, MonitoringSession, TSHSummaryReport } from '../types/bloodPressure';
import { getRecords } from '../services/bpService';
import { generateTSHReport, TSH_CATEGORIES } from '../utils/tshGuidelines';
import { getTodayYMD } from '../utils/dateUtils';

interface CycleSwitcherProps {
  userId: string;
  sessions: MonitoringSession[];
  currentSession: MonitoringSession | null;
  activeRecords: BPRecord[];
  targetSys: number;
  targetDia: number;
  onSelectSession: (sessionId: string) => void;
  onStartNewCycle: (title: string, startDate: string) => Promise<void>;
}

export const CycleSwitcher: React.FC<CycleSwitcherProps> = ({
  userId,
  sessions,
  currentSession,
  activeRecords,
  targetSys,
  targetDia,
  onSelectSession,
  onStartNewCycle,
}) => {
  const [showCompareTable, setShowCompareTable] = useState(false);
  const [showNewForm, setShowNewForm] = useState(false);
  const [newTitle, setNewTitle] = useState('รอบบันทึก 7 วัน (ก่อนพบแพทย์)');
  const [newStartDate, setNewStartDate] = useState(getTodayYMD());
  const [isCreating, setIsCreating] = useState(false);

  const [cachedRecords, setCachedRecords] = useState<Record<string, BPRecord[]>>({});
  const [isLoadingCompare, setIsLoadingCompare] = useState(false);
  const [compareError, setCompareError] = useState('');

  const fetchOtherSessions = useCallback(
    async (forceRefresh = false) => {
      const others = sessions.filter((s) => s.id !== currentSession?.id);
      if (others.length === 0) return;

      const toFetch = forceRefresh
        ? others
        : others.filter((s) => cachedRecords[s.id] === undefined);
      if (toFetch.length === 0) return;

      setIsLoadingCompare(true);
      setCompareError('');
      try {
        const results = await Promise.all(
          toFetch.map(async (s) => {
            const recs = await getRecords(userId, s.id);
            return [s.id, recs] as const;
          })
        );
        setCachedRecords((prev) => {
          const next = { ...prev };
          for (const [id, recs] of results) {
            next[id] = recs;
          }
          return next;
        });
      } catch (err) {
        console.error('Failed to load comparison cycles:', err);
        setCompareError('ไม่สามารถโหลดข้อมูลรอบก่อนหน้าได้ กรุณาลองรีเฟรชอีกครั้ง');
      } finally {
        setIsLoadingCompare(false);
      }
    },
    [userId, sessions, currentSession?.id, cachedRecords]
  );

  // Sync active session records into cache opportunistically (local state only)
  useEffect(() => {
    if (!currentSession) return;
    setCachedRecords((prev) => ({
      ...prev,
      [currentSession.id]: activeRecords,
    }));
  }, [currentSession?.id, activeRecords]);

  // Fetch non-active sessions lazily when comparison table is opened
  useEffect(() => {
    if (!showCompareTable) return;
    fetchOtherSessions(false);
  }, [showCompareTable, sessions.length, currentSession?.id]);

  const handleCreateCycle = async (e: React.FormEvent) => {
    e.preventDefault();
    const safeTitle = newTitle.trim() || `รอบบันทึก 7 วัน (${newStartDate})`;
    setIsCreating(true);
    try {
      await onStartNewCycle(safeTitle, newStartDate || getTodayYMD());
      setShowNewForm(false);
      setNewTitle('รอบบันทึก 7 วัน (ก่อนพบแพทย์)');
      setNewStartDate(getTodayYMD());
    } finally {
      setIsCreating(false);
    }
  };

  if (!currentSession) return null;

  const activeProgress = activeRecords.length;

  return (
    <section className="bg-white rounded-3xl p-4 sm:p-5 card-tactile space-y-4">
      {/* Top Row: Active Cycle + Actions */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-2xl bg-[#fbf8ff] border-1.5 border-[#181A2E]/15 text-[#b7102a] flex items-center justify-center shrink-0">
            <Calendar className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-black uppercase tracking-wider text-[#b7102a]">
                รอบการบันทึก 7 วัน
              </span>
              <span className="text-[11px] font-bold text-[#006948] bg-[#e6f7ef] px-2 py-0.5 rounded-full">
                {activeProgress}/14 ครั้ง
              </span>
              <span className="text-[11px] font-semibold text-[#181A2E]/60">
                {sessions.length} รอบทั้งหมด
              </span>
            </div>
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 mt-0.5">
              <h2 className="font-display font-extrabold text-base sm:text-lg text-[#181A2E] truncate">
                {currentSession.title}
              </h2>
              <span className="text-xs font-semibold text-[#181A2E]/60 whitespace-nowrap">
                ({currentSession.startDate} – {currentSession.endDate})
              </span>
            </div>
          </div>
        </div>

        {/* Action buttons */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowCompareTable((prev) => !prev)}
            className={`px-3 py-2 text-xs sm:text-sm font-extrabold rounded-xl border-1.5 flex items-center gap-1.5 cursor-pointer transition ${
              showCompareTable
                ? 'bg-[#181A2E] text-white border-[#181A2E]'
                : 'bg-[#fbf8ff] hover:bg-[#edecff] text-[#181A2E] border-[#181A2E]/20 btn-secondary-shelf'
            }`}
          >
            <Table2 className="w-4 h-4" />
            <span>ตารางเปรียบเทียบรอบ 7 วัน</span>
            {showCompareTable ? (
              <ChevronUp className="w-4 h-4" />
            ) : (
              <ChevronDown className="w-4 h-4" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setShowNewForm((prev) => !prev)}
            className="px-3.5 py-2 text-xs sm:text-sm font-extrabold text-white bg-[#b7102a] hover:bg-[#db313f] rounded-xl btn-primary-shelf flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>+ รอบใหม่ 7 วัน</span>
          </button>
        </div>
      </div>

      {/* Quick Session Selector Pills */}
      {sessions.length > 1 && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          <span className="text-[11px] font-bold text-[#181A2E]/50 flex items-center gap-1 shrink-0 pr-1">
            <ArrowRightLeft className="w-3.5 h-3.5" />
            สลับรอบ:
          </span>
          {sessions.map((sess) => {
            const isSelected = sess.id === currentSession.id;
            return (
              <button
                key={sess.id}
                type="button"
                onClick={() => onSelectSession(sess.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border-1.5 whitespace-nowrap cursor-pointer transition shrink-0 ${
                  isSelected
                    ? 'bg-[#006948] text-white border-[#006948] shadow-[0_2px_0_#004d35]'
                    : 'bg-[#fbf8ff] text-[#181A2E]/80 border-[#181A2E]/15 hover:border-[#b7102a] hover:bg-white'
                }`}
              >
                <span>{sess.title}</span>
                <span className={`ml-1.5 text-[10px] ${isSelected ? 'text-white/80' : 'text-[#181A2E]/50'}`}>
                  {sess.startDate}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Inline Quick New Cycle Form */}
      {showNewForm && (
        <form
          onSubmit={handleCreateCycle}
          className="p-4 bg-[#fbf8ff] rounded-2xl border-1.5 border-[#b7102a]/30 space-y-3"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-[#181A2E]/80 mb-1">
                ชื่อรอบบันทึกใหม่
              </label>
              <input
                type="text"
                maxLength={120}
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="เช่น ก่อนพบแพทย์เดือนหน้า"
                className="w-full px-3 py-2 bg-white rounded-xl border-1.5 border-[#181A2E]/20 focus:border-[#b7102a] text-sm font-bold text-[#181A2E]"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#181A2E]/80 mb-1">
                วันที่เริ่มต้น (Day 1)
              </label>
              <input
                type="date"
                value={newStartDate}
                onChange={(e) => setNewStartDate(e.target.value)}
                className="w-full px-3 py-2 bg-white rounded-xl border-1.5 border-[#181A2E]/20 focus:border-[#b7102a] text-sm font-bold text-[#181A2E]"
                required
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowNewForm(false)}
              className="px-3.5 py-1.5 text-xs font-bold text-[#181A2E]/70 rounded-xl hover:bg-white cursor-pointer"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={isCreating}
              className="px-4 py-1.5 bg-[#b7102a] hover:bg-[#db313f] text-white text-xs font-extrabold rounded-xl btn-primary-shelf cursor-pointer disabled:opacity-60"
            >
              {isCreating ? 'กำลังสร้างรอบ...' : 'ยืนยันเปิดรอบใหม่'}
            </button>
          </div>
        </form>
      )}

      {/* Side-by-Side Comparison Table */}
      {showCompareTable && (
        <div className="pt-3 border-t border-[#181A2E]/10 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-extrabold text-[#181A2E]">
                เปรียบเทียบผลลัพธ์แต่ละรอบ 7 วัน (เทียบเกณฑ์เป้าหมาย &lt; {targetSys}/{targetDia} mmHg)
              </h3>
              <p className="text-[11px] text-[#181A2E]/60">
                ใช้ค่าเฉลี่ยมาตรฐาน TSH (วันที่ 2–7) ของแต่ละรอบเพื่อติดตามแนวโน้มก่อน-หลังปรับยา
              </p>
            </div>
            <button
              type="button"
              onClick={() => fetchOtherSessions(true)}
              disabled={isLoadingCompare}
              className="px-2.5 py-1.5 bg-[#fbf8ff] hover:bg-[#edecff] text-[#181A2E] text-xs font-bold rounded-xl border border-[#181A2E]/15 flex items-center gap-1 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoadingCompare ? 'animate-spin' : ''}`} />
              <span>รีเฟรช</span>
            </button>
          </div>

          {compareError && (
            <div className="p-2.5 bg-red-100 text-red-900 border border-red-300 rounded-xl text-xs font-bold">
              {compareError}
            </div>
          )}

          <div className="overflow-x-auto rounded-2xl border border-[#181A2E]/15">
            <table className="w-full text-xs text-left border-collapse min-w-[760px]">
              <thead>
                <tr className="bg-[#181A2E] text-white">
                  <th className="p-3 font-extrabold">รอบบันทึก</th>
                  <th className="p-3 font-extrabold">ช่วงวันที่</th>
                  <th className="p-3 font-extrabold text-center">ความคืบหน้า</th>
                  <th className="p-3 font-extrabold text-center">เฉลี่ย TSH (ว.2–7)</th>
                  <th className="p-3 font-extrabold text-center">เช้า</th>
                  <th className="p-3 font-extrabold text-center">เย็น</th>
                  <th className="p-3 font-extrabold text-center">Morning Surge</th>
                  <th className="p-3 font-extrabold text-center">สถานะเทียบเป้า</th>
                  <th className="p-3 font-extrabold text-center">เลือก</th>
                </tr>
              </thead>
              <tbody>
                {sessions.map((sess, idx) => {
                  const isActive = sess.id === currentSession.id;
                  const recs = isActive ? activeRecords : cachedRecords[sess.id];
                  const isLoadingRow = !isActive && recs === undefined && isLoadingCompare;
                  const rep: TSHSummaryReport | null = recs
                    ? generateTSHReport(recs, targetSys, targetDia)
                    : null;
                  const catInfo = rep ? TSH_CATEGORIES[rep.category] : null;

                  return (
                    <tr
                      key={sess.id}
                      className={`border-t border-[#181A2E]/10 ${
                        isActive
                          ? 'bg-[#e6f7ef]/60'
                          : idx % 2 === 0
                          ? 'bg-white'
                          : 'bg-[#fbf8ff]'
                      }`}
                    >
                      <td className="p-3 font-extrabold text-[#181A2E]">
                        <div className="flex items-center gap-1.5">
                          <span>{sess.title}</span>
                          {isActive && (
                            <span className="text-[10px] font-bold bg-[#006948] text-white px-1.5 py-0.5 rounded-full">
                              ปัจจุบัน
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="p-3 text-[#181A2E]/70 whitespace-nowrap font-semibold">
                        {sess.startDate} – {sess.endDate}
                      </td>
                      <td className="p-3 text-center font-bold">
                        {isLoadingRow ? '...' : `${rep?.recordedSessionsCount ?? 0}/14`}
                      </td>
                      <td className="p-3 text-center">
                        {isLoadingRow ? (
                          <span className="text-[#181A2E]/40">กำลังโหลด...</span>
                        ) : rep && rep.tshSys > 0 ? (
                          <div>
                            <span className="font-display font-black text-sm text-[#181A2E]">
                              {rep.tshSys}/{rep.tshDia}
                            </span>
                            <span className="text-[10px] text-[#181A2E]/50 ml-1">mmHg</span>
                          </div>
                        ) : (
                          <span className="text-[#181A2E]/40">-</span>
                        )}
                      </td>
                      <td className="p-3 text-center font-semibold">
                        {rep && rep.morningSys > 0 ? `${rep.morningSys}/${rep.morningDia}` : '-'}
                      </td>
                      <td className="p-3 text-center font-semibold">
                        {rep && rep.eveningSys > 0 ? `${rep.eveningSys}/${rep.eveningDia}` : '-'}
                      </td>
                      <td className="p-3 text-center font-bold">
                        {rep && rep.morningSys > 0 && rep.eveningSys > 0 ? (
                          <span
                            className={
                              rep.isMorningSurgeSignificant ? 'text-orange-700' : 'text-[#181A2E]/70'
                            }
                          >
                            {rep.morningSurge > 0 ? `+${rep.morningSurge}` : rep.morningSurge}
                          </span>
                        ) : (
                          '-'
                        )}
                      </td>
                      <td className="p-3 text-center">
                        {isLoadingRow ? (
                          <span className="text-[#181A2E]/40">...</span>
                        ) : rep && rep.tshSys > 0 && catInfo ? (
                          <div className="inline-flex flex-col items-center gap-0.5">
                            <span
                              className={`inline-flex items-center gap-1 text-[10px] font-extrabold px-2 py-0.5 rounded-full border ${
                                rep.isUnderControl
                                  ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                                  : 'bg-rose-100 text-rose-800 border-rose-300'
                              }`}
                            >
                              {rep.isUnderControl ? (
                                <CheckCircle2 className="w-3 h-3" />
                              ) : (
                                <AlertTriangle className="w-3 h-3" />
                              )}
                              {rep.isUnderControl ? 'ผ่านเป้า' : 'เกินเป้า'}
                            </span>
                            <span className="text-[10px] text-[#181A2E]/60 font-medium">
                              {catInfo.labelTh}
                            </span>
                          </div>
                        ) : (
                          <span className="text-[#181A2E]/40">ยังไม่มีข้อมูล</span>
                        )}
                      </td>
                      <td className="p-3 text-center">
                        {isActive ? (
                          <span className="text-[11px] font-bold text-[#006948]">กำลังดู</span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onSelectSession(sess.id)}
                            className="px-2.5 py-1 bg-white hover:bg-[#b7102a] hover:text-white text-[#181A2E] text-[11px] font-extrabold rounded-lg border border-[#181A2E]/20 transition cursor-pointer"
                          >
                            เปิดดู
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
};
