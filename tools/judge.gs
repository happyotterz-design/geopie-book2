/**
 * 지오피 2 원고실: '안 고쳐도 돼요' 단추를 누른 결과를 이 시트에 적고, 사이트에 돌려줍니다.
 * 이 시트 하나만 읽고 씁니다.
 * @OnlyCurrentDoc
 */
function doGet() { return reply({ok: true, kept: state()}); }

function doPost(e) {
  let d; try { d = JSON.parse(e.postData.contents); } catch (x) { return reply({ok: false}); }
  if (!/^p\d{1,3}:\d{1,2}-\d{1,3}$/.test(d.key) || !['keep', 'undo'].includes(d.act)) return reply({ok: false});
  const lock = LockService.getScriptLock(); lock.waitLock(10000);
  try {
    const s = sheet(), now = Boolean(state()[d.key]);
    if (now !== (d.act === 'keep')) { // 이미 그 상태면 다시 적지 않습니다.
      if (s.getLastRow() > 20000) return reply({ok: false});
      s.appendRow([new Date(), d.act === 'keep' ? '안 고치기로 함' : '되돌림', text(d.who, 20), text(d.what, 120), text(d.key, 20)]);
      SpreadsheetApp.flush();
    }
    return reply({ok: true, kept: state()});
  } finally { lock.releaseLock(); }
}

function sheet() { return SpreadsheetApp.getActiveSpreadsheet().getSheets()[0]; }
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
