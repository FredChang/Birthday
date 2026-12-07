/**
 * RFC 5545 標準 .ics 行事曆匯出模組
 * 支援農曆轉換後多年期事件與 VALARM 提前天數／指定時間提醒
 */

import {
  formatLunarDate,
  formatSolarDate,
  getNextOccurrence
} from './lunar.js';

function escapeIcsText(text) {
  return String(text || '')
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

function pad2(n) {
  return String(n).padStart(2, '0');
}

function formatIcsDate(solar) {
  return `${solar.year}${pad2(solar.month)}${pad2(solar.day)}`;
}

function addDaysSolar(solar, days) {
  const d = new Date(Date.UTC(solar.year, solar.month - 1, solar.day + days));
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
    day: d.getUTCDate()
  };
}

/**
 * 將 { daysBefore, time } 轉為相對於全天事件 00:00 的 RFC 5545 DURATION TRIGGER
 */
export function reminderToTrigger(reminder) {
  const daysBefore = Math.max(0, Math.floor(Number(reminder?.daysBefore) || 0));
  const [hhStr, mmStr] = String(reminder?.time || '09:00').split(':');
  const hh = Math.min(23, Math.max(0, Number(hhStr) || 0));
  const mm = Math.min(59, Math.max(0, Number(mmStr) || 0));

  const offsetMinutes = -(daysBefore * 1440) + (hh * 60 + mm);
  if (offsetMinutes === 0) return 'PT0S';

  const sign = offsetMinutes < 0 ? '-' : '';
  const absMins = Math.abs(offsetMinutes);
  const d = Math.floor(absMins / 1440);
  const rem = absMins % 1440;
  const h = Math.floor(rem / 60);
  const m = rem % 60;

  if (d > 0 && h === 0 && m === 0) {
    return `${sign}P${d}D`;
  }
  if (d > 0) {
    return `${sign}P${d}DT${h}H${m}M0S`;
  }
  return `${sign}PT${h}H${m}M0S`;
}

function buildDescription(item, occ) {
  const lines = [];
  const typeLabel = item.eventType === 'anniversary'
    ? '紀念日'
    : item.eventType === 'schedule'
      ? '重要時程'
      : '生日';
  lines.push(`類型：${typeLabel}（${item.category || '未分類'}）`);

  if (item.calendarType === 'lunar') {
    lines.push(`農曆日期：${formatLunarDate(item.year, item.month, item.day, item.isLeap, Boolean(item.year))}`);
    if (occ?.solar) {
      lines.push(`當年國曆：${formatSolarDate(occ.solar.year, occ.solar.month, occ.solar.day, true)}`);
    }
  } else {
    lines.push(`國曆日期：${formatSolarDate(item.year, item.month, item.day, Boolean(item.year))}`);
    if (occ?.lunar) {
      lines.push(`當年農曆：${formatLunarDate(occ.lunar.year, occ.lunar.month, occ.lunar.day, occ.lunar.isLeap, true)}`);
    }
  }

  if (occ?.turningAge !== null && occ?.turningAge !== undefined) {
    lines.push(`屆滿年齡／週年：${occ.turningAge}`);
  }
  if (item.note) {
    lines.push(`備註：${item.note}`);
  }
  if (Array.isArray(item.wishlist) && item.wishlist.length > 0) {
    lines.push(`許願清單：${item.wishlist.map((w) => w.item).join('、')}`);
  }
  if (Array.isArray(item.gifts) && item.gifts.length > 0) {
    const recent = item.gifts.slice(0, 3).map((g) => `${g.year}年 ${g.item}`);
    lines.push(`近期送禮紀錄：${recent.join('；')}`);
  }
  return lines.join('\n');
}

function buildAlarms(item, summary) {
  const reminders = Array.isArray(item.reminders) ? item.reminders : [];
  if (reminders.length === 0) return [];
  return reminders.map((r) => {
    const trigger = reminderToTrigger(r);
    const label = r.daysBefore === 0 ? '當天提醒' : `提前 ${r.daysBefore} 天提醒`;
    return [
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:${escapeIcsText(`${summary}（${label} ${r.time || '09:00'}）`)}`,
      `TRIGGER:${trigger}`,
      'END:VALARM'
    ].join('\r\n');
  });
}

function getOccurrencesForExport(item, refDate = new Date(), yearsAhead = 3) {
  const repeat = item.repeat || 'yearly';
  const first = getNextOccurrence(item, refDate);
  if (!first) return [];
  if (repeat === 'none') return [first];

  if (repeat === 'monthly') {
    const list = [];
    let cursor = new Date(first.solar.year, first.solar.month - 1, first.solar.day);
    for (let i = 0; i < 12; i++) {
      const occ = getNextOccurrence(item, cursor);
      if (!occ) break;
      list.push(occ);
      cursor = new Date(occ.solar.year, occ.solar.month - 1, occ.solar.day + 1);
    }
    return list;
  }

  // yearly: 農曆每年日期不同，直接展開未來 yearsAhead 年；國曆亦展開確保 2/29 與每歲數準確
  const list = [first];
  let nextRef = new Date(first.solar.year, first.solar.month - 1, first.solar.day + 1);
  for (let i = 1; i < yearsAhead; i++) {
    // 確保跨到下一年的基準日
    const occ = getNextOccurrence(item, nextRef);
    if (!occ) break;
    // 避免同一年重複
    const prev = list[list.length - 1];
    if (occ.solar.year === prev.solar.year && occ.solar.month === prev.solar.month && occ.solar.day === prev.solar.day) {
      break;
    }
    list.push(occ);
    nextRef = new Date(occ.solar.year, occ.solar.month - 1, occ.solar.day + 1);
  }
  return list;
}

/**
 * 產生單筆或多筆事件的 .ics 完整文字
 */
export function generateIcsContent(items, { refDate = new Date(), yearsAhead = 3 } = {}) {
  const list = Array.isArray(items) ? items : [items];
  const nowStamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');

  const blocks = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//BirthdayReminder//PWA 1.0//ZH-HANT',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:生日與重要時程提示'
  ];

  for (const item of list) {
    if (!item) continue;
    const occurrences = getOccurrencesForExport(item, refDate, yearsAhead);
    const typeEmoji = item.eventType === 'anniversary' ? '💝' : item.eventType === 'schedule' ? '📌' : '🎂';
    const typeSuffix = item.eventType === 'birthday' ? '生日' : '';

    occurrences.forEach((occ, idx) => {
      const dtStart = formatIcsDate(occ.solar);
      const dtEnd = formatIcsDate(addDaysSolar(occ.solar, 1));
      const agePart = occ.turningAge !== null && occ.turningAge !== undefined && item.eventType === 'birthday'
        ? ` (${occ.turningAge}歲)`
        : '';
      const calBadge = item.calendarType === 'lunar' ? ' [農曆]' : '';
      const summary = `${typeEmoji} ${item.name}${typeSuffix}${agePart}${calBadge}`;
      const desc = buildDescription(item, occ);
      const alarms = buildAlarms(item, summary);

      blocks.push('BEGIN:VEVENT');
      blocks.push(`UID:${item.id}-${dtStart}-${idx}@birthday-reminder`);
      blocks.push(`DTSTAMP:${nowStamp}`);
      blocks.push(`DTSTART;VALUE=DATE:${dtStart}`);
      blocks.push(`DTEND;VALUE=DATE:${dtEnd}`);
      blocks.push(`SUMMARY:${escapeIcsText(summary)}`);
      blocks.push(`DESCRIPTION:${escapeIcsText(desc)}`);
      for (const alarm of alarms) {
        blocks.push(alarm);
      }
      blocks.push('END:VEVENT');
    });
  }

  blocks.push('END:VCALENDAR');
  return blocks.join('\r\n') + '\r\n';
}
