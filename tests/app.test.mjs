import test from 'node:test';
import assert from 'node:assert/strict';

import {
  getLeapMonth,
  getNextOccurrence,
  getOccurrencesInSolarMonth,
  lunarToSolar,
  solarToLunar
} from '../web/js/lunar.js';
import { BirthdayStore, DEFAULT_REMINDERS } from '../web/js/storage.js';
import { generateIcsContent, reminderToTrigger } from '../web/js/ics.js';
import { evaluateDueReminders } from '../web/js/notifications.js';
import { formatGreeting, GREETING_CATEGORIES } from '../web/js/templates.js';

test('lunar <-> solar conversion matches key astronomical dates and leap months', () => {
  // 2026-12-07 is 農曆 2026年十月廿九
  const l1 = solarToLunar(2026, 12, 7);
  assert.equal(l1.year, 2026);
  assert.equal(l1.month, 10);
  assert.equal(l1.day, 29);
  assert.equal(l1.isLeap, false);

  // 2027 春節 (正月初一) is 2027-02-06; 除夕 is 2027-02-05
  assert.deepEqual(lunarToSolar(2027, 1, 1, false), { year: 2027, month: 2, day: 6 });
  const eve = solarToLunar(2027, 2, 5);
  assert.equal(eve.year, 2026);
  assert.equal(eve.month, 12);
  assert.equal(eve.day, 29);

  // 2023 閏二月初一 = 2023-03-22
  assert.equal(getLeapMonth(2023), 2);
  const leap2023 = solarToLunar(2023, 3, 22);
  assert.equal(leap2023.year, 2023);
  assert.equal(leap2023.month, 2);
  assert.equal(leap2023.day, 1);
  assert.equal(leap2023.isLeap, true);
  assert.deepEqual(lunarToSolar(2023, 2, 1, true), { year: 2023, month: 3, day: 22 });
});

test('getNextOccurrence computes upcoming solar, lunar, Feb 29, and leap-month fallback accurately', () => {
  const ref = new Date(2026, 11, 7); // 2026-12-07

  // Solar birthday 7 days ahead (2026-12-14)
  const occSolar = getNextOccurrence(
    { calendarType: 'solar', year: 1995, month: 12, day: 14, repeat: 'yearly' },
    ref
  );
  assert.deepEqual(occSolar.solar, { year: 2026, month: 12, day: 14 });
  assert.equal(occSolar.daysUntil, 7);
  assert.equal(occSolar.turningAge, 31);

  // Lunar birthday: 農曆十一月初五 in 2026 => 2026-12-13 (6 days from 2026-12-07)
  const lunarTarget = lunarToSolar(2026, 11, 5, false);
  const occLunar = getNextOccurrence(
    { calendarType: 'lunar', year: 1968, month: 11, day: 5, isLeap: false, repeat: 'yearly' },
    ref
  );
  assert.deepEqual(occLunar.solar, lunarTarget);
  assert.equal(occLunar.turningAge, 58);

  // Leap month birth fallback in non-leap year
  const occLeapFallback = getNextOccurrence(
    { calendarType: 'lunar', year: 2023, month: 2, day: 1, isLeap: true, repeat: 'yearly' },
    ref
  );
  assert.equal(occLeapFallback.adjusted, true);
  assert.equal(occLeapFallback.lunar.month, 2);
  assert.equal(occLeapFallback.lunar.isLeap, false);

  // Feb 29 in non-leap year 2027 falls back to Feb 28
  const occFeb29 = getNextOccurrence(
    { calendarType: 'solar', year: 2000, month: 2, day: 29, repeat: 'yearly' },
    ref
  );
  assert.deepEqual(occFeb29.solar, { year: 2027, month: 2, day: 28 });
  assert.equal(occFeb29.adjusted, true);
});

test('getOccurrencesInSolarMonth finds lunar events in target Gregorian month', () => {
  const occs = getOccurrencesInSolarMonth(
    { calendarType: 'lunar', year: 1990, month: 1, day: 1, repeat: 'yearly' },
    2027,
    2
  );
  assert.equal(occs.length, 1);
  assert.equal(occs[0].day, 6); // 2027-02-06
});

test('BirthdayStore defaults to 7-day & same-day reminders, manages gifts, wishlist, and JSON backup', () => {
  const store = new BirthdayStore();
  const evt = store.upsertEvent({
    name: '測試好友',
    calendarType: 'solar',
    year: 1992,
    month: 12,
    day: 14,
    note: '不吃香菜'
  });

  assert.deepEqual(evt.reminders, DEFAULT_REMINDERS);

  // Custom reminders override default
  const customEvt = store.upsertEvent({
    id: evt.id,
    reminders: [{ daysBefore: 3, time: '18:30' }]
  });
  assert.deepEqual(customEvt.reminders, [{ daysBefore: 3, time: '18:30' }]);

  // Gifts & wishlist conversion
  const wish = store.addWish(evt.id, { item: '機械鍵盤', budget: 3200, note: '茶軸' });
  assert.equal(store.getEventById(evt.id).wishlist.length, 1);

  const gift = store.convertWishToGift(evt.id, wish.id, { year: 2026 });
  assert.equal(gift.item, '機械鍵盤');
  assert.equal(gift.amount, 3200);
  assert.equal(store.getEventById(evt.id).wishlist.length, 0);
  assert.equal(store.getEventById(evt.id).gifts.length, 1);

  const stats = store.getGiftSpendingStats();
  assert.equal(stats.totalGivenCount, 1);
  assert.equal(stats.totalGivenAmount, 3200);

  // Backup export & restore
  const backup = store.exportBackupJson();
  const restored = new BirthdayStore();
  const res = restored.importBackupJson(backup, 'replace');
  assert.equal(res.total, 1);
  assert.equal(restored.getEvents()[0].gifts[0].item, '機械鍵盤');
});

test('ICS generator emits accurate VALARM triggers and VEVENTs', () => {
  assert.equal(reminderToTrigger({ daysBefore: 7, time: '09:00' }), '-P6DT15H0M0S');
  assert.equal(reminderToTrigger({ daysBefore: 0, time: '09:00' }), 'PT9H0M0S');
  assert.equal(reminderToTrigger({ daysBefore: 1, time: '20:00' }), '-PT4H0M0S');

  const ics = generateIcsContent(
    [
      {
        id: 'evt_1',
        name: '媽媽',
        eventType: 'birthday',
        category: '家人',
        calendarType: 'lunar',
        year: 1968,
        month: 11,
        day: 5,
        isLeap: false,
        repeat: 'yearly',
        reminders: DEFAULT_REMINDERS,
        note: '茶葉, 圍巾',
        gifts: [{ year: 2025, item: '按摩儀' }],
        wishlist: [{ item: '保溫瓶' }]
      }
    ],
    { refDate: new Date(2026, 11, 7), yearsAhead: 2 }
  );

  assert.ok(ics.includes('BEGIN:VCALENDAR'));
  assert.ok(ics.includes('END:VCALENDAR'));
  assert.ok(ics.includes('TRIGGER:-P6DT15H0M0S'));
  assert.ok(ics.includes('TRIGGER:PT9H0M0S'));
  assert.ok(ics.includes('DTSTART;VALUE=DATE:20261213'));
  assert.ok(ics.includes('茶葉\\, 圍巾'));
});

test('evaluateDueReminders detects 7-day-ahead and same-day reminders and timeReached', () => {
  const events = [
    {
      id: 'e1',
      name: '小美',
      eventType: 'birthday',
      calendarType: 'solar',
      year: 1995,
      month: 12,
      day: 14,
      repeat: 'yearly',
      reminders: [
        { daysBefore: 7, time: '09:00' },
        { daysBefore: 0, time: '09:00' }
      ]
    },
    {
      id: 'e2',
      name: '今天壽星',
      eventType: 'birthday',
      calendarType: 'solar',
      year: 1990,
      month: 12,
      day: 7,
      repeat: 'yearly',
      reminders: [{ daysBefore: 0, time: '20:00' }]
    }
  ];

  const now = new Date(2026, 11, 7, 10, 0); // 2026-12-07 10:00
  const due = evaluateDueReminders(events, now);
  assert.equal(due.length, 2);

  const todayItem = due.find((d) => d.event.id === 'e2');
  const weekItem = due.find((d) => d.event.id === 'e1');
  assert.equal(todayItem.timeReached, false); // 10:00 < 20:00
  assert.equal(weekItem.timeReached, true);   // 10:00 >= 09:00
});

test('formatGreeting replaces {name} across templates', () => {
  const tpl = GREETING_CATEGORIES[0].templates[0];
  const text = formatGreeting(tpl, '阿明');
  assert.ok(text.includes('阿明'));
  assert.ok(!text.includes('{name}'));
});
