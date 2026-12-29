import { BPRecord, MonitoringSession, TSHSummaryReport, UserProfile } from '../types/bloodPressure';
import { TSH_CATEGORIES } from './tshGuidelines';

export interface LineShareCardResult {
  blob: Blob;
  dataUrl: string;
  fileName: string;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 3
): string[] {
  const chars = Array.from(text);
  const lines: string[] = [];
  let current = '';

  for (const ch of chars) {
    const test = current + ch;
    if (ctx.measureText(test).width > maxWidth && current.length > 0) {
      lines.push(current);
      current = ch;
      if (lines.length >= maxLines) {
        lines[lines.length - 1] = lines[lines.length - 1].slice(0, -1) + '…';
        return lines;
      }
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);
  return lines;
}

/**
 * Generates a 1080×1350 (4:5 portrait) PNG summary card formatted cleanly for LINE.
 * Pure HTML5 Canvas 2D rendering avoids Tailwind v4 oklch() incompatibilities.
 */
export async function generateLineSummaryCard(params: {
  report: TSHSummaryReport;
  records: BPRecord[];
  session: MonitoringSession | null;
  profile: UserProfile | null;
}): Promise<LineShareCardResult> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // Proceed with fallback fonts if font loading check fails
    }
  }

  const { report, records, session, profile } = params;
  const catInfo = TSH_CATEGORIES[report.category] || TSH_CATEGORIES.normal;
  const targetLabel = `${report.targetSys}/${report.targetDia}`;
  const isCustomTarget = report.targetSys !== 135 || report.targetDia !== 85;

  const W = 1080;
  const H = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context is not available');
  }

  const fontSans = "'Prompt', 'Plus Jakarta Sans', sans-serif";
  const fontDisplay = "'Bricolage Grotesque', 'Prompt', sans-serif";

  // Cream background
  ctx.fillStyle = '#FDFBF7';
  ctx.fillRect(0, 0, W, H);

  // Subtle decorative top band
  ctx.fillStyle = '#b7102a';
  ctx.fillRect(0, 0, W, 18);

  // Outer card frame
  const pad = 48;
  drawRoundedRect(ctx, pad, 44, W - pad * 2, H - 88, 36);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(24, 26, 46, 0.14)';
  ctx.stroke();

  // Header Badge & Title
  const innerX = pad + 44;
  const innerW = W - (pad + 44) * 2;

  // Brand emblem square
  drawRoundedRect(ctx, innerX, 86, 68, 68, 20);
  ctx.fillStyle = '#b7102a';
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `900 34px ${fontDisplay}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('♥', innerX + 34, 121);

  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#b7102a';
  ctx.font = `700 20px ${fontSans}`;
  ctx.fillText('TSH HBPM • 7-DAY SUMMARY', innerX + 86, 86);

  ctx.fillStyle = '#181A2E';
  ctx.font = `800 34px ${fontSans}`;
  ctx.fillText('สรุปความดันโลหิตที่บ้าน 7 วัน', innerX + 86, 114);

  // Date badge on top-right
  const rangeText = session ? `${session.startDate} – ${session.endDate}` : 'รอบบันทึก 7 วัน';
  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(24, 26, 46, 0.65)';
  ctx.font = `600 20px ${fontSans}`;
  ctx.fillText(rangeText, innerX + innerW, 100);
  ctx.fillStyle = '#006948';
  ctx.font = `700 22px ${fontSans}`;
  ctx.fillText(`บันทึกแล้ว ${report.recordedSessionsCount}/14 ครั้ง`, innerX + innerW, 128);

  // Divider
  ctx.beginPath();
  ctx.moveTo(innerX, 182);
  ctx.lineTo(innerX + innerW, 182);
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(24, 26, 46, 0.1)';
  ctx.stroke();

  // Patient name & cycle title row
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(24, 26, 46, 0.6)';
  ctx.font = `600 20px ${fontSans}`;
  ctx.fillText('ผู้ป่วย', innerX, 202);
  ctx.fillStyle = '#181A2E';
  ctx.font = `800 28px ${fontSans}`;
  ctx.fillText(profile?.displayName || 'ผู้รับการตรวจ', innerX, 230);

  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(24, 26, 46, 0.6)';
  ctx.font = `600 20px ${fontSans}`;
  ctx.fillText('รอบการบันทึก', innerX + innerW, 202);
  ctx.fillStyle = '#181A2E';
  ctx.font = `700 24px ${fontSans}`;
  const titleLines = wrapText(ctx, session?.title || 'รอบบันทึก 7 วัน', 420, 1);
  ctx.fillText(titleLines[0] || 'รอบบันทึก 7 วัน', innerX + innerW, 232);

  // Hero Mean BP Card
  const heroY = 286;
  const heroH = 260;
  drawRoundedRect(ctx, innerX, heroY, innerW, heroH, 28);
  ctx.fillStyle = catInfo.bgColor;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = catInfo.borderColor;
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(24, 26, 46, 0.72)';
  ctx.font = `700 22px ${fontSans}`;
  ctx.fillText('ค่าเฉลี่ยมาตรฐาน TSH (วันที่ 2–7)', innerX + 34, heroY + 30);

  // Main BP number
  const bpText = report.tshSys > 0 ? `${report.tshSys}/${report.tshDia}` : '-/-';
  ctx.fillStyle = '#181A2E';
  ctx.font = `900 108px ${fontDisplay}`;
  ctx.fillText(bpText, innerX + 34, heroY + 68);
  const bpWidth = ctx.measureText(bpText).width;

  ctx.fillStyle = 'rgba(24, 26, 46, 0.6)';
  ctx.font = `700 30px ${fontSans}`;
  ctx.fillText('mmHg', innerX + 48 + bpWidth, heroY + 132);

  // Pulse chip
  const pulseText = `ชีพจรเฉลี่ย ${report.tshPulse || '-'} bpm`;
  ctx.font = `700 22px ${fontSans}`;
  const pulseW = ctx.measureText(pulseText).width + 36;
  drawRoundedRect(ctx, innerX + 34, heroY + 190, pulseW, 44, 14);
  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  ctx.fill();
  ctx.fillStyle = '#181A2E';
  ctx.textBaseline = 'middle';
  ctx.fillText(pulseText, innerX + 52, heroY + 212);

  // Category & Target badges on right
  ctx.textBaseline = 'top';
  ctx.textAlign = 'right';
  const badgeText = catInfo.labelTh;
  ctx.font = `800 22px ${fontSans}`;
  const badgeW = Math.min(360, ctx.measureText(badgeText).width + 44);
  drawRoundedRect(ctx, innerX + innerW - 34 - badgeW, heroY + 30, badgeW, 50, 25);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = catInfo.borderColor;
  ctx.stroke();

  ctx.fillStyle = catInfo.textColor;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(badgeText, innerX + innerW - 34 - badgeW / 2, heroY + 55);

  const statusText = report.isUnderControl
    ? `✓ ผ่านเกณฑ์ < ${targetLabel}`
    : `⚠ เกินเกณฑ์ ≥ ${targetLabel}`;
  ctx.font = `800 22px ${fontSans}`;
  const statusW = Math.min(360, ctx.measureText(statusText).width + 40);
  drawRoundedRect(ctx, innerX + innerW - 34 - statusW, heroY + 188, statusW, 46, 14);
  ctx.fillStyle = report.isUnderControl ? '#006948' : '#b7102a';
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(statusText, innerX + innerW - 34 - statusW / 2, heroY + 211);

  // 4 Metric Tiles (2x2)
  const tileGap = 20;
  const tileW = (innerW - tileGap) / 2;
  const tileH = 128;
  const tileY1 = heroY + heroH + 28;
  const tileY2 = tileY1 + tileH + tileGap;

  const tiles = [
    {
      x: innerX,
      y: tileY1,
      title: 'ค่าเฉลี่ยช่วงเช้า',
      value: report.morningSys > 0 ? `${report.morningSys}/${report.morningDia}` : '-/-',
      unit: 'mmHg',
      sub: `ชีพจร ${report.morningPulse || '-'} bpm • เป้า < ${targetLabel}`,
      accent: '#d97706',
      bg: '#fff9e6',
    },
    {
      x: innerX + tileW + tileGap,
      y: tileY1,
      title: 'ค่าเฉลี่ยช่วงเย็น',
      value: report.eveningSys > 0 ? `${report.eveningSys}/${report.eveningDia}` : '-/-',
      unit: 'mmHg',
      sub: `ชีพจร ${report.eveningPulse || '-'} bpm • เป้า < ${targetLabel}`,
      accent: '#4338ca',
      bg: '#f4f2ff',
    },
    {
      x: innerX,
      y: tileY2,
      title: 'Morning Surge (เช้า−เย็น)',
      value: report.morningSurge > 0 ? `+${report.morningSurge}` : `${report.morningSurge}`,
      unit: 'mmHg',
      sub: report.isMorningSurgeSignificant ? 'สูงเด่น (≥ 15 mmHg)' : 'สมดุลดี (< 15 mmHg)',
      accent: report.isMorningSurgeSignificant ? '#e65100' : '#006948',
      bg: report.isMorningSurgeSignificant ? '#fff3e0' : '#edfbf4',
    },
    {
      x: innerX + tileW + tileGap,
      y: tileY2,
      title: 'Pulse Pressure (ตัวบน−ตัวล่าง)',
      value: `${report.pulsePressure || 0}`,
      unit: 'mmHg',
      sub: report.pulsePressure > 60 ? 'ค่อนข้างกว้าง (> 60 mmHg)' : 'เกณฑ์ทั่วไป (40–60 mmHg)',
      accent: '#181A2E',
      bg: '#fbf8ff',
    },
  ];

  for (const t of tiles) {
    drawRoundedRect(ctx, t.x, t.y, tileW, tileH, 22);
    ctx.fillStyle = t.bg;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(24, 26, 46, 0.1)';
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = t.accent;
    ctx.font = `800 20px ${fontSans}`;
    ctx.fillText(t.title, t.x + 24, t.y + 20);

    ctx.fillStyle = '#181A2E';
    ctx.font = `900 44px ${fontDisplay}`;
    ctx.fillText(t.value, t.x + 24, t.y + 46);
    const valW = ctx.measureText(t.value).width;
    ctx.fillStyle = 'rgba(24, 26, 46, 0.55)';
    ctx.font = `700 20px ${fontSans}`;
    ctx.fillText(t.unit, t.x + 34 + valW, t.y + 66);

    ctx.fillStyle = 'rgba(24, 26, 46, 0.68)';
    ctx.font = `600 17px ${fontSans}`;
    ctx.fillText(t.sub, t.x + 24, t.y + 96);
  }

  // Mini 7-Day Trend Chart
  const chartY = tileY2 + tileH + 28;
  const chartH = 266;
  drawRoundedRect(ctx, innerX, chartY, innerW, chartH, 24);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(24, 26, 46, 0.12)';
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#181A2E';
  ctx.font = `800 22px ${fontSans}`;
  ctx.fillText('กราฟแนวโน้ม 7 วัน (เช้า-เย็น)', innerX + 26, chartY + 18);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#b7102a';
  ctx.font = `700 18px ${fontSans}`;
  ctx.fillText(`● SYS (เป้า ${report.targetSys})`, innerX + innerW - 210, chartY + 21);
  ctx.fillStyle = '#006948';
  ctx.fillText(`● DIA (เป้า ${report.targetDia})`, innerX + innerW - 26, chartY + 21);

  const gx = innerX + 66;
  const gy = chartY + 58;
  const gw = innerW - 110;
  const gh = chartH - 102;

  const allSys = records.map((r) => r.avgSys);
  const allDia = records.map((r) => r.avgDia);
  const minBP = Math.max(30, Math.floor(Math.min(55, ...allDia, report.targetDia - 15) / 10) * 10);
  const maxBP = Math.min(250, Math.ceil(Math.max(175, ...allSys, report.targetSys + 15) / 10) * 10);
  const mapY = (v: number) => gy + gh - ((Math.max(minBP, Math.min(maxBP, v)) - minBP) / (maxBP - minBP)) * gh;
  const mapX = (idx: number) => gx + (idx / 13) * gw;

  // Threshold dashed lines
  const drawThreshold = (val: number, color: string) => {
    const y = mapY(val);
    ctx.save();
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.moveTo(gx, y);
    ctx.lineTo(gx + gw, y);
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();

    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    ctx.font = `800 15px ${fontSans}`;
    ctx.fillText(String(val), gx - 10, y);
  };
  drawThreshold(report.targetSys, '#b7102a');
  drawThreshold(report.targetDia, '#006948');

  // Day axis labels
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = 'rgba(24, 26, 46, 0.6)';
  ctx.font = `700 16px ${fontSans}`;
  for (let d = 1; d <= 7; d++) {
    const cx = (mapX((d - 1) * 2) + mapX((d - 1) * 2 + 1)) / 2;
    ctx.fillText(`ว.${d}`, cx, gy + gh + 10);
  }

  const pts: Array<{ x: number; ySys: number; yDia: number }> = [];
  for (let d = 1; d <= 7; d++) {
    (['morning', 'evening'] as const).forEach((p, pi) => {
      const rec = records.find((r) => r.dayIndex === d && r.period === p);
      if (rec) {
        pts.push({
          x: mapX((d - 1) * 2 + pi),
          ySys: mapY(rec.avgSys),
          yDia: mapY(rec.avgDia),
        });
      }
    });
  }

  if (pts.length > 0) {
    // SYS line
    ctx.beginPath();
    pts.forEach((pt, i) => (i === 0 ? ctx.moveTo(pt.x, pt.ySys) : ctx.lineTo(pt.x, pt.ySys)));
    ctx.strokeStyle = '#b7102a';
    ctx.lineWidth = 4;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.stroke();

    // DIA line
    ctx.beginPath();
    pts.forEach((pt, i) => (i === 0 ? ctx.moveTo(pt.x, pt.yDia) : ctx.lineTo(pt.x, pt.yDia)));
    ctx.strokeStyle = '#006948';
    ctx.lineWidth = 4;
    ctx.stroke();

    // Dots
    for (const pt of pts) {
      ctx.beginPath();
      ctx.arc(pt.x, pt.ySys, 6, 0, Math.PI * 2);
      ctx.fillStyle = '#b7102a';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#FFFFFF';
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(pt.x, pt.yDia, 6, 0, Math.PI * 2);
      ctx.fillStyle = '#006948';
      ctx.fill();
      ctx.stroke();
    }
  }

  // Advice Box
  const adviceY = chartY + chartH + 26;
  const adviceH = 122;
  drawRoundedRect(ctx, innerX, adviceY, innerW, adviceH, 22);
  ctx.fillStyle = '#fbf8ff';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(24, 26, 46, 0.1)';
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#b7102a';
  ctx.font = `800 20px ${fontSans}`;
  ctx.fillText('คำแนะนำเบื้องต้น', innerX + 26, adviceY + 18);

  ctx.fillStyle = '#181A2E';
  ctx.font = `600 19px ${fontSans}`;
  const adviceLines = wrapText(ctx, catInfo.adviceTh, innerW - 52, 2);
  adviceLines.forEach((line, i) => {
    ctx.fillText(line, innerX + 26, adviceY + 50 + i * 28);
  });

  // Footer
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = 'rgba(24, 26, 46, 0.5)';
  ctx.font = `600 17px ${fontSans}`;
  const targetNote = isCustomTarget
    ? `เป้าหมายส่วนตัว < ${targetLabel} mmHg`
    : 'เกณฑ์มาตรฐาน TSH < 135/85 mmHg';
  ctx.fillText(
    `แนวทางสมาคมความดันโลหิตสูงแห่งประเทศไทย (TSH) • ${targetNote}`,
    W / 2,
    H - 88
  );

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => {
      if (b) resolve(b);
      else reject(new Error('Failed to create PNG image'));
    }, 'image/png');
  });

  const dataUrl = canvas.toDataURL('image/png');
  const fileName = `TSH_HomeBP_${session?.startDate || '7days'}.png`;
  return { blob, dataUrl, fileName };
}
