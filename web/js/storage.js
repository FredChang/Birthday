/**
 * 本地資料儲存、預設提醒設定、禮物/許願管理與 JSON 備份還原模組
 */

export const STORAGE_KEY = 'birthday_app_data_v1';

export const DEFAULT_CATEGORIES = ['家人', '朋友', '同事', '客戶', '情侶', '重要時程'];

export const DEFAULT_REMINDERS = [
  { daysBefore: 7, time: '09:00' },
  { daysBefore: 0, time: '09:00' }
];

export const DEFAULT_SETTINGS = {
  defaultReminders: DEFAULT_REMINDERS.map((r) => ({ ...r })),
  notificationsEnabled: false,
  currency: 'NT$',
  notifiedLog: {}
};

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k)
  };
}

function getBackingStorage(customStorage) {
  if (customStorage) return customStorage;
  if (typeof globalThis !== 'undefined' && globalThis.localStorage) {
    return globalThis.localStorage;
  }
  return createMemoryStorage();
}

export function generateId(prefix = 'id') {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

export function normalizeReminders(reminders) {
  if (!Array.isArray(reminders) || reminders.length === 0) {
    return [];
  }
  const seen = new Set();
  const out = [];
  for (const r of reminders) {
    if (!r || typeof r !== 'object') continue;
    const days = Number(r.daysBefore);
    if (!Number.isFinite(days) || days < 0 || days > 365) continue;
    const time = /^\d{2}:\d{2}$/.test(String(r.time || '')) ? String(r.time) : '09:00';
    const key = `${Math.floor(days)}_${time}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ daysBefore: Math.floor(days), time });
  }
  out.sort((a, b) => b.daysBefore - a.daysBefore || a.time.localeCompare(b.time));
  return out;
}

export function sanitizeGift(raw) {
  const amountNum = raw?.amount !== '' && raw?.amount !== null && raw?.amount !== undefined
    ? Number(raw.amount)
    : null;
  return {
    id: String(raw?.id || generateId('gift')),
    year: Number(raw?.year) || new Date().getFullYear(),
    item: String(raw?.item || '').trim(),
    amount: Number.isFinite(amountNum) && amountNum >= 0 ? amountNum : null,
    direction: raw?.direction === 'received' ? 'received' : 'given',
    note: String(raw?.note || '').trim(),
    createdAt: String(raw?.createdAt || new Date().toISOString())
  };
}

export function sanitizeWish(raw) {
  const budgetNum = raw?.budget !== '' && raw?.budget !== null && raw?.budget !== undefined
    ? Number(raw.budget)
    : null;
  return {
    id: String(raw?.id || generateId('wish')),
    item: String(raw?.item || '').trim(),
    budget: Number.isFinite(budgetNum) && budgetNum >= 0 ? budgetNum : null,
    link: String(raw?.link || '').trim(),
    note: String(raw?.note || '').trim(),
    priority: raw?.priority === 'high' ? 'high' : 'normal',
    createdAt: String(raw?.createdAt || new Date().toISOString())
  };
}

export function sanitizeEvent(raw, fallbackReminders = DEFAULT_REMINDERS) {
  const nowIso = new Date().toISOString();
  const calendarType = raw?.calendarType === 'lunar' ? 'lunar' : 'solar';
  const eventType = ['birthday', 'anniversary', 'schedule'].includes(raw?.eventType)
    ? raw.eventType
    : 'birthday';
  const repeat = ['yearly', 'monthly', 'none'].includes(raw?.repeat)
    ? raw.repeat
    : 'yearly';

  const yearVal = raw?.year !== '' && raw?.year !== null && raw?.year !== undefined
    ? Number(raw.year)
    : null;

  const hasExplicitReminders = Array.isArray(raw?.reminders);
  const reminders = hasExplicitReminders
    ? normalizeReminders(raw.reminders)
    : normalizeReminders(fallbackReminders);

  return {
    id: String(raw?.id || generateId('evt')),
    name: String(raw?.name || '').trim() || '未命名事項',
    eventType,
    category: String(raw?.category || (eventType === 'schedule' ? '重要時程' : '朋友')).trim(),
    calendarType,
    year: Number.isFinite(yearVal) && yearVal >= 1900 && yearVal <= 2100 ? Math.floor(yearVal) : null,
    month: Math.min(12, Math.max(1, Math.floor(Number(raw?.month) || 1))),
    day: Math.min(31, Math.max(1, Math.floor(Number(raw?.day) || 1))),
    isLeap: calendarType === 'lunar' ? Boolean(raw?.isLeap) : false,
    repeat,
    reminders,
    note: String(raw?.note || '').trim(),
    gifts: Array.isArray(raw?.gifts) ? raw.gifts.map(sanitizeGift).filter((g) => g.item) : [],
    wishlist: Array.isArray(raw?.wishlist) ? raw.wishlist.map(sanitizeWish).filter((w) => w.item) : [],
    createdAt: String(raw?.createdAt || nowIso),
    updatedAt: String(raw?.updatedAt || nowIso)
  };
}

export class BirthdayStore {
  constructor(customStorage = null) {
    this.storage = getBackingStorage(customStorage);
    this.data = this._load();
  }

  _load() {
    try {
      const raw = this.storage.getItem(STORAGE_KEY);
      if (!raw) {
        return {
          events: [],
          settings: structuredClone(DEFAULT_SETTINGS)
        };
      }
      const parsed = JSON.parse(raw);
      const settings = {
        ...structuredClone(DEFAULT_SETTINGS),
        ...(parsed?.settings || {})
      };
      settings.defaultReminders = Array.isArray(parsed?.settings?.defaultReminders)
        ? normalizeReminders(parsed.settings.defaultReminders)
        : DEFAULT_REMINDERS.map((r) => ({ ...r }));
      if (typeof settings.notifiedLog !== 'object' || !settings.notifiedLog) {
        settings.notifiedLog = {};
      }
      const events = Array.isArray(parsed?.events)
        ? parsed.events.map((e) => sanitizeEvent(e, settings.defaultReminders))
        : [];
      return { events, settings };
    } catch {
      return {
        events: [],
        settings: structuredClone(DEFAULT_SETTINGS)
      };
    }
  }

  _save() {
    this.storage.setItem(STORAGE_KEY, JSON.stringify(this.data));
  }

  getEvents() {
    return this.data.events;
  }

  getEventById(id) {
    return this.data.events.find((e) => e.id === id) || null;
  }

  getSettings() {
    return this.data.settings;
  }

  updateSettings(partial) {
    const next = {
      ...this.data.settings,
      ...partial
    };
    if (partial.defaultReminders) {
      next.defaultReminders = normalizeReminders(partial.defaultReminders);
    }
    this.data.settings = next;
    this._save();
    return this.data.settings;
  }

  upsertEvent(eventInput) {
    const nowIso = new Date().toISOString();
    const existing = eventInput.id ? this.getEventById(eventInput.id) : null;
    if (existing) {
      const merged = sanitizeEvent(
        {
          ...existing,
          ...eventInput,
          gifts: eventInput.gifts !== undefined ? eventInput.gifts : existing.gifts,
          wishlist: eventInput.wishlist !== undefined ? eventInput.wishlist : existing.wishlist,
          createdAt: existing.createdAt,
          updatedAt: nowIso
        },
        this.data.settings.defaultReminders
      );
      const idx = this.data.events.findIndex((e) => e.id === existing.id);
      this.data.events[idx] = merged;
      this._save();
      return merged;
    }

    const created = sanitizeEvent(
      {
        ...eventInput,
        id: eventInput.id || generateId('evt'),
        createdAt: nowIso,
        updatedAt: nowIso
      },
      this.data.settings.defaultReminders
    );
    this.data.events.push(created);
    this._save();
    return created;
  }

  deleteEvent(id) {
    const before = this.data.events.length;
    this.data.events = this.data.events.filter((e) => e.id !== id);
    if (this.data.events.length !== before) {
      this._save();
      return true;
    }
    return false;
  }

  addGift(eventId, giftInput) {
    const evt = this.getEventById(eventId);
    if (!evt) return null;
    const gift = sanitizeGift(giftInput);
    if (!gift.item) return null;
    evt.gifts.unshift(gift);
    evt.gifts.sort((a, b) => b.year - a.year || b.createdAt.localeCompare(a.createdAt));
    evt.updatedAt = new Date().toISOString();
    this._save();
    return gift;
  }

  deleteGift(eventId, giftId) {
    const evt = this.getEventById(eventId);
    if (!evt) return false;
    const before = evt.gifts.length;
    evt.gifts = evt.gifts.filter((g) => g.id !== giftId);
    if (evt.gifts.length !== before) {
      evt.updatedAt = new Date().toISOString();
      this._save();
      return true;
    }
    return false;
  }

  addWish(eventId, wishInput) {
    const evt = this.getEventById(eventId);
    if (!evt) return null;
    const wish = sanitizeWish(wishInput);
    if (!wish.item) return null;
    evt.wishlist.unshift(wish);
    evt.updatedAt = new Date().toISOString();
    this._save();
    return wish;
  }

  deleteWish(eventId, wishId) {
    const evt = this.getEventById(eventId);
    if (!evt) return false;
    const before = evt.wishlist.length;
    evt.wishlist = evt.wishlist.filter((w) => w.id !== wishId);
    if (evt.wishlist.length !== before) {
      evt.updatedAt = new Date().toISOString();
      this._save();
      return true;
    }
    return false;
  }

  /** 將許願清單項目一鍵轉為已送禮物紀錄 */
  convertWishToGift(eventId, wishId, { year, amount, note } = {}) {
    const evt = this.getEventById(eventId);
    if (!evt) return null;
    const wish = evt.wishlist.find((w) => w.id === wishId);
    if (!wish) return null;

    const gift = this.addGift(eventId, {
      year: year || new Date().getFullYear(),
      item: wish.item,
      amount: amount !== undefined ? amount : wish.budget,
      direction: 'given',
      note: note !== undefined ? note : [wish.note, wish.link].filter(Boolean).join(' · ')
    });
    if (gift) {
      evt.wishlist = evt.wishlist.filter((w) => w.id !== wishId);
      evt.updatedAt = new Date().toISOString();
      this._save();
    }
    return gift;
  }

  /** 統計所有分類 */
  getAllCategories() {
    const set = new Set(DEFAULT_CATEGORIES);
    for (const evt of this.data.events) {
      if (evt.category) set.add(evt.category);
    }
    return Array.from(set);
  }

  /** 統計年度送禮花費 */
  getGiftSpendingStats() {
    const byYear = {};
    let totalGivenCount = 0;
    let totalGivenAmount = 0;

    for (const evt of this.data.events) {
      for (const g of evt.gifts) {
        if (g.direction !== 'given') continue;
        totalGivenCount++;
        const y = String(g.year || '未分類');
        if (!byYear[y]) byYear[y] = { year: y, count: 0, amount: 0 };
        byYear[y].count++;
        if (typeof g.amount === 'number' && Number.isFinite(g.amount)) {
          byYear[y].amount += g.amount;
          totalGivenAmount += g.amount;
        }
      }
    }

    const years = Object.values(byYear).sort((a, b) => Number(b.year) - Number(a.year));
    return { totalGivenCount, totalGivenAmount, years };
  }

  markNotified(logKey, timestamp = new Date().toISOString()) {
    this.data.settings.notifiedLog[logKey] = timestamp;
    // 保留最近 200 筆紀錄避免膨脹
    const entries = Object.entries(this.data.settings.notifiedLog);
    if (entries.length > 200) {
      this.data.settings.notifiedLog = Object.fromEntries(entries.slice(-150));
    }
    this._save();
  }

  wasNotified(logKey) {
    return Boolean(this.data.settings.notifiedLog?.[logKey]);
  }

  /** 匯出 JSON 備份字串 */
  exportBackupJson() {
    return JSON.stringify(
      {
        app: 'BirthdayReminder',
        version: 1,
        exportedAt: new Date().toISOString(),
        settings: this.data.settings,
        events: this.data.events
      },
      null,
      2
    );
  }

  /** 匯入 JSON 備份 (mode: 'merge' | 'replace') */
  importBackupJson(jsonText, mode = 'merge') {
    const parsed = JSON.parse(jsonText);
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.events)) {
      throw new Error('備份格式不正確：找不到 events 陣列');
    }
    const incomingSettings = parsed.settings && typeof parsed.settings === 'object'
      ? parsed.settings
      : null;

    if (mode === 'replace') {
      if (incomingSettings) {
        this.data.settings = {
          ...structuredClone(DEFAULT_SETTINGS),
          ...incomingSettings,
          defaultReminders: Array.isArray(incomingSettings.defaultReminders)
            ? normalizeReminders(incomingSettings.defaultReminders)
            : DEFAULT_REMINDERS.map((r) => ({ ...r }))
        };
      }
      this.data.events = parsed.events.map((e) =>
        sanitizeEvent(e, this.data.settings.defaultReminders)
      );
      this._save();
      return { added: this.data.events.length, updated: 0, total: this.data.events.length };
    }

    // merge 模式
    let added = 0;
    let updated = 0;
    for (const rawEvt of parsed.events) {
      const clean = sanitizeEvent(rawEvt, this.data.settings.defaultReminders);
      const idx = this.data.events.findIndex((e) => e.id === clean.id);
      if (idx >= 0) {
        this.data.events[idx] = clean;
        updated++;
      } else {
        this.data.events.push(clean);
        added++;
      }
    }
    this._save();
    return { added, updated, total: this.data.events.length };
  }
}
