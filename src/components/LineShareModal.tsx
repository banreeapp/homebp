import React, { useEffect, useState } from 'react';
import { X, Download, Share2, Loader2, CheckCircle2, Image as ImageIcon } from 'lucide-react';
import { BPRecord, MonitoringSession, TSHSummaryReport, UserProfile } from '../types/bloodPressure';
import { generateLineSummaryCard, LineShareCardResult } from '../utils/lineShareCard';

interface LineShareModalProps {
  isOpen: boolean;
  onClose: () => void;
  report: TSHSummaryReport;
  records: BPRecord[];
  session: MonitoringSession | null;
  profile: UserProfile | null;
}

export const LineShareModal: React.FC<LineShareModalProps> = ({
  isOpen,
  onClose,
  report,
  records,
  session,
  profile,
}) => {
  const [card, setCard] = useState<LineShareCardResult | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [actionDone, setActionDone] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    setIsGenerating(true);
    setErrorMsg('');
    setActionDone('');

    generateLineSummaryCard({ report, records, session, profile })
      .then((res) => {
        if (!cancelled) setCard(res);
      })
      .catch((err) => {
        console.error('LINE card generation failed:', err);
        if (!cancelled) setErrorMsg('ไม่สามารถสร้างรูปภาพสรุปผลได้ กรุณาลองใหม่อีกครั้ง');
      })
      .finally(() => {
        if (!cancelled) setIsGenerating(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, report, records, session, profile]);

  if (!isOpen) return null;

  const canShareFiles = (() => {
    if (typeof navigator === 'undefined' || typeof navigator.share !== 'function' || !card) {
      return false;
    }
    try {
      const file = new File([card.blob], card.fileName, { type: 'image/png' });
      return typeof navigator.canShare === 'function' ? navigator.canShare({ files: [file] }) : false;
    } catch {
      return false;
    }
  })();

  const handleDownload = () => {
    if (!card) return;
    const link = document.createElement('a');
    link.href = card.dataUrl;
    link.download = card.fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setActionDone('บันทึกรูปภาพเรียบร้อยแล้ว พร้อมส่งต่อใน LINE');
    setTimeout(() => setActionDone(''), 3000);
  };

  const handleNativeShare = async () => {
    if (!card) return;
    try {
      const file = new File([card.blob], card.fileName, { type: 'image/png' });
      await navigator.share({
        title: 'สรุปความดันโลหิตที่บ้าน 7 วัน (TSH)',
        text: `สรุปความดันโลหิตเฉลี่ยวันที่ 2-7: ${report.tshSys}/${report.tshDia} mmHg`,
        files: [file],
      });
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        handleDownload();
      }
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs overflow-y-auto">
      <div className="bg-white rounded-3xl w-full max-w-xl overflow-hidden card-tactile my-auto">
        {/* Header */}
        <div className="px-6 py-4 bg-[#fbf8ff] border-b border-[#181A2E]/10 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#006948] text-white flex items-center justify-center shadow-[0_3px_0_#004d35]">
              <ImageIcon className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-lg font-extrabold text-[#181A2E] font-display">
                รูปภาพสรุปผลสำหรับส่ง LINE
              </h3>
              <p className="text-xs text-[#181A2E]/60">
                ขนาด 1080 × 1350 px คมชัด อ่านง่ายบนมือถือ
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

        {/* Body */}
        <div className="p-5 space-y-4 max-h-[80vh] overflow-y-auto">
          <div className="bg-[#FDFBF7] rounded-2xl border-1.5 border-[#181A2E]/10 p-3 flex items-center justify-center min-h-[300px]">
            {isGenerating ? (
              <div className="flex flex-col items-center gap-2 text-[#181A2E]/70">
                <Loader2 className="w-7 h-7 animate-spin text-[#006948]" />
                <span className="text-xs font-bold">กำลังจัดทำรูปภาพสรุปผล...</span>
              </div>
            ) : errorMsg ? (
              <p className="text-xs font-bold text-[#b7102a]">{errorMsg}</p>
            ) : card ? (
              <img
                src={card.dataUrl}
                alt="สรุปความดันโลหิตที่บ้าน 7 วัน"
                className="w-full max-w-[380px] rounded-xl shadow-md border border-[#181A2E]/10"
              />
            ) : null}
          </div>

          {actionDone && (
            <div className="p-2.5 bg-[#e6f7ef] text-[#004d35] border border-emerald-300 rounded-xl text-xs font-bold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#006948] shrink-0" />
              <span>{actionDone}</span>
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-2.5">
            {canShareFiles && (
              <button
                type="button"
                onClick={handleNativeShare}
                disabled={isGenerating || !card}
                className="flex-1 px-4 py-3 bg-[#006948] hover:bg-[#00855d] text-white text-sm font-extrabold rounded-xl btn-tertiary-shelf flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <Share2 className="w-4 h-4" />
                <span>แชร์ส่ง LINE ทันที</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleDownload}
              disabled={isGenerating || !card}
              className="flex-1 px-4 py-3 bg-[#b7102a] hover:bg-[#db313f] text-white text-sm font-extrabold rounded-xl btn-primary-shelf flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <Download className="w-4 h-4" />
              <span>ดาวน์โหลดรูปภาพ PNG</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
