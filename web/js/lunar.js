/**
 * 國曆 / 農曆雙向轉換與重要日期計算模組 (1900 - 2100)
 * 參考香港天文台與紫金山天文台農曆編算表，離線環境亦可精準運作。
 */

// 1900 - 2100 年農曆資料編碼 (共 201 筆)：
// bit 0..3: 閏月月份 (0 表示無閏月)
// bit 4..15: 1~12 月大小月 (1=30天, 0=29天，由 bit15 對應正月依序往下)
// bit 16: 閏月是否為大月 (1=30天, 0=29天)
const LUNAR_INFO = [
  0x04bd8, 0x04ae0, 0x0a570, 0x054d5, 0x0d260, 0x0d950, 0x16554, 0x056a0, 0x09ad0, 0x055d2, // 1900-1909
  0x04ae0, 0x0a5b6, 0x0a4d0, 0x0d250, 0x1d255, 0x0b540, 0x0d6a0, 0x0ada2, 0x095b0, 0x14977, // 1910-1919
  0x04970, 0x0a4b0, 0x0b4b5, 0x06a50, 0x06d40, 0x1ab54, 0x02b60, 0x09570, 0x052f2, 0x04970, // 1920-1929
  0x06566, 0x0d4a0, 0x0ea50, 0x06e95, 0x05ad0, 0x02b60, 0x186e3, 0x092e0, 0x1c8d7, 0x0c950, // 1930-1939
  0x0d4a0, 0x1d8a6, 0x0b550, 0x056a0, 0x1a5b4, 0x025d0, 0x092d0, 0x0d2b2, 0x0a950, 0x0b557, // 1940-1949
  0x06ca0, 0x0b550, 0x15355, 0x04da0, 0x0a5b0, 0x14573, 0x052b0, 0x0a9a8, 0x0e950, 0x06aa0, // 1950-1959
  0x0aea6, 0x0ab50, 0x04b60, 0x0aae4, 0x0a570, 0x05260, 0x0f263, 0x0d950, 0x05b57, 0x056a0, // 1960-1969
  0x096d0, 0x04dd5, 0x04ad0, 0x0a4d0, 0x0d4d4, 0x0d250, 0x0d558, 0x0b540, 0x0b6a0, 0x195a6, // 1970-1979
  0x095b0, 0x049b0, 0x0a974, 0x0a4b0, 0x0b27a, 0x06a50, 0x06d40, 0x0af46, 0x0ab60, 0x09570, // 1980-1989
  0x04af5, 0x04970, 0x064b0, 0x074a3, 0x0ea50, 0x06b58, 0x055c0, 0x0ab60, 0x096d5, 0x092e0, // 1990-1999
  0x0c960, 0x0d954, 0x0d4a0, 0x0da50, 0x07552, 0x056a0, 0x0abb7, 0x025d0, 0x092d0, 0x0cab5, // 2000-2009
  0x0a950, 0x0b4a0, 0x0baa4, 0x0ad50, 0x055d9, 0x04ba0, 0x0a5b0, 0x15176, 0x052b0, 0x0a930, // 2010-2019
  0x07954, 0x06aa0, 0x0ad50, 0x05b52, 0x04b60, 0x0a6e6, 0x0a4e0, 0x0d260, 0x0ea65, 0x0d530, // 2020-2029
  0x05aa0, 0x076a3, 0x096d0, 0x04afb, 0x04ad0, 0x0a4d0, 0x1d0b6, 0x0d250, 0x0d520, 0x0dd45, // 2030-2039
  0x0b5a0, 0x056d0, 0x055b2, 0x049b0, 0x0a577, 0x0a4b0, 0x0aa50, 0x1b255, 0x06d20, 0x0ada0, // 2040-2049
  0x14b63, 0x09370, 0x049f8, 0x04970, 0x064b0, 0x168a6, 0x0ea50, 0x06b20, 0x1a6c4, 0x0aae0, // 2050-2059
  0x0a2e0, 0x0d2e3, 0x0c960, 0x0d557, 0x0d4a0, 0x0da50, 0x05d55, 0x056a0, 0x0a6d0, 0x055d4, // 2060-2069
  0x052d0, 0x0a9b8, 0x0a950, 0x0b4a0, 0x0b6a6, 0x0ad50, 0x055a0, 0x0aba4, 0x0a5b0, 0x052b0, // 2070-2079
  0x0b273, 0x06930, 0x07337, 0x06aa0, 0x0ad50, 0x14b55, 0x04b60, 0x0a570, 0x054e4, 0x0d160, // 2080-2089
  0x0e968, 0x0d520, 0x0daa0, 0x16aa6, 0x056d0, 0x04ae0, 0x0a9d4, 0x0a2d0, 0x0d150, 0x0f252, // 2090-2099
  0x0d520 // 2100
];

export const MIN_YEAR = 1900;
export const MAX_YEAR = 2100;

const HEAVENLY_STEMS = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸'];
const EARTHLY_BRANCHES = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];
const ZODIACS = ['鼠', '牛', '虎', '兔', '龍', '蛇', '馬', '羊', '猴', '雞', '狗', '豬'];
const LUNAR_MONTH_NAMES = ['正', '二', '三', '四', '五', '六', '七', '八', '九', '十', '冬', '臘'];
const LUNAR_DAY_TENS = ['初', '十', '廿', '三'];
const LUNAR_DAY_ONES = ['日', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];

// 基準點：1900-01-31 為農曆 1900 年正月初一 (使用 UTC 避免夏令時間偏差)
const BASE_UTC_MS = Date.UTC(1900, 0, 31);
const MS_PER_DAY = 86400000;

/** 取得該農曆年之閏月月份 (1~12)，無閏月回傳 0 */
export function getLeapMonth(year) {
  if (year < MIN_YEAR || year > MAX_YEAR) return 0;
  return LUNAR_INFO[year - MIN_YEAR] & 0xf;
}

/** 取得該農曆年閏月天數 (29 或 30)，無閏月回傳 0 */
export function getLeapDays(year) {
  const leap = getLeapMonth(year);
  if (!leap) return 0;
  return (LUNAR_INFO[year - MIN_YEAR] & 0x10000) ? 30 : 29;
}

/** 取得該農曆年指定月份天數 (29 或 30) */
export function getLunarMonthDays(year, month, isLeap = false) {
  if (year < MIN_YEAR || year > MAX_YEAR || month < 1 || month > 12) return 0;
  if (isLeap) {
    return getLeapMonth(year) === month ? getLeapDays(year) : 0;
  }
  return (LUNAR_INFO[year - MIN_YEAR] & (0x10000 >> month)) ? 30 : 29;
}

/** 取得該農曆年總天數 */
export function getLunarYearDays(year) {
  if (year < MIN_YEAR || year > MAX_YEAR) return 0;
  let sum = 348; // 12 * 29
  const info = LUNAR_INFO[year - MIN_YEAR];
  for (let mask = 0x8000; mask > 0x8; mask >>= 1) {
    if (info & mask) sum += 1;
  }
  return sum + getLeapDays(year);
}

/** 取得國曆指定年月天數 */
export function getSolarMonthDays(year, month) {
  if (month < 1 || month > 12) return 0;
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** 天干地支年名 */
export function getGanZhi(lunarYear) {
  const offset = lunarYear - 1900 + 36; // 1900 年為庚子年 (index 36)
  return HEAVENLY_STEMS[offset % 10] + EARTHLY_BRANCHES[offset % 12];
}

/** 生肖 (依農曆年) */
export function getZodiac(lunarYear) {
  return ZODIACS[((lunarYear - 1900) % 12 + 12) % 12];
}

/** 西洋星座 (依國曆月日) */
export function getWesternZodiac(month, day) {
  const signs = [
    ['摩羯座', 1, 19], ['水瓶座', 2, 18], ['雙魚座', 3, 20],
    ['牡羊座', 4, 19], ['金牛座', 5, 20], ['雙子座', 6, 21],
    ['巨蟹座', 7, 22], ['獅子座', 8, 22], ['處女座', 9, 22],
    ['天秤座', 10, 23], ['天蠍座', 11, 22], ['射手座', 12, 21],
    ['摩羯座', 12, 31]
  ];
  for (const [name, m, d] of signs) {
    if (month < m || (month === m && day <= d)) {
      return name;
    }
  }
  return '摩羯座';
}

export function getLunarMonthName(month, isLeap = false) {
  const base = LUNAR_MONTH_NAMES[month - 1] || String(month);
  return `${isLeap ? '閏' : ''}${base}月`;
}

export function getLunarDayName(day) {
  if (day === 10) return '初十';
  if (day === 20) return '二十';
  if (day === 30) return '三十';
  const tens = LUNAR_DAY_TENS[Math.floor(day / 10)];
  const ones = LUNAR_DAY_ONES[day % 10];
  return `${tens}${ones}`;
}

export function formatLunarDate(year, month, day, isLeap = false, includeYear = true) {
  const md = `${getLunarMonthName(month, isLeap)}${getLunarDayName(day)}`;
  return includeYear && year ? `${year}年 ${md}` : md;
}

export function formatSolarDate(year, month, day, includeYear = true) {
  const mm = String(month).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  return includeYear && year ? `${year}/${mm}/${dd}` : `${mm}/${dd}`;
}

/** 國曆轉農曆 */
export function solarToLunar(year, month, day) {
  if (year < MIN_YEAR || year > MAX_YEAR) return null;
  const targetMs = Date.UTC(year, month - 1, day);
  let offset = Math.round((targetMs - BASE_UTC_MS) / MS_PER_DAY);
  if (offset < 0) return null;

  let lunarYear = MIN_YEAR;
  while (lunarYear <= MAX_YEAR) {
    const daysInYear = getLunarYearDays(lunarYear);
    if (offset < daysInYear) break;
    offset -= daysInYear;
    lunarYear++;
  }
  if (lunarYear > MAX_YEAR) return null;

  const leapMonth = getLeapMonth(lunarYear);
  let isLeap = false;
  let lunarMonth = 1;

  while (lunarMonth <= 12) {
    // 非閏月
    const normalDays = getLunarMonthDays(lunarYear, lunarMonth, false);
    if (offset < normalDays) break;
    offset -= normalDays;

    // 若本月有緊接的閏月
    if (leapMonth === lunarMonth) {
      const leapDays = getLeapDays(lunarYear);
      if (offset < leapDays) {
        isLeap = true;
        break;
      }
      offset -= leapDays;
    }
    lunarMonth++;
  }

  const lunarDay = offset + 1;
  return {
    year: lunarYear,
    month: lunarMonth,
    day: lunarDay,
    isLeap,
    ganZhi: getGanZhi(lunarYear),
    zodiac: getZodiac(lunarYear),
    monthName: getLunarMonthName(lunarMonth, isLeap),
    dayName: getLunarDayName(lunarDay),
    text: formatLunarDate(lunarYear, lunarMonth, lunarDay, isLeap, true)
  };
}

/** 農曆轉國曆 */
export function lunarToSolar(year, month, day, isLeap = false) {
  if (year < MIN_YEAR || year > MAX_YEAR || month < 1 || month > 12) return null;
  const leapMonth = getLeapMonth(year);
  if (isLeap && leapMonth !== month) return null;

  const maxDay = getLunarMonthDays(year, month, isLeap);
  if (day < 1 || day > maxDay) return null;

  let offset = 0;
  for (let y = MIN_YEAR; y < year; y++) {
    offset += getLunarYearDays(y);
  }

  for (let m = 1; m < month; m++) {
    offset += getLunarMonthDays(year, m, false);
    if (leapMonth === m) {
      offset += getLeapDays(year);
    }
  }

  if (isLeap) {
    offset += getLunarMonthDays(year, month, false);
  }

  offset += day - 1;

  const date = new Date(BASE_UTC_MS + offset * MS_PER_DAY);
  return {
    year: date.getUTCFullYear(),
    month: date.getUTCMonth() + 1,
    day: date.getUTCDate()
  };
}

/** 取得兩日期 (純年月日) 相差天數: target - base */
export function diffCalendarDays(targetSolar, baseSolar) {
  const t = Date.UTC(targetSolar.year, targetSolar.month - 1, targetSolar.day);
  const b = Date.UTC(baseSolar.year, baseSolar.month - 1, baseSolar.day);
  return Math.round((t - b) / MS_PER_DAY);
}

/** 將 Date 轉為本地 { year, month, day } */
export function dateToParts(date = new Date()) {
  return {
    year: date.getFullYear(),
    month: date.getMonth() + 1,
    day: date.getDate()
  };
}

/** 取得安全調整後的國曆日期 (處理 2/29 於平年退回 2/28，或小月 31 日退回月底) */
function resolveSolarDateInYear(year, month, day) {
  const maxD = getSolarMonthDays(year, month);
  const clampedDay = Math.min(day, maxD);
  return {
    year,
    month,
    day: clampedDay,
    adjusted: clampedDay !== day
  };
}

/** 取得安全調整後的農曆轉國曆日期 (處理該年無對應閏月或 30 日退回 29 日) */
function resolveLunarDateInYear(lunarYear, month, day, isLeap) {
  const hasThisLeap = isLeap && getLeapMonth(lunarYear) === month;
  const effectiveLeap = hasThisLeap;
  const maxD = getLunarMonthDays(lunarYear, month, effectiveLeap);
  const effectiveDay = Math.min(day, maxD);
  const solar = lunarToSolar(lunarYear, month, effectiveDay, effectiveLeap);
  if (!solar) return null;
  return {
    ...solar,
    lunarYear,
    lunarMonth: month,
    lunarDay: effectiveDay,
    lunarIsLeap: effectiveLeap,
    adjusted: effectiveLeap !== isLeap || effectiveDay !== day
  };
}

/**
 * 計算事項在參考日期之後 (含今天) 的下一次發生日與相關資訊
 * @param {object} item 聯絡人/事件物件
 * @param {Date} refDate 參考日期 (預設為今天)
 */
export function getNextOccurrence(item, refDate = new Date()) {
  const today = dateToParts(refDate);
  const repeat = item.repeat || 'yearly'; // 'yearly' | 'monthly' | 'none'
  const cal = item.calendarType || 'solar'; // 'solar' | 'lunar'

  let nextSolar = null;
  let adjusted = false;
  let nextLunar = null;

  if (repeat === 'none') {
    const y = item.year || today.year;
    if (cal === 'lunar') {
      const resolved = resolveLunarDateInYear(y, item.month, item.day, Boolean(item.isLeap));
      if (resolved) {
        nextSolar = { year: resolved.year, month: resolved.month, day: resolved.day };
        nextLunar = { year: resolved.lunarYear, month: resolved.lunarMonth, day: resolved.lunarDay, isLeap: resolved.lunarIsLeap };
        adjusted = resolved.adjusted;
      }
    } else {
      const resolved = resolveSolarDateInYear(y, item.month, item.day);
      nextSolar = { year: resolved.year, month: resolved.month, day: resolved.day };
      nextLunar = solarToLunar(nextSolar.year, nextSolar.month, nextSolar.day);
      adjusted = resolved.adjusted;
    }
  } else if (repeat === 'monthly') {
    if (cal === 'lunar') {
      const refLunar = solarToLunar(today.year, today.month, today.day);
      if (refLunar) {
        let ly = refLunar.year;
        let lm = refLunar.month;
        for (let i = 0; i < 4; i++) {
          const resolved = resolveLunarDateInYear(ly, lm, item.day, false);
          if (resolved && diffCalendarDays(resolved, today) >= 0) {
            nextSolar = { year: resolved.year, month: resolved.month, day: resolved.day };
            nextLunar = { year: resolved.lunarYear, month: resolved.lunarMonth, day: resolved.lunarDay, isLeap: false };
            adjusted = resolved.adjusted;
            break;
          }
          lm++;
          if (lm > 12) {
            lm = 1;
            ly++;
          }
        }
      }
    } else {
      let sy = today.year;
      let sm = today.month;
      for (let i = 0; i < 3; i++) {
        const resolved = resolveSolarDateInYear(sy, sm, item.day);
        if (diffCalendarDays(resolved, today) >= 0) {
          nextSolar = { year: resolved.year, month: resolved.month, day: resolved.day };
          nextLunar = solarToLunar(nextSolar.year, nextSolar.month, nextSolar.day);
          adjusted = resolved.adjusted;
          break;
        }
        sm++;
        if (sm > 12) {
          sm = 1;
          sy++;
        }
      }
    }
  } else {
    // 預設：每年一次 (生日、週年紀念日等)
    if (cal === 'lunar') {
      const refLunar = solarToLunar(today.year, today.month, today.day);
      const startLunarYear = refLunar ? refLunar.year : today.year;
      for (let ly = startLunarYear; ly <= Math.min(MAX_YEAR, startLunarYear + 2); ly++) {
        const resolved = resolveLunarDateInYear(ly, item.month, item.day, Boolean(item.isLeap));
        if (resolved && diffCalendarDays(resolved, today) >= 0) {
          nextSolar = { year: resolved.year, month: resolved.month, day: resolved.day };
          nextLunar = { year: resolved.lunarYear, month: resolved.lunarMonth, day: resolved.lunarDay, isLeap: resolved.lunarIsLeap };
          adjusted = resolved.adjusted;
          break;
        }
      }
    } else {
      for (let sy = today.year; sy <= Math.min(MAX_YEAR, today.year + 2); sy++) {
        const resolved = resolveSolarDateInYear(sy, item.month, item.day);
        if (diffCalendarDays(resolved, today) >= 0) {
          nextSolar = { year: resolved.year, month: resolved.month, day: resolved.day };
          nextLunar = solarToLunar(nextSolar.year, nextSolar.month, nextSolar.day);
          adjusted = resolved.adjusted;
          break;
        }
      }
    }
  }

  if (!nextSolar) return null;

  const daysUntil = diffCalendarDays(nextSolar, today);
  let turningAge = null;
  if (item.year && repeat === 'yearly') {
    turningAge = cal === 'lunar' && nextLunar
      ? nextLunar.year - item.year
      : nextSolar.year - item.year;
  }

  // 計算星座 (若有農曆原生日，先轉成當年國曆來推算星座)
  let westernZodiac = '';
  if (cal === 'solar') {
    westernZodiac = getWesternZodiac(item.month, item.day);
  } else if (item.year) {
    const birthSolar = lunarToSolar(item.year, item.month, item.day, Boolean(item.isLeap));
    if (birthSolar) {
      westernZodiac = getWesternZodiac(birthSolar.month, birthSolar.day);
    }
  }

  const zodiac = item.year
    ? (cal === 'lunar'
        ? getZodiac(item.year)
        : (solarToLunar(item.year, item.month, item.day)?.zodiac || ''))
    : '';

  return {
    solar: nextSolar,
    solarText: formatSolarDate(nextSolar.year, nextSolar.month, nextSolar.day, true),
    lunar: nextLunar,
    lunarText: nextLunar
      ? formatLunarDate(nextLunar.year, nextLunar.month, nextLunar.day, nextLunar.isLeap, false)
      : '',
    daysUntil,
    turningAge,
    zodiac,
    westernZodiac,
    adjusted
  };
}

/**
 * 取得指定國曆月份內的所有發生日 (供月曆檢視使用)
 */
export function getOccurrencesInSolarMonth(item, targetYear, targetMonth) {
  const daysInMonth = getSolarMonthDays(targetYear, targetMonth);
  const monthStart = { year: targetYear, month: targetMonth, day: 1 };
  const monthEnd = { year: targetYear, month: targetMonth, day: daysInMonth };
  const results = [];

  const repeat = item.repeat || 'yearly';
  const cal = item.calendarType || 'solar';

  if (repeat === 'none') {
    const y = item.year || targetYear;
    const occ = cal === 'lunar'
      ? resolveLunarDateInYear(y, item.month, item.day, Boolean(item.isLeap))
      : resolveSolarDateInYear(y, item.month, item.day);
    if (occ && occ.year === targetYear && occ.month === targetMonth) {
      results.push({ day: occ.day, solar: { year: occ.year, month: occ.month, day: occ.day }, adjusted: occ.adjusted });
    }
    return results;
  }

  if (repeat === 'monthly') {
    if (cal === 'solar') {
      const resolved = resolveSolarDateInYear(targetYear, targetMonth, item.day);
      results.push({ day: resolved.day, solar: { year: resolved.year, month: resolved.month, day: resolved.day }, adjusted: resolved.adjusted });
    } else {
      const startLunar = solarToLunar(monthStart.year, monthStart.month, monthStart.day);
      const endLunar = solarToLunar(monthEnd.year, monthEnd.month, monthEnd.day);
      if (startLunar && endLunar) {
        let ly = startLunar.year;
        let lm = startLunar.month;
        for (let i = 0; i < 3; i++) {
          const resolved = resolveLunarDateInYear(ly, lm, item.day, false);
          if (resolved && resolved.year === targetYear && resolved.month === targetMonth) {
            results.push({ day: resolved.day, solar: { year: resolved.year, month: resolved.month, day: resolved.day }, adjusted: resolved.adjusted });
          }
          lm++;
          if (lm > 12) { lm = 1; ly++; }
        }
      }
    }
    return results;
  }

  // yearly
  if (cal === 'solar') {
    if (item.month === targetMonth) {
      const resolved = resolveSolarDateInYear(targetYear, targetMonth, item.day);
      results.push({ day: resolved.day, solar: { year: resolved.year, month: resolved.month, day: resolved.day }, adjusted: resolved.adjusted });
    }
  } else {
    // 國曆某年某月可能跨兩個農曆年 (特別是 1~2 月)
    const startLunar = solarToLunar(monthStart.year, monthStart.month, monthStart.day);
    const endLunar = solarToLunar(monthEnd.year, monthEnd.month, monthEnd.day);
    const candidateYears = new Set();
    if (startLunar) candidateYears.add(startLunar.year);
    if (endLunar) candidateYears.add(endLunar.year);
    for (const ly of candidateYears) {
      const resolved = resolveLunarDateInYear(ly, item.month, item.day, Boolean(item.isLeap));
      if (resolved && resolved.year === targetYear && resolved.month === targetMonth) {
        results.push({ day: resolved.day, solar: { year: resolved.year, month: resolved.month, day: resolved.day }, adjusted: resolved.adjusted });
      }
    }
  }

  return results;
}
