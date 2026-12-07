/**
 * 到期提醒評估與瀏覽器推播通知模組
 */

import { dateToParts, formatSolarDate, getNextOccurrence } from './lunar.js';

function currentTimeHHMM(now = new Date()) {
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

/**
 * 檢查目前時間是否已到達或超過某事件的所有提醒規則，並回傳到期清單
 */
export function evaluateDueReminders(events, now = new Date()) {
  const nowTime = currentTimeHHMM(now);
  const today = dateToParts(now);
  const todayStr = formatSolarDate(today.year, today.month, today.day, true);
  const dueList = [];

  for (const evt of events) {
    const occ = getNextOccurrence(evt, now);
    if (!occ) continue;

    const reminders = Array.isArray(evt.reminders) ? evt.reminders : [];
    for (const r of reminders) {
      if (occ.daysUntil === r.daysBefore) {
        const scheduledTime = r.time || '09:00';
        const timeReached = nowTime >= scheduledTime;
        const logKey = `${evt.id}_${todayStr}_d${r.daysBefore}_${scheduledTime}`;
        dueList.push({
          event: evt,
          occurrence: occ,
          reminder: r,
          timeReached,
          logKey,
          label: r.daysBefore === 0
            ? `就是今天 (${occ.solarText})`
            : `${r.daysBefore} 天後 (${occ.solarText})`
        });
      }
    }
  }

  dueList.sort((a, b) => a.reminder.daysBefore - b.reminder.daysBefore || a.reminder.time.localeCompare(b.reminder.time));
  return dueList;
}

export async function requestNotificationPermission() {
  if (typeof Notification === 'undefined') {
    return { supported: false, permission: 'unsupported' };
  }
  if (Notification.permission === 'granted') {
    return { supported: true, permission: 'granted' };
  }
  const res = await Notification.requestPermission();
  return { supported: true, permission: res };
}

export function getNotificationStatus() {
  if (typeof Notification === 'undefined') return 'unsupported';
  return Notification.permission;
}

/**
 * 發送瀏覽器/PWA 本機通知 (依 store.wasNotified 去重)
 */
export async function dispatchDueNotifications(store, now = new Date()) {
  const settings = store.getSettings();
  const dueList = evaluateDueReminders(store.getEvents(), now);

  if (!settings.notificationsEnabled || typeof Notification === 'undefined' || Notification.permission !== 'granted') {
    return { dueList, sentCount: 0 };
  }

  let sentCount = 0;
  for (const item of dueList) {
    if (!item.timeReached || store.wasNotified(item.logKey)) continue;

    const { event, occurrence, reminder } = item;
    const typeText = event.eventType === 'anniversary'
      ? '紀念日'
      : event.eventType === 'schedule'
        ? '重要時程'
        : '生日';
    const whenText = reminder.daysBefore === 0
      ? '今天到期！'
      : `還有 ${reminder.daysBefore} 天 (${occurrence.solarText})`;
    const ageText = occurrence.turningAge !== null && event.eventType === 'birthday'
      ? `（滿 ${occurrence.turningAge} 歲）`
      : '';
    const title = `🎉 ${event.name} 的${typeText}${ageText}`;
    const body = `${whenText}${event.note ? `\n備註：${event.note}` : ''}`;

    try {
      if (typeof navigator !== 'undefined' && navigator.serviceWorker?.ready) {
        const reg = await navigator.serviceWorker.ready;
        if (reg?.showNotification) {
          await reg.showNotification(title, {
            body,
            icon: 'icon.svg',
            tag: item.logKey
          });
        } else {
          new Notification(title, { body, icon: 'icon.svg', tag: item.logKey });
        }
      } else {
        new Notification(title, { body, icon: 'icon.svg', tag: item.logKey });
      }
      store.markNotified(item.logKey);
      sentCount++;
    } catch {
      // 忽略瀏覽器權限限制錯誤
    }
  }

  return { dueList, sentCount };
}
