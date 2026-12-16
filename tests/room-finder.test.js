import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ROOM_CAMPUS_KEY,
  ROOM_FAVORITES_KEY,
  findFreeRooms,
  loadRoomFinderCampus,
  loadRoomFavorites,
  personalBusyMap,
  personalBusySections,
  personalGapRanges,
  resolveRoomTarget,
  roomFavoriteKey,
  saveRoomFinderCampus,
  toggleRoomFavorite,
} from '../src/features/clean-mode/room-finder.js';

function memoryStorage() {
  const map = new Map();
  return {
    getItem(key) { return map.has(key) ? map.get(key) : null; },
    setItem(key, value) { map.set(key, String(value)); },
    removeItem(key) { map.delete(key); },
  };
}

test('resolveRoomTarget follows the two campus timetables', () => {
  const morning = new Date(2026, 11, 15, 8, 30);
  assert.deepEqual(resolveRoomTarget({ campus: '江安', mode: 'now', now: morning }), {
    section: 1, mode: 'now', label: '现在 · 第1节',
  });
  const breakTime = new Date(2026, 11, 15, 9, 5);
  assert.equal(resolveRoomTarget({ campus: '江安', mode: 'now', now: breakTime }).section, 2);
  assert.equal(resolveRoomTarget({ campus: '江安', mode: 'next', now: morning }).section, 2);
  assert.equal(resolveRoomTarget({ campus: '望江', mode: 'now', now: new Date(2026, 11, 15, 8, 30) }).section, 1);
  assert.equal(resolveRoomTarget({ campus: '江安', mode: 'now', now: new Date(2026, 11, 15, 23, 0) }).mode, 'closed');
  assert.deepEqual(resolveRoomTarget({ campus: '江安', mode: 'section', section: 5 }), {
    section: 5, mode: 'section', label: '第5节',
  });
});

test('findFreeRooms filters busy rooms and prioritizes favorites then seats', () => {
  const slotsWithBusy = (busySection) => [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]
    .map((section) => ({ section, busy: section === busySection }));
  const source = {
    building: { name: '一教', campusNumber: '03', buildingNumber: '01' },
    pack: {
      rooms: [
        { name: 'A101', seats: '30', slots: slotsWithBusy(5) },
        { name: 'A102', seats: '120', slots: slotsWithBusy(2) },
        { name: 'A103', seats: '60', slots: slotsWithBusy(5) },
      ],
    },
  };
  const favoriteKey = roomFavoriteKey({ campusNumber: '03', buildingNumber: '01', roomName: 'A101' });
  const rooms = findFreeRooms([source], { section: 2, favorites: [favoriteKey] });
  assert.deepEqual(rooms.map((room) => room.roomName), ['A101', 'A103']);
  assert.equal(rooms[0].favorite, true);
  const free = findFreeRooms([source], { section: 1, favorites: [favoriteKey] });
  assert.deepEqual(free.map((room) => room.roomName), ['A101', 'A102', 'A103']);
  assert.equal(free[0].favorite, true);
});

test('room favorites and campus choice round-trip through storage', () => {
  const storage = memoryStorage();
  const key = roomFavoriteKey({ campusNumber: '03', buildingNumber: '01', roomName: 'A101' });
  assert.deepEqual(loadRoomFavorites(storage), []);
  assert.deepEqual(toggleRoomFavorite(key, storage), [key]);
  assert.equal(storage.getItem(ROOM_FAVORITES_KEY), JSON.stringify([key]));
  assert.deepEqual(loadRoomFavorites(storage), [key]);
  assert.deepEqual(toggleRoomFavorite(key, storage), []);
  saveRoomFinderCampus('03', storage);
  assert.equal(storage.getItem(ROOM_CAMPUS_KEY), '03');
  assert.equal(loadRoomFinderCampus(storage), '03');
});


test('personal timetable busy sections and gaps merge into the room recommendation', () => {
  const courses = [
    { name: '高等数学', day: 1, section: 1, span: 2, classWeek: '111100000000000000000000' },
    { name: '大学物理', day: 1, section: 5, span: 2, classWeek: '000011110000000000000000' },
    { name: '不在今天', day: 2, section: 3, span: 2, classWeek: '111111111111111111111111' },
  ];
  const busy = personalBusyMap(courses, { weekNo: 1, day: 1, weekBitActive: (bits, week) => bits.charAt(week - 1) === '1' });
  assert.deepEqual(Array.from(busy.keys()), [1, 2]);
  assert.deepEqual(busy.get(1), ['高等数学']);
  assert.deepEqual(Array.from(personalBusySections(courses, { weekNo: 1, day: 1 })), [1, 2]);
  assert.deepEqual(personalGapRanges(new Set([1, 2])), [[3, 12]]);
  assert.deepEqual(personalGapRanges(new Set([1, 2, 5, 6])), [[3, 4], [7, 12]]);

  // 现在正在上第 1-2 节：推荐自动跳到下课后的空档第 3 节，而不是显示正在上课的节次。
  const morning = new Date(2026, 11, 15, 8, 30);
  assert.deepEqual(resolveRoomTarget({ campus: '江安', mode: 'now', now: morning, busySections: new Set([1, 2]) }), {
    section: 3, mode: 'now', label: '下课后 · 第3节',
  });
  // 下一节如果也有课，就继续跳到下一个空档。
  assert.equal(resolveRoomTarget({ campus: '江安', mode: 'next', now: morning, busySections: new Set([2, 3]) }).section, 4);
});
