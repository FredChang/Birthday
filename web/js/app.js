import {
  MAX_YEAR,
  MIN_YEAR,
  dateToParts,
  formatLunarDate,
  formatSolarDate,
  getLeapMonth,
  getLunarDayName,
  getLunarMonthDays,
  getLunarMonthName,
  getNextOccurrence,
  getOccurrencesInSolarMonth,
  getSolarMonthDays,
  getWesternZodiac,
  getZodiac,
  lunarToSolar,
  solarToLunar
} from './lunar.js';
import {
  BirthdayStore,
  DEFAULT_REMINDERS,
  normalizeReminders
} from './storage.js';
import { generateIcsContent } from './ics.js';
import {
  dispatchDueNotifications,
  getNotificationStatus,
  requestNotificationPermission
} from './notifications.js';
import { GREETING_CATEGORIES, formatGreeting } from './templates.js';
import { APP_VERSION } from './version.js';

const store = new BirthdayStore();

const state = {
  activeTab: 'dashboard',
  selectedCategory: 'all',
  giftSubtab: 'history',
  greetingCatId: GREETING_CATEGORIES[0].id,
  calYear: new Date().getFullYear(),
  calMonth: new Date().getMonth() + 1,
  calSelectedDay: new Date().getDate(),
  detailEventId: null,
  modalReminders: [],
  defaultRemindersDraft: []
};

function escapeHtml(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function showToast(msg) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => el.classList.add('hidden'), 2600);
}

function downloadTextFile(filename, content, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function typeMeta(eventType) {
  if (eventType === 'anniversary') return { icon: '💝', label: '紀念日' };
  if (eventType === 'schedule') return { icon: '📌', label: '重要時程' };
  return { icon: '🎂', label: '生日' };
}

function formatReminderLabel(r) {
  const d = r.daysBefore === 0 ? '當天' : `前 ${r.daysBefore} 天`;
  return `${d} ${r.time || '09:00'}`;
}

/* ==================== 頁面切換 ==================== */

function switchTab(tabName, pushHistory = true) {
  state.activeTab = tabName;
  document.querySelectorAll('.tab-view').forEach((v) => v.classList.add('hidden'));
  document.getElementById(`view-${tabName}`)?.classList.remove('hidden');

  document.querySelectorAll('.bottom-nav-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tab === tabName);
  });

  if (pushHistory) {
    history.pushState({ tab: tabName }, '', `#${tabName}`);
  }

  if (tabName === 'calendar') renderCalendar();
  if (tabName === 'gifts') renderGiftsCenter();
  if (tabName === 'greetings') renderGreetingsView();
}

/* ==================== 總覽看板渲染 ==================== */

function renderHeaderDate() {
  const today = dateToParts(new Date());
  const lunar = solarToLunar(today.year, today.month, today.day);
  const el = document.getElementById('today-lunar-banner');
  if (!el) return;
  const solarStr = formatSolarDate(today.year, today.month, today.day, true);
  const lunarStr = lunar ? `${lunar.ganZhi}年 ${lunar.monthName}${lunar.dayName}` : '';
  el.textContent = `今天 ${solarStr}${lunarStr ? ` · 農曆 ${lunarStr}` : ''}`;
}

function renderDashboard() {
  const events = store.getEvents();
  const now = new Date();
  const enriched = events
    .map((evt) => ({ evt, occ: getNextOccurrence(evt, now) }))
    .sort((a, b) => {
      const da = a.occ ? a.occ.daysUntil : 99999;
      const db = b.occ ? b.occ.daysUntil : 99999;
      return da - db;
    });

  // 統計數
  const totalCount = enriched.length;
  const weekCount = enriched.filter((x) => x.occ && x.occ.daysUntil >= 0 && x.occ.daysUntil <= 7).length;
  const monthCount = enriched.filter((x) => x.occ && x.occ.daysUntil >= 0 && x.occ.daysUntil <= 30).length;

  document.getElementById('stat-total').textContent = String(totalCount);
  document.getElementById('stat-week').textContent = String(weekCount);
  document.getElementById('stat-month').textContent = String(monthCount);

  // 分類膠囊
  const categories = ['all', ...store.getAllCategories()];
  const chipsWrap = document.getElementById('category-chips');
  chipsWrap.innerHTML = categories
    .map((cat) => {
      const label = cat === 'all' ? '全部標籤' : escapeHtml(cat);
      const active = state.selectedCategory === cat ? 'active' : '';
      return `<button type="button" class="chip-btn ${active}" data-cat="${escapeHtml(cat)}">${label}</button>`;
    })
    .join('');

  // 篩選條件
  const query = (document.getElementById('search-input')?.value || '').trim().toLowerCase();
  const typeFilter = document.getElementById('filter-type')?.value || 'all';
  const calFilter = document.getElementById('filter-calendar')?.value || 'all';

  const filtered = enriched.filter(({ evt }) => {
    if (state.selectedCategory !== 'all' && evt.category !== state.selectedCategory) return false;
    if (typeFilter !== 'all' && evt.eventType !== typeFilter) return false;
    if (calFilter !== 'all' && evt.calendarType !== calFilter) return false;
    if (query) {
      const hay = [
        evt.name,
        evt.category,
        evt.note,
        ...evt.gifts.map((g) => `${g.item} ${g.note}`),
        ...evt.wishlist.map((w) => `${w.item} ${w.note}`)
      ]
        .join(' ')
        .toLowerCase();
      if (!hay.includes(query)) return false;
    }
    return true;
  });

  const listEl = document.getElementById('event-list');
  if (filtered.length === 0) {
    listEl.innerHTML = totalCount === 0
      ? `<div class="empty-state">
          <div style="font-size:2rem;margin-bottom:8px;">🎂</div>
          <div>尚未建立任何生日或重要時程</div>
          <div class="muted-text">點右上角「+ 新增」，即可設定國／農曆日期、一週前與當天提醒，並記錄送禮歷史。</div>
          <button type="button" id="empty-add-btn" class="btn-primary btn-sm">+ 新增第一筆資料</button>
        </div>`
      : `<div class="empty-state">找不到符合條件的事項，請調整搜尋或篩選條件。</div>`;
    document.getElementById('empty-add-btn')?.addEventListener('click', () => openEventModal());
    return;
  }

  listEl.innerHTML = filtered
    .map(({ evt, occ }) => {
      const meta = typeMeta(evt.eventType);
      const isToday = occ && occ.daysUntil === 0;
      const isSoon = occ && occ.daysUntil > 0 && occ.daysUntil <= 7;
      const badgeClass = isToday ? 'today' : isSoon ? 'soon' : occ && occ.daysUntil < 0 ? 'past' : '';
      const countdownText = !occ
        ? '無日期'
        : occ.daysUntil === 0
          ? '就是今天！'
          : occ.daysUntil > 0
            ? `還有 ${occ.daysUntil} 天`
            : `已過 ${Math.abs(occ.daysUntil)} 天`;

      const originDateStr = evt.calendarType === 'lunar'
        ? `農曆 ${formatLunarDate(evt.year, evt.month, evt.day, evt.isLeap, Boolean(evt.year))}`
        : `國曆 ${formatSolarDate(evt.year, evt.month, evt.day, Boolean(evt.year))}`;

      const nextStr = occ
        ? `下次：${occ.solarText}${occ.lunarText ? `（農曆 ${occ.lunarText}）` : ''}`
        : '';

      const ageStr = occ?.turningAge !== null && occ?.turningAge !== undefined && evt.eventType !== 'schedule'
        ? ` · 滿 ${occ.turningAge} ${evt.eventType === 'birthday' ? '歲' : '週年'}`
        : '';

      const lastGift = evt.gifts?.[0];
      const wishCount = evt.wishlist?.length || 0;
      const giftLine = lastGift
        ? `🎁 最近送過 (${lastGift.year})：${escapeHtml(lastGift.item)}${wishCount ? ` · 許願 ${wishCount} 項` : ''}`
        : wishCount
          ? `✨ 許願清單：${wishCount} 項靈感`
          : '';

      const calBadge = evt.calendarType === 'lunar'
        ? '<span class="tag-pill lunar">農曆</span>'
        : '<span class="tag-pill solar">國曆</span>';

      return `
        <article class="event-card type-${evt.eventType} ${isToday ? 'is-today' : ''}" data-id="${escapeHtml(evt.id)}">
          <div class="event-main">
            <div class="event-title-row">
              <span>${meta.icon}</span>
              <span class="event-name">${escapeHtml(evt.name)}</span>
              <span class="tag-pill">${escapeHtml(evt.category)}</span>
              ${calBadge}
            </div>
            <div class="event-meta">
              <div>${escapeHtml(originDateStr)}${escapeHtml(ageStr)}</div>
              <div>${escapeHtml(nextStr)}</div>
            </div>
            ${giftLine ? `<div class="event-gift-hint">${giftLine}</div>` : ''}
          </div>
          <div class="event-countdown">
            <span class="countdown-badge ${badgeClass}">${countdownText}</span>
            <span class="countdown-date">${occ ? occ.solarText.slice(5) : ''}</span>
          </div>
        </article>
      `;
    })
    .join('');
}

async function refreshAlertsAndNotifications() {
  const { dueList } = await dispatchDueNotifications(store, new Date());
  const box = document.getElementById('due-alert-box');
  const listEl = document.getElementById('due-alert-list');
  const countEl = document.getElementById('due-alert-count');

  if (!dueList || dueList.length === 0) {
    box?.classList.add('hidden');
    return;
  }

  box.classList.remove('hidden');
  countEl.textContent = String(dueList.length);
  listEl.innerHTML = dueList
    .map(({ event, occurrence, reminder }) => {
      const meta = typeMeta(event.eventType);
      const whenLabel = reminder.daysBefore === 0 ? '今天到期' : `${reminder.daysBefore} 天前提醒`;
      return `
        <div class="due-alert-item" data-id="${escapeHtml(event.id)}">
          <span>${meta.icon} <strong>${escapeHtml(event.name)}</strong>（${whenLabel} · ${escapeHtml(reminder.time)}）</span>
          <span class="badge-pill">${occurrence.solarText.slice(5)}</span>
        </div>
      `;
    })
    .join('');
}

/* ==================== 行事曆頁渲染 ==================== */

function renderCalendar() {
  const y = state.calYear;
  const m = state.calMonth;
  document.getElementById('cal-month-label').textContent = `${y} 年 ${m} 月`;

  const events = store.getEvents();
  const dayMap = new Map();
  const monthList = [];

  for (const evt of events) {
    const occs = getOccurrencesInSolarMonth(evt, y, m);
    for (const occ of occs) {
      if (!dayMap.has(occ.day)) dayMap.set(occ.day, []);
      dayMap.get(occ.day).push(evt);
      monthList.push({ day: occ.day, evt });
    }
  }
  monthList.sort((a, b) => a.day - b.day);

  const firstWeekday = new Date(y, m - 1, 1).getDay();
  const daysInMonth = getSolarMonthDays(y, m);
  const prevMonth = m === 1 ? 12 : m - 1;
  const prevYear = m === 1 ? y - 1 : y;
  const prevDays = getSolarMonthDays(prevYear, prevMonth);

  const today = dateToParts(new Date());
  const cells = [];

  for (let i = 0; i < firstWeekday; i++) {
    const d = prevDays - firstWeekday + i + 1;
    cells.push(`<div class="cal-cell other-month"><span class="cal-day-num">${d}</span></div>`);
  }

  for (let d = 1; d <= daysInMonth; d++) {
    const lunar = solarToLunar(y, m, d);
    const lunarSub = lunar
      ? (lunar.day === 1 ? lunar.monthName : lunar.dayName)
      : '';
    const isToday = y === today.year && m === today.month && d === today.day;
    const isSelected = d === state.calSelectedDay;
    const evts = dayMap.get(d) || [];
    const dots = evts
      .slice(0, 3)
      .map((e) => `<span class="cal-dot ${e.eventType}"></span>`)
      .join('');

    cells.push(`
      <button type="button" class="cal-cell ${isToday ? 'is-today' : ''} ${isSelected ? 'is-selected' : ''}" data-day="${d}">
        <span class="cal-day-num">${d}</span>
        <span class="cal-lunar-num">${escapeHtml(lunarSub)}</span>
        <div class="cal-dots">${dots}</div>
      </button>
    `);
  }

  document.getElementById('cal-grid').innerHTML = cells.join('');

  // 當日行程
  const selDay = Math.min(state.calSelectedDay, daysInMonth);
  state.calSelectedDay = selDay;
  const selLunar = solarToLunar(y, m, selDay);
  document.getElementById('cal-selected-title').textContent =
    `${m}/${selDay}${selLunar ? `（農曆 ${selLunar.monthName}${selLunar.dayName}）` : ''} 行程`;

  const dayEvts = dayMap.get(selDay) || [];
  document.getElementById('cal-day-events').innerHTML = dayEvts.length
    ? dayEvts.map((e) => renderMiniEventRow(e, `${m}/${selDay}`)).join('')
    : '<div class="muted-text">這天目前沒有安排生日或時程。</div>';

  // 本月全部
  document.getElementById('cal-month-events').innerHTML = monthList.length
    ? monthList.map(({ day, evt }) => renderMiniEventRow(evt, `${m}/${day}`)).join('')
    : '<div class="muted-text">本月尚無生日或重要時程。</div>';
}

function renderMiniEventRow(evt, dateLabel) {
  const meta = typeMeta(evt.eventType);
  return `
    <div class="mini-event-item" data-id="${escapeHtml(evt.id)}">
      <span>${meta.icon} <strong>${escapeHtml(evt.name)}</strong> <span class="tag-pill">${escapeHtml(evt.category)}</span></span>
      <span class="badge-pill">${escapeHtml(dateLabel)}</span>
    </div>
  `;
}

/* ==================== 禮物中心渲染 ==================== */

function renderGiftsCenter() {
  const stats = store.getGiftSpendingStats();
  const currency = store.getSettings().currency || 'NT$';
  document.getElementById('gift-total-badge').textContent =
    `共送出 ${stats.totalGivenCount} 筆 · ${currency} ${stats.totalGivenAmount.toLocaleString()}`;

  const yearStatsEl = document.getElementById('gift-year-stats');
  yearStatsEl.innerHTML = stats.years.length
    ? stats.years
        .map(
          (ys) => `
            <div class="gift-year-pill">
              <strong>${escapeHtml(ys.year)} 年</strong><br/>
              <span>${ys.count} 份 · ${currency} ${ys.amount.toLocaleString()}</span>
            </div>
          `
        )
        .join('')
    : '<span class="muted-text">尚無送禮金額紀錄</span>';

  const query = (document.getElementById('gift-search-input')?.value || '').trim().toLowerCase();
  const events = store.getEvents();

  const historyRows = [];
  const wishRows = [];
  for (const evt of events) {
    for (const g of evt.gifts) {
      const hay = `${evt.name} ${g.item} ${g.note} ${g.year}`.toLowerCase();
      if (!query || hay.includes(query)) {
        historyRows.push({ evt, gift: g });
      }
    }
    for (const w of evt.wishlist) {
      const hay = `${evt.name} ${w.item} ${w.note} ${w.link}`.toLowerCase();
      if (!query || hay.includes(query)) {
        wishRows.push({ evt, wish: w });
      }
    }
  }

  historyRows.sort((a, b) => b.gift.year - a.gift.year || b.gift.createdAt.localeCompare(a.gift.createdAt));

  const histEl = document.getElementById('gifts-history-panel');
  histEl.innerHTML = historyRows.length
    ? historyRows
        .map(({ evt, gift }) => {
          const dirLabel = gift.direction === 'received' ? '收到' : '送出';
          const amt = gift.amount !== null ? ` · ${currency} ${gift.amount.toLocaleString()}` : '';
          return `
            <div class="gift-item-card" data-event-id="${escapeHtml(evt.id)}">
              <div class="section-head" style="margin-bottom:4px;">
                <strong>${gift.year} 年 · ${escapeHtml(gift.item)}</strong>
                <span class="tag-pill">${dirLabel}${amt}</span>
              </div>
              <div class="muted-text" style="margin:0;">
                對象：<strong>${escapeHtml(evt.name)}</strong>${gift.note ? ` · ${escapeHtml(gift.note)}` : ''}
              </div>
            </div>
          `;
        })
        .join('')
    : '<div class="empty-state">尚無符合的送禮紀錄，點開任一聯絡人即可新增送過的禮物。</div>';

  const wishEl = document.getElementById('gifts-wishlist-panel');
  wishEl.innerHTML = wishRows.length
    ? wishRows
        .map(({ evt, wish }) => {
          const budget = wish.budget !== null ? `預算 ${currency} ${wish.budget.toLocaleString()}` : '未填預算';
          return `
            <div class="gift-item-card">
              <div class="section-head" style="margin-bottom:4px;">
                <strong>✨ ${escapeHtml(wish.item)}</strong>
                <span class="tag-pill">${budget}</span>
              </div>
              <div class="muted-text" style="margin:0 0 8px;">
                對象：<strong>${escapeHtml(evt.name)}</strong>
                ${wish.link ? ` · ${escapeHtml(wish.link)}` : ''}
                ${wish.note ? ` · ${escapeHtml(wish.note)}` : ''}
              </div>
              <div style="display:flex;gap:8px;">
                <button type="button" class="btn-primary btn-xs btn-convert-wish" data-evt="${escapeHtml(evt.id)}" data-wish="${escapeHtml(wish.id)}">✅ 標記已送出</button>
                <button type="button" class="btn-ghost btn-xs btn-open-evt" data-evt="${escapeHtml(evt.id)}">查看聯絡人</button>
              </div>
            </div>
          `;
        })
        .join('')
    : '<div class="empty-state">許願清單目前是空的，點開任一聯絡人即可記下禮物靈感。</div>';
}

/* ==================== 賀詞頁渲染 ==================== */

function renderGreetingsView() {
  const selectEl = document.getElementById('greeting-person-select');
  const currentVal = selectEl.value;
  const events = store.getEvents();
  selectEl.innerHTML = `<option value="">-- 不指定（使用「你」）--</option>` +
    events.map((e) => `<option value="${escapeHtml(e.name)}">${escapeHtml(e.name)}</option>`).join('');
  if (currentVal && events.some((e) => e.name === currentVal)) {
    selectEl.value = currentVal;
  }

  const tabsEl = document.getElementById('greeting-category-tabs');
  tabsEl.innerHTML = GREETING_CATEGORIES.map(
    (c) => `<button type="button" class="chip-btn ${state.greetingCatId === c.id ? 'active' : ''}" data-gcat="${c.id}">${escapeHtml(c.label)}</button>`
  ).join('');

  renderGreetingTemplates();
}

function renderGreetingTemplates() {
  const custom = document.getElementById('greeting-custom-name')?.value.trim();
  const picked = document.getElementById('greeting-person-select')?.value.trim();
  const name = custom || picked || '你';

  const cat = GREETING_CATEGORIES.find((c) => c.id === state.greetingCatId) || GREETING_CATEGORIES[0];
  const listEl = document.getElementById('greeting-list');
  listEl.innerHTML = cat.templates
    .map((tpl, idx) => {
      const msg = formatGreeting(tpl, name);
      return `
        <div class="greeting-card">
          <p class="greeting-text">${escapeHtml(msg)}</p>
          <button type="button" class="btn-secondary btn-sm btn-copy-greeting" data-idx="${idx}" style="width:100%;">📋 一鍵複製賀詞</button>
        </div>
      `;
    })
    .join('');

  listEl.querySelectorAll('.btn-copy-greeting').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const text = formatGreeting(cat.templates[Number(btn.dataset.idx)], name);
      try {
        await navigator.clipboard.writeText(text);
        showToast('已複製賀詞，快去 LINE 貼上吧！');
      } catch {
        prompt('請手動複製以下賀詞：', text);
      }
    });
  });
}

/* ==================== 新增/編輯 Modal 與國農曆連動 ==================== */

function populateYearSelect(selectedYear) {
  const sel = document.getElementById('evt-year');
  const options = [];
  const currentY = new Date().getFullYear();
  for (let y = MAX_YEAR; y >= MIN_YEAR; y--) {
    options.push(`<option value="${y}">${y} 年 (民國 ${y - 1911 > 0 ? y - 1911 : '前'})</option>`);
  }
  sel.innerHTML = options.join('');
  sel.value = String(selectedYear || currentY);
}

function populateMonthSelect(calType, year, selectedMonth = 1, selectedIsLeap = false) {
  const sel = document.getElementById('evt-month');
  const options = [];
  if (calType === 'lunar') {
    const leap = getLeapMonth(year);
    for (let m = 1; m <= 12; m++) {
      options.push(`<option value="${m}:0">${getLunarMonthName(m, false)}</option>`);
      if (leap === m) {
        options.push(`<option value="${m}:1">${getLunarMonthName(m, true)}</option>`);
      }
    }
    sel.innerHTML = options.join('');
    const targetVal = `${selectedMonth}:${selectedIsLeap && leap === selectedMonth ? 1 : 0}`;
    sel.value = targetVal;
    if (!sel.value) sel.selectedIndex = 0;
  } else {
    for (let m = 1; m <= 12; m++) {
      options.push(`<option value="${m}:0">${m} 月</option>`);
    }
    sel.innerHTML = options.join('');
    sel.value = `${selectedMonth}:0`;
  }
}

function populateDaySelect(calType, year, month, isLeap, selectedDay = 1) {
  const sel = document.getElementById('evt-day');
  const maxDay = calType === 'lunar'
    ? (getLunarMonthDays(year, month, isLeap) || 30)
    : (getSolarMonthDays(year, month) || 31);
  const options = [];
  for (let d = 1; d <= maxDay; d++) {
    const label = calType === 'lunar' ? `${getLunarDayName(d)} (${d})` : `${d} 日`;
    options.push(`<option value="${d}">${label}</option>`);
  }
  sel.innerHTML = options.join('');
  sel.value = String(Math.min(selectedDay, maxDay));
}

function readModalDateParts() {
  const calType = document.querySelector('input[name="evt-calendar"]:checked')?.value || 'solar';
  const unknownYear = document.getElementById('evt-unknown-year').checked;
  const year = unknownYear ? null : Number(document.getElementById('evt-year').value);
  const [mStr, leapStr] = (document.getElementById('evt-month').value || '1:0').split(':');
  const month = Number(mStr) || 1;
  const isLeap = calType === 'lunar' && leapStr === '1';
  const day = Number(document.getElementById('evt-day').value) || 1;
  return { calType, unknownYear, year, month, isLeap, day };
}

function updateModalDatePreview() {
  const { calType, year, month, isLeap, day } = readModalDateParts();
  const box = document.getElementById('evt-date-preview');
  const refYear = year || new Date().getFullYear();

  if (calType === 'solar') {
    const lunar = solarToLunar(refYear, month, day);
    const zodiac = lunar ? lunar.zodiac : '';
    const wZodiac = getWesternZodiac(month, day);
    const next = getNextOccurrence({ calendarType: 'solar', year, month, day, repeat: document.getElementById('evt-repeat').value });
    box.innerHTML = `
      <div><strong>對照農曆：</strong>${lunar ? `${lunar.ganZhi}年 ${lunar.monthName}${lunar.dayName}` : '—'}</div>
      <div><strong>生肖／星座：</strong>${year ? `屬${zodiac}` : '未知年份'} · ${wZodiac}</div>
      <div><strong>下次日期：</strong>${next ? `${next.solarText}（距離 ${next.daysUntil} 天）` : '—'}</div>
    `;
  } else {
    const solar = lunarToSolar(refYear, month, day, isLeap);
    const zodiac = getZodiac(refYear);
    const wZodiac = solar ? getWesternZodiac(solar.month, solar.day) : '';
    const next = getNextOccurrence({ calendarType: 'lunar', year, month, day, isLeap, repeat: document.getElementById('evt-repeat').value });
    box.innerHTML = `
      <div><strong>對照國曆：</strong>${solar ? formatSolarDate(solar.year, solar.month, solar.day, Boolean(year)) : '無此日期'}</div>
      <div><strong>生肖／星座：</strong>${year ? `屬${zodiac}` : '未知年份'}${wZodiac ? ` · ${wZodiac}` : ''}</div>
      <div><strong>下次國曆：</strong>${next ? `${next.solarText}（距離 ${next.daysUntil} 天）` : '—'}</div>
    `;
  }
}

function renderRemindersEditor(containerId, list) {
  const container = document.getElementById(containerId);
  if (!list.length) {
    container.innerHTML = '<div class="muted-text">未設定任何提醒（將不會主動提醒）</div>';
    return;
  }
  container.innerHTML = list
    .map(
      (r, idx) => `
      <div class="reminder-row" data-idx="${idx}">
        <div class="reminder-days-wrap">
          <span>提前</span>
          <input type="number" class="reminder-days-input" min="0" max="365" value="${r.daysBefore}" />
          <span>天 ${r.daysBefore === 0 ? '(當天)' : ''}</span>
        </div>
        <input type="time" class="reminder-time-input" value="${escapeHtml(r.time || '09:00')}" />
        <button type="button" class="btn-remove-sm" title="刪除此提醒">✕</button>
      </div>
    `
    )
    .join('');

  container.querySelectorAll('.reminder-row').forEach((row) => {
    const idx = Number(row.dataset.idx);
    row.querySelector('.reminder-days-input').addEventListener('change', (e) => {
      const val = Math.min(365, Math.max(0, Math.floor(Number(e.target.value) || 0)));
      list[idx].daysBefore = val;
      renderRemindersEditor(containerId, list);
    });
    row.querySelector('.reminder-time-input').addEventListener('change', (e) => {
      list[idx].time = e.target.value || '09:00';
    });
    row.querySelector('.btn-remove-sm').addEventListener('click', () => {
      list.splice(idx, 1);
      renderRemindersEditor(containerId, list);
    });
  });
}

function openEventModal(eventToEdit = null, presetSolarDate = null) {
  const modal = document.getElementById('event-modal');
  const titleEl = document.getElementById('event-modal-title');
  const dl = document.getElementById('category-datalist');
  dl.innerHTML = store.getAllCategories().map((c) => `<option value="${escapeHtml(c)}">`).join('');

  const today = dateToParts(new Date());
  const defaultRem = store.getSettings().defaultReminders || DEFAULT_REMINDERS;

  if (eventToEdit) {
    titleEl.textContent = '✏️ 編輯生日／重要時程';
    document.getElementById('evt-id').value = eventToEdit.id;
    document.querySelector(`input[name="evt-type"][value="${eventToEdit.eventType}"]`).checked = true;
    document.getElementById('evt-name').value = eventToEdit.name;
    document.getElementById('evt-category').value = eventToEdit.category;
    document.querySelector(`input[name="evt-calendar"][value="${eventToEdit.calendarType}"]`).checked = true;
    document.getElementById('evt-unknown-year').checked = eventToEdit.year === null;
    document.getElementById('evt-year-wrap').classList.toggle('hidden', eventToEdit.year === null);
    populateYearSelect(eventToEdit.year || today.year);
    const refY = eventToEdit.year || today.year;
    populateMonthSelect(eventToEdit.calendarType, refY, eventToEdit.month, eventToEdit.isLeap);
    populateDaySelect(eventToEdit.calendarType, refY, eventToEdit.month, eventToEdit.isLeap, eventToEdit.day);
    document.getElementById('evt-repeat').value = eventToEdit.repeat || 'yearly';
    document.getElementById('evt-note').value = eventToEdit.note || '';
    state.modalReminders = (eventToEdit.reminders || []).map((r) => ({ ...r }));
  } else {
    titleEl.textContent = '➕ 新增生日／重要時程';
    document.getElementById('evt-id').value = '';
    document.querySelector('input[name="evt-type"][value="birthday"]').checked = true;
    document.getElementById('evt-name').value = '';
    document.getElementById('evt-category').value = '朋友';
    document.querySelector('input[name="evt-calendar"][value="solar"]').checked = true;
    document.getElementById('evt-unknown-year').checked = false;
    document.getElementById('evt-year-wrap').classList.remove('hidden');

    const initDate = presetSolarDate || { year: 1995, month: today.month, day: today.day };
    populateYearSelect(initDate.year);
    populateMonthSelect('solar', initDate.year, initDate.month, false);
    populateDaySelect('solar', initDate.year, initDate.month, false, initDate.day);
    document.getElementById('evt-repeat').value = 'yearly';
    document.getElementById('evt-note').value = '';
    state.modalReminders = defaultRem.map((r) => ({ ...r }));
  }

  renderRemindersEditor('evt-reminders-list', state.modalReminders);
  updateModalDatePreview();
  modal.classList.remove('hidden');
}

function handleDatePickerChange(source) {
  const calType = document.querySelector('input[name="evt-calendar"]:checked')?.value || 'solar';
  const unknownYear = document.getElementById('evt-unknown-year').checked;
  const year = unknownYear ? new Date().getFullYear() : Number(document.getElementById('evt-year').value);

  const monthSel = document.getElementById('evt-month');
  const daySel = document.getElementById('evt-day');
  const prevDay = Number(daySel.value) || 1;
  const [prevM, prevLeap] = (monthSel.value || '1:0').split(':');

  if (source === 'calendar') {
    // 切換曆法時，自動將目前選中的日期換算過去！
    const prevCal = calType === 'lunar' ? 'solar' : 'lunar';
    if (prevCal === 'solar') {
      const converted = solarToLunar(year, Number(prevM), prevDay);
      if (converted) {
        if (!unknownYear) document.getElementById('evt-year').value = String(converted.year);
        populateMonthSelect('lunar', converted.year, converted.month, converted.isLeap);
        populateDaySelect('lunar', converted.year, converted.month, converted.isLeap, converted.day);
        updateModalDatePreview();
        return;
      }
    } else {
      const converted = lunarToSolar(year, Number(prevM), prevDay, prevLeap === '1');
      if (converted) {
        if (!unknownYear) document.getElementById('evt-year').value = String(converted.year);
        populateMonthSelect('solar', converted.year, converted.month, false);
        populateDaySelect('solar', converted.year, converted.month, false, converted.day);
        updateModalDatePreview();
        return;
      }
    }
  }

  if (source === 'year' || source === 'calendar') {
    populateMonthSelect(calType, year, Number(prevM) || 1, prevLeap === '1');
  }

  const [mStr, leapStr] = (monthSel.value || '1:0').split(':');
  populateDaySelect(calType, year, Number(mStr) || 1, leapStr === '1', prevDay);
  updateModalDatePreview();
}

/* ==================== 詳情與禮物整理 Modal ==================== */

function openDetailModal(eventId) {
  const evt = store.getEventById(eventId);
  if (!evt) return;
  state.detailEventId = eventId;

  const occ = getNextOccurrence(evt, new Date());
  const meta = typeMeta(evt.eventType);
  document.getElementById('detail-title').textContent = `${meta.icon} ${evt.name}`;

  const dateLine = evt.calendarType === 'lunar'
    ? `農曆 ${formatLunarDate(evt.year, evt.month, evt.day, evt.isLeap, Boolean(evt.year))}`
    : `國曆 ${formatSolarDate(evt.year, evt.month, evt.day, Boolean(evt.year))}`;
  const reminderLine = evt.reminders.length
    ? evt.reminders.map(formatReminderLabel).join('、')
    : '無';

  document.getElementById('detail-summary-card').innerHTML = `
    <div><strong>分類：</strong>${escapeHtml(evt.category)}（${meta.label}）</div>
    <div><strong>設定日期：</strong>${escapeHtml(dateLine)}</div>
    <div><strong>下次國曆：</strong>${occ ? `${occ.solarText}（農曆 ${occ.lunarText}）· ${occ.daysUntil === 0 ? '就是今天！' : occ.daysUntil > 0 ? `還有 ${occ.daysUntil} 天` : `已過 ${Math.abs(occ.daysUntil)} 天`}` : '—'}</div>
    ${occ?.turningAge !== null && occ?.turningAge !== undefined ? `<div><strong>屆滿：</strong>${occ.turningAge} ${evt.eventType === 'birthday' ? '歲' : '週年'} ${occ.zodiac ? `· 屬${occ.zodiac}` : ''} ${occ.westernZodiac ? `· ${occ.westernZodiac}` : ''}</div>` : ''}
    <div><strong>提醒設定：</strong>${escapeHtml(reminderLine)}</div>
    ${evt.note ? `<div><strong>備註：</strong>${escapeHtml(evt.note)}</div>` : ''}
  `;

  document.getElementById('gift-year-input').value = String(new Date().getFullYear());
  renderDetailGiftsAndWishes(evt);
  document.getElementById('detail-modal').classList.remove('hidden');
}

function renderDetailGiftsAndWishes(evt) {
  const currency = store.getSettings().currency || 'NT$';
  const giftsEl = document.getElementById('detail-gifts-list');
  giftsEl.innerHTML = evt.gifts.length
    ? evt.gifts
        .map(
          (g) => `
          <div class="gift-row">
            <div>
              <strong>${g.year} 年 · ${escapeHtml(g.item)}</strong>
              <div class="muted-text" style="margin:2px 0 0;">
                ${g.direction === 'received' ? '對方送我' : '我送出'}
                ${g.amount !== null ? ` · ${currency} ${g.amount.toLocaleString()}` : ''}
                ${g.note ? ` · ${escapeHtml(g.note)}` : ''}
              </div>
            </div>
            <button type="button" class="btn-remove-sm btn-del-gift" data-gid="${escapeHtml(g.id)}" title="刪除紀錄">✕</button>
          </div>
        `
        )
        .join('')
    : '<div class="muted-text">尚未記錄送過或收到的禮物。</div>';

  giftsEl.querySelectorAll('.btn-del-gift').forEach((btn) => {
    btn.addEventListener('click', () => {
      store.deleteGift(evt.id, btn.dataset.gid);
      renderDetailGiftsAndWishes(store.getEventById(evt.id));
      renderDashboard();
      if (state.activeTab === 'gifts') renderGiftsCenter();
      showToast('已刪除禮物紀錄');
    });
  });

  const wishEl = document.getElementById('detail-wishlist');
  wishEl.innerHTML = evt.wishlist.length
    ? evt.wishlist
        .map(
          (w) => `
          <div class="gift-row">
            <div>
              <strong>✨ ${escapeHtml(w.item)}</strong>
              <div class="muted-text" style="margin:2px 0 0;">
                ${w.budget !== null ? `預算 ${currency} ${w.budget.toLocaleString()}` : '未填預算'}
                ${w.link ? ` · ${escapeHtml(w.link)}` : ''}
                ${w.note ? ` · ${escapeHtml(w.note)}` : ''}
              </div>
            </div>
            <div class="gift-row-actions">
              <button type="button" class="btn-primary btn-xs btn-wish-done" data-wid="${escapeHtml(w.id)}">已送出</button>
              <button type="button" class="btn-remove-sm btn-del-wish" data-wid="${escapeHtml(w.id)}" title="刪除">✕</button>
            </div>
          </div>
        `
        )
        .join('')
    : '<div class="muted-text">尚無許願／靈感項目。</div>';

  wishEl.querySelectorAll('.btn-wish-done').forEach((btn) => {
    btn.addEventListener('click', () => {
      store.convertWishToGift(evt.id, btn.dataset.wid, { year: new Date().getFullYear() });
      renderDetailGiftsAndWishes(store.getEventById(evt.id));
      renderDashboard();
      if (state.activeTab === 'gifts') renderGiftsCenter();
      showToast('已轉為今年送禮紀錄！');
    });
  });

  wishEl.querySelectorAll('.btn-del-wish').forEach((btn) => {
    btn.addEventListener('click', () => {
      store.deleteWish(evt.id, btn.dataset.wid);
      renderDetailGiftsAndWishes(store.getEventById(evt.id));
      renderDashboard();
      if (state.activeTab === 'gifts') renderGiftsCenter();
      showToast('已移除靈感項目');
    });
  });
}

/* ==================== 設定與備份 Modal ==================== */

function openSettingsModal() {
  const settings = store.getSettings();
  state.defaultRemindersDraft = (settings.defaultReminders || DEFAULT_REMINDERS).map((r) => ({ ...r }));
  renderRemindersEditor('default-reminders-list', state.defaultRemindersDraft);
  updateNotificationStatusUI();
  document.getElementById('settings-modal').classList.remove('hidden');
}

function updateNotificationStatusUI() {
  const perm = getNotificationStatus();
  const enabled = store.getSettings().notificationsEnabled;
  const textEl = document.getElementById('notif-status-text');
  const btnEl = document.getElementById('notif-toggle-btn');

  if (perm === 'unsupported') {
    textEl.textContent = '此瀏覽器不支援網頁推播';
    btnEl.disabled = true;
  } else if (perm === 'denied') {
    textEl.textContent = '權限已被瀏覽器封鎖';
    btnEl.textContent = '請至系統設定開啟';
  } else if (perm === 'granted' && enabled) {
    textEl.textContent = '已啟用即時通知';
    btnEl.textContent = '暫停通知';
  } else {
    textEl.textContent = '尚未啟用';
    btnEl.textContent = '啟用通知權限';
  }
}

/* ==================== 事件綁定與初始化 ==================== */

function bindEvents() {
  // 底部導覽切換
  document.querySelectorAll('.bottom-nav-btn').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  window.addEventListener('popstate', (e) => {
    const tab = e.state?.tab || 'dashboard';
    switchTab(tab, false);
  });

  // 搜尋與篩選
  document.getElementById('search-input')?.addEventListener('input', renderDashboard);
  document.getElementById('filter-type')?.addEventListener('change', renderDashboard);
  document.getElementById('filter-calendar')?.addEventListener('change', renderDashboard);
  document.getElementById('category-chips')?.addEventListener('click', (e) => {
    const btn = e.target.closest('.chip-btn');
    if (!btn) return;
    state.selectedCategory = btn.dataset.cat;
    renderDashboard();
  });

  // 點擊看板或提醒列表開啟詳情
  document.getElementById('event-list')?.addEventListener('click', (e) => {
    const card = e.target.closest('.event-card');
    if (card) openDetailModal(card.dataset.id);
  });
  document.getElementById('due-alert-list')?.addEventListener('click', (e) => {
    const item = e.target.closest('.due-alert-item');
    if (item) openDetailModal(item.dataset.id);
  });

  // 新增按鈕與表單事件
  document.getElementById('btn-open-add')?.addEventListener('click', () => openEventModal());
  document.getElementById('event-modal-close')?.addEventListener('click', () => {
    document.getElementById('event-modal').classList.add('hidden');
  });
  document.getElementById('event-cancel-btn')?.addEventListener('click', () => {
    document.getElementById('event-modal').classList.add('hidden');
  });

  document.querySelectorAll('input[name="evt-calendar"]').forEach((radio) => {
    radio.addEventListener('change', () => handleDatePickerChange('calendar'));
  });
  document.getElementById('evt-unknown-year')?.addEventListener('change', (e) => {
    document.getElementById('evt-year-wrap').classList.toggle('hidden', e.target.checked);
    updateModalDatePreview();
  });
  document.getElementById('evt-year')?.addEventListener('change', () => handleDatePickerChange('year'));
  document.getElementById('evt-month')?.addEventListener('change', () => handleDatePickerChange('month'));
  document.getElementById('evt-day')?.addEventListener('change', updateModalDatePreview);
  document.getElementById('evt-repeat')?.addEventListener('change', updateModalDatePreview);

  document.getElementById('evt-add-reminder-btn')?.addEventListener('click', () => {
    state.modalReminders.push({ daysBefore: 1, time: '09:00' });
    renderRemindersEditor('evt-reminders-list', state.modalReminders);
  });

  document.querySelectorAll('.preset-chips .chip-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const p = btn.dataset.preset;
      if (p === 'default') {
        state.modalReminders = [{ daysBefore: 7, time: '09:00' }, { daysBefore: 0, time: '09:00' }];
      } else if (p === '1day') {
        state.modalReminders.push({ daysBefore: 1, time: '09:00' });
      } else if (p === '3days') {
        state.modalReminders.push({ daysBefore: 3, time: '09:00' });
      }
      state.modalReminders = normalizeReminders(state.modalReminders);
      renderRemindersEditor('evt-reminders-list', state.modalReminders);
    });
  });

  document.getElementById('event-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const { calType, year, month, isLeap, day } = readModalDateParts();
    const id = document.getElementById('evt-id').value || undefined;
    const saved = store.upsertEvent({
      id,
      name: document.getElementById('evt-name').value.trim(),
      eventType: document.querySelector('input[name="evt-type"]:checked')?.value || 'birthday',
      category: document.getElementById('evt-category').value.trim() || '朋友',
      calendarType: calType,
      year,
      month,
      day,
      isLeap,
      repeat: document.getElementById('evt-repeat').value,
      reminders: normalizeReminders(state.modalReminders),
      note: document.getElementById('evt-note').value.trim()
    });
    document.getElementById('event-modal').classList.add('hidden');
    renderDashboard();
    refreshAlertsAndNotifications();
    if (state.activeTab === 'calendar') renderCalendar();
    if (state.detailEventId === saved.id && !document.getElementById('detail-modal').classList.contains('hidden')) {
      openDetailModal(saved.id);
    }
    showToast(id ? '已更新事項' : '已新增事項');
  });

  // 詳情 Modal
  document.getElementById('detail-modal-close')?.addEventListener('click', () => {
    document.getElementById('detail-modal').classList.add('hidden');
  });
  document.getElementById('detail-edit-btn')?.addEventListener('click', () => {
    const evt = store.getEventById(state.detailEventId);
    if (!evt) return;
    document.getElementById('detail-modal').classList.add('hidden');
    openEventModal(evt);
  });
  document.getElementById('detail-delete-btn')?.addEventListener('click', () => {
    const evt = store.getEventById(state.detailEventId);
    if (!evt) return;
    if (!confirm(`確定要刪除「${evt.name}」及其所有禮物紀錄嗎？`)) return;
    store.deleteEvent(evt.id);
    document.getElementById('detail-modal').classList.add('hidden');
    renderDashboard();
    refreshAlertsAndNotifications();
    if (state.activeTab === 'calendar') renderCalendar();
    showToast('已刪除事項');
  });
  document.getElementById('detail-ics-btn')?.addEventListener('click', () => {
    const evt = store.getEventById(state.detailEventId);
    if (!evt) return;
    const ics = generateIcsContent([evt]);
    downloadTextFile(`${evt.name}-提醒.ics`, ics, 'text/calendar;charset=utf-8');
    showToast('已下載 .ics，請用手機日曆開啟匯入');
  });
  document.getElementById('detail-greet-btn')?.addEventListener('click', () => {
    const evt = store.getEventById(state.detailEventId);
    document.getElementById('detail-modal').classList.add('hidden');
    switchTab('greetings');
    if (evt) {
      document.getElementById('greeting-custom-name').value = evt.name;
      renderGreetingTemplates();
    }
  });

  document.getElementById('gift-add-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!state.detailEventId) return;
    store.addGift(state.detailEventId, {
      year: Number(document.getElementById('gift-year-input').value) || new Date().getFullYear(),
      direction: document.getElementById('gift-direction-input').value,
      amount: document.getElementById('gift-amount-input').value,
      item: document.getElementById('gift-item-input').value,
      note: document.getElementById('gift-note-input').value
    });
    e.target.reset();
    document.getElementById('gift-year-input').value = String(new Date().getFullYear());
    renderDetailGiftsAndWishes(store.getEventById(state.detailEventId));
    renderDashboard();
    showToast('已新增送禮紀錄');
  });

  document.getElementById('wish-add-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!state.detailEventId) return;
    store.addWish(state.detailEventId, {
      item: document.getElementById('wish-item-input').value,
      budget: document.getElementById('wish-budget-input').value,
      link: document.getElementById('wish-link-input').value,
      note: document.getElementById('wish-note-input').value
    });
    e.target.reset();
    renderDetailGiftsAndWishes(store.getEventById(state.detailEventId));
    renderDashboard();
    showToast('已加入禮物靈感清單');
  });

  // 行事曆事件
  document.getElementById('cal-prev-btn')?.addEventListener('click', () => {
    state.calMonth--;
    if (state.calMonth < 1) { state.calMonth = 12; state.calYear--; }
    state.calSelectedDay = 1;
    renderCalendar();
  });
  document.getElementById('cal-next-btn')?.addEventListener('click', () => {
    state.calMonth++;
    if (state.calMonth > 12) { state.calMonth = 1; state.calYear++; }
    state.calSelectedDay = 1;
    renderCalendar();
  });
  document.getElementById('cal-today-btn')?.addEventListener('click', () => {
    const t = new Date();
    state.calYear = t.getFullYear();
    state.calMonth = t.getMonth() + 1;
    state.calSelectedDay = t.getDate();
    renderCalendar();
  });
  document.getElementById('cal-grid')?.addEventListener('click', (e) => {
    const cell = e.target.closest('.cal-cell[data-day]');
    if (!cell) return;
    state.calSelectedDay = Number(cell.dataset.day);
    renderCalendar();
  });
  document.getElementById('cal-add-on-date-btn')?.addEventListener('click', () => {
    openEventModal(null, { year: state.calYear, month: state.calMonth, day: state.calSelectedDay });
  });
  document.getElementById('view-calendar')?.addEventListener('click', (e) => {
    const row = e.target.closest('.mini-event-item');
    if (row) openDetailModal(row.dataset.id);
  });

  // 禮物中心頁
  document.querySelectorAll('.subtab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.giftSubtab = btn.dataset.subtab;
      document.querySelectorAll('.subtab-btn').forEach((b) => b.classList.toggle('active', b === btn));
      document.getElementById('gifts-history-panel').classList.toggle('hidden', state.giftSubtab !== 'history');
      document.getElementById('gifts-wishlist-panel').classList.toggle('hidden', state.giftSubtab !== 'wishlist');
    });
  });
  document.getElementById('gift-search-input')?.addEventListener('input', renderGiftsCenter);
  document.getElementById('view-gifts')?.addEventListener('click', (e) => {
    const convertBtn = e.target.closest('.btn-convert-wish');
    if (convertBtn) {
      store.convertWishToGift(convertBtn.dataset.evt, convertBtn.dataset.wish, { year: new Date().getFullYear() });
      renderGiftsCenter();
      renderDashboard();
      showToast('已轉為今年送禮紀錄！');
      return;
    }
    const openBtn = e.target.closest('.btn-open-evt');
    if (openBtn) {
      openDetailModal(openBtn.dataset.evt);
      return;
    }
    const card = e.target.closest('.gift-item-card[data-event-id]');
    if (card) openDetailModal(card.dataset.eventId);
  });

  // 賀詞頁
  document.getElementById('greeting-person-select')?.addEventListener('change', () => {
    document.getElementById('greeting-custom-name').value = '';
    renderGreetingTemplates();
  });
  document.getElementById('greeting-custom-name')?.addEventListener('input', renderGreetingTemplates);
  document.getElementById('greeting-category-tabs')?.addEventListener('click', (e) => {
    const btn = e.target.closest('.chip-btn');
    if (!btn) return;
    state.greetingCatId = btn.dataset.gcat;
    renderGreetingsView();
  });

  // 設定與備份 Modal
  document.getElementById('btn-open-settings')?.addEventListener('click', openSettingsModal);
  document.getElementById('settings-modal-close')?.addEventListener('click', () => {
    document.getElementById('settings-modal').classList.add('hidden');
  });
  document.getElementById('notif-toggle-btn')?.addEventListener('click', async () => {
    const status = getNotificationStatus();
    if (status === 'granted' && store.getSettings().notificationsEnabled) {
      store.updateSettings({ notificationsEnabled: false });
      updateNotificationStatusUI();
      showToast('已暫停瀏覽器通知');
      return;
    }
    const res = await requestNotificationPermission();
    if (res.permission === 'granted') {
      store.updateSettings({ notificationsEnabled: true });
      updateNotificationStatusUI();
      await refreshAlertsAndNotifications();
      showToast('已開啟即時通知！');
    } else {
      updateNotificationStatusUI();
      showToast('未取得通知權限，建議改用 .ics 匯入系統行事曆');
    }
  });

  document.getElementById('default-add-reminder-btn')?.addEventListener('click', () => {
    state.defaultRemindersDraft.push({ daysBefore: 3, time: '09:00' });
    renderRemindersEditor('default-reminders-list', state.defaultRemindersDraft);
  });
  document.getElementById('save-default-reminders-btn')?.addEventListener('click', () => {
    store.updateSettings({ defaultReminders: normalizeReminders(state.defaultRemindersDraft) });
    showToast('已儲存全域預設提醒設定');
  });

  document.getElementById('export-all-ics-btn')?.addEventListener('click', () => {
    const events = store.getEvents();
    if (!events.length) {
      showToast('目前沒有可匯出的事項');
      return;
    }
    const ics = generateIcsContent(events);
    downloadTextFile('birthday-reminders.ics', ics, 'text/calendar;charset=utf-8');
    showToast(`已匯出 ${events.length} 筆事項至 .ics`);
  });

  document.getElementById('export-json-btn')?.addEventListener('click', () => {
    const json = store.exportBackupJson();
    const today = new Date().toISOString().slice(0, 10);
    downloadTextFile(`birthday-backup-${today}.json`, json, 'application/json;charset=utf-8');
    showToast('已下載 JSON 備份檔');
  });

  document.getElementById('import-json-input')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const replaceMode = document.getElementById('import-replace-check').checked;
      const result = store.importBackupJson(text, replaceMode ? 'replace' : 'merge');
      renderDashboard();
      refreshAlertsAndNotifications();
      showToast(`匯入完成：新增 ${result.added}、更新 ${result.updated}（共 ${result.total} 筆）`);
    } catch (err) {
      alert('匯入失敗：' + (err?.message || err));
    } finally {
      e.target.value = '';
    }
  });

  document.getElementById('load-sample-btn')?.addEventListener('click', () => {
    const samples = [
      {
        name: '媽媽',
        eventType: 'birthday',
        category: '家人',
        calendarType: 'lunar',
        year: 1968,
        month: 11,
        day: 5,
        isLeap: false,
        repeat: 'yearly',
        note: '喜歡健康茶葉與舒適圍巾，不吃太甜',
        gifts: [
          { year: 2025, item: '肩頸熱敷按摩儀', amount: 2480, direction: 'given', note: '非常喜歡！' },
          { year: 2024, item: '羊絨圍巾', amount: 1800, direction: 'given', note: '米白色' }
        ],
        wishlist: [
          { item: '輕量保溫瓶', budget: 980, link: '百貨專櫃', note: '要 350ml 方便放包包' }
        ]
      },
      {
        name: '小美',
        eventType: 'birthday',
        category: '朋友',
        calendarType: 'solar',
        year: 1995,
        month: 12,
        day: 14,
        repeat: 'yearly',
        note: '超愛抹茶甜點與香氛蠟燭',
        gifts: [
          { year: 2025, item: 'Jo Malone 香氛蠟燭', amount: 2650, direction: 'given', note: '英國梨與小蒼蘭' }
        ],
        wishlist: [
          { item: '任天堂 Switch 派對遊戲', budget: 1590, note: '上次聚會提到想玩' }
        ]
      },
      {
        name: '年度健康檢查',
        eventType: 'schedule',
        category: '重要時程',
        calendarType: 'solar',
        year: 2026,
        month: 12,
        day: 22,
        repeat: 'yearly',
        note: '早上空腹 8 小時，攜帶健保卡'
      }
    ];
    for (const s of samples) {
      store.upsertEvent(s);
    }
    document.getElementById('settings-modal').classList.add('hidden');
    renderDashboard();
    refreshAlertsAndNotifications();
    showToast('已載入 3 筆範例資料！');
  });

  // 點擊 Modal 背景關閉
  document.querySelectorAll('.modal').forEach((modal) => {
    modal.addEventListener('click', (e) => {
      if (e.target === modal) modal.classList.add('hidden');
    });
  });
}

function init() {
  const versionEl = document.getElementById('app-version');
  if (versionEl) versionEl.textContent = `版本 v${APP_VERSION}`;

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(() => {});
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      window.location.reload();
    });
  }

  bindEvents();
  renderHeaderDate();
  renderDashboard();
  refreshAlertsAndNotifications();

  // 每分鐘自動檢查一次是否跨過提醒時間點
  setInterval(() => {
    renderHeaderDate();
    refreshAlertsAndNotifications();
  }, 60000);
}

init();
