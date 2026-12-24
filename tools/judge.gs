/**
 * 지오피 2 원고실의 저장 프로그램입니다. 이 시트 하나만 읽고 씁니다.
 * 1) '안 고쳐도 돼요' 단추를 누른 결과: '판단 기록' 시트
 * 2) 방장이 공개한 재수정 요청: '재수정 요청' 시트 (없으면 스스로 만듭니다)
 * 3) 권장 피드백 후보: '권장 후보' 시트. 비밀번호가 맞을 때만 건네주고, 방장이 정한 결정과 메모를 적습니다.
 * 4) 방장이 '안 고치기로 한 피드백'을 봤다는 표시: '방장 확인' 시트 (없으면 스스로 만듭니다). 비밀번호가 맞을 때만 건네줍니다.
 * 방장 비밀번호는 프로젝트 설정 > 스크립트 속성의 '비밀번호'에만 적습니다(4자 이상). 이 코드에 적지 마세요.
 * @OnlyCurrentDoc
 */
function doGet() { return reply(all()); }
const all = () => ({ok: true, kept: state(), redo: redos()});

function doPost(e) {
  let d; try { d = JSON.parse(e.postData.contents); } catch (x) { return reply({ok: false}); }
  if (!d) return reply({ok: false});
  const keep = ['keep', 'undo'].includes(d.act) && /^p\d{1,3}:\d{1,2}-\d{1,3}$/.test(d.key);
  const lead = d.act === 'check' || ['open', 'close'].includes(d.act) && /^p\d{1,3}$/.test(d.id) && Number.isInteger(d.n) && d.n > 0 && d.n < 100;
  const pick = d.act === 'cands' || d.act === 'pick' && /^R\d{1,4}$/.test(d.key) && ['넣기', '빼기', ''].includes(d.v);
  const see = d.act === 'seen' || d.act === 'see' && /^p\d{1,3}:\d{1,2}-\d{1,3}$/.test(d.key) && typeof d.on === 'boolean';
  if (!keep && !lead && !pick && !see) return reply({ok: false});
  const lock = LockService.getScriptLock(); lock.waitLock(10000);
  try {
    if (keep) return judge(d);
    const why = refuse(d.pw); if (why) return reply({ok: false, why});
    if (d.act === 'cands') return reply({ok: true, cands: cands()});
    if (d.act === 'pick') return reply({ok: choose(d)});
    if (d.act === 'see') look(d);
    if (see) return reply({ok: true, ...seen()});
    if (d.act !== 'check') request(d);
    return reply(all());
  } finally { lock.releaseLock(); }
}

function judge(d) {
  const s = sheet(), now = Boolean(state()[d.key]);
  if (now !== (d.act === 'keep')) { // 이미 그 상태면 다시 적지 않습니다.
    if (s.getLastRow() > 20000) return reply({ok: false});
    s.appendRow([new Date(), d.act === 'keep' ? '안 고치기로 함' : '되돌림', text(d.who, 20), text(d.what, 120), text(d.key, 20)]);
    SpreadsheetApp.flush();
  }
  return reply(all());
}

/* 비밀번호가 맞으면 빈 값, 아니면 까닭을 돌려줍니다. 짧은 비밀번호도 되므로, 한 시간 안에 5번 틀리면 그 시간이 끝날 때까지 막습니다. */
function refuse(pw) {
  const right = PropertiesService.getScriptProperties().getProperty('비밀번호') || '';
  if (right.length < 4) return 'unset';
  const c = CacheService.getScriptCache(), [n, from] = (c.get('틀림') || '0 0').split(' ').map(Number), t = Date.now(), old = t - from > 3600000;
  if (!old && n >= 5) return 'wait';
  if (String(pw) === right) return '';
  c.put('틀림', old ? `1 ${t}` : `${n + 1} ${from}`, 3600);
  return 'wrong';
}

function request(d) {
  const last = (redos()[d.id] || []).pop(), on = Boolean(last && last.n === d.n);
  if (on === (d.act === 'open')) return;
  const book = SpreadsheetApp.getActiveSpreadsheet(); let s = book.getSheetByName('재수정 요청');
  if (!s) { s = book.insertSheet('재수정 요청', book.getSheets().length); s.appendRow(['누른 때', '공개', '원고', '몇 차 수정본', '번호']); s.setFrozenRows(1); }
  s.appendRow([new Date(), d.act === 'open' ? '공개' : '거둠', text(d.who, 20), d.n, text(d.id, 10)]);
  SpreadsheetApp.flush();
}
/* 원고마다 공개한 재수정 요청을 차례로 모읍니다. 거두면 마지막 공개가 없던 일이 됩니다. */
function redos() {
  const s = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('재수정 요청'), n = s ? s.getLastRow() - 1 : 0, out = {};
  if (n > 0) s.getRange(2, 1, n, 5).getValues().forEach(([day, act, , round, id]) => {
    if (!(day instanceof Date)) return;
    const l = out[id] = out[id] || [];
    if (act === '공개') l.push({n: Number(round), at: Utilities.formatDate(day, 'Asia/Seoul', 'yyyy-MM-dd HH:mm')}); else l.pop();
    if (!l.length) delete out[id];
  });
  return out;
}

/* 권장 후보. 칸: 후보 번호, 원고, 누구, 갈래, 코드, 위치, 지금 원고, 이렇게, 이유, 결정, 정한 때, 메모, 피드백 번호 */
const candSheet = () => SpreadsheetApp.getActiveSpreadsheet().getSheetByName('권장 후보');
function cands() {
  const s = candSheet(), n = s ? s.getLastRow() - 1 : 0;
  return n < 1 ? [] : s.getRange(2, 1, n, 13).getDisplayValues().filter(r => /^R\d+$/.test(r[0]))
    .map(([key, id, who, kind, code, where, now, fix, why, pick, , memo, done]) => ({key, id, who, kind, code, where, now, fix, why, pick, memo: memo.replace(/^'/, ''), done}));
}
function choose(d) {
  const s = candSheet(), n = s ? s.getLastRow() - 1 : 0; if (n < 1) return false;
  const i = s.getRange(2, 1, n, 1).getDisplayValues().findIndex(r => r[0] === d.key);
  if (i < 0 || s.getRange(i + 2, 13).getDisplayValue()) return false; // 이미 피드백으로 옮긴 것은 바꾸지 않습니다.
  s.getRange(i + 2, 10, 1, 3).setValues([[d.v, Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy-MM-dd HH:mm'), text(d.memo, 500)]]);
  SpreadsheetApp.flush(); return true;
}

function look(d) {
  const s0 = seen(); if (!(d.key in s0.at) || d.key in s0.seen === d.on) return;
  const book = SpreadsheetApp.getActiveSpreadsheet(); let s = book.getSheetByName('방장 확인');
  if (!s) { s = book.insertSheet('방장 확인', book.getSheets().length); s.appendRow(['누른 때', '표시', '원고', '번호']); s.setFrozenRows(1); }
  s.appendRow([new Date(), d.on ? '봤음' : '되돌림', text(d.who, 20), text(d.key, 20)]);
  SpreadsheetApp.flush();
}
/* at: 선생님이 마지막으로 누른 때, seen: 그 뒤에 방장이 본 때. 선생님이 되돌렸다가 다시 누르면 안 본 것이 됩니다. */
function seen() {
  const rows = (s, w) => { const n = s ? s.getLastRow() - 1 : 0; return n > 0 ? s.getRange(2, 1, n, w).getValues() : []; }, day = {}, at = {}, out = {};
  const show = d => Utilities.formatDate(d, 'Asia/Seoul', 'yyyy-MM-dd HH:mm');
  rows(sheet(), 5).forEach(([t, act, , , key]) => { if (act === '안 고치기로 함' && t instanceof Date) day[key] = t; else delete day[key]; });
  rows(SpreadsheetApp.getActiveSpreadsheet().getSheetByName('방장 확인'), 4).forEach(([t, act, , key]) => { if (act === '봤음' && t instanceof Date && key in day && t >= day[key]) out[key] = show(t); else delete out[key]; });
  Object.keys(day).forEach(k => at[k] = show(day[k]));
  return {at, seen: out};
}

function sheet() { const b = SpreadsheetApp.getActiveSpreadsheet(); return b.getSheetByName('판단 기록') || b.getSheets()[0]; }
/* 같은 요청은 마지막에 누른 것이 지금 상태입니다. */
function state() {
  const s = sheet(), n = s.getLastRow() - 1, kept = {};
  if (n > 0) s.getRange(2, 1, n, 5).getValues().forEach(([day, act, , , key]) => {
    if (act === '안 고치기로 함') kept[key] = day instanceof Date ? Utilities.formatDate(day, 'Asia/Seoul', 'yyyy-MM-dd') : ''; else delete kept[key];
  });
  return kept;
}
/* 수식으로 읽히지 않게 앞에 작은따옴표를 붙입니다. */
function text(v, n) { return "'" + String(v || '').replace(/[\r\n]+/g, ' ').slice(0, n); }
function reply(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
