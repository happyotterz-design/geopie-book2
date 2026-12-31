const view = document.getElementById('view');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const get = f => fetch('data/' + f, {cache: 'no-cache'}).then(r => { if (!r.ok) throw new Error(f); return r.json(); });
const day = d => d.slice(2).replaceAll('-', '. ');
let TIMES = {}, SPOTS = {}, CODES, SITE = {}, NOTICE = '', D, items, byId, FB, MAPS, PAGES = {}, TERMS = {}, people, chapters;

const last = m => { const d = m.uploads.at(-1), t = (m.revAt || []).at(-1); return t?.startsWith(d) ? t : d; }; // 시각을 알면 시각까지
/* 처리 칸이 '반영'으로 시작하면 고친 것입니다. 새 파일을 올린 뒤 아직 확인하지 않았으면 'new'입니다. */
const fixed = x => /^반영/.test(x.state);
const checked = f => [f.date, f.seen || '', ...f.items.flatMap(x => [x.added || '', x.done || ''])].sort().pop();
/* must0: 꼭 지켜야 하는 규칙이라 '안 고쳐도 돼요'가 없는 요청(본문 첫 줄을 질문으로 시작하기).
   나머지는 선생님이 보고 '안 고쳐도 돼요'를 누를 수 있습니다. 누른 결과는 구글 시트(SITE.judge)에 저장되어 모두에게 보입니다. */
let KEPT = {}; try { KEPT = JSON.parse(localStorage.getItem('kept')) || {}; } catch {}
const setKept = k => { KEPT = k || {}; try { localStorage.setItem('kept', JSON.stringify(KEPT)); } catch {} };
/* 방장이 공개한 재수정 요청: {p107: [{n: 몇 차 수정본을 보고, at: '2026-12-23 14:05'}]}. 저장 프로그램이 이 기능이 없는 옛 버전이면 null이고, 그때는 data/site.json의 redo를 봅니다. */
let REDO = null; try { REDO = JSON.parse(localStorage.getItem('redo')); } catch {}
const setStore = j => { setKept(j.kept); REDO = j.redo || null; try { localStorage.setItem('redo', JSON.stringify(REDO)); } catch {} };
const grave = x => x.kind === '필수' && /꼭 다시 써 주세요\.\n/.test(x.fix); // ‘이렇게’ 첫 줄이 이렇게 끝나면 중대한 오류로 강조합니다.
const unify = x => x.kind === '필수' && x.code === 'D-3' && /^[^\n]*꼭 (함께 적어|넣어) 주세요\.\n/.test(x.fix); // 책 전체에서 맞추기로 한 색인용 용어의 한자나 영어. 같은 분홍 상자로 보입니다.
const redraw0 = x => /^(반드시 해야 할 일|저희 그림을 쓰지 않으실 때만 할 일|출판사에 부탁하실 때만 할 일)/.test(x.must || ''); // 지도나 그림을 새로 그려야 할 때 꼭 해야 하는 세 가지가 붙은 요청
const must0 = x => x.code === 'D-1' && x.kind === '필수' || grave(x) || unify(x) || redraw0(x);
const kept = x => !fixed(x) && !must0(x) && x.key in KEPT;
const open = x => !fixed(x) && !kept(x);
function status(m) {
  const f = FB[m.id];
  if (!f) return {c: 'none', t: '피드백 준비 중', n: 0, d: 0};
  const n = f.items.length, d = f.items.filter(x => !open(x)).length;
  if (m.uploads.at(-1) > checked(f)) return {c: 'new', t: '수정본 확인 중', n, d};
  /* 필수, 확인, 권장이 모두 0개여야 '수정 완료'입니다(인형, 2026-12-26). 안 고쳐도 된다고 누른 것은 세지 않습니다. */
  if (!rest(m).length) return {c: 'done', t: '수정 완료', n, d};
  return {c: 'wait', t: asked2(m) ? `재수정 요청 ${rest(m).length}개` : `고칠 곳 ${n - d}개`, n, d};
}
const st = m => { const s = status(m); return `<span class="st ${s.c === 'wait' && asked2(m) ? 'redo' : s.c}">${s.t}</span>`; };
/* 책 번호는 분류표 순서에서 나옵니다. 챕터는 권마다 Ⅰ부터, 원고는 챕터마다 1부터.
   ref는 '1권 Ⅰ-3', full은 첫 줄 '3. 제목', 둘째 줄 '(지역) 이름'. 피드백 엑셀의 번호(tag, '장인형 1')는 내 원고 수정 화면과 원고 화면에만 씁니다. */
/* 제목은 모두 물음표 하나로 끝냅니다. '무슨 색일까?: 달빛 시리즈'처럼 물음표 뒤에 부제가 있으면 그대로 둡니다. */
const asked = t => /[?？]\s*[:：]/.test(t) ? t : t.trim().replace(/[?？!！.。\s]*$/, '') + '?';
const ROMAN = ['Ⅰ', 'Ⅱ', 'Ⅲ', 'Ⅳ', 'Ⅴ', 'Ⅵ', 'Ⅶ', 'Ⅷ', 'Ⅸ', 'Ⅹ', 'Ⅺ', 'Ⅻ'];
const part = c => ROMAN[chapters.filter(x => x.book === c.book).indexOf(c)];
const short = m => `${part(chapters.find(c => c.name === m.chapter))}-${m.k}`;
const ref = m => `${m.book}권 ${short(m)}`;
/* 닫는 따옴표 뒤에서 줄이 바뀌지 않게 붙임 글자(U+2060)를 넣습니다. */
const full = (m, t = m.title) => `<span class="tt">${m.k}. ${esc(t).replace(/([’”)」])(?=[가-힣])/g, '$1\u2060')}</span><span class="sub">${place(m)} <span class="by">${esc(m.author)}</span></span>`;
const place = m => m.place ? ` <span class="place">(${esc(m.place)})</span>` : '';
const tag = m => `${m.author} ${m.num}`;
const row = m => `<li><a class="row" href="#m-${m.id}"><b class="t">${full(m)}</b><span class="d small soft">${stampOf(last(m))}</span>${st(m)}</a></li>`;
const person = n => 'person-' + (people.indexOf(n) + 1);
const nameList = cur => `<ul class="names">${people.map(n => `<li><a href="#${person(n)}"${n === cur ? ' aria-current="page"' : ''}>${esc(n)} <span>${items.filter(m => m.author === n).length}편</span></a></li>`).join('')}</ul>`;

/* 지도: 태평양이 가운데 오도록 서경 30도에서 자릅니다. */
const wx = lon => (lon < -30 ? lon + 360 : lon) + 180, wy = lat => 85 - lat;
const kx = lon => (lon - 124.5) * Math.cos(Math.PI / 5) * 100, ky = lat => (38.8 - lat) * 100;
/* 시·도의 정식 이름. 한국 목록은 이 차례로 묶고, 전국을 다룬 원고는 맨 끝에 둡니다. */
const SIDO = {서울: '서울특별시', 부산: '부산광역시', 대구: '대구광역시', 인천: '인천광역시', 대전: '대전광역시', 울산: '울산광역시', 세종: '세종특별자치시', 경기: '경기도', 강원: '강원특별자치도', 충북: '충청북도', 충남: '충청남도', 전북: '전북특별자치도', 전남광주: '전남광주통합특별시', 경북: '경상북도', 경남: '경상남도', 제주: '제주특별자치도'};
const WHOLE = '대한민국 전역';
function setSido(r) {
  if (r.name === WHOLE) { r.sido = r.spot = WHOLE; return; }
  const [a, ...b] = r.name.split(' '), k = a === '광주' ? '전남광주' : Object.keys(SIDO).find(x => a === x || a === SIDO[x]);
  r.sido = SIDO[k] || a; r.spot = b.join(' ') || (a === '광주' ? a : ''); r.name = [r.sido, r.spot].filter(Boolean).join(' ');
}
/* 시·도별 목록: 같은 시·도 안에서는 책에 실리는 차례(권, 챕터, 번호)대로 */
function sidoList(ps, line) {
  const g = Object.fromEntries([...Object.values(SIDO), WHOLE].map(k => [k, new Map()]));
  for (const m of items) for (const r of m.regions) if (r.kr) { const l = g[r.sido] ??= new Map(); if (!l.has(r.spot)) l.set(r.spot, []); l.get(r.spot).push(m); }
  return Object.entries(g).filter(([, l]) => l.size).map(([k, l]) => `<li class="sido"><h3>${k}</h3><ul>${[...l].map(([s, ms]) => line(k === WHOLE ? '' : s || Object.keys(SIDO).find(x => SIDO[x] === k) + ' 전체', ms, ps.findIndex(p => p.names.includes(k === WHOLE ? k : [k, s].filter(Boolean).join(' ')) && ms.every(m => p.ms.includes(m))))).join('')}</ul></li>`).join('');
}
const sidoCount = () => [...Object.values(SIDO), WHOLE].map(k => [k, items.filter(m => m.regions.some(r => r.sido === k)).length]).filter(x => x[1]);
/* 지도에서 볼 책: 0 전체, 1 책 1, 2 책 2. 세계와 한국, 메인과 지도 탭이 같은 선택을 씁니다. */
let mapBook = 0;
const inBook = f => { const all = items; items = all.filter(m => !mapBook || m.book === mapBook); try { return f(); } finally { items = all; } };
const bookPick = () => `<div class="tabs" role="group" aria-label="책 고르기">${['전체', '책 1', '책 2'].map((t, i) => `<button data-mapbook="${i}" aria-pressed="${i === mapBook}">${t}</button>`).join('')}</div>`;
function places(kr) {
  const g = new Map();
  for (const m of items) for (const r of m.regions) if (!kr || r.kr) {
    const home = !kr && r.kr, name = home ? '대한민국' : r.name;
    const x = kr ? kx(r.lon) : wx(home ? 127.9 : r.lon), y = kr ? ky(r.lat) : wy(home ? 36.4 : r.lat), R = kr ? 13 : 3.2;
    let k = [...g.values()].find(p => !!p.home === home && Math.hypot(p.x - x, p.y - y) < R);
    if (!k) g.set(g.size, k = {x, y, home, names: [], ms: [], a: false});
    if (!k.names.includes(name)) k.names.push(name);
    if (!k.ms.includes(m)) k.ms.push(m);
    if (m.regionBy === 'A') k.a = true;
  }
  return [...g.values()];
}
/* half: e북 펼침면에서 왼쪽(0)과 오른쪽(1)으로 나눈 세계지도. 동경 155도에서 자릅니다. */
function mapSvg(kr, ps, plain, half) {
  const pins = ps.map((p, i) => { const r = kr ? 10 + Math.min(p.ms.length, 4) : half !== undefined ? 2 : plain ? 1.7 : 2.2 + Math.min(p.ms.length, 4) * .25;
    return `<g class="pin ${p.a || plain ? '' : 'e'}" data-i="${i}" data-ms="${p.ms.map(m => m.id).join(' ')}" data-names="${esc(p.names.join(', '))}"${p.home ? ' data-home="1"' : ''} tabindex="0" role="button" aria-label="${esc(p.names.join(', '))}, ${esc(p.ms.map(m => `${ref(m)} ${m.author}`).join(', '))}"><circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${r}" stroke-width="${kr ? 2.5 : .6}"/>${plain ? '' : `<text x="${p.x.toFixed(1)}" y="${(p.y + (kr ? 5 : 1)).toFixed(1)}" font-size="${kr ? 14 : 2.8}">${p.ms.length}</text>`}</g>`; }).join('');
  if (kr) { const isl = [[130.87, 37.5, '울릉도'], [131.87, 37.24, '독도']].map(([a, b, n]) => `<circle class="landp" cx="${kx(a)}" cy="${ky(b)}" r="3"/><text x="${kx(a)}" y="${ky(b) + 20}" font-size="13" text-anchor="middle" fill="currentColor">${n}</text>`).join('');
    return `<svg viewBox="80 10 550 575" role="group" aria-label="원고가 다루는 곳을 표시한 한국지도">${MAPS.korea.map(k => `<path class="landp" d="${k.d}"/>`).join('')}${isl}${pins}</svg>`; }
  return `<svg viewBox="${half ? 335 : 155} ${plain ? 14 : 8} ${half === undefined ? 360 : 180} ${plain ? 122 : 134}" role="group" aria-label="원고가 다루는 곳을 표시한 세계지도"><path class="landp" d="${MAPS.world}"/><path class="landp" transform="translate(360 0)" d="${MAPS.world}"/>${pins}</svg>`;
}

/* 규칙과 공지 글: [글자](#m-p141)이나 [글자](https://…)는 링크, **글자**는 굵게, 줄바꿈은 그대로 */
const rich = t => t.split(/(\[[^\]]+\]\((?:#[\w-]+|https:\/\/[^\s)]+)\))/).map((s, i) => { if (!(i % 2)) return link(s); const [, a, u] = s.match(/^\[(.+)\]\((.+)\)$/); return `<a href="${esc(u)}"${u[0] === '#' ? '' : ' target="_blank" rel="noopener"'}>${esc(a)}</a>`; }).join('').replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\n/g, '<br>');
/* 그림 번호 규칙의 설명과 예시. 규칙 문장은 codes.json에 있습니다. */
const CAPTION = '본문에서 한 군데라도 번호로 가리키면 그 원고의 사진, 그림, 표에 모두 번호를 붙입니다. 질문이나 답변에서만 가리키면 첫 쪽 자료에만 붙입니다. [번호를 붙인 원고 보기](#m-p141-fig2)';
/* 공지 본문: '1.'이나 '-'로 시작하는 줄은 들여쓴 목록, 그 아래 줄은 같은 항목, '▲'나 '>'로 시작하는 줄은 예시 상자, 빈 줄은 문단 나눔 */
function noticeBody(s) {
  let out = '', list = '', li = false, p = [];
  const flush = () => { if (p.length) { out += `<p>${rich(p.join('\n'))}</p>`; p = []; } };
  const close = () => { flush(); if (li) out += '</li>'; if (list) out += `</${list}>`; li = false; list = ''; };
  let gap = false;
  for (const raw of s.split('\n')) {
    const x = raw.trim(), m = x.match(/^(?:(\d+)[.)]|[-•])\s+(.*)$/);
    if (!x) { flush(); gap = true; continue; }
    if (m) { const k = m[1] ? 'ol' : 'ul'; flush(); if (list !== k) { close(); out += k === 'ol' ? `<ol start="${m[1]}">` : '<ul>'; list = k; } else out += '</li>'; out += '<li>'; li = true; p.push(m[2]); }
    else { if (gap && list && !/^\s/.test(raw)) close();
      if (/^[▲>]/.test(x)) { flush(); out += `<p class="form${x.startsWith('>>') ? ' key' : ''}">${rich(x.replace(/^>+\s*/, ''))}</p>`; } else p.push(x); }
    gap = false;
  }
  close(); return out;
}
/* 공지: notice.md에서 '## 2026-12-22 제목' 아래에 적은 글이 공지 하나입니다. 제목 앞에 [고정]을 쓰면 늘 맨 위에 있습니다. */
function noticeHtml() {
  const list = NOTICE.replace(/<!--[\s\S]*?-->/g, '').replaceAll('{지역 없는 원고}', items.filter(m => !m.written).length).split(/^## +/m).slice(1).map(t => { const [head, ...body] = t.trim().split('\n'), h = head.match(/^(\d{4}-\d\d-\d\d)?\s*(.*)$/); return {d: h[1] || '', pin: /^\[고정\]/.test(h[2]), hot: /^(\[고정\]\s*)?\[새 글\]/.test(h[2]), t: h[2].replace(/^(\[(고정|새 글)\]\s*)+/, ''), b: body.join('\n').trim()}; }).sort((a, b) => b.pin - a.pin);
  if (!list.length) return '<p class="soft">아직 올라온 공지가 없습니다.</p>';
  /* [새 글]이라고 적은 공지에만 날짜에서 7일 동안 NEW를 붙입니다. */
  const fresh = d => d && Date.now() - new Date(d + 'T00:00') < 7 * 864e5;
  const one = (x, i) => `<details class="post"${i ? '' : ' open'}><summary><h3>${esc(x.t)}</h3>${x.hot && fresh(x.d) ? '<b class="new">NEW</b>' : ''}${x.d ? `<time class="soft small">${day(x.d)}</time>` : ''}</summary><div>${noticeBody(x.b)}</div></details>`;
  return list.slice(0, 15).map(one).join('') + (list.length > 15 ? `<details class="old"><summary>지난 공지 ${list.length - 15}개</summary>${list.slice(15).map(x => one(x, 1)).join('')}</details>` : '');
}
/* 몇 차 수정인지는 피드백 뒤에 올린 수정본의 수입니다(tools/uploads.txt의 줄 수). */
const revs = m => m.revs || [];
const rest = (m, k) => (FB[m.id]?.items || []).filter(x => open(x) && (!k || x.kind === k));
/* 재수정 요청: 방장이 공개한 원고만 나옵니다. 권장만 남은 원고도 됩니다.
   끄거나, 다음 수정본이 올라오거나, 남은 피드백이 하나도 없으면 메인과 개별 안내사항에서 빠지고, 날짜 줄에는 남습니다. */
const redos = m => (REDO || SITE.redo)?.[m.id] || [];
const asked2 = m => { const q = redos(m).at(-1); return q && q.n === revs(m).length ? q : null; };
const redo = m => rest(m).length ? asked2(m) : null;
const counts = m => KINDS.filter(([k]) => rest(m, k).length).map(([k]) => `${k} ${rest(m, k).length}개`).join(', ');
const stage = m => status(m).c === 'new' ? 'new' : !rest(m).length ? 'done' : redo(m) ? 'redo' : revs(m).length ? 'left' : 'yet';
const STAGE = {yet: '아직 수정본 없음', new: '수정본 확인 중', left: '고칠 곳 남음', redo: '재수정 요청', done: '수정 완료'};
const stageText = m => STAGE[stage(m)];
const clock = at => { const [d, t] = at.split(' '), [h, n] = t.split(':'); return `${day(d)} ${h < 12 ? '오전' : '오후'} ${h % 12 || 12}:${n}`; };
const stampOf = at => at.includes(' ') ? clock(at) : day(at);
/* 피드백을 더하고 고친 시각(data/times.json). 엑셀의 날짜와 다르면 날짜만 씁니다. */
const timeOf = (x, k, d) => { const t = TIMES[x.key]?.[k]; return d && t?.startsWith(d) ? t : d; };
const addedAt = x => timeOf(x, 'a', x.added), doneAt = x => timeOf(x, 'd', x.done);
const leadTabs = on => `<div class="tabs">${[['', '수정본'], ['pick', '피드백 후보 고르기'], ['kept', '안 고치기로 한 피드백']].map(([v, s]) => `<a href="#lead${v && '-' + v}"${v === (on || '') ? ' aria-current="page"' : ''}>${s}${v === 'pick' ? todoTag(pend()) : ''}</a>`).join('')}</div>`;
/* 아직 정하지 않은 후보. 색인용 용어는 보류 중이라 세지 않습니다. 새 수정본에서 새로 보인 피드백이 여기에 올라옵니다. */
const pend = who => Array.isArray(CANDS) ? CANDS.filter(c => !c.pick && !c.done && tabOf(c) !== '색인용 용어' && (!who || c.who === who)) : [];
const todoTag = l => l.length ? ` <b class="todo">정할 것 ${l.length}</b>` : '';
/* 방장 탭(#lead): 올라온 수정본을 새것부터 모두 보고, 원고마다 재수정 요청을 공개하거나 거둡니다.
   비밀번호를 넣어야 열립니다. 비밀번호는 저장 프로그램이 확인하고 사이트에는 적지 않습니다. */
let leadPw = ''; try { leadPw = sessionStorage.getItem('lead') || ''; } catch {}
const setPw = v => { leadPw = v; try { v ? sessionStorage.setItem('lead', v) : sessionStorage.removeItem('lead'); } catch {} };
const upAt = m => m.revAt || revs(m), when = at => at.includes(' ') ? clock(at) : `${day(at)} <span class="soft small">시간 모름</span>`;
const WHY = {wrong: '비밀번호가 맞지 않습니다.', wait: '비밀번호를 여러 번 틀려서 잠시 막아 두었습니다. 한 시간 뒤에 다시 해 주세요.', unset: '저장 프로그램에 아직 비밀번호가 정해지지 않았습니다. 4자 이상으로 정해 주세요.'};
/* 재수정 요청을 한꺼번에: 남은 피드백이 있는 원고만 대상입니다. 누르면 어느 원고인지 먼저 보여 주고, 한 번 더 눌러야 저장합니다. */
let redoAsk = '', redoSoft = true, redoRun = '';
const redoable = l => l.filter(m => rest(m).length), softOnly = m => rest(m).every(x => x.kind === '권장');
const redoPick = l => redoAsk === 'close' ? l.filter(redo) : redoable(l).filter(m => !asked2(m) && (redoSoft || !softOnly(m)));
function allRedo(l) {
  const can = redoable(l), on = can.filter(asked2).length, full = can.length && on === can.length, go = redoPick(l), soft = redoable(l).filter(m => !asked2(m) && softOnly(m)).length;
  return `<div class="allredo tg"><button type="button" role="switch" aria-checked="${!!full}" aria-label="재수정 요청 전체 공개" data-redoall="ask"><i></i>재수정 요청 전체 공개</button> <span>남은 피드백이 있는 원고 ${can.length}편 가운데 ${on}편 공개 중</span>
  ${redoAsk ? `<div class="sure"><p><strong>${go.length ? `${go.length}편을 ${redoAsk === 'open' ? '공개할까요' : '모두 끌까요'}?` : '켤 원고가 없습니다.'}</strong></p>${go.length ? `<ul>${go.map(m => `<li>${esc(tag(m))}번 <span class="soft small">${KINDS.filter(([k]) => rest(m, k).length).map(([k]) => `${k} ${rest(m, k).length}`).join(', ')}</span></li>`).join('')}</ul>` : ''}
  ${redoAsk === 'open' && soft ? `<p><label><input type="checkbox" data-redosoft${redoSoft ? ' checked' : ''}> 권장만 남은 원고 ${soft}편도 함께 공개하기</label></p>` : ''}
  <p>${redoAsk === 'open' ? '공개하면 바로 메인과 그 선생님 화면에 나옵니다.' : '끄면 메인과 그 선생님 화면에서 바로 사라집니다.'}</p><div class="picks">${go.length ? `<button type="button" class="btn yes" data-redoall="go">${go.length}편 ${redoAsk === 'open' ? '공개하기' : '끄기'}</button>` : ''}<button type="button" class="btn" data-redoall="no">취소</button></div></div>` : ''}<p role="status">${redoRun}</p></div>`;
}
/* 메인의 '수정 완료한 원고' 칸을 보일지는 방장이 정합니다. 저장 프로그램을 바꾸지 않으려고, 원고 번호로 쓰지 않는 p999를 재수정 요청처럼 켜고 끕니다. */
const DONE_ID = 'p999', showDone = () => !!REDO?.[DONE_ID]?.length;
const doneSwitch = () => `<div class="allredo tg"><button type="button" role="switch" aria-checked="${showDone()}" data-donebox><i></i>메인에 ‘수정 완료한 원고’ 보이기</button> <span role="status">지금 ${items.filter(m => stage(m) === 'done').length}편, ${showDone() ? '보이는 중' : '숨김'}</span></div>`;
const leadList = () => items.filter(m => revs(m).length).sort((a, b) => upAt(b).at(-1).localeCompare(upAt(a).at(-1)) || people.indexOf(a.author) - people.indexOf(b.author) || a.num - b.num);
const setRedo = (m, on) => ask({act: on ? 'open' : 'close', id: m.id, n: revs(m).length, who: `${m.author} ${m.num}`, pw: leadPw});
/* 표의 묶음: 재수정 요청이 꺼진 원고, 켜진 원고, 수정 완료(인형, 2026-12-26). 묶음 안에서는 최근에 올린 것부터입니다.
   스위치를 누르면 줄이 튀지 않게 leadKeep에 적어 둔 자리를 지키고, 다른 탭에 다녀오거나 새로 고치면 옮깁니다. */
const GROUPS = [['off', '재수정 요청이 꺼진 원고'], ['on', '재수정 요청이 켜진 원고'], ['done', '수정 완료한 원고']];
let leadKeep = null; addEventListener('hashchange', () => { if (location.hash !== '#lead') leadKeep = null; });
const groupOf = m => leadKeep?.[m.id] || (stage(m) === 'done' ? 'done' : redo(m) ? 'on' : 'off');
const keepRows = () => { leadKeep = Object.fromEntries(leadList().map(m => [m.id, groupOf(m)])); };
function leadView() {
  if (!leadPw) return `<section class="wrap"><h1>방장 모드</h1><form id="leadform"><label for="leadpw">비밀번호를 넣어 주세요.</label> <input id="leadpw" type="password" autocomplete="off" required> <button class="btn">확인</button> <span role="status">${REDO ? '' : '저장 프로그램에 연결하지 못했습니다. 잠시 뒤에 새로고침해 주세요.'}</span></form></section>`;
  const l = leadList();
  const names = new Set(l.map(m => m.author)).size;
  const line = m => { const q = redo(m), f = FB[m.id]?.items || [], left = rest(m).length;
    return `<tr><th scope="row"><a href="#${person(m.author)}-${m.id}">${esc(tag(m))}번</a><span class="soft small">${esc(m.title)}</span></th>
    <td><ul>${upAt(m).map((d, i) => `<li><b>${i + 1}차</b> ${when(d)}</li>`).reverse().join('')}</ul></td>
    <td>고친 것 <b>${f.filter(fixed).length}개</b><br>${stageText(m)}</td>
    <td class="left">${KINDS.map(([k, , c]) => `<span class="${c}${rest(m, k).length ? '' : ' zero'}">${k} <b>${rest(m, k).length}</b></span>`).join('')}${(n => n ? `<a class="todo" href="#lead-pick" data-todo="${esc(tag(m))}">새 후보 ${n}개 고르기</a>` : '')(pend(tag(m)).length)}</td>
    <td class="tg">${left ? `<button type="button" role="switch" aria-checked="${!!q}" aria-label="${esc(tag(m))}번 재수정 요청 공개" data-redo="${m.id}"><i></i>${q ? '공개 중' : '공개 안 함'}</button><span role="status">${q ? clock(q.at) : ''}</span>` : '<span class="soft">남은 피드백이 없어 요청할 것이 없습니다.</span>'}</td></tr>`; };
  return `<section class="wrap"><h1>방장</h1>${leadTabs()}<p>피드백을 받은 뒤 수정본을 올린 사람은 <strong>${names}명</strong>, 원고는 <strong>${l.length}편</strong>입니다. 재수정 요청이 꺼진 원고, 켜진 원고, 수정 완료한 원고 순서이고, 그 안에서는 최근에 올린 것부터 나옵니다. 스위치를 누른 원고는 화면을 다시 열 때 자리가 옮겨집니다.</p>
  ${pend().length ? `<p>새 수정본에서 새로 보인 피드백 가운데 아직 정하지 않은 후보가 <strong>${pend().length}개</strong> 있습니다. 표의 ‘새 후보 고르기’를 누르면 넣을지 뺄지 정할 수 있습니다.</p>` : ''}
  <p>‘재수정 요청 공개’를 켜면 켠 날짜, 시간과 함께 메인의 재수정 요청과 그 선생님의 ‘내 원고 수정’ 화면에 나옵니다. 권장만 남은 원고도 요청할 수 있습니다. 끄면 사라지고, 다음 수정본이 올라오거나 남은 피드백이 0개가 되면 저절로 내려갑니다.</p>
  ${l.length ? allRedo(l) : ''}${doneSwitch()}
  ${l.length ? `<div class="board lead"><table><thead><tr><th scope="col">원고</th><th scope="col">수정본 올린 시간</th><th scope="col">상태</th><th scope="col">남은 피드백</th><th scope="col">재수정 요청 공개</th></tr></thead>${GROUPS.map(([g, t]) => { const q = l.filter(m => groupOf(m) === g); return q.length ? `<tbody class="${g}"><tr class="grp"><th colspan="5" scope="rowgroup">${t} <b>${q.length}편</b></th></tr>${q.map(line).join('')}</tbody>` : ''; }).join('')}</table></div>` : '<p class="soft">아직 올라온 수정본이 없습니다.</p>'}</section>`;
}
/* 권장 후보 고르기(#lead-pick): 피드백으로 넣을지 아직 정하지 않은 후보를 하나씩 보고 정합니다.
   후보는 비공개 시트의 '권장 후보'에만 있고, 비밀번호가 맞을 때 저장 프로그램이 건네줍니다. 이 저장소에는 넣지 않습니다. */
/* 이유가 이 말로 시작하면 취향 차이뿐인 후보입니다. */
const SKIP = '[빼도 됨]', skipTag = c => c.skip ? ' <span class="kind skip">빼도 됨</span>' : '';
const mustTag = c => asOf(tabOf(c)) === '필수' ? ' <span class="kind must">필수 후보</span>' : '';
let CANDS = null, candAt = '', asList = false, candShow = '', candWho = '', candKind = '', candTab = '맞춤법';
/* 후보의 탭과, 넣으면 되는 종류. 갈래가 맞춤법도 색인용 용어도 아니면(어색한 문장, 내용 견해) 맥락입니다. */
const TABS = {'맞춤법': ['확인', '맞춤법과 띄어쓰기입니다. 넣으면 <strong>확인</strong>으로 올라갑니다.'], '맥락': ['권장', '어색한 문장과 내용에 대한 견해입니다. 넣으면 <strong>권장</strong>으로 올라갑니다.'], '색인용 용어': ['필수', '원고 끝에 색인용 용어 설명을 꼭 넣어 달라는 후보입니다. 넣으면 <strong>필수</strong>로 올라갑니다.'], '이미 색인에 있는 단어': ['필수', '다른 선생님이 색인에 올린 단어를 볼드로 표시하고 그 설명을 그대로 쓰시라고 권하는 후보입니다. 지금 있는 <strong>필수</strong> 피드백의 글을 이 글로 바꿉니다.']};
const tabOf = c => c.kind !== '맥락' && TABS[c.kind] ? c.kind : '맥락', inTab = c => tabOf(c) === candTab, asOf = t => TABS[t][0], into = k => k + (k === '필수' ? '로' : '으로');
const PICKS = [['', '정하지 않음'], ['넣기', '넣기로 함'], ['빼기', '빼기로 함']];
let saves = Promise.resolve(), saving = 0, saved = 0, saveSay = '';
const savingText = () => saveSay || (saving ? `${saving}개 저장하는 중입니다. 잠시 창을 닫지 마세요.` : saved ? '모두 저장했습니다.' : '');
const candList = () => CANDS.filter(c => inTab(c) && c.pick === candShow && (!candWho || c.who.startsWith(candWho + ' ')) && (!candKind || (candKind === '빼도 됨' ? c.skip : c.kind === candKind)));
function pickView() {
  if (!leadPw) return leadView();
  const top = `<section class="wrap pick"><h1>방장</h1>${leadTabs('pick')}`;
  if (!Array.isArray(CANDS)) return `${top}<p role="status">${CANDS || '후보를 불러오는 중입니다.'}</p></section>`;
  const l = candList(), at = Math.max(0, l.findIndex(c => c.key === candAt)), c = l[at], mine = CANDS.filter(inTab), n = v => mine.filter(x => x.pick === v).length, as = asOf(candTab);
  if (c) candAt = c.key;
  const opts = (all, vals, cur) => `<option value="">${all}</option>${vals.map(v => `<option${v === cur ? ' selected' : ''}>${esc(v)}</option>`).join('')}`;
  const m = c && byId[c.id], [fix, ...box] = c ? c.fix.split('\n\n') : [], x = c && {where: c.where, now: c.now, fix, must: box.join('\n').trim(), why: c.why, code: c.code, kind: as};
  return `${top}<p>후보를 하나씩 보고 피드백에 넣을지 정하는 곳입니다. 여기 있는 후보는 방장만 볼 수 있고, ‘넣기’로 정한 것만 나중에 선생님 화면에 올라갑니다.</p>
  <div class="tabs">${Object.keys(TABS).map(v => `<button type="button" data-tab="${v}" aria-pressed="${v === candTab}">${v} ${CANDS.filter(c => tabOf(c) === v).length}${todoTag(pend().filter(c => tabOf(c) === v))}</button>`).join('')}</div>
  <p>${TABS[candTab][1]} ${mine.length}개 가운데 <strong>${mine.length - n('')}개</strong>를 정했습니다. <span id="saving" role="status">${savingText()}</span> <button type="button" class="again" data-again>후보 새로 불러오기</button></p>
  <div class="tabs">${PICKS.map(([v, s]) => `<button type="button" data-show="${v}" aria-pressed="${v === candShow}">${s} ${n(v)}</button>`).join('')}</div>
  <div class="pickby"><label>선생님 <select data-by="who">${opts('모두', people.filter(p => mine.some(x => x.who.startsWith(p + ' '))), candWho)}</select></label> ${candTab !== '맥락' ? '' : `<label>갈래 <select data-by="kind">${opts('모두', [...new Set(mine.map(x => x.kind)), ...(mine.some(x => x.skip) ? ['빼도 됨'] : [])], candKind)}</select></label>`} <div class="tabs">${[['', '하나씩'], ['list', '목록']].map(([v, s]) => `<button type="button" data-mode="${v}" aria-pressed="${!!v === asList}">${s}</button>`).join('')}</div></div>
  ${c && asList ? pickRows(l) : !c ? `<p class="soft">${!mine.length ? '아직 올라온 후보가 없습니다.' : candShow || candWho || candKind ? '여기에 해당하는 후보가 없습니다.' : '모두 정했습니다.'}</p>` : `<article data-key="${esc(c.key)}"><p class="small soft">${at + 1} / ${l.length} · ${esc(c.key)}</p>
  <h2>${esc(c.who)}번 <span class="kind">${esc(c.kind)}</span>${mustTag(c)}${skipTag(c)}</h2><p>${m ? `<a href="#m-${m.id}" target="_blank" rel="noopener">${esc(asked(m.title))}</a>` : ''}<br><span class="soft">${esc(c.where)}</span></p>
  <p><button type="button" class="btn" data-seek="${esc(c.key)}">원고에서 이 문장 보기</button></p>
  ${askBody(x, m)}
  <p class="memo"><label for="memo">고쳐서 넣고 싶으면 여기에 적어 주세요. (안 적어도 됩니다)</label><textarea id="memo" rows="2" maxlength="500"${c.done ? ' disabled' : ''}>${esc(c.draft ?? c.memo)}</textarea></p>
  ${c.done ? `<p>피드백 ${esc(c.done)}번으로 이미 넣었습니다.</p>` : `<div class="picks"><button type="button" class="btn yes" data-pick="넣기" aria-pressed="${c.pick === '넣기'}">${into(as)} 넣기</button><button type="button" class="btn" data-pick="빼기" aria-pressed="${c.pick === '빼기'}">빼기</button>${c.pick ? '<button type="button" class="btn" data-pick="">정하지 않은 것으로 되돌리기</button>' : ''}</div>`}
  <div class="picks"><button type="button" class="btn" data-step="-1"${at ? '' : ' disabled'}>이전</button><button type="button" class="btn" data-step="1"${at < l.length - 1 ? '' : ' disabled'}>다음</button></div></article>`}</section>`;
}
/* 고르는 동안 화면이 맨 위로 튀지 않게, 보던 높이를 그대로 둡니다. */
const drawPick = () => { const y = scrollY; view.innerHTML = pickView(); bySentence(); scrollTo(0, y); wholePick(); };
/* 후보의 '지금' 칸도 원고를 불러온 뒤 문장 전체로 바꿉니다. 적던 메모는 건드리지 않습니다. */
function wholePick() {
  const c = Array.isArray(CANDS) && CANDS.find(c => c.key === candAt), m = c && byId[c.id]; if (!m || PAGES[m.id]) return;
  loadPage(m).then(() => { const p = view.querySelector(`article[data-key="${c.key}"] .ba>div`); if (!p || !PAGES[m.id]) return;
    const t = document.createElement('div'); t.innerHTML = askBody({where: c.where, now: c.now, fix: c.fix.split('\n\n')[0], code: c.code, kind: ''}, m); p.replaceWith(t.querySelector('.ba>div')); });
}
/* 후보의 문장을 원고 화면에서 보여 주고, 아래 칸에서 바로 정하거나 고르던 자리로 돌아갑니다. */
let SEEK = null;
function showSeek() {
  const {c} = SEEK, x = {now: c.now, fix: c.fix, where: c.where, code: '', kind: ''}, root = view.querySelector('.sheets'), as = asOf(tabOf(c)); if (!root) return;
  const hits = findText(lines(root), x), marks = hits.length ? hits.reverse().flatMap(h => paint(h, 'seek')[0]).reverse() : [...new Set([...findBlock(root, x), ...(spots(x, root).els || [])].filter(Boolean))].slice(0, 1);
  if (!hits.length) marks.forEach(e => e.classList.add('seekbox'));
  view.querySelectorAll('.sheet img').forEach(e => e.loading = 'eager');
  const [a, b] = pair(c.now, c.fix, false);
  view.insertAdjacentHTML('beforeend', `<aside class="seekbar"><p class="small"><b>${esc(c.who)}번</b> ${esc(c.kind)}${mustTag(c)} · ${esc(c.where)}${skipTag(c)}${hits.length ? '' : marks.length ? '<br>글자가 똑같은 문장을 찾지 못해 가까운 자리를 보여 드립니다.' : '<br>원고에서 이 문장을 찾지 못했습니다.'}</p><p><span class="soft">지금</span> ${a}</p><p><span class="soft">이렇게</span> ${b.replace(/\n/g, '<br>')}</p><div class="picks">${c.done ? '' : `<button type="button" class="btn yes" data-seekpick="넣기">${into(as)} 넣기</button><button type="button" class="btn" data-seekpick="빼기">빼기</button>`}<button type="button" class="btn" data-back>고르던 곳으로 돌아가기</button></div></aside>`);
  if (marks[0]) { const go = () => { if (!marks[0].isConnected) return; const r = marks[0].getBoundingClientRect(), free = innerHeight - headH() - view.querySelector('.seekbar').offsetHeight; scrollTo(0, r.top + scrollY - headH() - Math.max(60, (free - r.height) / 2)); }; go(); setTimeout(go, 400); }
}
view.addEventListener('click', e => { const b = e.target.closest('.seekbar button'); if (!b) return;
  const {c} = SEEK;
  if (b.dataset.seekpick) { const l = candList(), i = l.indexOf(c); if (!asList) candAt = (l[i + 1] || l[i - 1] || c).key; savePick(c, b.dataset.seekpick, (c.draft ?? c.memo).trim()); }
  location.hash = 'lead-pick'; });
async function loadCands() {
  await saves; saveSay = '';
  /* 후보에 새 그림이 있을 수 있어 그림 목록도 함께 새로 받습니다. */
  const [res, dr] = await Promise.all([ask({act: 'cands', pw: leadPw}), get('drawn.json').catch(() => null)]); if (dr) DRAWN = dr;
  if (res?.why === 'wrong') setPw('');
  CANDS = Array.isArray(res?.cands) ? res.cands.filter(c => byId[c.id]).map(c => ({...c, skip: c.why.startsWith(SKIP), why: c.why.replace(SKIP, '').trim()})) : WHY[res?.why] || (res ? '저장 프로그램에 후보를 불러오는 기능이 아직 없습니다. 새 버전으로 바꾸면 여기에 나옵니다.' : '불러오지 못했습니다. 잠시 뒤에 새로고침해 주세요.');
  if (location.hash === '#lead-pick') { drawPick(); setLead(); }
  if (location.hash === '#lead') { const y = scrollY; view.innerHTML = leadView(); bySentence(); setLead(); scrollTo(0, y); }
}
view.addEventListener('click', e => { const b = e.target.closest('[data-todo]'); if (!b) return; const l = pend(b.dataset.todo); candShow = candKind = ''; candWho = b.dataset.todo.split(' ')[0]; candTab = tabOf(l[0]); candAt = l[0].key; });
function savePick(c, v, memo) {
  const was = {pick: c.pick, memo: c.memo}; delete c.draft; c.pick = v; c.memo = memo; saving++; saveSay = '';
  saves = saves.then(async () => {
    const res = leadPw ? await ask({act: 'pick', key: c.key, v, memo, pw: leadPw}) : null; saving--; saved++;
    if (!res?.ok) { Object.assign(c, was); saveSay = `${c.key}(${c.who}번)을 저장하지 못했습니다. ${WHY[res?.why] || '잠시 뒤에 다시 눌러 주세요.'}`; if (res?.why === 'wrong') setPw(''); }
    if (location.hash !== '#lead-pick') return;
    if (!res?.ok) return res?.why === 'wrong' ? redraw() : drawPick();
    const e = document.getElementById('saving'); if (e) e.textContent = savingText();
  });
}
/* 목록으로 보기: 여러 개를 골라 한꺼번에 정합니다. 이미 피드백으로 옮긴 것은 고를 수 없습니다. */
const shots = t => { const l = [...t.matchAll(/([^\n]+?): (https:\/\/\S+)$/gm)].map(u => shot(u[2], esc(u[1]))).filter(Boolean); return l.length ? `<div class="shots">${l.join('')}</div>` : ''; };
function pickRows(l) {
  const bar = `<div class="picks bulk"><label><input type="checkbox" data-every> 모두 고르기</label><button type="button" class="btn yes" data-bulk="넣기" disabled>고른 것 ${into(asOf(candTab))} 넣기</button><button type="button" class="btn" data-bulk="빼기" disabled>고른 것 빼기</button>${candShow ? '<button type="button" class="btn" data-bulk="" disabled>고른 것 되돌리기</button>' : ''}<span role="status" class="chosen"></span></div>`;
  return `${bar}<ul class="cands">${l.map(c => { const [a, b] = pair(c.now, c.fix, false);
    return `<li><input type="checkbox" value="${esc(c.key)}" aria-label="${esc(`${c.key} ${c.who}번`)}"${c.done ? ' disabled' : ''}><div><p class="small"><b>${esc(c.who)}번</b> ${esc(c.kind)}${mustTag(c)} · ${esc(c.where)}${skipTag(c)}</p><p><span class="soft">지금</span> ${a}</p><p><span class="soft">이렇게</span> ${b.replace(/\n/g, '<br>')}</p>${shots(c.fix)}<p class="small soft">${esc(c.why).replace(/\n/g, '<br>')}${c.memo ? `<br>메모: ${esc(c.memo)}` : ''}</p><button type="button" data-see="${esc(c.key)}">하나씩 보기로 열기</button> <button type="button" data-seek="${esc(c.key)}">원고에서 이 문장 보기</button></div></li>`; }).join('')}</ul>`;
}
function countPicked() {
  const on = view.querySelectorAll('.cands input:checked').length, all = view.querySelector('[data-every]'), can = view.querySelectorAll('.cands input:enabled').length;
  view.querySelectorAll('[data-bulk]').forEach(b => b.disabled = !on); view.querySelector('.chosen').textContent = on ? `${on}개를 골랐습니다.` : '';
  all.checked = on > 0 && on === can; all.indeterminate = on > 0 && on < can;
}
view.addEventListener('change', e => { if (!e.target.closest('.pick') || e.target.type !== 'checkbox') return;
  if ('every' in e.target.dataset) view.querySelectorAll('.cands input:enabled').forEach(x => x.checked = e.target.checked);
  countPicked(); });
view.addEventListener('change', e => { const by = e.target.dataset.by; if (!by) return; if (by === 'who') candWho = e.target.value; else candKind = e.target.value; candAt = ''; drawPick(); view.querySelector(`[data-by=${by}]`).focus(); });
view.addEventListener('click', async e => {
  const b = e.target.closest('.pick [data-show],.pick [data-step],.pick [data-pick],.pick [data-mode],.pick [data-tab],.pick [data-seek],.pick [data-again],.pick [data-see],.pick [data-bulk]'); if (!b) return;
  if ('again' in b.dataset) { b.disabled = true; b.textContent = '불러오는 중입니다.'; return loadCands(); }
  if ('seek' in b.dataset) { const c = CANDS.find(c => c.key === b.dataset.seek), memo = document.getElementById('memo'); if (memo) c.draft = memo.value; if (!asList) candAt = c.key; SEEK = {c, y: scrollY, on: [...view.querySelectorAll('.cands input:checked')].map(x => x.value)}; location.hash = `m-${c.id}`; return; }
  if ('tab' in b.dataset) { candTab = b.dataset.tab; candKind = candAt = ''; if (candWho && !CANDS.some(c => inTab(c) && c.who.startsWith(candWho + ' '))) candWho = ''; return drawPick(); }
  if ('mode' in b.dataset) { asList = b.dataset.mode === 'list'; return drawPick(); }
  if ('see' in b.dataset) { candAt = b.dataset.see; asList = false; drawPick(); return view.querySelector('.pick article').scrollIntoView(); }
  if ('bulk' in b.dataset) { const on = new Set([...view.querySelectorAll('.cands input:checked')].map(x => x.value)); CANDS.filter(c => on.has(c.key)).forEach(c => savePick(c, b.dataset.bulk, c.memo)); return drawPick(); }
  if ('show' in b.dataset) { candShow = b.dataset.show; candAt = ''; return drawPick(); }
  const l = candList(), i = l.findIndex(c => c.key === candAt), c = l[i];
  if ('step' in b.dataset) { candAt = l[i + +b.dataset.step].key; return drawPick(); }
  /* 저장을 기다리지 않고 바로 다음 후보를 보여 주고, 저장은 뒤에서 누른 차례대로 합니다. 저장하지 못한 것은 되돌리고 알려 줍니다. */
  candAt = (l[i + 1] || l[i - 1] || c).key; savePick(c, b.dataset.pick, document.getElementById('memo').value.trim()); drawPick(); });
addEventListener('beforeunload', e => { if (saving || looking) e.preventDefault(); });
const ask = body => fetch(SITE.judge, {method: 'POST', body: JSON.stringify(body)}).then(r => r.json()).catch(() => null);
view.addEventListener('submit', async e => { if (e.target.id !== 'leadform') return; e.preventDefault();
  const b = e.target.querySelector('button'), say = e.target.querySelector('[role=status]'), pw = document.getElementById('leadpw').value;
  b.disabled = true; say.textContent = '확인하는 중입니다.';
  const res = await ask({act: 'check', pw});
  if (res?.ok) { setPw(pw); setStore(res); return redraw(); }
  b.disabled = false; say.textContent = WHY[res?.why] || '확인하지 못했습니다. 잠시 뒤에 다시 해 주세요.'; });
view.addEventListener('click', async e => {
  const b = e.target.closest('[data-redo]'); if (!b) return;
  keepRows(); redoRun = ''; const m = byId[b.dataset.redo], say = b.nextElementSibling, was = say.innerHTML; b.disabled = true; say.textContent = '저장하는 중입니다.';
  const res = await setRedo(m, !asked2(m));
  if (res?.ok) { setStore(res); await redraw(); view.querySelector(`[data-redo="${m.id}"]`)?.focus({preventScroll: true}); return; }
  if (res?.why === 'wrong') { setPw(''); return redraw(); }
  b.disabled = false; say.innerHTML = `${WHY[res?.why] || '저장하지 못했습니다. 잠시 뒤에 다시 눌러 주세요.'}<br>${was}`; });
view.addEventListener('click', async e => {
  const b = e.target.closest('[data-donebox]'); if (!b) return; const say = b.nextElementSibling; b.disabled = true; say.textContent = '저장하는 중입니다.';
  const res = await ask({act: showDone() ? 'close' : 'open', id: DONE_ID, n: 1, who: '메인의 수정 완료 칸', pw: leadPw});
  if (res?.ok) { setStore(res); await redraw(); view.querySelector('[data-donebox]')?.focus({preventScroll: true}); return; }
  if (res?.why === 'wrong') { setPw(''); return redraw(); }
  b.disabled = false; say.textContent = WHY[res?.why] || '저장하지 못했습니다. 잠시 뒤에 다시 눌러 주세요.'; });
view.addEventListener('change', e => { if ('redosoft' in e.target.dataset) { redoSoft = e.target.checked; redraw(); } });
view.addEventListener('click', async e => {
  const b = e.target.closest('[data-redoall]'); if (!b) return; const l = leadList(), act = b.dataset.redoall;
  if (act !== 'go') { redoRun = ''; redoAsk = act === 'no' || redoAsk ? '' : b.getAttribute('aria-checked') === 'true' ? 'close' : 'open'; return redraw(); }
  const go = redoPick(l), on = redoAsk === 'open', say = view.querySelector('.allredo>[role=status]'); let n = 0, why = '';
  view.querySelectorAll('.tg button,.tg input').forEach(x => x.disabled = true);
  for (const m of go) { say.textContent = `저장하는 중입니다. ${n + 1} / ${go.length}`; const res = await setRedo(m, on); if (!res?.ok) { why = res?.why || 'net'; break; } setStore(res); n++; }
  leadKeep = null; redoAsk = ''; redoRun = why ? `${n}편만 저장했습니다. ${WHY[why] || '나머지는 저장하지 못했습니다. 잠시 뒤에 다시 눌러 주세요.'}` : `${n}편을 ${on ? '공개했습니다.' : '껐습니다.'}`;
  if (why === 'wrong') setPw(''); redraw(); });
/* '방장 모드'를 누르면 비밀번호를 묻고, 맞으면 메뉴에 방장 탭이 생기고 단추가 '로그아웃'으로 바뀝니다.
   로그아웃하면 이 기기에 둔 비밀번호를 지우고, 함께 열어 둔 다른 창도 잠급니다. */
const leadBtn = document.getElementById('leadmode');
function setLead() { leadBtn.textContent = leadPw ? '로그아웃' : '방장 모드'; document.querySelector('nav a[href="#lead"]').hidden = !leadPw; }
function logout() { setPw(''); CANDS = null; setLead(); if (location.hash.startsWith('#lead')) location.hash = 'home'; }
setLead();
leadBtn.addEventListener('click', () => { if (leadPw) { logout(); try { localStorage.setItem('leadout', Date.now()); } catch {} } else if (location.hash === '#lead') document.getElementById('leadpw')?.focus(); else location.hash = 'lead'; });
addEventListener('storage', e => { if (e.key === 'leadout') logout(); });
function board() {
  const up = items.filter(m => revs(m).length).length, n = c => items.filter(m => stage(m) === c).length;
  const cell = (x, k) => { const c = x.reduce((s, m) => s + rest(m, k).length, 0); return `<span class="${KINDS.find(q => q[0] === k)[2]}${c ? '' : ' zero'}">${k} <b>${c}</b></span>`; };
  const nos = l => l.reduce((s, m) => s + (FB[m.id]?.items || []).filter(kept).length, 0);
  return `<div class="board"><h2>전체 수정 현황</h2><p>원고 ${items.length}편 가운데 <strong>${up}편</strong>에 수정본이 올라왔습니다. 수정 완료 <strong>${n('done')}편</strong>, 재수정 요청 <strong>${items.filter(redo).length}편</strong>입니다.${leadPw && nos(items) ? ` 선생님이 안 고치기로 한 피드백은 <a href="#lead-kept"><strong>${nos(items)}개</strong></a>입니다.` : ''}</p>
  <ul class="key">${Object.entries(STAGE).map(([k, t]) => `<li><i class="${k}"></i>${t}</li>`).join('')}</ul>
  <p class="soft small">0차는 피드백을 받고 아직 수정본을 올리지 않은 원고, 1차는 수정본을 한 번 올린 원고입니다. 필수, 확인, 권장이 모두 0개가 되면 ‘수정 완료’입니다. 고치지 않을 피드백은 ‘확인했어요, 안 고쳐도 돼요’를 눌러야 0개가 됩니다. 번호를 누르면 그 원고의 피드백으로 갑니다.</p>
  <table><thead><tr><th scope="col">이름</th><th scope="col">수정본 올린 원고</th><th scope="col">원고별 몇 차 수정</th><th scope="col">남은 피드백</th></tr></thead><tbody>${people.map(p => { const l = items.filter(m => m.author === p).sort((a, b) => a.num - b.num);
    return `<tr><th scope="row"><a href="#${person(p)}">${esc(p)}</a></th><td><span class="lab">수정본</span> ${l.length}편 중 <b>${l.filter(m => revs(m).length).length}편</b></td><td class="mss">${l.map(m => `<a class="${stage(m)}" href="#${person(p)}-${m.id}" title="${esc(asked(m.title))} · ${stageText(m)}">${m.num}번 <b>${revs(m).length}차</b><span class="vh"> ${stageText(m)}</span></a>`).join('')}</td><td class="left">${rest0(l) ? KINDS.map(([k]) => cell(l, k)).join('') : '모두 끝났습니다'}${leadPw && nos(l) ? `<a class="no" href="#lead-kept-${people.indexOf(p) + 1}">안 고침 <b>${nos(l)}</b></a>` : ''}</td></tr>`; }).join('')}</tbody></table></div>`;
}
const rest0 = l => l.reduce((s, m) => s + rest(m).length, 0);
const rulesView = () => `<section class="wrap"><div class="must"><h1>반드시 지켜야 할 공통 규칙</h1>
  <p>피드백에 붙은 B-6 같은 글자는 이 규칙의 번호입니다.</p>
  <div class="rules">${Object.entries(CODES.areas).map(([k, h]) => `<details open><summary>${k}. ${esc(h)}</summary><dl>${CODES.codes.filter(r => r.code[0] === k).map(r => `<div id="rule-${r.code}"><dt><b class="code">${r.code}</b> ${esc(r.name)}</dt><dd>${rich(r.rule + (r.code === 'C-2' ? '\n' + CAPTION : ''))}</dd></div>`).join('')}</dl></details>`).join('')}</div><p class="soft">분량은 자유입니다. 짝수 쪽 맞추기는 조판할 때 합니다.</p></div></section>`;
/* 메인의 사용법. 순서대로 따라 하면 되고, 각 단계에서 바로 그 탭으로 갑니다. */
const GUIDE = () => [
  ['내 피드백 보기', '‘내 원고 수정’ 탭에서 내 이름을 누르면 원고마다 고칠 내용이 나옵니다.', '<a class="btn" href="#people">내 이름 찾기</a>'],
  ['고칠 자리 확인하기', '피드백을 누르면 e북 원고에 상자로 표시된 자리로 갑니다. 필수, 확인, 권장 순서로 봐 주세요.' + (SITE.judge ? ' 직접 보고 고치지 않아도 된다고 판단한 피드백은 ‘확인했어요, 안 고쳐도 돼요’를 꼭 눌러 주세요. 누르지 않으면 남은 피드백으로 계속 셉니다. 지워지지 않고 흐리게 남습니다. 본문 첫 줄을 질문으로 시작하는 규칙은 꼭 지켜야 해서 이 버튼이 없습니다.' : '')],
  ['원고 고치기', '한글 파일에서 고칩니다. 규칙이 궁금하면 <a href="#rules">공통 규칙</a> 탭을 봐 주세요.'],
  ['수정 원고 올리기', `${SITE.on ? `<a href="${esc(SITE.drive)}" target="_blank" rel="noopener">수정 원고 업로드</a>` : '수정 원고 업로드'}를 눌러 내 폴더에 올립니다. 파일 이름은 “장인형 3_제목(12.26).hwp”처럼 쓰고, 괄호에는 올린 날짜를 넣어 주세요(권장). 가장 마지막에 올린 파일을 기준으로 봅니다.`],
  ['결과 확인하기', '매일 오전 8시, 오후 2시, 오후 8시 무렵 확인합니다. 확인이 끝나면 ‘내 원고 수정’ 탭에서 고친 것은 ‘고친 내용’으로 내려갑니다. 한 번 더 고쳐야 하면 메인의 ‘재수정 요청’에 이름과 요청한 시간이 나옵니다. e북도 새 원고로 바뀝니다.'],
  ['요청하기', '지도 제작이 필요하면 <a href="#requests">요청 사항</a> 탭에 정확히 적어 주세요. 사진은 무료로 공개된 <a href="https://commons.wikimedia.org/" target="_blank" rel="noopener">위키미디어 공용</a>에서 먼저 찾아 보시고, 알맞은 사진이 없을 때만 판매 사이트의 사진으로 구입을 요청해 주세요. ' + (SITE.sketch ? `지도나 그림은 원하는 모습을 손이나 AI로 그린 스케치를 <a href="${esc(SITE.sketch)}" target="_blank" rel="noopener">00.요청사항 폴더</a>에 올려 주세요. 모두 마치면 시트의 ‘본인 확인’을 눌러 주세요.` : '')]];
/* 최근 24시간 안이면 NEW. at은 한국 시간이고, 화면을 그릴 때마다 지금 시각과 견줍니다. */
const isNew = at => at.includes(' ') && Date.now() - new Date(at.replace(' ', 'T') + ':00+09:00') < 864e5;
const whoLine = (m, t, at) => `<li><span><a href="#${person(m.author)}-${m.id}">${esc(m.author)} ${m.num}번</a>${isNew(at) ? '<b class="new">NEW</b>' : ''}</span><time>${at.includes(' ') ? clock(at) : day(at)}</time><p>${esc(m.title)} <b>${t}</b></p></li>`;
const rollList = (l, name) => `<div class="roll" tabindex="0" role="group" aria-label="${name}"><ul class="who">${l.join('')}</ul></div>`;
function redoList() {
  const l = items.filter(redo).sort((a, b) => redo(b).at.localeCompare(redo(a).at));
  return l.length ? rollList(l.map(m => whoLine(m, counts(m), redo(m).at)), '재수정 요청 목록') : '<p class="soft">지금은 없습니다. 요청하면 이름과 요청한 시간이 나옵니다.</p>';
}
/* 필수, 확인, 권장이 모두 0개인 원고. 시간은 마지막 수정본을 올린 때입니다. */
function doneList() {
  const at = m => upAt(m).at(-1) || '', l = items.filter(m => stage(m) === 'done').sort((a, b) => at(b).localeCompare(at(a)));
  return l.length ? rollList(l.map(m => `<li><span><a href="#${person(m.author)}-${m.id}">${esc(m.author)} ${m.num}번</a></span>${at(m) ? `<time>${at(m).includes(' ') ? clock(at(m)) : day(at(m))}</time>` : ''}<p>${esc(m.title)}</p></li>`), '수정 완료한 원고 목록') : '<p class="soft">아직 없습니다. 필수, 확인, 권장이 모두 0개가 되면 나옵니다.</p>';
}
/* 수정본 하나가 한 줄입니다. */
function upList() {
  const l = items.flatMap(m => upAt(m).map((at, i) => ({m, at, n: i + 1}))).sort((a, b) => b.at.localeCompare(a.at));
  return l.length ? rollList(l.map(u => whoLine(u.m, `${u.n}차 수정`, u.at)), '수정본 올린 목록') : '<p class="soft">아직 없습니다. 새 파일을 올리면 다음 확인 뒤에 나옵니다.</p>';
}
/* 다섯 줄까지만 보이고, 여섯 줄부터는 상자 안에서 직접 넘겨 봅니다. 저절로 움직이지 않습니다(인형, 2026-12-23). */
const ROLL = 5;
function roll(box) {
  const ul = box.firstElementChild; if (ul.children.length <= ROLL) return box.removeAttribute('tabindex');
  const fit = () => { box.style.height = ul.children[ROLL].offsetTop - ul.children[0].offsetTop + 'px'; };
  fit(); new ResizeObserver(fit).observe(ul);
}
/* 안내 글은 문장 단위로 줄을 바꿉니다. 자리가 모자란 문장은 통째로 다음 줄에서 시작하고, 원고와 피드백 글은 그대로 둡니다. */
function bySentence() {
  for (const p of view.querySelectorAll('p')) { // \u2060은 ‘~이다’와 뒤의 조사가 떨어지지 않게 붙입니다.
    if (p.closest('.page,.ex .pp,.stamp,.fix,.card,.toc,.who,.fblost,.asks,.idx,.ms') || p.querySelector('.btn,small') || !/[가-힣”’)][.?!]\s+\S|[)’”][가-힣]/.test(p.textContent)) continue;
    const out = []; let cur = null; const put = n => { if (!cur) out.push(cur = document.createElement('span')); cur.className = 'sen'; cur.append(n); };
    for (const n of [...p.childNodes]) {
      if (n.nodeName === 'BR') { out.push(n); cur = null; continue; }
      if (n.nodeType !== 3) { put(n); continue; }
      n.data.replace(/([)’”])(?=[가-힣])/g, '$1\u2060').split(/(?<=[가-힣”’)][.?!])\s+/).forEach((t, i) => { if (i) { cur = null; out.push(' '); } if (t.trim()) put(t); });
    }
    p.replaceChildren(...out);
  }
}
function home() {
  return `<div class="hero"><section class="wrap"><div class="notice"><h1>공지사항</h1>${noticeHtml()}<p class="torules"><a href="#rules">반드시 지켜야 할 공통 규칙 보기</a></p></div>
  ${SITE.on ? `<p class="drive"><a class="btn up" href="${esc(SITE.drive)}" target="_blank" rel="noopener">수정 원고 업로드 <small>구글 드라이브</small></a> ${esc(SITE.note)}</p>` : ''}
  <div class="whos"><section><h2>재수정 요청</h2><p>한 번 더 고쳐 주실 원고입니다. 이름을 누르면 고칠 내용이 나옵니다.</p>${redoList()}</section>
  <section><h2>수정본 올린 사람</h2><p>수정본을 올린 시간입니다. 새로 올린 것부터 나옵니다.</p>${upList()}</section>
  ${showDone() ? `<section><h2>수정 완료한 원고</h2><p>필수, 확인, 권장이 모두 0개가 된 원고입니다. 마지막 수정본을 올린 시간과 함께 나옵니다.</p>${doneList()}</section>` : ''}</div>
  <p class="toboard"><button type="button" class="btn" onclick="document.querySelector('.board').scrollIntoView()">선생님별 전체 수정 현황 보기</button></p>
  <div class="guide"><h2>원고실 사용법</h2><p><strong>2026년 12월 30일(수)까지</strong> 내 원고가 모두 ‘수정 완료’가 되도록 부탁드립니다. 필수, 확인, 권장이 모두 0개가 되면 ‘수정 완료’입니다.</p><ol>${GUIDE().map(([t, d, b]) => `<li><h3>${t}</h3><p>${d}</p>${b || ''}</li>`).join('')}</ol>
  <h3>다른 탭</h3><ul><li><a href="#example">원고 예시</a> 공통 규칙을 모두 지킨 원고의 모습을 봅니다.</li><li><a href="#chapters">챕터별</a> 책에 실릴 순서대로 원고를 봅니다.</li><li><a href="#book1">e북</a> 책 모양으로 미리 봅니다.</li><li><a href="#how">질문 방법</a> 질문을 만드는 방법을 설명합니다.</li><li><a href="#boxes-all">본문 박스</a> 박스에서 다룬 용어를 모아 원고끼리 겹치는 박스를 찾습니다.</li><li><a href="#index-all">색인</a> 용어로 원고를 찾습니다.</li><li><a href="#map-world">지도</a> 지역으로 원고를 찾습니다.</li></ul></div>
  ${board()}</section></div>`;
}
function chaptersView() {
  return `<section class="wrap"><h1>챕터별 원고</h1><p>책에 실릴 순서대로입니다. 챕터마다 한국, 세계 순서로 놓고 그 안에서 쉬운 내용을 앞에 두었습니다. 챕터 구성은 아직 확정 전입니다.</p>
  <div class="tools"><input type="search" id="find" placeholder="제목, 이름, 핵심 내용으로 찾기" aria-label="원고 찾기"></div>
  <p id="none" hidden>찾는 원고가 없습니다. 다른 낱말로 찾아 보세요.</p>
  ${chapters.map((c, i) => { const l = items.filter(m => m.chapter === c.name);
    return `${i === 0 || chapters[i - 1].book !== c.book ? `<h2 class="chap" id="b${c.book}">${c.book}권 ${c.book === 1 ? '자연·환경편' : '사회·문화편'}</h2>` : ''}<section class="chap" data-chap><h3>${part(c)}. ${esc(c.name)} <span class="soft small">${l.length}편</span></h3><p class="soft">${esc(c.about)}</p><ul class="ms">${l.map(m => row(m)).join('')}</ul></section>`; }).join('')}</section>`;
}
function peopleView() { return `<section class="wrap"><h1>내 원고 수정</h1><p>이름을 누르면 원고마다 업로드한 날짜와 피드백, 수정 상황이 나옵니다.</p>${nameList()}</section>`; }
/* 안 고치기로 한 피드백(#lead-kept): 방장만 봅니다. '안 고쳐도 돼요'를 누른 것을 선생님별로 모으고, 방장이 아직 안 본 것을 위에 둡니다.
   #lead-kept-20은 그 선생님 칸으로 갑니다. 본 표시는 저장 프로그램이 비공개 시트의 '방장 확인'에 적습니다. */
let SEEN = null, seenAt = {}, seenWhy = '', looking = 0, looks = Promise.resolve();
/* 방장이 여기서 다시 고칠 피드백으로 넣은 것(인형, 2026-12-28). 화면을 떠날 때까지 그 자리에 남겨 취소할 수 있게 합니다. 값은 넣기 전에 '본 것'이었는지입니다.
   선생님이 스스로 되돌리는 것과 같은 'undo'로 저장하고, '판단 기록' 시트에는 '방장이 다시 넣음'이라고 남깁니다. */
let BACK = {}, backSay = {};
const keptAll = () => items.flatMap(m => (FB[m.id]?.items || []).filter(x => kept(x) || x.key in BACK && open(x)).map(x => ({m, x}))).sort((a, b) => people.indexOf(a.m.author) - people.indexOf(b.m.author) || a.m.num - b.m.num);
const lookText = () => seenWhy || (looking ? '저장하는 중입니다.' : '');
function keptView() {
  if (!leadPw) return leadView();
  const all = keptAll(), old = SEEN ? all.filter(({x}) => BACK[x.key] ?? x.key in SEEN) : [], fresh = all.filter(e => !old.includes(e)), count = l => l.filter(({x}) => kept(x)).length;
  const group = (l, done) => people.filter(p => l.some(e => e.m.author === p)).map(p => { const xs = l.filter(e => e.m.author === p);
    return `<section${done ? '' : ` id="lead-kept-${people.indexOf(p) + 1}"`}><h3>${esc(p)} <span class="soft">${count(xs)}개</span></h3><ul>${xs.map(({m, x}) => { const at = seenAt[x.key] || KEPT[x.key], back = !kept(x);
      return `<li${back ? ' class="undone"' : ''}><details><summary><b>${m.num}번</b> ${code(x.code)}${esc(todo(x))} <span class="soft small">${esc(x.kind)} · ${esc(x.where)}${at ? ` · ${stampOf(at)}에 누름` : ''}</span></summary>${askBody(x)}<p><a href="#m-${m.id}-r${FB[m.id].items.indexOf(x) + 1}">원고에서 보기</a></p></details><div class="acts">${back ? '<p class="said">다시 고칠 피드백으로 넣었습니다. 선생님 화면에 고칠 내용으로 보입니다.</p>' : ''}<button type="button" class="btn" data-back-in="${esc(x.key)}"${backSay[x.key] === '' ? ' disabled' : ''}>${back ? '취소하기' : '다시 넣기'}</button>${SEEN && !back ? `<button type="button" class="btn${done ? '' : ' yes'}" data-look="${esc(x.key)}">${done ? '안 본 것으로' : '봤어요'}</button>` : ''}${x.key in backSay ? `<span role="status">${backSay[x.key] || '저장하는 중입니다.'}</span>` : ''}</div></li>`; }).join('')}</ul></section>`; }).join('');
  return `<section class="wrap lookover"><h1>방장</h1>${leadTabs('kept')}<p>선생님이 ‘확인했어요, 안 고쳐도 돼요’를 누른 피드백입니다. 이 목록은 방장만 볼 수 있습니다. 누르면 피드백 내용이 펼쳐집니다.</p>
  <p>그래도 고쳐야 하는 것은 ‘다시 넣기’를 눌러 주세요. 선생님 화면에 고칠 내용으로 다시 보이고, 남은 개수와 ‘수정 완료’에도 반영됩니다.</p>
  <p id="looking" role="status">${lookText()}</p>
  <h2>아직 안 본 것 ${count(fresh)}개</h2>${fresh.length ? group(fresh) : `<p class="soft">${all.length ? '모두 보셨습니다.' : '아직 누른 피드백이 없습니다.'}</p>`}
  ${old.length ? `<h2 class="past">본 것 ${count(old)}개</h2><div class="past">${group(old, true)}</div>` : ''}</section>`;
}
const drawKept = () => { if (!location.hash.startsWith('#lead-kept')) return; const y = scrollY, on = new Set([...view.querySelectorAll('.lookover li > details[open]')].map(d => d.closest('li').querySelector('[data-back-in]')?.dataset.backIn)); view.innerHTML = keptView(); bySentence(); view.querySelectorAll('[data-back-in]').forEach(b => { if (on.has(b.dataset.backIn)) b.closest('li').querySelector('details').open = true; }); scrollTo(0, y); };
function setSeen(res) {
  if (res?.ok && res.seen) { SEEN = res.seen; seenAt = res.at || {}; seenWhy = ''; } else seenWhy = WHY[res?.why] || (res ? '‘봤어요’ 저장은 저장 프로그램을 새 버전으로 바꾸면 쓸 수 있습니다.' : '저장 프로그램에 연결하지 못했습니다. 잠시 뒤에 다시 해 주세요.');
  if (res?.why === 'wrong') setPw('');
}
async function loadSeen(h) { await looks; setSeen(await ask({act: 'seen', pw: leadPw})); if (!leadPw) return redraw(); drawKept(); if (h !== 'lead-kept') document.getElementById(h)?.scrollIntoView({block: 'center'}); }
view.addEventListener('click', e => { const b = e.target.closest('[data-look]'); if (!b) return;
  const key = b.dataset.look, on = !(key in SEEN), {m} = keptAll().find(e => e.x.key === key); if (on) SEEN[key] = ''; else delete SEEN[key]; looking++; seenWhy = ''; drawKept();
  looks = looks.then(async () => { const res = await ask({act: 'see', key, on, who: tag(m), pw: leadPw}); looking--; if (!looking || !res?.ok) { if (!res?.ok) { if (on) delete SEEN[key]; else SEEN[key] = ''; } setSeen(res); drawKept(); } if (!leadPw) redraw(); }); });
view.addEventListener('click', e => { const b = e.target.closest('[data-back-in]'); if (!b) return;
  const key = b.dataset.backIn, {m, x} = keptAll().find(e => e.x.key === key), undo = kept(x), was = Boolean(SEEN && key in SEEN); backSay[key] = ''; drawKept();
  looks = looks.then(async () => {
    const res = await ask({key, act: undo ? 'undo' : 'keep', who: `${m.author} ${m.num}`, what: `${undo ? '방장이 다시 넣음' : '방장이 취소함'}: ${x.code} ${todo(x)} (${x.where})`});
    if (res?.ok && res.kept) { delete backSay[key]; setStore(res); if (undo) BACK[key] = was; else { delete BACK[key]; if (SEEN) delete SEEN[key]; } } else backSay[key] = '저장하지 못했습니다. 잠시 뒤에 다시 눌러 주세요.';
    drawKept(); }); });
/* '1번과 같이'처럼 다른 원고를 가리키는 말에 그 원고 링크를 겁니다. */
const firstNote = (m, t) => esc(t).replace(/^(\d+)번과 같이/, (x, n) => { const o = items.find(y => y.author === m.author && y.num === +n); return o && o !== m ? `<a href="#m-${o.id}">${esc(tag(o))}번</a>과 같이` : x; });
/* 날짜 줄의 피드백, 재수정 요청, 수정 완료. 완료는 끝이 아니라, 뒤에 새 피드백이나 재수정 요청이 이어질 수 있습니다.
   완료한 날은 필수, 확인, 권장이 모두 고쳐졌거나 안 고치기로 된 마지막 날이고, 모르면 날짜 없이 적습니다. */
function feedbackDays(m) {
  const f = FB[m.id]; if (!f) return [];
  const l = f.items, at = x => x.added || '', end = x => fixed(x) ? x.done || '' : kept(x) ? KEPT[x.key] || '' : null;
  const firstDay = f.items.map(at).sort()[0] || '', more = [...new Set(l.map(at))].filter(a => a > firstDay).sort();
  const first = d => { const t = f.items.filter(x => at(x) === d).map(addedAt).filter(t => t?.includes(' ')).sort()[0]; return t || d; };
  const ended = o => { const t = o && l.filter(x => end(x) === o).map(x => fixed(x) ? doneAt(x) : KEPT[x.key]); return t && t.length && t.every(v => v.includes(' ')) ? t.sort().pop() : o; }; // 그날 고친 시각을 다 알 때만
  const over = xs => { const e = xs.map(end); return !e.length || e.includes(null) ? null : e.includes('') ? '' : e.sort().pop(); };
  const ev = [];
  more.forEach(a => { const o = over(l.filter(x => at(x) < a)), was = o && o < a; if (was) ev.push({d: ended(o), t: '수정 완료', c: 'ok'}); if (was || revs(m).some(d => d <= a)) ev.push({d: first(a), t: '새 피드백', c: 'fb'}); }); // 고치기 전에 더 넣은 요청은 첫 피드백에 속합니다.
  ev.unshift({d: firstDay || f.date, t: '피드백', c: 'fb'});
  redos(m).forEach(q => ev.push({d: q.at, t: '재수정 요청', c: 'fb'}));
  if (!rest(m).length) { const o = over(l); if (o || status(m).c === 'done') ev.push({d: ended(o) || '', t: '수정 완료', c: 'ok'}); }
  return ev;
}
/* 원고가 올라온 날과 피드백, 재수정 요청, 수정 완료를 날짜 차례로 늘어놓은 줄 */
function progress(m) {
  const ev = m.uploads.filter(d => !revs(m).includes(d)).map((d, i) => ({d, t: i ? '다시 올림' : '처음 올림'}));
  ev.push(...upAt(m).map((d, i) => ({d, up: i + 1, t: `${i + 1}차 수정`})));
  ev.push(...feedbackDays(m));
  /* 시각이 있으면 시각 차례. 날짜만 알면 그날 맨 앞, 수정 완료는 그날 맨 뒤에 둡니다. */
  const by = e => !e.d ? '9' : e.d.includes(' ') ? e.d : e.d + (e.c === 'ok' ? ' 99' : e.up && redos(m).some(q => q.at.startsWith(e.d) && q.n < e.up) ? ' 98' : ' 00');
  ev.sort((a, b) => by(a) < by(b) ? -1 : by(a) > by(b) ? 1 : 0);
  return `<ol class="line">${ev.map(e => `<li${e.c ? ` class="${e.c}"` : ''}><strong>${e.d ? stampOf(e.d) : e.t}</strong>${e.d ? e.t : ''}</li>`).join('')}</ol>`;
}
/* 수정 요청: 항목마다 할 일을 짧은 말로 앞세웁니다. 규칙 이름과 요청 문장에서 고릅니다. */
const say = {
  graph: x => /제목|▲/.test(x.fix) ? '사진·그림 제목 고치기' : /가운데|캡션/.test(x.fix) ? '캡션 자리 맞추기' : '사진·그림 고치기',
  body: x => /^\[설명\] 표시/.test(x.now) ? '[설명] 표시 넣기' : /박스가 없음/.test(x.now) ? '용어 박스 만들기' : /줄여|합쳐|합치|빼|삭제|지워|남겨/.test(x.fix) ? '본문·박스 정리하기' : /넣어|더해|만들어/.test(x.fix) ? '내용 넣기' : '본문·박스 고치기',
};
const lacks = x => x.kind === '필수' && /^주어가 빠져|‘[^’]+’이 빠져/.test(x.why); // 낱말이 빠져 뜻이 통하지 않는 문장
const names = x => x.code === 'B-5' && /영역 이름/.test(x.where) && /“[NEWS]\(/.test(x.fix); // N, E, W, S만 있고 뜻이 없음
const DO = {
  'A-1': x => /없음|없습/.test(x.now) ? '출처 넣기' : /출처/.test(x.now) && /출처:/.test(x.fix) ? '출처 형식 맞추기' : '출처 고치기',
  'A-2': x => /검은색으로 바꿔/.test(x.fix) ? '빨간 글씨를 검은색으로 바꾸기' : '작업 흔적 지우기',
  'A-3': x => !/질문/.test(x.where) || !/까요/.test(x.fix) ? '높임말로 바꾸기' : /답변|설명|본문|박스/.test(x.where.replace('[예시 답변]의 질문', '')) ? '질문과 답변을 높임말로 바꾸기' : '질문의 ‘~까?’를 ‘~까요?’로 바꾸기',
  'A-4': x => /최종/.test(x.now) && !/파일은/.test(x.now) ? '게시글에 최종 표시하기' : '파일 이름 맞추기',
  'B-1': x => /제목이 따로 없음/.test(x.now) ? '첫 쪽 맨 위에 제목 적기' : /게시글 제목|원고 제목과/.test(x.fix) ? '게시글과 제목 맞추기' : /^“Q\.”/.test(x.now) ? '제목의 “Q.” 지우기' : /(까|요)[?？]\s*$/.test(x.now) ? '제목 고치기' : /질문|평서문|물음|문장/.test(x.why) || /[?？]$/.test(x.fix) ? '제목을 질문으로 바꾸기' : '제목 고치기',
  'B-2': x => /더 넣|늘려|추가|채워/.test(x.fix) ? '질문 더 넣기' : /줄여|합치|합쳐|남겨/.test(x.fix) ? '질문 줄이기' : /삭제|빼|지워/.test(x.fix) ? '겹치는 질문 지우기' : '질문 수 맞추기',
  'B-3': x => /모자 이름 옆에/.test(x.fix) ? '모자 이름에 뜻 덧붙이기' : /똑같이|맞춰|맞추|한 문장으로 통일/.test(x.fix) ? '질문과 답변 짝 맞추기' : /답(변)?을? ?(하나 더 )?넣/.test(x.fix) ? '빠진 답변 채우기' : '질문과 답변 고치기',
  'B-4': () => '답변 짧게 줄이기',
  'B-5': x => names(x) ? '영역 이름에 뜻 적기' : /삭제|빼/.test(x.fix) ? '눈높이에 안 맞는 부분 빼기' : '더 쉽게 쓰기',
  'B-6': () => '서로 다른 답 2개 넣기',
  'C-1': say.graph, 'C-2': say.graph,
  'C-3': x => /구입할 사진의 링크|사진 번호를 요청 사항 시트/.test(x.fix.split('\n')[0]) ? '구입할 사진의 링크 찾아 적기' : '제작·구입 요청 정리하기',
  'D-1': () => '첫 줄을 질문으로 시작하기',
  'D-2': () => '소제목 빼기',
  'D-3': x => unify(x) && /^[^\n]*함께 적어/.test(x.fix) ? '색인용 용어에 한자나 영어 함께 적기' : /없/.test(x.now.replace(/“[^”]*”/g, '')) ? '볼드와 색인 용어 넣기' : '볼드와 색인 용어 맞추기',
  'D-4': x => /없음/.test(x.now) ? '다루는 지역 적기' : '지역 표기 고치기',
  'D-5': say.body,
  'E-1': x => x.kind === '필수' && /채워/.test(x.fix) ? '문장 속 빠진 수치 채우기' : lacks(x) ? '문장 속 빠진 말 채우기' : x.kind !== '필수' && /확인|출처|근거|자료/.test(x.fix) ? '사실·수치 확인하기' : '사실·수치 바로잡기',
  'E-2': () => '바뀐 지역 이름으로 고치기',
  'E-3': x => lacks(x) ? '문장 속 빠진 말 채우기' : /한 문장을 더해/.test(x.fix) ? '처음 나올 때 설명 덧붙이기' : /통일/.test(x.fix) ? '용어 하나로 통일하기' : '맞춤법·표현 고치기',
  'E-4': () => '저작권 확인하기',
  'E-5': () => '겹치는 주제 조정하기',
};
const todo = x => /^틀린 곳을 바로잡은/.test(x.fix) ? '틀린 곳 바로잡기' : /그림으로 (바꿔 보시면|하나씩 바꾸고)/.test(x.fix.split('\n')[0]) ? '더 좋은 그림으로 바꾸기' : /이 지도로 바꿔 주세요/.test(x.fix.split('\n')[0]) ? '새 지도로 바꾸기' : /만들어 봤는데/.test(x.fix) ? '새로 그린 그림 살펴보고 넣기' : DO[x.code] ? DO[x.code](x) : x.rule + ' 고치기';
const code = c => c ? `<b class="code" title="${esc(CODES.codes.find(r => r.code === c)?.rule.replace(/\[([^\]]+)\]\(.*?\)/g, '$1'))}">${esc(c)}</b> ` : '';
const codeLink = c => c ? `<a class="rulelink" href="#rules-${esc(c)}">${code(c).trim()}</a> ` : '';
const KINDS = [['필수', '꼭 고쳐 주세요', 'm'], ['확인', '맞는지 확인해 주세요', 'c'], ['권장', '고치면 더 좋습니다', 's']];
/* 지금과 이렇게에서 바뀐 낱말만 표시합니다. 많이 다르면 표시가 오히려 어지러워 그대로 둡니다. */
function diff(a, b) {
  const A = a.split(/(\s+)/), B = b.split(/(\s+)/), L = Array.from({length: A.length + 1}, () => Array(B.length + 1).fill(0));
  for (let i = A.length - 1; i >= 0; i--) for (let j = B.length - 1; j >= 0; j--) L[i][j] = A[i] === B[j] ? L[i + 1][j + 1] + A[i].length : Math.max(L[i + 1][j], L[i][j + 1]);
  if (a === b || L[0][0] < Math.min(a.length, b.length) * .4) return [esc(a), esc(b)];
  const mark = t => t.trim() ? `<mark>${esc(t)}</mark>` : t;
  let i = 0, j = 0, x = '', y = '';
  while (i < A.length || j < B.length) {
    if (i < A.length && j < B.length && A[i] === B[j]) { x += esc(A[i++]); y += esc(B[j++]); }
    else if (j >= B.length || (i < A.length && L[i + 1][j] >= L[i][j + 1])) x += mark(A[i++]);
    else y += mark(B[j++]);
  }
  return [x, y].map(h => h.replace(/<\/mark>(\s+)<mark>/g, '$1'));
}
/* 바깥 따옴표를 기준으로 글을 나눕니다. 따온 글 안에 “ ”가 또 있어도 한 덩어리로 봅니다. 짝이 안 맞으면 처음 닫는 따옴표에서 끊습니다. */
function parts(t) {
  const out = ['']; let deep = 0;
  for (const c of t) {
    if (c === '“' && !deep++) out.push('');
    out[out.length - 1] += c;
    if (c === '”' && deep && !--deep) out.push('');
  }
  return deep ? t.split(/(“[^”]*”)/) : out;
}
/* 따옴표 안의 글끼리 짝을 지어 견줍니다. 짝이 맞지 않으면 표시하지 않습니다. full은 따온 글이 든 원고의 문장입니다. */
function pair(now, fix, whole, full = []) {
  const quoted = t => parts(t).filter(p => p[0] === '“').map(p => p.slice(1, -1));
  const qa = quoted(now), qb = quoted(fix);
  if (whole && !qa.length && !qb.length) return diff(now, fix);
  const same = qa.length && qa.length === qb.length, ds = same && qa.map((q, i) => diff(q, qb[i]));
  if (!same && !full.some(Boolean)) return [esc(now), esc(fix)];
  return [now, fix].map((t, k) => { let i = 0; return parts(t).map(p => {
    if (p[0] !== '“') return esc(p);
    const n = i++, h = same ? ds[n][k] : esc(p.slice(1, -1));
    return `“${!k && full[n] ? around(h, full[n]) : h}”`; }).join(''); });
}
/* 문장 가운데 따온 글만 또렷하게, 앞뒤는 흐리게 보입니다. 견주어 칠한 낱말이 없으면 따온 글 전체를 칠합니다. */
function around(h, f) {
  const mate = new RegExp(`(${f.also.map(esr).join('|')})`), part = t => f.also.length ? t.split(mate).map((s, i) => i % 2 ? `<mark>${esc(s)}</mark>` : esc(s)).join('') : esc(t);
  const soft = t => t ? `<span class="rest">${part(t)}</span>` : '', bits = h.replace(/^\s*…\s*|\s*…\s*$/g, '').split('…');
  return soft(f.a) + bits.map((b, i) => (h.includes('<mark>') || !b.trim() ? b : `<mark>${b}</mark>`) + soft(f.gaps[i])).join('') + soft(f.z);
}
/* 원고의 문단들. 글자 가운데 빈칸과 따옴표를 뺀 것(flat)과, 그 글자가 원래 글의 몇 번째인지를 함께 둡니다. */
const PARAS = {};
function paras(m) {
  if (PARAS[m.id] || !PAGES[m.id]) return PARAS[m.id] || [];
  const out = [], walk = (b, pg, box, head) => {
    if (Array.isArray(b)) return b.forEach(e => walk(e, pg, box, head));
    if (!b || typeof b !== 'object') return;
    if (b.p) { const s = b.p.map(r => r[0]).join('').replace(/\s+/g, ' ').replace(/^[\s:•∙·▪‣-]+/, ''), at = []; let t = ''; [...s].reduce((i, c) => { if (flat(c)) { t += c; at.push(i); } return i + c.length; }, 0); if (t) out.push({s, t, at, pg, box: box || pg === 'box', near: head}); }
    const inner = b.tbl && !/^(q|a|qa)$/.test(pg) ? flat(plainAll(b)).slice(0, 60) : head;
    ['tbl', 'b', 'cap'].forEach(k => b[k] && walk(b[k], pg, box || !!b.tbl && pg === 'body', inner));
  };
  PAGES[m.id].forEach(p => walk(p.b, p.k, false, p.k === 'box' ? flat(plainAll(p)).slice(0, 60) : ''));
  return PARAS[m.id] = out;
}
const plainAll = b => Array.isArray(b) ? b.map(plainAll).join(' ') : !b || typeof b !== 'object' ? '' : (b.p ? b.p.map(r => r[0]).join('') : '') + ['tbl', 'b', 'cap'].map(k => b[k] ? plainAll(b[k]) : '').join(' ');
/* '지금' 칸에 따온 글이 문장의 일부이면, 원고에서 그 문장 전체를 찾습니다(인형, 2026-12-28).
   못 찾거나 어느 문장인지 뚜렷하지 않으면 비워 두어 따온 글만 보입니다. log는 점검할 때만 씁니다. */
function sentences(m, x, log) {
  const ps = parts(x.now), ls = m ? paras(m) : [], out = []; let before = '';
  if (!ls.length) return out;
  for (const p of ps) {
    if (p[0] !== '“') { before = p; continue; }
    const q = p.slice(1, -1), say = (why, f) => { log?.({q, why, f}); out.push(f); };
    const bits = q.split(/…|\.{3}/).map(flat), n = bits.join('').length, words = q.trim().split(/\s+/).length;
    if (n < 2) { say('빈 글'); continue; }
    if (/\n|^\s*~|~\s*$/.test(q)) { say('여러 줄'); continue; }
    const re = new RegExp(bits.filter(Boolean).map(esr).join('.{0,400}?'), 'g');
    let hits = ls.flatMap(l => [...l.t.matchAll(re)].map(h => ({l, i: h.index, j: h.index + h[0].length})));
    if (!hits.length) { say('못 찾음'); continue; }
    const cut = h => {
      const {s, at} = h.l, b = at[h.i], e = at[h.j - 1] + 1, ends = [...s.matchAll(/[.?!]["”’')\]]*(?=\s|$)/g)].filter(k => !/(^|\s)\d+\.$/.test(s.slice(0, k.index + 1))).map(k => k.index + k[0].length);
      const from = /^\s*▲/.test(s) ? 0 : ends.filter(k => k <= b).at(-1) ?? 0, to = /^\s*▲/.test(s) ? s.length : ends.find(k => k >= e) ?? s.length;
      const gaps = []; let k = h.i; bits.filter(Boolean).forEach((t, i, all) => { const u = h.l.t.indexOf(t, k); if (i) gaps.push(s.slice(at[k - 1] + 1, at[u])); k = u + t.length; });
      return {a: s.slice(from, b).trimStart(), z: s.slice(e, to).trimEnd(), gaps, all: flat(s.slice(from, to))};
    };
    const uniq = l => new Set(l.map(h => cut(h).all)).size === 1;
    /* 따옴표 바로 앞의 말, '위치' 칸의 말, 박스 이름 차례로 좁혀 봅니다. */
    if (!uniq(hits)) for (const w of [before, x.where]) {
      const inside = region(w), names = [...w.matchAll(/[\[<‘]([^\]>’]+)[\]>’]/g)].map(k => flat(k[1])).filter(k => !/^(질문|예시답변|설명|박스)$/.test(k));
      const a = hits.filter(h => inside(h.l)), b = (a.length ? a : hits).filter(h => names.some(k => h.l.near.includes(k)));
      if (b.length) hits = b; else if (a.length) hits = a;
      if (uniq(hits)) break;
    }
    if (!uniq(hits)) { say('여러 곳'); continue; }
    const f = cut(hits[0]);
    if (!flat(f.a).replace(/[^\p{L}\p{N}]/gu, '') && !flat(f.z).replace(/[^\p{L}\p{N}]/gu, '') && !f.gaps.length) { say('이미 전체'); continue; }
    /* 설명하는 말 속에 섞어 쓴 낱말은 문장까지 보일 까닭이 없습니다. */
    if (words < 3 && flat(ps.filter(p => p[0] !== '“').join('').replace(/[①-⑨]|\[[^\]]*\]/g, '')).length > 6) { say('낱말'); continue; }
    /* 한 문장에서 두 군데를 따왔으면 문장은 한 번만 보이고 그 안에 함께 칠합니다. */
    const twin = out.find(o => o?.all === f.all); if (twin) { twin.also.push(q); say('같은 문장'); continue; }
    f.also = []; say('문장', f);
  }
  return out;
}
/* 회차: 새로 올린 원고에서 나온 요청은 2차, 3차로 셉니다. 가장 최근 회차에 '새로 추가'를 붙입니다. */
const turn = x => x.round || 1;
const lastTurn = f => Math.max(1, ...f.items.map(turn));
/* 피드백 속 “이름”(주소)와 “이름” 주소, 한 줄에 쓴 '이름: 주소'는 이름에 새 창 링크를 걸고 긴 주소는 숨깁니다. */
const named = h => h.replace(/“([^“”]+)”(?:\(| )(https:\/\/[^\s<>"()]+)\)?/g, '“<a href="$2" target="_blank" rel="noopener">$1</a>”').replace(/(위키미디어 공용|셔터스톡|어도비 스톡|게티이미지뱅크|게티이미지|알라미)\((https:\/\/[^\s<>"()]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>').replace(/(^|<br>)(\[\[)?([^<\n]{2,}?): (https:\/\/[^\s<>"()\]]+)/g, (all, br, pink = '', name, url) => `${br}${pink}<a href="${url}" target="_blank" rel="noopener">${name} 보기</a>`);
/* [[이렇게 감싼 말]]과 '★ '로 시작하는 줄은 분홍 글씨로 보입니다. 여러 줄을 감싸도 됩니다. */
const pinkText = h => h.replace(/(^|<br>)(★ (?:(?!<br>).)+)/g, '$1<b class="pinktext">$2</b>').replace(/\[\[([\s\S]+?)\]\]/g, '<b class="pinktext">$1</b>');
/* 저희가 새로 그린 그림(data/drawn.json, 드라이브 파일 번호로 찾음)의 링크 줄은 그림을 보여 주는 분홍 박스로 바꿉니다. */
let DRAWN = {};
/* 링크를 누르기 전에 보여 줄 그림 한 장. 드라이브 그림은 작은 사본(data/drawn.json)을, 아직 없으면 드라이브의 미리보기를 보여 줍니다.
   무료로 쓸 수 있는 위키미디어 공용 사진은 그쪽에서 바로 불러옵니다. 판매 사이트의 사진은 보여 주지 않습니다. */
const outLink = (u, t) => `<a href="${esc(u)}" target="_blank" rel="noopener">${t}</a>`;
const PIC = /^https:\/\/(?:drive\.google\.com\/file\/d\/([\w-]+)|commons\.wikimedia\.org\/wiki\/File:([^\s"<>?#]+))/;
function shot(url, name) {
  const [, id, wiki] = url.match(PIC) || [], d = DRAWN[id || 'File:' + decodeURIComponent(wiki || '')], u = d?.img && `img/drawn/${esc(d.img)}`;
  if (!id && !wiki) return '';
  const far = wiki ? `https://commons.wikimedia.org/wiki/Special:FilePath/${wiki}?width=960` : `https://drive.google.com/thumbnail?id=${id}&amp;sz=w1200`;
  const pic = outLink(u || url, u ? `<img src="${u}" width="${d.size[0]}" height="${d.size[1]}" alt="${esc(d.name)} 크게 보기" loading="lazy" data-far="${far}">` : `<img src="${far}" alt="${name} 크게 보기" loading="lazy" data-far="${far}">`);
  /* drawn.json에 "side": true가 있으면 선생님 화면에서도 지금 사진(was)과 새 캡처를 나란히 보여 줍니다. was는 새 원고로 바뀌어도 남도록 img/drawn에 따로 복사한 것을 씁니다. */
  /* "say"는 [왼쪽 이름표, 오른쪽 이름표, 상자 제목]입니다. 글자를 읽어야 하는 넓은 지도에는 "zoom"을 적습니다: [[지금 확대, 휴대폰용 더 확대], [새것 확대, 휴대폰용 더 확대]].
     그러면 전체 그림 두 장을 위아래로 크게 놓고 그 아래에 확대한 곳을 견주어 보입니다. "full"은 누르면 열리는 큰 그림입니다. "stack": true는 확대 없이 두 장을 위아래로 놓습니다. */
  if (d?.side && d.was) {
    const [old, now] = d.say || ['지금 사진', '새 캡처'], part = (t, h, to) => `<span><b${to ? ' class="to"' : ''}>${t}</b>${h}</span>`;
    const near = (k, t) => outLink(`img/${d.zoom[k][0]}`, `<picture><source media="(max-width:640px)" srcset="img/${esc(d.zoom[k][1])}"><img src="img/${esc(d.zoom[k][0])}" alt="${t}의 확대한 곳 크게 보기" loading="lazy"></picture>`);
    const both = part(old, [d.was].flat().map(w => outLink(`img/${w}`, `<img src="img/${esc(w)}" alt="${old} 크게 보기">`)).join('')) + part(now, d.full ? pic.replace(u, `img/${esc(d.full)}`) : pic, true);
    return `<span class="cmp side${d.zoom || d.stack ? ' big' : ''}">${both}</span>${d.zoom ? `<b>${esc(d.zoomsay)}</b><span class="cmp side big">${part(old, near(0, old))}${part(now, near(1, now), true)}</span>` : ''}`;
  }
  /* 방장이 후보를 고를 때만, 원래 그림(drawn.json의 was: 'p107/BIN0002.webp'. 위키미디어 그림은 'File:이름'으로 적습니다)을 새 그림 바로 위에 붙여 견주게 합니다. */
  const was = location.hash === '#lead-pick' && d?.was ? [d.was].flat() : []; if (!was.length) return pic;
  return `<span class="cmp"><b>원래 그림</b>${was.map(w => outLink(`img/${w}`, `<img src="img/${esc(w)}" alt="원래 그림 크게 보기">`)).join('')}<b class="to">${wiki ? '새 그림' : '새로 그린 그림'}</b>${pic}</span>`;
}
/* 사이트를 막 바꾸어 올린 때에는 글이 먼저 오고 그림이 1~2분 늦을 수 있습니다. 못 불러온 그림은 잠시 뒤 주소를 바꾸어 두 번 더 불러오고,
   그래도 안 되면 드라이브 미리보기로 바꿉니다. 그것도 안 되면 빈칸을 없애고 링크만 남깁니다. */
document.addEventListener('error', e => {
  const i = e.target; if (i.tagName !== 'IMG') return;
  const own = i.dataset.own || (/^img\//.test(i.getAttribute('src')) ? i.dataset.own = i.getAttribute('src') : ''), far = i.dataset.far, n = i.dataset.n = +(i.dataset.n || 0) + 1;
  if (own && n < 3) setTimeout(() => { i.src = `${own}?r=${Date.now()}`; }, n * 3000);
  else if (own && far && n === 3) { i.src = far.replace(/&amp;/g, '&'); }
  else if (far) i.closest('a')?.remove();
}, true);
/* 글 가운데 한 줄로 적은 위키미디어 공용 사진 링크 위에도 사진을 넣습니다.
   바로 아랫줄이 '▲ 제목 (출처: …)'이면 그림과 그 줄을 한 묶음으로 보여 줍니다. */
const wikiPic = h => h.replace(/(?:<br>)?<a href="(https:\/\/commons\.wikimedia\.org\/wiki\/File:[^"]+)"[^>]*>([^<]*?) 보기<\/a><br>(▲ [^<]+)(?:<br>)?/g, (a, u, t, cap) => `<span class="capt">${shot(u, t)}<span><span>${cap}</span>${outLink(u, '위키미디어에서 열기')}</span></span>`).replace(/<a href="(https:\/\/commons\.wikimedia\.org\/wiki\/File:[^"]+)"[^>]*>([^<]*?) 보기<\/a>/g, (a, u, t) => `<span class="shot">${shot(u, t)}${a}</span>`);
const drawnBox = h => h.replace(/(^|<br>)((?:<a href="https:\/\/drive\.google\.com\/file\/[^"]*"[^>]*>[^<]*<\/a>(?:<br>|$))*)((?:[^<]+<br>)?<a href="https:\/\/drive\.google\.com\/drive\/folders\/[^"]*"[^>]*>[^<]*선생님 드라이브 폴더 보기<\/a>(?:<br>|$))?/g, (all, br, run, folder = '') => {
  const pics = [...run.matchAll(/<a href="(https:\/\/drive\.google\.com\/file\/d\/([\w-]+)[^"]*)"[^>]*>([^<]*?)(?: 보기)?<\/a>/g)];
  if (!run && !folder) return all;
  return `<span class="drawn">${pics.length ? `<b>${pics.map(l => DRAWN[l[2]]?.say?.[2]).find(Boolean) || (pics.every(l => DRAWN[l[2]]?.side) ? '저희가 새로 캡처한 사진입니다.' : '저희가 새로 그린 그림입니다.')}<br>누르면 크게 보입니다.</b>` : ''}${pics.map(l => `<span>${shot(l[1], l[3])}${outLink(l[1], l[3])}</span>`).join('')}${folder ? `<span>${folder.replace(/<br>$/, '').replace(' 보기</a>', '</a>')}</span>` : ''}</span>`; });
const mustBox = t => { const [h, ...ls] = t.split('\n'); return `<div class="law"><b>${esc(h)}</b>${ls.map(l => { const u = l.match(/^(.+?): (https:\/\/\S+)$/), pic = u && shot(u[2], esc(u[1])); return `<p${pic ? ' class="shot"' : ''}>${pic || ''}${u ? `<a href="${esc(u[2])}" target="_blank" rel="noopener">${esc(u[1])} 보기</a>` : esc(l).replace(/^\d\. [^:]+:/, '<strong>$&</strong>')}</p>`; }).join('')}</div>`; };
/* 고칠 곳이 여럿이라 번호를 붙인 줄은 한 줄씩 띄우고, 둘째 줄부터 번호만큼 들여 씁니다. 자리 이름(쌍점 앞)은 굵게 합니다. 끝에 덧붙인 문장은 목록과 떨어집니다.
   ①②로 방법을 나눈 글, '붙여 넣기'나 '지금/이렇게'를 줄마다 적은 글은 저마다 모양이 따로 있어 그대로 둡니다. */
const numbered = (h, fix) => /^[①-⑨] |^\d\. 붙여 넣기:|^(지금|이렇게): /m.test(fix) || (fix.match(/^\d+\. /gm) || []).length < 2 ? h
  : h.replace(/(?:^\d+\. .*(?:\n|$))+/gm, (run, at) => `<span class="nums${at + run.length < h.length ? ' more' : ''}">${run.trim().split('\n').map(l => `<span>${l.replace(/^(\d+\.)( [^“”:<]{1,50}:(?= ))?/, '<strong>$1$2</strong>')}</span>`).join('')}</span>`);
const askBody = (x, m) => { const br = t => t.replace(/\n/g, '<br>'); let [a, b] = pair(x.now, x.fix, x.code === 'B-1', sentences(fixed(x) ? null : m, x));
  a = br(a); b = br(numbered(b, x.fix).replace(/만들어 봤는데 어떠세요\?/.test(x.fix) ? /^[^\n①]+?\?/ : /^[^\n①]+(?=\n)/, '<strong>$&</strong>').replace(/^[^\n<]*?사진을 추천합니다\.(?!<)/, '<strong>$&</strong>').replace(/^[①-⑨] [^.:“”\n]{2,40}$/gm, '<strong class="step">$&</strong>').replace(/^[①-⑨] [^:.“”\n]{2,30} 때만?:/gm, `<strong class="way${/^1\. [\s\S]*^1\. /m.test(x.fix) ? ' opt' : ''}">$&</strong>`).replace(/^(2\. 붙여 넣기: [^\n]*)\n((?:[^\n:]{1,30}: [^\n]+(?:\n|$))+)/m, (q, h, t) => `${h}<span class="paste"><span>${t.trim().split('\n').join('<br>')}</span><button type="button" class="btn" data-copy>설명 복사하기</button></span>`).replace(/^\d\. [^.:“”\n<]{2,14}:/gm, '<strong class="way">$&</strong>').replace(/^\d\. [^.:“”\n]{1,20}(?=\n지금: )/gm, '<strong class="step">$&</strong>').replace(/^(지금|이렇게): (?=“)(.*)/gm, (q, h, t) => `<span class="pair${h === '지금' ? '' : ' to'}"><b>${h}</b> ${t}</span>`).replace(/^선생님의 [^\n]*?올라가 있습니다\. [^\n]*?지워 주세요\./gm, '<strong>$&</strong>')); // ①②마다 1. 2. 3.이 따로 있으면(opt) 방법 이름을 띠로 나눕니다. 줄을 바꾸면 첫 줄은 강조하는 말이고, 마침표 없는 ①② 줄은 작은 제목입니다.
  return `<div class="ba${grave(x) || unify(x) ? ' grave' : ''}"><div><b>지금</b><p>${a.replace(/ (?=[①-⑨] )/g, '<br>')}</p></div><div><b>이렇게</b><p>${pinkText(wikiPic(drawnBox(named(b))))}</p></div></div>${x.must ? mustBox(x.must) : ''}${x.why ? `<details class="why" open><summary>이유</summary>${esc(x.why).split(/\n+/).map(t => `<p>${pinkText(br(t))}</p>`).join('')}</details>` : ''}`; };
/* 색인용 용어 설명처럼 그대로 붙여 넣을 글을 복사합니다. */
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-copy]'); if (!b) return; const t = b.previousElementSibling, was = '설명 복사하기';
  try { await navigator.clipboard.writeText(t.innerText); b.textContent = '복사했습니다'; }
  catch { getSelection().selectAllChildren(t); b.textContent = '글을 골라 두었습니다. 직접 복사해 주세요'; }
  setTimeout(() => b.textContent = was, 3000); });
const keepBtn = (m, x) => !SITE.judge || fixed(x) ? '' : must0(x) ? `<p class="keep must">${grave(x) ? '핵심 내용이 잘못되어 꼭 다시 써야 하는 부분입니다. 고쳐 주세요.' : unify(x) ? '책 전체의 통일성을 위해 꼭 넣어야 하는 부분입니다.' : redraw0(x) ? (/^[①-③] 출판사에 부탁하실 때만:/m.test(x.fix) ? '위 상자의 할 일은 출판사에 부탁하실 때만 해 주세요.' : /^저희 그림을/.test(x.must) ? '저희 그림을 넣으셨다면 위 상자의 할 일은 하지 않으셔도 됩니다. 쓰지 않으실 때만 모두 해 주세요.' : '그림을 새로 그려야 하면 위의 ‘반드시 해야 할 일’을 모두 해 주세요.') : '본문 첫 줄을 질문으로 시작하는 것은 모든 원고가 꼭 지켜야 하는 규칙입니다. 고쳐 주세요.'}</p>` : `<p class="keep"><button type="button" class="btn" data-keep="${esc(x.key)}">${kept(x) ? '다시 고칠 내용으로 되돌리기' : '확인했어요, 안 고쳐도 돼요'}</button> <span role="status"></span></p>`;
/* 피드백은 한 줄에 하나씩: 할 일과 위치만 보이고, 누르면 지금과 이렇게, 이유, 단추가 펼쳐집니다. 규칙 번호는 흐리게 끝에 둡니다. */
function fixes(m) {
  const f = FB[m.id]; if (!f) return '';
  const top = lastTurn(f), by = t => KINDS.flatMap(([k]) => f.items.filter(x => t(x) && x.kind === k)), left = by(open), no = by(kept), done = f.items.filter(fixed).sort((a, b) => (b.done || '').localeCompare(a.done || ''));
  const one = x => `<li id="${m.id}-r${f.items.indexOf(x) + 1}"><details class="one"><summary><b>${esc(todo(x))}</b> <span>${esc(x.where)}</span>${open(x) && top > 1 && turn(x) === top ? ` <em>새로 추가${x.added ? ' ' + stampOf(addedAt(x)) : ''}</em>` : ''}${open(x) && x.state ? ` <em>${esc(x.state)}</em>` : ''}${fixed(x) && x.done ? ` <time>${stampOf(doneAt(x))} 고침</time>` : ''}${kept(x) && KEPT[x.key] ? ` <time>${stampOf(KEPT[x.key])} 판단</time>` : ''}<i>${esc(x.code || '')}</i></summary>
    <div>${askBody(x, m)}<p class="see"><a href="${askLink(m, x)}">원고에서 이 자리 보기</a>${x.code ? ` <a href="#rules-${esc(x.code)}">공통 규칙 ${esc(x.code)} 보기</a>` : ''}</p>${keepBtn(m, x)}</div></details></li>`;
  const list = (l, c, name, say) => l.length ? `<section class="grp ${c}"><h4>${name} ${l.length}개 <span>${say}</span></h4><ol class="fix">${l.map(one).join('')}</ol></section>` : '';
  const all = (t, c, l) => `<p class="${c}">${l.map(k => `<button type="button" class="btn" data-all="${k}">${t[k]}</button>`).join('')}</p>`, name = ['전체 닫기', '전체 펼치기'];
  return (f.items.length > 1 ? all(name, 'all', [1, 0]) : '') + KINDS.map(([k, say, c]) => list(left.filter(x => x.kind === k).sort((a, b) => turn(b) - turn(a)), c, k, say)).join('')
    + list(no, 'past', '안 고치기로 한 내용', '선생님이 보고 안 고쳐도 된다고 판단한 피드백입니다') + list(done, 'past', '고친 내용', '') + (f.items.length > 1 ? all(name, 'all end', [0]) : '');
}
/* 선생님 화면의 원고 한 편: 제목, 남은 개수, 먼저 볼 점만 보이고 나머지는 '고칠 내용 보기'를 누르면 나옵니다(인형, 2026-12-23). */
function brief(m) {
  const f = FB[m.id], s = status(m), n = f ? f.items.length : 0, d = f ? f.items.filter(fixed).length : 0, k = f ? f.items.filter(kept).length : 0, left = n - d - k;
  const badge = s.c === 'wait' ? (redo(m) ? '<span class="st redo">재수정 요청</span>' : '') : st(m);
  const note = [!f ? '피드백을 준비하고 있습니다. 나오면 이 자리에 표시됩니다.' : '', s.c === 'new' ? '새로 올린 원고를 확인하고 있습니다. 끝나면 고친 곳과 새 요청이 여기에 나옵니다.' : '',
    f?.first && !d ? `<b>먼저 볼 점</b> ${firstNote(m, f.first)}` : '', d || k ? `${n}개 중 ${[d && `<b>${d}개 고침</b>`, k && `${k}개는 안 고치기로 함`].filter(Boolean).join(', ')}` : ''].filter(Boolean);
  return `<article class="card brief${s.c !== 'new' && redo(m) ? ' again' : ''}" id="${m.id}"><div class="head"><h3><span class="num">${m.num}번</span> <a href="#m-${m.id}">${esc(m.title)}${place(m)}</a></h3><p class="cnt">${badge}${KINDS.filter(([k]) => rest(m, k).length).map(([k, , c]) => `<span class="${c}">${k} <b>${rest(m, k).length}</b></span>`).join('')}</p></div>
  ${note.map(t => `<p>${t}</p>`).join('')}${f ? `<details class="more"><summary><span class="btn${left ? '' : ' soft'}">${left ? '고칠 내용 보기' : '고친 내용 보기'}</span><span class="btn">접기</span><small>마지막 업로드 ${stampOf(last(m))}</small></summary>${fixes(m)}<details class="days"><summary>올린 날짜와 피드백 날짜 모두 보기</summary>${progress(m)}</details></details>` : `<p class="small soft">마지막 업로드 ${stampOf(last(m))}</p>`}</article>`;
}
/* 이름 밑의 개별 안내사항: 재수정 요청이 열린 원고마다 한 줄. 메인의 재수정 요청과 같은 자료를 씁니다. */
const longDay = at => { const [d, t] = at.split(' '), x = new Date(d + 'T00:00'), [h, n] = (t || '').split(':'); return `${x.getMonth() + 1}월 ${x.getDate()}일(${'일월화수목금토'[x.getDay()]})${t ? ` ${h < 12 ? '오전' : '오후'} ${h % 12 || 12}시${+n ? ` ${+n}분` : ''}` : ''}`; };
/* 선생님 한 분에게 남기는 안내: data/answers.md. '## 이름 | 답한 때 | 무엇에 대한 답 | 상자 제목' 아래에 글을 적습니다. 그림 링크만 적은 줄은 그림을 함께 보여 줍니다. 상자 제목은 적지 않으면 '질문하신 것에 대한 답변'입니다. 재수정 요청과 상관없이 지울 때까지 남습니다.
   끝에 피드백 번호(p96:5-7)를 더 적으면 맨 위에 나오고, 그 피드백을 여는 버튼이 붙고, 그 피드백이 고쳐지면(또는 안 고치기로 하면) 저절로 사라집니다.
   번호를 쉼표로 여러 개 적고 줄 끝마다 [p116:1-8]처럼 적으면 줄마다 버튼이 붙고, 고쳐진 줄부터 사라집니다. 한 줄에 [p96:5-25, p96:5-26]처럼 여럿을 적으면 버튼도 여럿이고, 모두 끝나야 그 줄이 사라집니다. */
let ANSWERS = '';
function answers(n, first = false) {
  const live = k => FB[k.split(':')[0]]?.items.find(x => x.key === k && open(x));
  const l = ANSWERS.replace(/<!--[\s\S]*?-->/g, '').split(/^## +/m).slice(1).map(t => { const [head, ...body] = t.trim().split('\n'), [who, at, what, title = '질문하신 것에 대한 답변', key = ''] = head.split('|').map(x => x.trim()); return {who, at, what, title, key, b: body.join('\n').trim()}; }).filter(a => a.who === n && !!a.key === first).filter(a => { if (!a.key) return true;
    a.left = a.key.split(/[,\s]+/).filter(k => live(k)); let i = 0;
    a.b = a.b.split('\n').filter(t => { const k = t.match(/\[(p\d+:\d+-\d+(?:, *p\d+:\d+-\d+)*)\]\s*$/); return !k || k[1].split(/, */).some(k => a.left.includes(k)); }).map(t => t.replace(/^\d+(?=\. )/, () => ++i)).join('\n');
    return a.left.length; });
  const go = (k, t) => { const id = k.split(':')[0]; return `<a class="btn" href="#${person(n)}-${id}-r${FB[id].items.indexOf(live(k)) + 1}">${t ? esc(live(k).where) + ' 고치기' : '고칠 내용 보기'}</a>`; };
  return [...new Set(l.map(a => a.title))].map(t => `<div class="answer"><h3>${esc(t)}</h3>${l.filter(a => a.title === t).map(a => `<div>${noticeBody(a.b).replace(/<p>(<a href="([^"]+)"[^>]*>([^<]*?)(?: 보기)?<\/a>)<\/p>/g, (q, l, u, t) => { const s = shot(u, t); return s ? `<p class="shot">${s}${l}</p>` : q; }).replace(/\s*\[(p\d+:\d+-\d+(?:, *p\d+:\d+-\d+)*)\]/g, (q, ks) => { const l = ks.split(/, */), on = l.filter(k => a.left?.includes(k)); return on.length ? `<br><span class='gos'>${on.map(k => go(k, l.length > 1)).join('')}</span>` : ''; })}${a.key && !/\[p\d+:/.test(a.b) ? a.left.map(k => go(k)).join(' ') : ''}<p class="small">${esc(a.what)}${a.what && a.at ? ' · ' : ''}${a.at ? `<span>${longDay(a.at)}</span>` : ''}</p></div>`).join('')}</div>`).join('');
}
/* 이름 아래의 [개별 안내사항]: 먼저 꼭 고칠 오류, 재수정 요청, 질문에 대한 답변 */
function personal(l) {
  const t = answers(l[0].author, true) + again(l) + answers(l[0].author);
  return t ? `<section class="personal"><h2>[개별 안내사항]</h2>${t}</section>` : '';
}
function again(l) {
  const q = l.filter(redo); if (!q.length) return '';
  const up = m => longDay(upAt(m).at(-1)), same = q.every(m => up(m) === up(q[0])), go = m => `#${person(m.author)}-${m.id}`;
  if (q.length === 1) { const [m] = q; return `<div><p><strong>${up(m)}</strong>에 올리신 <strong>${m.num}번 원고 “${esc(m.title)}”</strong>에 피드백이 있어 재수정을 요청드립니다. <strong>${counts(m)}</strong></p><p>요청 시간: <strong>${longDay(redo(m).at)}</strong></p><a class="btn" href="${go(m)}">${m.num}번 원고 피드백 보기</a></div>`; }
  /* 여러 편이면 원고마다 두 줄로 줄여 적습니다. */
  return `<div><p>${same ? `<strong>${up(q[0])}</strong>에 올리신` : '올리신'} 원고 <strong>${q.length}편</strong>의 재수정을 요청드립니다. 원고를 누르면 고칠 내용이 나옵니다.</p>
  <ul>${q.map(m => `<li><a href="${go(m)}">${m.num}번 ${esc(m.title)}</a> <b>${counts(m)}</b><p class="small">${same ? '' : `<span>올린 시간 ${up(m)}</span> `}<span>요청 시간 ${longDay(redo(m).at)}</span></p></li>`).join('')}</ul></div>`;
}
function personView(k) {
  const n = people[k - 1]; if (!n) return peopleView();
  const l = items.filter(m => m.author === n).sort((a, b) => a.num - b.num);
  return `<section class="wrap"><p class="small"><a href="#people">내 원고 수정</a></p><h1>${esc(n)} 선생님</h1>${personal(l)}${SITE.on && SITE.folders?.[n] ? `<p class="drive"><a class="btn up" href="${esc(SITE.folders[n])}" target="_blank" rel="noopener">수정 원고 업로드 <small>내 구글 드라이브 폴더</small></a>${SITE.photos?.[n] ? ` <a class="btn" href="${esc(SITE.photos[n])}" target="_blank" rel="noopener">원본 사진 폴더 (권장)</a>` : ''}</p>` : ''}<p>원고 ${l.length}편 가운데 <strong>수정 완료 ${l.filter(m => status(m).c === 'done').length}편</strong>입니다. 마감은 <strong>12월 30일(수)</strong>입니다.</p><p><strong>필수, 확인, 권장이 모두 0개</strong>가 되어야 ‘수정 완료’입니다.${SITE.judge ? ' 고치지 않을 피드백은 ‘확인했어요, 안 고쳐도 돼요’를 꼭 눌러 주세요.' : ''}</p>
  ${l.map(brief).join('')}
  <h2 style="margin-top:44px">다른 선생님</h2>${nameList(n)}</section>`;
}

/* 질문 방법: how.md의 제목(#, ##), 표, 문단을 책 쪽으로 그립니다. 예시 원고는 <!-- id: p164 -->로 잇습니다. */
let HOW = '';
function howPages() {
  const cell = r => r.replace(/^\||\|$/g, '').split('|').map(c => esc(c.trim()));
  const one = s => s.trim().split(/\n\s*\n/).map(x => {
    if (/^#+ /.test(x)) return x.startsWith('## ') ? `<h2>${esc(x.slice(3))}</h2>` : `<h1>${esc(x.slice(2))}</h1>`;
    if (x.startsWith('|')) { const [h, , ...rows] = x.split('\n').map(cell); return `<table><tr>${h.map(c => `<th>${c}</th>`).join('')}</tr>${rows.map(r => `<tr>${r.map((c, i) => `<td data-h="${h[i]}">${c}</td>`).join('')}</tr>`).join('')}</table>`; }
    const id = x.match(/<!--\s*id:\s*(p\d+)\s*-->/)?.[1]; x = x.replace(/<!--.*?-->/g, '').trim();
    if (byId[id]) return `<p class="from">질문 예시: <a href="#m-${id}">${esc(x.replace(/^질문 예시:\s*/, ''))}</a> <span class="soft">${ref(byId[id])}</span></p>`;
    return `<p${/^\(출처/.test(x) ? ' class="src"' : ''}>${esc(x).replace(/^(쉽게 말하면|유래|예시 풀이|수업 활용|도움말):/, '<strong>$&</strong>')}</p>`;
  }).join('');
  return HOW.split(/^(?=## )/m).map(s => `<article class="page how">${one(s)}</article>`).join('');
}
const howView = () => `<section class="wrap hows">${howPages()}</section>`;

/* e북 */
const bookPages = b => ['cover', 'toc', 'how', 'korea', 'world', ...items.filter(m => m.book === b).map(m => m.id), 'index'];
const pageHref = (b, p) => byId[p] ? '#m-' + p : p === 'cover' ? '#book' + b : `#book${b}-${p}`;
const bold = (t, bs) => { let h = esc(t); for (const b of bs || []) if (b.length > 1 && b.length < t.length * .8) h = h.replace(esc(b), x => `<strong>${x}</strong>`); return h; };
/* 원고 쪽: data/pages/<id>.json의 블록을 그립니다. 형식은 tools/hwp.py와 tools/pages.py에 있습니다. */
const PAGE = {photo: '사진', q: '질문', a: '예시 답변', qa: '질문과 예시 답변', body: '본문', box: '박스', tail: '참고 자료', terms: '색인용 용어 설명', place: '지도 표기 대상 지역'};
const plainText = b => (b.p || []).map(t => t[0]).join('');
const link = t => esc(t).replace(/https?:\/\/[^\s<>)]+/g, u => `<a href="${u}" target="_blank" rel="noopener">${u}</a>`);
/* 질문 표의 문단: 질문이면 'ask'(앞에 점), 답이면 'ans'(질문 글에 맞춰 들여쓰기). 번호가 붙은 질문은 그대로 둡니다. */
const DOT = /^\s*[•●·▪\-–]\s*/;
function askKind(b, after) {
  const t = plainText(b).trim(), q = t.split(/\n\s*[:：]/)[0];
  if (/^[:：;]/.test(t)) return 'ans';
  if (/^\d/.test(b.n)) return '';
  if (b.a === 'c' || /^([<※]|\d+[.)]|[①-⑳]|Q\d*[.)])/.test(t)) return '';
  if (DOT.test(t) || /[?？]/.test(q) || /(까|보자|봅시다|보세요|하시오)\.?$/.test(q)) return 'ask';
  return after ? 'ans' : '';
}
/* 사진 밑에 따로 적은 제목과 출처도 캡션 모양(가운데, 작은 글씨)으로 맞춥니다. */
const SOURCE = /^[\s\-–*※]*[(\[<]?\s*(자료|사진|그림|이미지)?\s*출처\s*[:：]/, FIG = /^\s*[(\[<]?\s*(그림|사진|표|지도)\s*\d+/;
const isCap = (b, prev) => { const t = b?.p ? plainText(b) : ''; return !!t && t.length < 200 && (/^\s*▲/.test(t) || !!prev && (prev.img || prev.tbl || isCap(prev, {img: 1})) && (SOURCE.test(t) || FIG.test(t) && t.length < 120)); };
function blocks(m, l, ask) {
  let seen = false;
  /* site.json의 "pairs"에 원고마다 [왼쪽 사진 제목, 오른쪽 사진 제목]의 일부를 적으면, 이어지는 두 사진을 나란히 놓습니다. 새 한글 파일로 바뀌어도 제목이 같으면 그대로 됩니다. */
  const duo = at => (SITE.pairs?.[m.id] || []).some(q => q.every((t, i) => l[at + i]?.img && plainAll(l[at + i].cap || []).includes(t)));
  /* site.json의 "grow"에 적은 선생님의 사진은 본문 너비에 가깝게 키웁니다. 세로로 긴 사진은 조금 덜 키우고, 사진의 원래 크기보다 크게 늘리지는 않습니다. */
  const grow = (SITE.grow || []).includes(m.author), size = b => { const r = b.s[1] / b.s[0]; return grow ? `width:${Math.max(b.w, r < .8 ? 94 : r < 1.2 ? 75 : 60)}%;max-width:min(100%,${b.s[0]}px)` : `width:${Math.max(b.w, 12)}%`; };
  return l.map((b, at) => {
    const cap = b.cap ? `<figcaption>${blocks(m, b.cap)}</figcaption>` : '';
    if (b.p) {
      const k = ask ? askKind(b, seen) : '', cl = [isCap(b, l[at - 1]) ? 'capt' : b.a === 'c' ? 'mid' : b.a ? 'end' : '', k, b.n && !k ? 'li' : ''].filter(Boolean).join(' ');
      seen ||= k === 'ask';
      const t = b.p.map(([t, bold, c], i) => { if (k === 'ask' && !i) t = t.replace(DOT, ''); const h = link(t).replace(/\n/g, '<br>'); return bold || c ? `<${bold ? 'strong' : 'span'}${c ? ` style="--c:${c}" class="ink"` : ''}>${h}</${bold ? 'strong' : 'span'}>` : h; }).join('');
      return b.h ? `<h3>${t.replace(/[[\]]/g, '')}</h3>` : `<p${cl ? ` class="${cl}"` : ''}>${b.n && !k ? `<i>${esc(b.n)}</i>` : ''}${t}</p>`;
    }
    if (b.img) return `${duo(at) ? `<div class="duo${grow ? ' big' : ''}">` : ''}<figure style="${size(b)}"><img src="img/${m.id}/${b.img}" width="${b.s[0]}" height="${b.s[1]}" loading="lazy" alt="${esc((b.cap || []).map(plainText).join(' ').replace(/^▲\s*/, '') || m.title + ' 원고 사진')}">${(SITE.blur || []).includes(`${m.id}/${b.img}`) ? '<small class="hid">개인정보라 사이트에서만 잠시 가렸습니다.</small>' : ''}${cap}</figure>${duo(at - 1) ? '</div>' : ''}`;
    if (!b.tbl) return '';
    if (b.tbl.length === 1 && b.tbl[0].length === 1) return `<div class="box"${b.tbl[0][0].bg ? ` data-bg style="--bgc:${b.tbl[0][0].bg}"` : ''}>${blocks(m, b.tbl[0][0].b, ask)}</div>${cap}`;
    const cols = Math.max(...b.tbl.map(r => r.reduce((n, c) => n + (c.c || 1), 0)));
    return `<figure class="tbl" style="width:${b.w > 60 ? 100 : b.w}%"><div><table class="${cols > 6 ? 'many wide' : cols > 3 ? 'many' : ''}">${b.tbl.map(r => `<tr>${r.map(c => `<td${c.c ? ` colspan="${c.c}"` : ''}${c.r ? ` rowspan="${c.r}"` : ''}${c.bg ? ' data-bg' : ''} style="width:${c.w}%${c.bg ? `;--bgc:${c.bg}` : ''}">${blocks(m, c.b, ask && !c.bg)}</td>`).join('')}</tr>`).join('')}</table></div>${cap}</figure>`;
  }).join('');
}
/* 색인용 용어를 본문에서 굵게 합니다. 선생님이 이미 굵게 쓴 용어는 그대로 두고,
   사이트가 대신 굵게 한 용어(site)와 본문에 없는 용어(none)는 원고 위에 따로 알려 줍니다. */
function boldTerms(m, ps) {
  const body = ps.filter(p => p.k === 'body').flatMap(p => p.b).filter(b => b.p), out = {site: [], none: []};
  for (const [w] of m.terms) {
    const key = w.replace(/[(（].*?[)）]/g, '').replace(/\s/g, '');
    const re = new RegExp([...key].map(c => c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s*'), 'g');
    let first = null, own = false;
    for (const b of body) {
      const on = b.p.flatMap(([t, x]) => Array(t.length).fill(x));
      for (const f of plainText(b).matchAll(re)) { const e = f.index + f[0].length; const whole = !/^[가-힣]/.test(plainText(b).slice(e)) || /^(은|는|이|가|을|를|의|에|과|와|도|로|으로|인|라|처럼|까지|부터|보다|만)(?![가-힣]{3})/.test(plainText(b).slice(e)); if (!first || whole && !first[3]) first = [b, f.index, e, whole]; own ||= on.slice(f.index, e).every(Boolean); }
    }
    if (own) continue;
    if (!first) { out.none.push(w); continue; }
    const [b, from, to] = first; let at = 0;
    b.p = b.p.flatMap(([t, x, c]) => { const i = Math.min(Math.max(from - at, 0), t.length), j = Math.min(Math.max(to - at, 0), t.length); at += t.length; return [[t.slice(0, i), x, c], [t.slice(i, j), true, c], [t.slice(j), x, c]].filter(q => q[0]); });
    out.site.push(w);
  }
  return out;
}
/* 원고 끝에 적은 것 가운데 색인용 용어 설명과 다루는 지역은 원고 마지막 쪽(termSheet)에, 참고 자료는 제자리에 보여 줍니다. */
function restTail(m) {
  const rest = []; let on = true;
  for (const b of (PAGES[m.id] || []).filter(p => p.k === 'tail').flatMap(p => p.b)) { if (b.h) { const t = plainText(b); on = /자료/.test(t) || !/색인|위치|지역|표기/.test(t); } if (on && !isPlace(m, b)) rest.push(b); }
  return rest;
}
/* 마지막 쪽의 지역 칸으로 옮겨 보여 주는 줄 ("다루는 지역: …" 또는 지역만 적은 줄) */
const isPlace = (m, b) => { const t = b.p ? plainText(b).trim() : ''; return !!t && !!m.written && m.written.split('\n').some(w => t === w || /^\[?\s*(원고에서 )?(다루(고 있)?는 ?)?지역\s*[\]:]/.test(t) && t.endsWith(w)); };
/* 색인용 용어 칸과 지역 칸: 선생님이 빠뜨리지 않게 원고마다 보여 줍니다. 실제 책에서 용어는 권마다 맨 뒤 색인으로 가고, 지역은 나오지 않습니다.
   지역 칸에는 선생님이 원고에 직접 쓴 것(written)만 넣습니다. 우리가 본문에서 읽어 낸 지역은 넣지 않습니다. */
const termSheet = m => `<article class="page sheet pg-terms"><h2>${PAGE.terms}</h2><p class="red">실제 책에서는 이 자리가 아니라 책 맨 뒤 색인으로 옮겨집니다.</p>${m.terms.length ? m.terms.map(([w, d]) => `<div class="term"><p><strong>${esc(w)}</strong></p><p>${esc(d)}</p></div>`).join('') : '<p class="empty"><span>아직 없습니다.</span> <span>원고 끝에 용어와 설명을 적어 주세요.</span></p>'}<section class="where"><h2>${PAGE.place}</h2><p class="red">실제 책에는 나오지 않습니다.</p>${m.written ? `<div class="term">${m.written.split('\n').map(t => `<p>${esc(t)}</p>`).join('')}</div>` : '<p class="empty"><span>아직 없습니다.</span> <span>원고 맨 아래에 적어 주세요.</span></p>'}</section><p class="folio">${ref(m)} · 원고 끝</p></article>`;
const termNote = m => { const {site, none} = TERMS[m.id] || {site: [], none: []};
  return (site.length ? `<p class="small" style="margin:6px 0 0"><strong>색인용 용어 볼드:</strong> ${esc(site.join(', '))}. 원고 파일에는 아직 굵게 되어 있지 않아 이 화면에서만 굵게 보입니다.</p>` : '')
    + (none.length ? `<p class="small" style="margin:6px 0 0"><strong>본문에 없는 색인용 용어:</strong> ${esc(none.join(', '))}</p>` : ''); };
/* 사진 쪽 첫머리에 적힌 제목이 있으면 그 제목을 쓰고, 두 번 나오지 않게 뺍니다. */
function sheets(m, ps) {
  const nt = s => s.replace(/[^0-9A-Za-z가-힣]/g, ''), T = nt(m.title).slice(0, 6), first = ps[0].b;
  const i = first.slice(0, 3).findIndex(b => b.p && !b.a?.includes('r') && plainText(b).length < 90 && !plainText(b).includes('▲') && (nt(plainText(b)).includes(T) || /^\s*(\[.*\]|Q\..*)\s*$/s.test(plainText(b)) && !/출처/.test(plainText(b))));
  const title = i < 0 ? m.title : plainText(first[i]).replace(/^\s*[[<【]\s*|\s*[\]>】]\s*$/g, '').replace(/^Q\.?\s*/, '').trim();
  ps = ps.map(p => p.k === 'tail' ? {...p, b: restTail(m)} : p.k === 'body' ? {...p, b: p.b.filter(b => !isPlace(m, b))} : p).filter(p => p.b.length);
  return ps.map((p, n) => `<article class="page sheet pg-${p.k}">${n ? `<h2>${PAGE[p.k]}</h2>` : `<p class="chapname">${part(chapters.find(c => c.name === m.chapter))}. ${esc(m.chapter)}</p><h1>${full(m, asked(title))}</h1>`}${blocks(m, n ? p.b : p.b.filter((b, j) => j !== i), /^(q|a|qa)$/.test(p.k))}<p class="folio">${ref(m)} · ${PAGE[p.k]}</p></article>`).join('') + termSheet(m);
}
const firstLetter = w => { const c = w.charCodeAt(0) - 0xac00; return c >= 0 && c < 11172 ? 'ㄱㄱㄴㄷㄷㄹㅁㅂㅂㅅㅅㅇㅈㅈㅊㅋㅌㅍㅎ'[Math.floor(c / 588)] : 'A–Z·숫자'; };
const byLetter = ([a], [b]) => (a[0] === 'A') - (b[0] === 'A') || a.localeCompare(b, 'ko');
function indexData(only) {
  const g = new Map();
  const add = (w, m, d) => { const k = w.replace(/\s/g, '').toLowerCase(); if (!g.has(k)) g.set(k, {w, ms: [], d: ''}); const e = g.get(k); if (!e.ms.includes(m)) e.ms.push(m); if (d && !e.d) e.d = d; };
  for (const m of items) if (!only || m.book === only) { m.terms.forEach(([w, d]) => add(w, m, d)); m.topics.forEach(w => add(w, m)); }
  const out = {}; [...g.values()].sort((a, b) => a.w.localeCompare(b.w, 'ko')).forEach(e => (out[firstLetter(e.w)] ??= []).push(e));
  return Object.entries(out).sort(byLetter);
}
const indexHtml = only => `<div class="idx long">${indexData(only).map(([k, l]) => `<section data-k="${k}"><h2>${k}</h2>${l.map(e => `<div data-w="${esc(e.w + e.d)}"><strong>${esc(e.w)}</strong> ${e.ms.map(m => `<a href="#m-${m.id}" title="${esc(m.title)} (${esc(m.author)})">${only ? short(m) : ref(m)}</a>`).join('')}${e.d ? `<p>${esc(e.d)}</p>` : ''}</div>`).join('')}</section>`).join('')}</div>`;
/* e북의 피드백 표시: 요청의 '지금 원고'에 따옴표로 적힌 글, 또는 '위치'에 적힌 사진·표·박스·영역을 원고에서 찾아 상자를 두릅니다.
   글이 그대로 나오지 않거나 어디인지 뚜렷하지 않으면 엉뚱한 곳에 두지 않고 원고 맨 위 목록으로 보냅니다. */
const flat = s => s.replace(/[\s“”‘’"'`]/g, '');
const esr = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/* 표시로 붙인 단추 글씨를 뺀 원고 글 */
const words = e => { if (!e.querySelector('.fbtag')) return e.textContent; const c = e.cloneNode(true); c.querySelectorAll('.fbtag').forEach(t => t.remove()); return c.textContent; };
/* 문단마다 글을 이어 붙이고, 빈칸과 따옴표를 뺀 글자가 어느 글자 마디의 몇 번째였는지 적어 둡니다. */
function lines(root) {
  return [...root.querySelectorAll('.sheet h1 .tt,.sheet p:not(.folio,.chapname),.sheet h3,.pg-terms h2')].map(e => {
    const w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT), at = []; let t = '';
    while (w.nextNode()) { const n = w.currentNode; if (n.parentNode.closest('.fbtag')) continue; for (let i = 0; i < n.data.length; i++) { const c = flat(n.data[i]); if (c) { t += c; at.push([n, i]); } } }
    const pg = e.closest('.sheet').className.match(/pg-(\w+)/)[1];
    return {e, t, at, pg: e.closest('h1') ? 'title' : pg, box: !!e.closest('.box') || pg === 'box', cap: !!e.closest('figcaption,.capt')};
  });
}
/* '위치'에 적힌 말로 찾을 쪽을 좁힙니다. */
function region(where) {
  const r = []; const has = re => re.test(where);
  if (has(/제목/) && !has(/사진|그림|지도|박스|표/)) r.push(l => l.pg === 'title');
  if (has(/답변/)) r.push(l => /^(a|qa)$/.test(l.pg)); if (has(/질문/)) r.push(l => /^(q|qa)$/.test(l.pg)); else if (!has(/답변/) && has(/영역|See|Think|Wonder/)) r.push(l => /^(q|a|qa)$/.test(l.pg));
  if (has(/첫 쪽/)) r.push(l => /^(photo|title)$/.test(l.pg));
  if (has(/설명\]|본문|문단/)) r.push(l => l.pg === 'body');
  if (has(/박스/)) r.push(l => l.box);
  if (has(/원고 끝|색인용/)) r.push(l => /^(tail|terms)$/.test(l.pg));
  return r.length ? l => r.some(f => f(l)) : () => true;
}
function seek(ls, q) {
  const end = /^\s*~/.test(q), parts = q.replace(/^[\s~▲•]+/, '').split(/…|\.{3}/).map(flat).filter(Boolean), out = [];
  if (!parts.length) return out;
  const re = new RegExp(parts.map(esr).join('.*?') + (end ? '(?![가-힣])' : ''), 'g');
  for (const l of ls) for (const m of l.t.matchAll(re)) if (m[0]) out.push({l, from: m.index, to: m.index + m[0].length});
  return out;
}
/* 물결표가 아닌 짧은 말은 여러 곳에 나오면 어디인지 알 수 없어 쓰지 않습니다. */
function findText(ls, x) {
  const inside = region(x.where), all = /전체|곳|\[질문\]과 \[예시 답변\]/.test(x.where), qs = [...x.now.matchAll(/“([^”]+)”/g)].flatMap(m => m[1].split(/\n|\s\/\s/));
  if (!qs.length && flat(x.now).length > 5) qs.push(x.now);
  /* 영역 이름에 뜻을 적어 달라는 요청은 뜻 없이 글자만 있는 영역을 모두 표시합니다. */
  if (names(x)) { const l = ls.filter(l => /^(q|a|qa)$/.test(l.pg) && /^[NEWS]$/.test(l.t)); if (l.length) return l.map(l => ({l, from: 0, to: 1})); }
  /* 원고 끝의 “용어: 설명”과 “[다루는 지역] 이름”은 e북에서 줄이 나뉘어 있어 원고 끝 쪽에서만 나누어 찾습니다. */
  const got = [], end = ls.filter(l => l.pg === 'terms');
  if (/원고 끝|색인용/.test(x.where)) qs.splice(0, qs.length, ...qs.filter(q => {
    if (seek(ls, q).length) return true;
    const p = q.match(/^\[?다루(?:는|고 있는) 지역\]?[\s:-]*(.*)$/), t = q.match(/^([^:]{2,20}?)\s*:\s*(.{4,})$/);
    const l = /^\[?색인용 ?용어 ?설명\]?$/.test(q) ? [PAGE.terms] : p ? [PAGE.place, p[1]] : t ? [t[1], t[2]] : [], hit = l.filter(Boolean).flatMap((w, i) => seek(end, w).filter(h => !t || i || h.to === h.l.t.length && !h.from));
    got.push(...hit); return !hit.length;
  }));
  /* 표기를 통일해 달라는 요청은 고칠 표기만 띄어쓰기까지 똑같은 것을 찾아, 나온 곳을 모두 표시합니다. */
  const same = x.code === 'E-3' && /통일/.test(x.fix), good = same ? [...x.fix.split('통일')[0].split(/[.!?]\s/).at(-1).matchAll(/“([^”]+)”/g)].map(m => m[1]) : [];
  const exact = (h, q) => /\s/.test(q.trim()) === /\s/.test(h.l.at.slice(h.from, h.to).reduce(([t, l, o], [n, p]) => [n, p, o + (l < 0 || t === n && p === l + 1 ? '.' : ' ')], [null, -1, ''])[2]);
  for (const q of qs) {
    const n = flat(q.replace(/[~▲…]/g, '')).length; if (!n) continue;
    if (same && n > 1) {
      if (good.includes(q.trim())) continue;
      const l = seek(ls, q).filter(h => h.l.pg !== 'terms' && exact(h, q)); if (l.length && l.length <= 20) { got.push(...l); continue; }
    }
    const every = seek(ls, q).filter(h => h.l.pg !== 'terms' || /원고 끝|색인용/.test(x.where)), here = every.filter(h => inside(h.l)), end = /^\s*~/.test(q);
    const pick = here.length ? here : n > 5 ? every : [];
    if (!pick.length || n < 2 && pick.length > 1 || !all && !end && n < 6 && pick.length > 2 || pick.length > (end ? 60 : 12)) continue;
    got.push(...(all || end || n < 6 ? pick : pick.slice(0, 1)));
  }
  /* 겹치거나 맞닿은 자리는 하나로 합칩니다. */
  const out = [];
  for (const h of got.sort((a, b) => ls.indexOf(a.l) - ls.indexOf(b.l) || a.from - b.from)) { const g = out.at(-1); if (g?.l === h.l && h.from <= g.to) g.to = Math.max(g.to, h.to); else out.push(h); }
  return out;
}
const NTH = ['첫', '두|둘째', '세|셋째', '네|넷째', '다섯'];
/* 위치 칸의 말만으로 자리를 정할 수 없는 요청은 data/spots.json에 손으로 적어 둡니다. 숫자는 그림 파일 번호, 나머지는 원고 글입니다. */
function ownSpot(root, x) {
  const no = f => f.querySelector('img')?.getAttribute('src').split('/').pop().replace(/^(BIN0*|image)|\.webp.*$/g, '');
  return (SPOTS[x.key] || []).map(k => /^\d+(-\d+)?$/.test(k) ? [...root.querySelectorAll('.sheet figure')].find(f => !f.querySelector('figure') && no(f) === k)
    : [...root.querySelectorAll('.sheet p,.sheet h3')].find(e => flat(words(e)).includes(flat(k)))).filter(Boolean);
}
/* 글이 없는 요청: 위치가 가리키는 사진, 표, 박스, 질문 영역을 찾습니다. */
function findBlock(root, x) {
  const w = x.where, figs = [...root.querySelectorAll('.sheet figure')].filter(f => !f.querySelector('figure')), first = figs.filter(f => f.closest('.pg-photo'));
  if (/^제목/.test(w)) return [root.querySelector('.sheet h1 .tt')];
  if (/원고 끝|전체 |원고 전체|파일/.test(w) && !/사진|그림|지도|표/.test(w)) return [];
  const areas = w.match(/(See|Think|Wonder|Who|When|Where|What|Why|How|[NESW](?=\())/g);
  if (areas && !/설명\]/.test(w)) {
    const pg = /답변/.test(w) ? '.pg-a,.pg-qa' : '.pg-q,.pg-qa', rows = [...root.querySelectorAll('.sheet td,.sheet p')].filter(e => e.closest(pg));
    const no = w.match(/(\d+)번/), out = [];
    for (const a of new Set(areas)) {
      const lab = rows.find(e => { const t = words(e).trim(); return t.length < 60 && new RegExp(a.length > 1 ? `^\\W*${a}` : `^\\W*${a}(?![a-z])|\\(${a}\\)`, 'i').test(t) && !/[?？]/.test(t); });
      const tr = lab?.closest('tr'); if (!tr) continue;
      if (no && areas.length === 1) { const l = [...tr.querySelectorAll('.ask')], n = l[no[1] - 1]; if (!n) { out.push(tr.querySelector('td:last-child')); continue; } const nx = n.nextElementSibling; out.push(/답변/.test(w) && nx?.matches('.ans') ? nx : n); }
      else out.push(tr.querySelectorAll('td').length > 1 && lab.tagName === 'TD' ? lab : tr.querySelector('td'));
    }
    return out;
  }
  if (/박스/.test(w) && !/그림|사진|지도/.test(w)) {
    const bs = [...root.querySelectorAll('.sheet .box')].filter(b => !b.closest('.pg-photo')), key = flat(w.replace(/박스.*/, '').replace(/[<>]/g, ''));
    if (/^\d*개?$/.test(key)) return /\d+개/.test(w) ? +w.match(/(\d+)개/)[1] === bs.length ? bs : [] : bs.length === 1 ? bs : [];
    const hit = bs.filter(b => flat(words(b)).slice(0, 60).includes(key)); return hit.length === 1 ? hit : [];
  }
  if (/사진|그림|지도|그래프|표|이미지|자료/.test(w)) {
    const head = /^첫 쪽/.test(w), nth = NTH.findIndex(n => new RegExp(`(${n}) ?(번째|째)`).test(w)), pool = head ? first : figs;
    if (head && /^첫 쪽 (사진|지도|그림|자료|표)( \d+장)?( 전체)?$/.test(w)) return first;
    if (nth >= 0) return pool[nth] && (head || figs.length > nth) ? [pool[nth]] : [];
    if (head && first.length === 1) return first;
    const n = w.match(/^사진 (\d+)장$/); if (n) return +n[1] === figs.length ? figs : [];
    const cap = f => { const s = f.nextElementSibling; return flat((f.querySelector('figcaption') ? words(f.querySelector('figcaption')) : '') + (s?.matches('.capt') ? words(s) : '')); };
    return w.split(/,|과 |와 /).flatMap(part => { const ks = part.replace(/첫 쪽|사진.*|그림.*|지도.*|그래프.*|표$|이미지.*/g, '').split(/\s+/).map(flat).filter(k => k.length > 1); if (!ks.length) return []; const hit = pool.filter(f => ks.every(k => cap(f).includes(k))); return hit.length === 1 ? hit : []; });
  }
  return [];
}
const kindOf = x => (KINDS.find(k => k[0] === x.kind)?.[2] || 'm') + (kept(x) ? ' no' : '');
const tagOf = (x, i) => `<button type="button" class="fbtag ${kindOf(x)}" data-r="${i}">${kept(x) ? '안 고치기로 함' : '피드백 요청'} ${esc(x.code || '')}</button>`;
/* 찾은 글을 mark로 감쌉니다. 글씨 모양이 달라 마디가 나뉘면 여러 개가 됩니다. */
function paint(h, cls) {
  const run = []; for (const [t, p] of h.l.at.slice(h.from, h.to)) { const r = run.at(-1); if (r?.t === t) r.b = p + 1; else run.push({t, a: p, b: p + 1}); }
  return run.map(({t, a, b}, j) => { const s = t.splitText(a), k = document.createElement('mark'); s.splitText(b - a);
    k.className = `${cls}${j ? '' : ' a'}${j === run.length - 1 ? ' z' : ''}`; s.replaceWith(k); k.append(s); return k; });
}
/* 상자를 그리고, 자리를 찾지 못한 요청의 번호를 돌려줍니다. 한 요청이 여러 곳이면 이름표는 첫 자리에만 답니다. */
function placeMarks(m, root) {
  const lost = [];
  /* 안 고치기로 한 요청은 맨 나중에 놓아, 같은 자리에 남은 요청이 있으면 그 색이 보이게 합니다. */
  (FB[m.id]?.items || []).map((x, i) => [x, i]).sort(([a], [b]) => kept(a) - kept(b)).forEach(([x, i]) => {
    if (fixed(x)) return;
    const own = ownSpot(root, x), ls = lines(root), hits = own.length ? [] : findText(ls, x), bl = own.length ? own : hits.length ? [] : [...new Set(findBlock(root, x).filter(Boolean))];
    if (!hits.length && !bl.length) return void lost.push(i);
    bl.forEach((e, n) => {
      if (!e.dataset.r) e.classList.add('fbbox', ...kindOf(x).split(' '));
      e.dataset.r = `${e.dataset.r || ' '}${i} `;
      if (!n) e.insertAdjacentHTML(e.matches('figure,.box') ? 'afterbegin' : 'beforeend', tagOf(x, i));
    });
    /* 뒤에서부터 감싸야 앞쪽 자리가 밀리지 않습니다. */
    hits.reverse().forEach((h, n) => {
      const ks = paint(h, `fb ${kindOf(x)}`); ks.forEach(k => k.dataset.r = ` ${i} `);
      if (n === hits.length - 1) ks.at(-1).insertAdjacentHTML('afterend', tagOf(x, i));
    });
  });
  return lost;
}
/* 상자를 그리지 못한 요청이 말하는 곳. '위치 칸'의 말로 원고 끝, 문단, 사진, 박스, 질문 쪽을 찾습니다.
   els는 차례로 보여 줄 자리, none은 자리가 없는 까닭입니다. 둘 다 없으면 아직 찾지 못한 것입니다. */
const ORD = ['첫', '둘째|두 번째', '셋째|세 번째', '넷째|네 번째', '다섯째', '여섯째', '일곱째', '여덟째', '아홉째', '열째'];
const COMMON = /^(첫|쪽|사진|그림|지도|그래프|표|이미지|자료|포스터|로고|전체|본문|가운데|박스|문단|부분|설명|표시|영역|질문|답변|답|중|용어|나머지|위치|원고|끝|위|아래|맨|이하|비교|첫번째|두번째|\d+(장|개|번|~\d+번)?|대부분|뒷부분|줄|제목|안)$/;
function spots(x, root) {
  const w = x.where, $ = q => [...root.querySelectorAll(q)], keys = t => [...new Set(t.replace(/[\[\]<>‘’“”…?,()·]/g, ' ').split(/\s+/).map(k => k.replace(/(의|과|와|에서|이하)$/, m => m === '의' || k.length > 2 ? '' : m)).filter(k => k.length > 1 && !COMMON.test(k)))];
  if (/새로 올려 주신 원고 파일/.test(w)) return {none: '새로 올려 주신 파일에만 있는 부분이라, 이전 원고가 보이는 이 화면에는 자리가 없습니다.'};
  if (/게시글|첨부파일|파일 이름/.test(w)) return {none: '파일이나 게시글에 대한 피드백이라 원고 안에는 자리가 없습니다.'};
  const paras = $('.pg-body p:not(.folio,.capt,.mid)').filter(p => !p.closest('.box,figure,td') && words(p).trim().length > 5 && !/^\s*(다루(고 있)?는 )?지역\s*:/.test(words(p))), long = paras.filter(p => words(p).trim().length > 25);
  const last = $('.sheet').at(-1), place = $('.where .term,.where .empty')[0], end = [...last.children].filter(e => !e.matches('.folio,.where')).at(-1), body = $('.pg-body')[0], out = [];
  const boxes = $('.sheet .box').filter(b => !b.closest('.pg-photo')), figs = $('.sheet figure:not(.tbl)').filter(f => !f.querySelector('figure')), q = $('.pg-q,.pg-qa'), a = $('.pg-a,.pg-qa');
  const near = f => { let t = words(f); for (let e = f.nextElementSibling; e?.matches('.capt,.mid,figcaption'); e = e.nextElementSibling) t += words(e); const b = f.closest('.box'); return flat(t) + (b ? flat(words(b)).slice(0, 60) : ''); };
  /* 말이 가장 많이 들어 있는 것만 남깁니다. */
  const best = (l, ks, text) => { const v = l.map(e => { const t = text(e); return ks.filter(k => t.includes(flat(k))).length; }), top = Math.max(0, ...v); return top ? l.filter((_, i) => v[i] === top) : []; };
  const boxOf = t => { const ks = keys(t); return ks.length ? best(boxes, ks, b => flat(words(b)).slice(0, 60)) : []; };
  if (/원고 전체/.test(w)) {
    if (x.code === 'B-2') return {els: q};
    if (!/^E-5|^D-5/.test(x.code || '')) out.push(...say(x));
    return out.length ? {els: out} : {none: '원고 전체에 대한 피드백이라 한 자리로 가지 않습니다.'};
  }
  /* 볼드나 색인에 추천한 단어가 본문에 있으면 그 문단으로 갑니다. */
  function say(x) { const t = [...`${x.now} ${x.fix}`.matchAll(/[‘“]([^’”]{2,40})[’”]/g)].map(k => flat(k[1])).filter(k => k.length > 1); return [...new Set(t.flatMap(k => paras.find(p => flat(words(p)).includes(k)) || []))]; }
  if (x.code === 'D-3') { const t = [...x.fix.split(/원고 끝|\(예/)[0].matchAll(/‘([^’]+)’/g)].map(k => flat(k[1])); out.push(...new Set(t.flatMap(k => paras.find(p => flat(words(p)).includes(k)) || []))); }
  const KIND = /사진|그림|지도|표|박스|설명|본문|문단|부분|질문|답변|영역|제목|원고/, parts = w.split(/,\s*(?![^\[]*\])|(?<=\]|답변|박스|본문)[과와]\s+/).filter(Boolean);
  parts.forEach((t, i) => { const k = parts.slice(i + 1).find(p => KIND.test(p))?.match(/박스|지도|사진|문단/)?.[0]; if (k && !KIND.test(t) && !/^[A-Z]/.test(t)) parts[i] = `${t} ${k}`; });
  for (const t of parts) {
    if (/^한글 파일의 메모/.test(t) && parts.length > 1) continue; // 메모는 화면에 없으므로 함께 적힌 자리만 봅니다.
    const n = +(t.match(/(\d+)(장|개)/)?.[1] || 0), ks = keys(t.replace(/^.*\[설명\]의?/, '').replace(/박스.*/, m => m.replace(/사진|그림|지도|표/g, '')));
    if (/원고 (맨 )?끝|색인용 용어|다루(고 있)?는 지역/.test(t)) { out.push(x.code === 'D-4' || /지역/.test(t) ? place : end); continue; }
    if (/원고 맨 위/.test(t)) { out.push($('.sheet h1')[0]); continue; }
    if (/본문( 상자)? 맨 위|\[설명\] 표시$/.test(t)) { out.push(paras[0] || body); continue; }
    if (/답변 표 위/.test(t)) { out.push(a[0]?.querySelector('h2')); continue; }
    if (/박스 아래/.test(t)) { out.push(boxes.at(-1) || end); continue; }
    if (/사진|그림|지도|그래프|(^|\s)표$|표 |포스터|로고|이미지|피라미드/.test(t) && !/(박스|원고) 제목$/.test(t)) {
      const inBox = /박스/.test(t) ? boxOf(t.replace(/박스.*/, '')) : [], pool = inBox.length ? figs.filter(f => inBox.some(b => b.contains(f))) : /첫 쪽/.test(t) ? figs.filter(f => f.closest('.pg-photo')) : /본문|설명\]/.test(t) ? figs.filter(f => f.closest('.pg-body')) : /박스/.test(t) ? figs.filter(f => f.closest('.box')) : figs;
      const all = /(^|\s)표(\s|$)/.test(t) ? [...pool, ...$('.pg-body .tbl,.pg-box .tbl,.pg-photo .tbl')] : pool, hit = best(all, ks, near);
      out.push(...(hit.length && !(n > hit.length) ? hit : all.length ? ks.length && n && n !== all.length && !/전체/.test(t) ? all.slice(0, 1) : all : inBox.length ? inBox : /박스/.test(t) && boxes.length ? boxes : figs)); continue;
    }
    if (/박스/.test(t)) { const hit = boxOf(t); out.push(...(hit.length ? hit : boxes.length ? boxes : [end])); continue; }
    if (/질문|답변|영역|^(See|Think|Wonder|[A-Z](,|\(|\s|$))/.test(t)) { const s = /답변/.test(t) ? a : q; out.push(...(s.length ? s : q)); continue; }
    if (/설명|본문|문단|부분/.test(t) || paras.length) {
      const o = ORD.flatMap((k, i) => new RegExp(`(${k}) ?(문단|줄|,|$)|(${k}), `).test(t) || new RegExp(`(${k})( 문단)?,? *(${ORD[i + 1]}) 문단`).test(t) ? [i] : []);
      if (/마지막 문단|뒷부분/.test(t)) { out.push(paras.at(-1)); continue; }
      if (o.length) { /* 짧은 줄을 문단으로 세었는지에 따라 차례가 달라져, '지금 원고'의 말과 더 맞는 쪽을 고릅니다. */
        const ks = keys(x.now), fit = p => p ? ks.filter(k => flat(words(p)).includes(flat(k))).length : -1;
        const ls = [paras, long].map(l => o.map(i => l[i])), sc = ls.map(l => l.reduce((a, p) => a + fit(p), 0)); out.push(...(sc[0] > sc[1] || o[0] === 0 ? ls[0] : ls[1]).filter(Boolean)); continue; }
      const hit = ks.length ? best(paras, ks, p => flat(words(p))) : say(x);
      out.push(...(hit.length ? hit : [body])); continue;
    }
  }
  const els = [...new Set(out.filter(Boolean))]; return els.length ? {els} : {};
}
/* 피드백 표시를 켜고 끈 상태를 이 기기에 기억합니다. */
let showFb = true; try { showFb = localStorage.getItem('marks') !== 'off'; } catch {}
function setMarks(on) {
  showFb = on; try { localStorage.setItem('marks', on ? 'on' : 'off'); } catch {}
  closeCard(); view.querySelector('.read')?.classList.toggle('clean', !on);
  view.querySelectorAll('[data-marks]').forEach(b => { b.setAttribute('aria-checked', on); b.querySelector('b').textContent = on ? '켜짐' : '꺼짐'; });
}
const asksLeft = m => (FB[m.id]?.items || []).filter(x => !fixed(x)).length;
const askLink = (m, x) => `#m-${m.id}-r${FB[m.id].items.indexOf(x) + 1}`;
const fbBar = m => asksLeft(m) ? `<div class="fbbar"><button type="button" role="switch" aria-checked="${showFb}" data-marks>피드백 표시 <b>${showFb ? '켜짐' : '꺼짐'}</b></button><a href="#${person(m.author)}-${m.id}"><span class="who">${esc(m.author)} 선생님 </span>피드백 목록</a></div>` : '';
const lostList = (m, lost) => lost.length ? `<section class="fblost"><h2>한 곳에 표시하기 어려운 피드백 ${lost.filter(i => open(FB[m.id].items[i])).length}개</h2><p class="small">누르면 고칠 내용이 나옵니다. 거기서 ‘위치로 바로가기’를 누르면 원고의 그 자리로 갑니다.</p><ul>${lost.map(i => { const x = FB[m.id].items[i]; return `<li><button type="button" class="${kindOf(x)}" data-r="${i}">${code(x.code)}${esc(todo(x))} <span>${kept(x) ? '안 고치기로 함 · ' : ''}${esc(x.where)}</span></button></li>`; }).join('')}</ul></section>` : '';
function drawMarks(m) {
  const box = view.querySelector('.sheets'); if (!box) return;
  box.insertAdjacentHTML('beforebegin', lostList(m, placeMarks(m, box))); view.querySelector('.read').classList.toggle('clean', !showFb);
}
/* 표시를 누르면 뜨는 설명 칸. 이전/다음은 원고에 나오는 차례입니다. */
const headH = () => document.querySelector('header').offsetHeight, barH = () => headH() + (view.querySelector('.fbbar')?.offsetHeight || 0); // 화면 위에 붙어 있는 칸의 높이
const card = document.getElementById('fbcard'), narrow = matchMedia('(max-width:860px)');
const askAt = i => view.querySelector(`.fblost [data-r="${i}"],.sheets .fbtag[data-r="${i}"]`);
/* spot: 누른 자리(화면 좌표). 한 요청이 여러 곳에 표시되므로 이름표가 아니라 누른 자리에 맞춰 화면 안에 띄웁니다. */
/* 바로가기가 데려갈 자리. 표시한 요청은 그 표시, 위 목록에 있는 요청은 '위치 칸'의 말로 찾은 곳입니다. */
function targets(m, i) {
  const l = [...view.querySelectorAll(`.sheets .fb.a[data-r=" ${i} "],.sheets .fbbox[data-r*=" ${i} "]`)];
  return l.length ? {els: l} : spots(FB[m.id].items[i], view.querySelector('.sheets'));
}
function jump(m, i, n) {
  if (!showFb) setMarks(true);
  const e = targets(m, i).els[n], top = barH() + 24;
  view.querySelectorAll('.sheet img').forEach(g => g.loading = 'eager');
  scrollTo(0, e.getBoundingClientRect().top + scrollY - top);
  /* 한 쪽 전체처럼 긴 자리는 윗부분을 기준으로 창을 띄웁니다. */
  const q = e.getBoundingClientRect(); openCard(m, i, new DOMRect(q.left, q.top, q.width, Math.min(q.height, innerHeight * .4)), n);
  e.classList.add('spot');
}
function openCard(m, i, spot, seen = -1) {
  const x = FB[m.id].items[i], by = askAt(i), all = [...view.querySelectorAll('.fblost [data-r],.sheets .fbtag')].map(e => +e.dataset.r), at = all.indexOf(i), step = (d, t) => `<button type="button" class="btn" data-step="${all[at + d] ?? ''}"${all[at + d] === undefined ? ' disabled' : ''}>${t}</button>`;
  const {els = [], none} = targets(m, i), listed = by.matches('.fblost *'), next = (seen + 1) % els.length;
  const go = none ? `<p class="spotgo">${none}</p>` : els.length > 1 || listed && els.length ? `<p class="spotgo"><button type="button" class="btn" data-spot="${next}">${seen < 0 ? '위치로 바로가기' : els.length > 1 ? '다음 위치로' : '위치 다시 보기'}${els.length > 1 ? ` <small>${next + 1}/${els.length}</small>` : ''}</button></p>` : '';
  closeCard(); card.className = kindOf(x);
  card.innerHTML = `<div class="top"><h3>${codeLink(x.code)}${esc(todo(x))}</h3><button type="button" data-close aria-label="닫기">✕</button></div><p class="small">${kept(x) ? '<b>안 고치기로 함</b> · ' : ''}<b>${esc(x.kind)}</b> ${esc(x.where)}${!listed && els.length > 1 ? ` · 원고에 표시된 곳 ${els.length}군데` : ''}</p>${go}${askBody(x, m)}${keepBtn(m, x)}<div class="go">${step(-1, '이전')}<span>${at + 1} / ${all.length}</span>${step(1, '다음')}<a href="#${person(m.author)}-${m.id}-r${i + 1}">목록으로 돌아가기</a></div>`;
  card.hidden = false; card.scrollTop = 0; by.classList.add('hot');
  view.querySelectorAll('.sheets [data-r]').forEach(e => { if (e.dataset.r.includes(` ${i} `)) e.classList.add('hot'); });
  const r = spot || by.getBoundingClientRect(); card.style.maxHeight = seen < 0 || narrow.matches ? '' : `${Math.max(260, innerHeight - r.bottom - 24)}px`; // 바로 간 자리 아래에 창이 다 보이게 합니다.
  const h = card.offsetHeight, w = card.offsetWidth, top = barH() + 4;
  if (narrow.matches) { card.style.left = card.style.top = ''; const over = r.bottom + 16 - (innerHeight - h); if (over > 0) scrollBy(0, Math.min(over, r.top - top - 8)); return; }
  /* 누른 글 아래, 자리가 없으면 위에 둡니다. 둘 다 좁으면 글이 가려지지 않게 화면을 조금 올립니다. */
  const above = r.top - top >= h + 14 && innerHeight - r.bottom < h + 18, move = above ? 0 : Math.max(0, Math.min(r.bottom + h + 18 - innerHeight, r.top - top - 8));
  const y = above ? r.top - h - 10 : r.bottom + 10;
  card.style.left = Math.max(8, Math.min(document.documentElement.clientWidth - w - 8, r.left + r.width / 2 - w / 2)) + scrollX + 'px';
  card.style.top = scrollY + Math.max(8, y) + 'px'; if (move) scrollBy(0, move);
}
function closeCard() { card.hidden = true; view.querySelectorAll('.hot,.spot').forEach(e => e.classList.remove('hot', 'spot')); }
function goMark(m, i) {
  if (!showFb) setMarks(true);
  const by = askAt(i); if (!by) return;
  view.querySelectorAll('.sheet img').forEach(e => e.loading = 'eager');
  const box = [...view.querySelectorAll('.sheets [data-r]')].find(e => e.dataset.r.includes(` ${i} `)) || by, y = Math.min(box.getBoundingClientRect().top, by.getBoundingClientRect().top);
  scrollTo(0, y + scrollY - barH() - (narrow.matches ? 22 : 76)); openCard(m, i);
}
/* 누르면 저장한 뒤 화면을 다시 그립니다. 펼쳐 둔 칸과 보던 자리는 그대로 둡니다. */
async function judge(b) {
  const key = b.dataset.keep, m = byId[key.split(':')[0]], x = FB[m.id].items.find(q => q.key === key), say = b.nextElementSibling;
  b.disabled = true; say.textContent = '저장하는 중입니다.';
  const res = await fetch(SITE.judge, {method: 'POST', body: JSON.stringify({key, act: kept(x) ? 'undo' : 'keep', who: `${m.author} ${m.num}`, what: `${x.code} ${todo(x)} (${x.where})`})}).then(r => r.json()).catch(() => null);
  if (!res?.ok) { b.disabled = false; say.textContent = '저장하지 못했습니다. 잠시 뒤에 다시 눌러 주세요.'; return; }
  setStore(res); await redraw();
}
async function redraw() {
  const id = d => `${d.closest('[id]').id}|${d.className}|${d.firstElementChild.textContent.replace(/\d+개/g, '')}`, was = new Map([...view.querySelectorAll('details')].map(d => [id(d), d.open])), y = scrollY, h = location.hash;
  if (/-r\d+$/.test(h)) history.replaceState(null, '', h.replace(/-r\d+$/, ''));
  await route(); view.querySelectorAll('details').forEach(d => { if (was.has(id(d))) d.open = was.get(id(d)); }); scrollTo(0, y);
}
addEventListener('click', e => { const b = e.target.closest?.('[data-keep]'); if (b) judge(b); });
card.addEventListener('click', e => { const g = e.target.closest('[data-spot]'); if (g) { const by = view.querySelector('.fblost .hot,.sheets .fbtag.hot'); return jump(byId[view.querySelector('.sheets').dataset.m], +by.dataset.r, +g.dataset.spot); }
  const s = e.target.closest('[data-step]'); if (s) goMark(byId[view.querySelector('.sheets').dataset.m], +s.dataset.step); else if (e.target.closest('[data-close]')) closeCard(); });
/* 전체 펼치기, 전체 닫기: 그 원고의 피드백을 한 번에 여닫습니다. 목록 끝의 '전체 닫기'는 목록 처음으로 데려갑니다. */
view.addEventListener('click', e => {
  const b = e.target.closest('[data-all]'); if (!b) return;
  const box = b.closest('details'), end = b.parentNode.matches('.end'); box.querySelectorAll('.one').forEach(d => d.open = b.dataset.all === '1');
  if (end) { (b.closest('.brief') || box).scrollIntoView(); box.querySelector('[data-all]').focus({preventScroll: true}); }
});
view.addEventListener('click', e => {
  if (e.target.closest('[data-marks]')) return setMarks(!showFb);
  const a = e.target.closest('a'); if (a && showFb && e.target.closest('.sheets .fb')) e.preventDefault(); // 표시된 인터넷 주소는 링크 대신 설명을 띄웁니다.
  else if (a) { // 지금 주소와 같은 링크를 다시 누르면 브라우저는 아무 일도 하지 않으므로 직접 그 자리로 갑니다.
    const p = a.hash === location.hash && a.hash.match(/^#person-\d+-(p\d+)(?:-r(\d+))?$/);
    if (p) { e.preventDefault(); goCard(p[1], p[2]); } else if (a.hash === location.hash && /-(r|box|fig)\d+$|^#(rules|kept|example)-/.test(a.hash)) { e.preventDefault(); route(); }
    return;
  }
  if (e.target.closest('[data-keep]')) return;
  const r = e.target.closest('.fblost [data-r],.sheets [data-r]');
  if (!r || !showFb) return closeCard();
  /* 여러 줄에 걸친 글이면 누른 그 줄, 사진이나 박스면 누른 점을 기준으로 합니다. */
  const line = r.matches('.fb,.fbtag,button') && [...r.getClientRects()].find(q => e.clientY >= q.top - 2 && e.clientY <= q.bottom + 2);
  openCard(byId[view.querySelector('.sheets').dataset.m], +r.dataset.r.trim().split(' ')[0], line || (e.clientY ? new DOMRect(e.clientX, e.clientY - 12, 0, 24) : r.getBoundingClientRect()));
});
function bookView(b, p) {
  const pages = bookPages(b), i = Math.max(0, pages.indexOf(p)), m = byId[p], sub = b === 1 ? '자연·환경편' : '사회·문화편';
  const cs = chapters.filter(c => c.book === b);
  const link = (x, t) => `<a href="${pageHref(b, x)}"${x === p ? ' aria-current="page"' : ''}>${t}</a>`;
  const toc = `<aside class="toc"><div class="tabs"><a href="#book1"${b === 1 ? ' aria-current="page"' : ''}>1권</a><a href="#book2"${b === 2 ? ' aria-current="page"' : ''}>2권</a></div><details><summary>목차 펼치기</summary>${link('cover', '표지')}${link('toc', '목차')}${link('how', '질문 방법')}${link('korea', '한국지도')}${link('world', '세계지도')}${cs.map(c => `<h3>${part(c)}. ${esc(c.name)}</h3>${items.filter(x => x.chapter === c.name).map(x => link(x.id, full(x))).join('')}`).join('')}<h3>끝부분</h3>${link('index', '색인')}</details></aside>`;
  let page, stamp = '';
  if (m) {
    const f = FB[m.id], s = status(m);
    stamp = `<div class="stamp"><div class="head"><span><strong>${ref(m)}</strong> · ${m.again ? '구글 드라이브' : '패들렛'} ${stampOf(last(m))} 파일</span>${st(m)}</div>${f ? `<details><summary>${s.d ? `고친 곳 ${s.d}개, 남은 곳 ${s.n - s.d}개` : `고칠 곳 ${s.n}개`} 확인하기</summary>${fixes(m)}</details>` : ''}<p class="small" style="margin:6px 0 0"><a href="#${person(m.author)}">${esc(m.author)} 선생님 원고 모두 보기</a> (피드백 엑셀 번호: ${esc(tag(m))})</p>${termNote(m)}</div>`;
    page = PAGES[m.id] ? `${fbBar(m)}<div class="sheets" data-m="${m.id}">${sheets(m, PAGES[m.id])}</div>` : '<article class="page"><p>원고를 불러오지 못했습니다. 새로고침해 주세요.</p></article>';
  } else if (p === 'toc') page = `<article class="page"><h1>목차</h1><ul class="contents"><li><a href="#book${b}-how"><span>사진을 보고 어떻게 질문할까요?</span></a></li><li><a href="#book${b}-korea"><span>이 책이 다루는 곳</span></a></li></ul>${cs.map(c => `<h2>${part(c)}. ${esc(c.name)}</h2><ul class="contents">${items.filter(x => x.chapter === c.name).map(x => `<li><a href="#m-${x.id}"><span>${full(x)}</span></a></li>`).join('')}</ul>`).join('')}</article>`;
  else if (p === 'how') page = howPages();
  else if (p === 'world' || p === 'korea') {
    const all = items; items = all.filter(x => x.book === b); const ps = places(p === 'korea'), local = p === 'korea' && sidoList(ps, (s, ms) => `<li>${s ? `${esc(s)} ` : ''}${ms.map(m => `<a href="#m-${m.id}">${short(m)} ${esc(m.author)}</a>`).join(', ')}</li>`); items = all;
    if (p === 'world') ps.sort((a, c) => (c.home || 0) - (a.home || 0) || a.names[0].localeCompare(c.names[0], 'ko'));
    const list = l => `<ul class="spots">${l.map(q => `<li><strong>${esc(q.names.join(', '))}</strong> ${q.home ? `<a href="#book${b}-korea">한국지도에서 보기</a>` : q.ms.map(m => `<a href="#m-${m.id}">${short(m)} ${esc(m.author)}</a>`).join(', ')}</li>`).join('')}</ul>`;
    page = p === 'korea' ? `<article class="page"><h1>이 책이 다루는 곳, 한국</h1><div class="sea kr">${mapSvg(true, ps, true)}</div><ul class="spots">${local}</ul></article>`
      : `<div class="spread">${[0, 1].map(h => { const cut = Math.ceil(ps.length / 2); return `<article class="page"><h1>${h ? '&nbsp;' : '이 책이 다루는 곳, 세계'}</h1><div class="sea">${mapSvg(false, ps.filter(q => (q.x >= 335) === !!h), true, h)}</div>${list(h ? ps.slice(cut) : ps.slice(0, cut))}</article>`; }).join('')}</div>`; }
  else if (p === 'index') page = `<article class="page"><h1>색인</h1><p class="soft">로마자는 챕터, 숫자는 챕터 안의 원고 번호입니다. 쪽수는 조판한 뒤에 정해집니다.</p>${indexHtml(b)}</article>`;
  else page = `<article class="page cover"><div><h1>지오피 2</h1><p style="font-size:22px">사진 한 장으로 끝내는 지리수업</p></div><div><h2 style="margin:0">${b}권 ${sub}</h2><p>원고 ${items.filter(x => x.book === b).length}편 · 표지는 임시입니다</p></div></article>`;
  const nav = `<div class="turn"><button class="btn" data-go="${i ? pageHref(b, pages[i - 1]) : ''}"${i ? '' : ' disabled'}>이전</button><span class="small soft" style="align-self:center">${i + 1} / ${pages.length}</span><button class="btn" data-go="${pages[i + 1] ? pageHref(b, pages[i + 1]) : ''}"${pages[i + 1] ? '' : ' disabled'}>다음</button></div>`;
  return `<section class="wrap read">${toc}<div>${nav}${stamp}${page}<div style="height:16px"></div>${nav}</div></section>`;
}
/* 색인 보기: #index-1, #index-2, #index-all(번호 앞에 권을 붙입니다) */
function indexView(b) {
  const n = items.filter(m => (!b || m.book === b) && !m.terms.length).length, name = b ? '책 ' + b : '전체';
  return `<section class="wrap"><h1>${name} 색인</h1><div class="law top"><b>안내</b><p>색인용 용어 설명의 문체는 원고가 모두 들어온 뒤 ‘~입니다’로 한 번에 맞출 예정입니다. 문체 때문에 용어 설명을 고치지 않으셔도 됩니다.</p></div><div class="tabs">${[0, 1, 2].map(k => `<a href="#index-${k || 'all'}"${k === b ? ' aria-current="page"' : ''}>${k ? '책 ' + k : '전체'}</a>`).join('')}</div><p>${b ? `책 ${b}에 실리는 원고의 낱말만 모았습니다.` : '두 책의 낱말을 함께 모았습니다. 낱말 옆에 몇 권인지 나옵니다.'} 설명이 붙은 낱말은 선생님이 [색인용 용어 설명]에 쓴 것이고, 나머지는 패들렛의 핵심 주제와 박스 개념에서 가져왔습니다. 색인용 설명이 아직 없는 ${b ? name + ' ' : ''}원고는 ${n}편입니다.</p>
  <div class="tools"><input type="search" id="find" placeholder="낱말 찾기" aria-label="낱말 찾기"></div><div class="jump">${indexData(b).map(([k]) => `<button data-jump="${k}">${k}</button>`).join('')}</div><p id="none" hidden>찾는 낱말이 없습니다.</p>${indexHtml(b)}</section>`;
}
/* 본문 박스 보기: #boxes-1, #boxes-2, #boxes-all. 두 편 이상에 나오는 용어가 '겹침'이고, onlySame이면 그것만 보입니다. */
let BOXES = {boxes: [], near: []}, onlySame = false;
const wkey = w => w.replace(/\s/g, '').toLowerCase();
function boxData(b) {
  const g = new Map();
  for (const x of BOXES.boxes) { const m = byId[x.m]; if (!m || b && m.book !== b) continue;
    for (const w of x.w) { const k = wkey(w); if (!g.has(k)) g.set(k, {w, l: []}); g.get(k).l.push({m, x}); } }
  return [...g.values()].map(e => ({...e, same: new Set(e.l.map(q => q.m)).size > 1})).sort((a, b) => a.w.localeCompare(b.w, 'ko'));
}
function boxesView(b) {
  const l = boxData(b), same = l.filter(e => e.same), by = new Map(l.map(e => [wkey(e.w), e])), near = BOXES.near.filter(n => n.w.every(w => by.has(wkey(w)))), ids = new Set(BOXES.boxes.filter(x => byId[x.m] && (!b || byId[x.m].book === b)).map(x => x.m + x.n)).size;
  const rows = e => `<ul>${e.l.map(({m, x}) => `<li><a href="#m-${m.id}-box${x.n}"><b>${b ? short(m) : ref(m)}</b> ${esc(m.author)}</a>${wkey(x.t.replace(/\s*[(（].*/, '')) === wkey(e.w.replace(/\s*\(.*/, '')) ? '' : ` <span>박스 제목: ${esc(x.t)}</span>`}</li>`).join('')}</ul>`;
  const item = e => { const n = near.filter(n => n.w.some(w => wkey(w) === wkey(e.w))); return `<div class="${e.same ? 'same' : ''}" data-w="${esc([e.w, ...e.l.flatMap(({m, x}) => [x.t, m.author, m.title])].join(' '))}"><strong>${esc(e.w)}</strong>${e.same ? ' <em>겹침</em>' : ''}${rows(e)}${n.map(n => `<p>함께 볼 박스: ${esc(n.w.filter(w => wkey(w) !== wkey(e.w)).join(', '))}</p>`).join('')}</div>`; };
  const g = {}; (onlySame ? same : l).forEach(e => (g[firstLetter(e.w)] ??= []).push(e)); const ks = Object.entries(g).sort(byLetter);
  return `<section class="wrap boxes"><h1>본문 박스</h1><div class="tabs">${[0, 1, 2].map(k => `<a href="#boxes-${k || 'all'}"${k === b ? ' aria-current="page"' : ''}>${k ? '책 ' + k : '전체'}</a>`).join('')}</div>
  <p>${b ? `책 ${b}의` : '두 책의'} 본문 박스 <strong>${ids}개</strong>를 다루는 용어로 모았습니다. 서로 다른 원고 두 편 이상에 나오는 용어는 <strong>${same.length}개</strong>이고 ‘겹침’이라고 표시했습니다. 이름을 누르면 그 박스로 갑니다. 제목이 질문이거나 긴 박스는 다루는 용어를 원고실에서 정하고, 원래 제목을 옆에 적었습니다.</p>
  <div class="tools"><input type="search" id="find" placeholder="박스 찾기" aria-label="박스 찾기"><button type="button" class="btn" aria-pressed="${onlySame}" data-same>겹치는 박스만 보기</button></div>
  ${onlySame ? '' : `<div class="jump">${ks.map(([k]) => `<button data-jump="${k}">${k}</button>`).join('')}</div>`}<p id="none" hidden>찾는 박스가 없습니다.</p>
  ${ks.length ? `<div class="idx${onlySame ? '' : ' long'}">${ks.map(([k, l]) => `<section data-k="${k}"><h2>${k}</h2>${l.map(item).join('')}</section>`).join('')}</div>` : '<p>겹치는 박스가 없습니다.</p>'}
  ${near.length ? `<h2>내용이 겹칠 수 있는 박스</h2><p>용어는 다르지만 다루는 내용이 비슷해 함께 확인하면 좋은 박스입니다.</p><ul class="near">${near.map(n => `<li><h3>${n.w.map(esc).join(' · ')}</h3><p>${esc(n.why)}</p>${n.w.map(w => rows(by.get(wkey(w)))).join('')}</li>`).join('')}</ul>` : ''}</section>`;
}
view.addEventListener('click', e => { if (e.target.closest('[data-same]')) { onlySame = !onlySame; const y = scrollY; route().then(() => { scrollTo(0, y); view.querySelector('[data-same]').focus({preventScroll: true}); }); } });
/* #m-p107-box2: 그 원고의 두 번째 박스로 갑니다. 제목 글자로 찾습니다. */
function goBox(m, n) {
  const t = BOXES.boxes.find(x => x.m === m.id && x.n === n)?.t, k = t && flat(t); if (!k) return;
  const e = [...view.querySelectorAll('.pg-body .box,.pg-box .box,.pg-body .tbl,.pg-box .tbl')].find(b => flat(words(b)).slice(0, 160).includes(k)); if (!e) return;
  view.querySelectorAll('.sheet img').forEach(i => i.loading = 'eager'); e.classList.add('found');
  scrollTo(0, e.getBoundingClientRect().top + scrollY - barH() - 24);
}
/* 요청 사항: 원고에 적힌 사진 구입, 지도 제작 같은 요청(data/requests.json). id가 비면 책 전체에 해당합니다.
   date(추가일)가 처음 모은 날보다 뒤면 '새로 추가'입니다. 확인은 구글 시트에서 하고 여기에는 보여 주기만 합니다. */
let ASKS = [];
const CHECKS = [['own', '본인 확인'], ['sketch', '스케치 업로드 확인'], ['lead', '집필 대표 확인'], ['pub', '출판사 확인']];
function asksView() {
  const at = new Map(items.map((m, i) => [m.id, i])), l = ASKS.map((x, i) => ({...x, i})).sort((a, b) => (at.get(a.id) ?? -1) - (at.get(b.id) ?? -1) || a.i - b.i);
  const from = ASKS.map(x => x.date).filter(Boolean).sort()[0], isNew = x => x.date > from, news = l.filter(isNew).length;
  const check = (t, d) => `<span class="chk${d ? ' ok' : ''}">${t} <b>${d ? `✓${/^\d{4}-/.test(d) ? ' ' + day(d) : ''}` : '확인 전'}</b></span>`;
  const kinds = [...new Set(l.filter(x => byId[x.id]).map(x => x.kind))], n = k => l.filter(x => byId[x.id] && x.kind === k).length;
  const source = s => s.split('\n').map(u => /^https?:/.test(u) ? `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(u.split('/')[2])}</a>` : esc(u)).join(', ');
  const line = x => { const m = byId[x.id], to = m ? `#m-${m.id}${x.fig ? `-fig${x.fig}` : ''}` : x.link, head = esc(m ? m.title : x.kind);
    return `<li class="${m ? '' : 'all'}" data-k="${m ? esc(x.kind) : ''}"${isNew(x) ? ' data-new' : ''}><div class="who1"><strong>${m ? esc(m.author) : '전체 원고'}</strong> <span>${m ? ref(m) : ''}</span></div>
    <div class="what"><p class="tt">${to ? `<a class="go" href="${esc(to)}">${head}</a>` : head}</p><p>${isNew(x) ? `<b class="fresh">새로 추가 ${day(x.date)}</b>` : ''}${m ? `<b class="kind">${esc(x.kind)}</b>` : ''}<span class="soft">${esc(x.where)}</span></p><p>${esc(x.text).replace(/\n/g, '<br>')}</p>${x.source ? `<p class="soft">출처: ${source(x.source)}</p>` : ''}${x.note ? `<p class="soft">참고: ${esc(x.note)}</p>` : ''}</div>
    <div class="chks">${CHECKS.filter(([k]) => k === 'own' ? m : k === 'sketch' ? m && /제작/.test(x.kind) : true).map(([k, t]) => check(t, x[k])).join('')}</div></li>`; };
  const list = `<div class="kinds" role="group" aria-label="요청 종류"><button data-kind="" aria-pressed="true">전체 ${l.length}</button>${news ? `<button data-kind="새로 추가" aria-pressed="false">새로 추가 ${news}</button>` : ''}${kinds.map(k => `<button data-kind="${esc(k)}" aria-pressed="false">${esc(k)} ${n(k)}</button>`).join('')}</div>
  <ol class="asks">${l.map(line).join('')}</ol>`;
  if (!SITE.ask) return `<section class="wrap"><h1>요청 사항</h1>${list}</section>`;
  return `<section class="wrap sheetwrap"><h1>요청 사항</h1><p class="ask-add"><a class="btn" href="${esc(SITE.ask)}" target="_blank" rel="noopener"><span aria-hidden="true">+</span> 요청 사항 추가하기</a> <span>누르면 구글 시트가 새 창으로 열립니다. <strong>마지막 줄 바로 아래 빈 줄</strong>에 적어 주세요. 아래 표에 바로 적어도 됩니다.</span></p>
  ${SITE.sketch ? `<p class="ask-add sketch"><a class="btn" href="${esc(SITE.sketch)}" target="_blank" rel="noopener">스케치 올리기 <small>(00.요청사항 폴더)</small></a> <span><strong>요청 사항 시트를 꼭 작성해 주세요.</strong> 무엇을 만들어야 하는지 <strong>정확히</strong> 적어 주세요.<br>되도록 예시 지도나 그림 위에 <strong>어느 부분을 남기고 싶은지</strong> 손이나 AI로 표시해서 이 폴더에 올려 주세요.<br>원고의 빨간색 요청 글씨는 지우지 말고 그대로 두세요.<br>스케치를 올린 뒤 ‘스케치 업로드 확인’을, 요청 내용과 스케치를 모두 마치면 ‘본인 확인’을 눌러 주세요.<br>파일 이름: <strong>(장인형) 원고2_요청11</strong></span></p>` : ''}
  <div class="law"><b>사진은 무료로 공개된 사진부터 찾아 주세요.</b><p><a href="https://commons.wikimedia.org/" target="_blank" rel="noopener">위키미디어 공용</a>에서 먼저 찾아 보시고, 알맞은 사진이 없을 때만 구입을 요청해 주세요. 구입은 사진을 판매하는 곳의 사진만 요청할 수 있으니, 게티이미지 같은 판매 사이트에서 직접 찾은 사진의 <strong>링크나 사진 번호</strong>를 ‘출처·링크’ 칸에 꼭 적어 주세요.</p></div>
  <iframe class="gsheet" src="${esc(SITE.ask)}?rm=minimal" title="요청 사항 구글 시트" allow="clipboard-read; clipboard-write"></iframe>
  <details><summary>원고로 바로 가는 요청 목록 ${l.length}개</summary><p class="soft">시트를 옮겨 적은 목록이라 새로 적은 요청은 다음 확인 때 나옵니다. 제목을 누르면 그 원고가 열립니다.</p>${list}</details></section>`;
}
view.addEventListener('click', e => { const b = e.target.closest('[data-kind]'); if (!b) return;
  view.querySelectorAll('[data-kind]').forEach(x => x.setAttribute('aria-pressed', x === b));
  view.querySelectorAll('.asks li').forEach(x => x.hidden = !!b.dataset.kind && x.dataset.k !== b.dataset.kind && !(b.dataset.kind === '새로 추가' && 'new' in x.dataset)); });
/* 지도 아래 시·도 이름을 누르면 그 묶음으로 갑니다. */
view.addEventListener('click', e => { const b = e.target.closest('[data-sido]'); if (b) view.querySelectorAll('.places>.sido')[b.dataset.sido].scrollIntoView({block: 'start'}); });
let pinned = [];
const mapView = kr => inBook(() => mapPage(kr));
function mapPage(kr) {
  pinned = places(kr); const no = items.filter(m => !m.regions.length);
  return `<section class="wrap"><h1>원고가 다루는 곳</h1><div class="tools"><div class="tabs"><a href="#map-world"${kr ? '' : ' aria-current="page"'}>세계</a><a href="#map-korea"${kr ? ' aria-current="page"' : ''}>한국</a></div>${bookPick()}</div>
  <p class="legend"><span><i class="dot"></i>선생님이 원고에 적은 지역</span><span><i class="dot e"></i>본문을 읽고 찍은 지역(확인 필요)</span><span>숫자는 원고 수입니다. 점을 누르면 원고로 갑니다.</span></p>
  <div class="maps ${kr ? '' : 'w'}"><div class="sea ${kr ? 'kr' : ''}">${mapSvg(kr, pinned)}</div>
${kr ? `<div class="kinds" role="group" aria-label="시·도 바로 가기">${sidoCount().map(([k, n], i) => `<button data-sido="${i}">${k} ${n}</button>`).join('')}</div>` : ''}
  <ul class="places">${kr ? sidoList(pinned, (s, ms, i) => `<li data-p="${i}">${s ? `<strong>${esc(s)}</strong>` : ''}${ms.map(m => `<a href="#m-${m.id}"><b>${ref(m)}</b> ${esc(m.title)} <span class="by">${esc(m.author)}</span></a>`).join('')}</li>`) : pinned.map((p, i) => `<li data-p="${i}"><strong>${esc(p.names.join(', '))}</strong>${p.home ? `<a href="#map-korea">원고 ${p.ms.length}편을 한국지도에서 보기</a>` : p.ms.map(m => `<a href="#m-${m.id}"><b>${ref(m)}</b> ${esc(m.title)} <span class="by">${esc(m.author)}</span></a>`).join('')}</li>`).join('')}</ul></div>
  <details style="margin-top:28px"><summary>지역을 정하지 못한 원고 ${no.length}편</summary><p class="soft">원고 맨 아래에 다루는 지역을 적어 주시면 지도에 찍힙니다.</p><ul class="ms">${no.map(m => row(m)).join('')}</ul></details></section>`;
}

/* 그림 번호 링크로 왔을 때, 본문에서 그 그림을 가리키는 말과 사진 밑 번호를 함께 칠합니다. */
function markFig(n) {
  const w = document.createTreeWalker(view.querySelector('.read'), NodeFilter.SHOW_TEXT), l = [];
  while (w.nextNode()) if (w.currentNode.parentNode.closest('.sheet p')) l.push(w.currentNode);
  for (const e of l) {
    const cap = e.parentNode.closest('figcaption,.capt'), m = e.data.match(new RegExp(cap ? `[(▲ ]*그림\\s*${n}(?!\\d)[.)]?` : `그림\\s*${n}(?!\\d)(\\S*\\s+(보세요|보면|보시면|봅시다)[.,]?)?`));
    if (!m) continue;
    const x = e.splitText(m.index), k = document.createElement('mark'); x.splitText(m[0].length); x.replaceWith(k); k.append(x);
  }
}
/* 원고 예시: data/example.html을 그대로 보여 줍니다. #example-index, #example-place, #example-box는 그 안의 자리로 갑니다. */
let EXAMPLE = '';
/* 선생님 화면에서 원고 카드(p107)나 피드백 하나(p107의 r3)를 펼치고 그 자리로 갑니다. */
function goCard(id, r) {
  const c = document.getElementById(id), q = r && document.getElementById(`${id}-r${r}`), to = q || c; if (!to) return;
  for (let d = to.querySelector('details'); d; d = d.parentNode.closest('details')) d.open = true;
  view.querySelectorAll('.brief.here,.fix>.back').forEach(e => e.classList.remove('here', 'back'));
  c.classList.add('here'); q?.classList.add('back'); to.scrollIntoView();
}
/* 이름이나 피드백 번호로 적은 주소도 받습니다: #person-현병윤-p96-r1, #person-현병윤-p96-5-7. 피드백 번호로 적으면 순서가 바뀌어도 같은 피드백이 열립니다. */
function plainHash() {
  let h; try { h = decodeURIComponent(location.hash); } catch { return; }
  const [, who, id, r] = h.match(/^#person-([가-힣]+|\d+)(?:-(p\d+)(?:-(r\d+|\d+-\d+))?)?$/) || [], k = people.indexOf(who) + 1 || +who; if (!who || !k) return;
  const at = r && r[0] !== 'r' ? (FB[id]?.items.findIndex(x => x.no === r) ?? -1) + 1 : 0, to = `#person-${k}${id ? '-' + id : ''}${at ? '-r' + at : r?.[0] === 'r' ? '-' + r : ''}`;
  if (to !== location.hash) history.replaceState(null, '', to);
}
const loadPage = async m => { if (!PAGES[m.id]) PAGES[m.id] = await get(`pages/${m.id}.json`).catch(() => null); if (PAGES[m.id]) TERMS[m.id] ??= boldTerms(m, PAGES[m.id]); };
async function route() {
  plainHash();
  const h = location.hash.slice(1) || 'home'; let m, tab = '#home', html, bk = h.match(/^book([12])(?:-(toc|how|world|korea|index))?$/);
  const fig = h.match(/^m-(p\d+)-(fig|r|box)(\d+)$/), who = h.match(/^person-(\d+)(?:-(p\d+)(?:-r(\d+))?)?$/); // #m-p141-fig2: 그림 2가 있는 자리로, #m-p107-r3: 세 번째 피드백 요청 자리로, #person-20-p107-r3: 선생님 화면의 그 요청으로
  if ((m = byId[fig ? fig[1] : h.slice(2)]) && h.startsWith('m-') || bk) {
    if (m && !PAGES[m.id]) { await loadPage(m); if (location.hash.slice(1) !== h) return; }
    html = m ? bookView(m.book, m.id) : bookView(+bk[1], bk[2] || 'cover'); tab = '#book1';
  } else if (h === 'chapters') { html = chaptersView(); tab = '#chapters'; }
  else if (who) {
    /* 피드백에 문장 전체를 보이려면 원고 글이 있어야 합니다. 늦어지면 기다리지 않고 따온 글만 보입니다. */
    const mine = items.filter(x => x.author === people[who[1] - 1] && !PAGES[x.id]);
    if (mine.length) { await Promise.race([Promise.all(mine.map(loadPage)), new Promise(ok => setTimeout(ok, 4000))]); if ((location.hash.slice(1) || 'home') !== h) return; }
    html = personView(+who[1]); tab = '#people';
  }
  else if (h === 'people') { html = peopleView(); tab = '#people'; }
  else if (h === 'lead') { html = leadView(); tab = '#lead'; setLead(); if (leadPw && !Array.isArray(CANDS)) loadCands(); }
  else if (/^lead-kept(-\d+)?$/.test(h)) { if (!view.querySelector('.lookover')) { BACK = {}; backSay = {}; } html = keptView(); tab = '#lead'; setLead(); if (leadPw) loadSeen(h); }
  else if (h === 'lead-pick') { const ready = Array.isArray(CANDS); if (!ready) CANDS = null; html = pickView(); tab = '#lead'; setLead(); if (leadPw && !ready) loadCands(); }
  else if (h.startsWith('boxes')) { html = boxesView(+h.slice(6) || 0); tab = '#boxes-all'; }
  else if (h.startsWith('index')) { html = indexView(+h.slice(6) || 0); tab = '#index-all'; }
  else if (h === 'how') { html = howView(); tab = '#how'; }
  else if (/^rules(-|$)/.test(h)) { html = rulesView(); tab = '#rules'; }
  else if (/^example(-|$)/.test(h)) { EXAMPLE ||= await fetch('data/example.html', {cache: 'no-cache'}).then(r => r.ok ? r.text() : '').catch(() => ''); if ((location.hash.slice(1) || 'home') !== h) return; html = EXAMPLE || '<p class="wrap">원고 예시를 불러오지 못했습니다. 새로고침해 주세요.</p>'; tab = '#example'; }
  else if (h === 'requests') { html = asksView(); tab = '#requests'; }
  else if (h.startsWith('map-')) { html = mapView(h === 'map-korea'); tab = '#map-world'; }
  else html = home();
  hideTip(); card.hidden = true; view.innerHTML = html; bySentence(); view.querySelectorAll('.roll').forEach(roll); if (m && PAGES[m.id] && view.querySelector('.sheets')) drawMarks(m);
  document.querySelectorAll('nav a').forEach(a => a.getAttribute('href') === tab ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  if (matchMedia('(max-width:640px)').matches) view.querySelectorAll('.rules details').forEach(d => d.open = false);
  const t = view.querySelector('.toc details');
  if (t && matchMedia('(min-width:861px)').matches) { t.open = true; const c = t.querySelector('[aria-current]'), box = t.parentNode; if (c) box.scrollTop = c.offsetTop - box.offsetTop - 200; }
  scrollTo(0, 0);
  const rule = h.startsWith('rules-') && document.getElementById('rule-' + h.slice(6)); if (rule) { rule.closest('details').open = true; rule.classList.add('back'); rule.scrollIntoView({block: 'center'}); }
  if (h === 'lead-pick' && SEEK && Array.isArray(CANDS)) { SEEK.on.forEach(k => { const x = view.querySelector(`.cands input[value="${k}"]`); if (x) x.checked = true; }); if (asList && view.querySelector('.cands')) countPicked(); scrollTo(0, SEEK.y); }
  if (SEEK && SEEK.c.id === m?.id && h === `m-${m.id}`) showSeek(); else SEEK = null;
  if (h === 'lead-pick') wholePick();
  if (h.startsWith('lead')) document.getElementById('leadpw')?.focus();
  if (h.startsWith('example-')) document.getElementById(h)?.scrollIntoView();
  if (who?.[2]) goCard(who[2], who[3]);
  if (fig?.[2] === 'r') return goMark(m, fig[3] - 1);
  if (fig?.[2] === 'box') return goBox(m, +fig[3]);
  const at = fig && [...view.querySelectorAll('.sheet figcaption,.sheet .capt')].find(e => new RegExp(`(그림|사진|표|지도)\\s*${fig[3]}(?!\\d)`).test(e.textContent));
  if (at) { const f = at.closest('figure') || at, img = [...view.querySelectorAll('.sheet img')]; img.forEach(i => i.loading = 'eager'); f.classList.add('here'); markFig(fig[3]); f.scrollIntoView({block: 'center'}); }
}
/* 지도 점: 마우스를 대면 지역명과 원고를 보여 주고, 누르면 원고로 갑니다. 원고가 여럿이거나 손가락으로 누르면 목록을 띄웁니다. */
const tip = document.getElementById('tip'); let held = false, touch = false;
function showTip(pin, keep) {
  const ms = pin.dataset.ms.split(' ').map(i => byId[i]), home = pin.dataset.home, cut = keep ? ms.length : 6;
  tip.innerHTML = `<strong>${esc(pin.dataset.names)}</strong>` + (home && keep ? `<a href="#map-korea">한국지도에서 원고 ${ms.length}편 보기</a>` : ms.slice(0, cut).map(m => `<a href="#m-${m.id}"><b>${ref(m)}</b> ${esc(m.title)} <span class="by">${esc(m.author)}</span></a>`).join('') + (ms.length > cut ? `<span>그 밖에 ${ms.length - cut}편</span>` : ''));
  tip.hidden = false; held = keep; tip.classList.toggle('held', keep);
  const r = pin.getBoundingClientRect(), t = tip.getBoundingClientRect();
  tip.style.left = Math.max(8, Math.min(innerWidth - t.width - 8, r.left + r.width / 2 - t.width / 2)) + 'px';
  tip.style.top = (r.top - t.height - 8 > 60 ? r.top - t.height - 8 : Math.max(60, Math.min(innerHeight - t.height - 8, r.bottom + 8))) + 'px';
  view.querySelectorAll('.on').forEach(e => e.classList.remove('on'));
  pin.classList.add('on'); view.querySelectorAll(`[data-p="${pin.dataset.i}"]`).forEach(e => e.classList.add('on'));
}
function hideTip() { tip.hidden = true; held = false; view.querySelectorAll('.on').forEach(e => e.classList.remove('on')); }
function press(pin) { const ms = pin.dataset.ms.split(' '); if (ms.length === 1 && !touch) location.hash = 'm-' + ms[0]; else showTip(pin, true); }
addEventListener('pointerdown', e => { touch = e.pointerType === 'touch'; if (!e.target.closest('.pin,#tip')) hideTip(); });
view.addEventListener('pointerover', e => { const p = e.target.closest('.pin'); if (p && e.pointerType !== 'touch' && !held) showTip(p, false); });
view.addEventListener('pointerout', e => { if (e.target.closest('.pin') && !held) hideTip(); });
view.addEventListener('focusin', e => { const p = e.target.closest('.pin'); if (p && p.matches(':focus-visible') && !held) showTip(p, false); });
addEventListener('scroll', () => { if (!tip.hidden) hideTip(); }, {passive: true});
view.addEventListener('click', e => {
  const go = e.target.closest('[data-go]'); if (go) { location.hash = go.dataset.go; return; }
  const pin = e.target.closest('.pin'); if (pin) return press(pin);
  const mb = e.target.closest('[data-mapbook]');
  if (mb) { hideTip(); mapBook = +mb.dataset.mapbook; const y = scrollY; route().then(() => { scrollTo(0, y); view.querySelector(`[data-mapbook="${mapBook}"]`).focus({preventScroll: true}); }); return; }
  const j = e.target.closest('[data-jump]'); if (j) view.querySelector(`[data-k="${j.dataset.jump}"]`)?.scrollIntoView();
});
view.addEventListener('input', e => {
  if (e.target.id !== 'find') return;
  const q = e.target.value.trim().toLowerCase(); let n = 0;
  view.querySelectorAll('.ms li, .idx div').forEach(x => {
    const id = x.querySelector('a.row')?.hash.slice(3), m = byId[id];
    const s = (m ? [m.title, m.place, tag(m), ref(m), m.chapter, ...m.topics, ...m.regions.map(r => r.name)].join(' ') : x.dataset.w).toLowerCase();
    x.hidden = !!q && !s.includes(q); n += !x.hidden;
  });
  view.querySelectorAll('[data-chap],.idx section').forEach(s => s.hidden = !s.querySelector('li:not([hidden]),div:not([hidden])'));
  document.getElementById('none').hidden = n > 0;
});
addEventListener('keydown', e => {
  if (/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
  if ((e.key === 'Enter' || e.key === ' ') && e.target.closest?.('.pin')) { e.preventDefault(); touch = false; press(e.target.closest('.pin')); if (held) tip.querySelector('a')?.focus(); }
  if (e.key === 'Escape') { hideTip(); closeCard(); }
  const b = view.querySelectorAll('.turn:first-child .btn'); if (b.length && e.key === 'ArrowLeft') b[0].click(); if (b.length && e.key === 'ArrowRight') b[1].click();
});
Promise.all([get('manuscripts.json'), get('feedback.json'), get('maps.json'), get('codes.json'), get('site.json').catch(() => ({})), get('requests.json').catch(() => []), get('boxes.json').catch(() => BOXES), get('times.json').catch(() => ({})), get('spots.json').catch(() => ({})), get('drawn.json').catch(() => ({})), ...['notice.md', 'data/how.md', 'data/answers.md'].map(u => fetch(u, {cache: 'no-cache'}).then(r => r.ok ? r.text() : '').catch(() => ''))]).then(([d, f, m, c, site, asks, bx, tm, sp, dr, notice, how, answers]) => {
  ANSWERS = answers;
  DRAWN = dr;
  BOXES = bx;
  HOW = how; ASKS = asks;
  CODES = c;
  SITE = site; NOTICE = notice; if (SITE.on) document.querySelector('header').insertAdjacentHTML('beforeend', `<a href="${esc(SITE.drive)}" target="_blank" rel="noopener" class="up"><span class="sm">수정 </span>원고 업로드 <small>구글 드라이브</small></a>`);
  for (const [id, q] of Object.entries(f)) for (const x of q.items) x.key = `${id}:${x.no}`;
  TIMES = tm; SPOTS = sp; D = d; items = d.items; chapters = d.chapters; FB = f; MAPS = m;
  /* ‘이렇게’에서 빈 줄 아래는 꼭 지킬 규정입니다. 따로 떼어 상자로 보여 주고, 제목과 표시 자리를 정할 때는 쓰지 않습니다. */
  for (const g of Object.values(f)) for (const x of g?.items || []) { const i = x.fix.indexOf('\n\n'); if (i > 0) { x.must = x.fix.slice(i).trim(); x.fix = x.fix.slice(0, i); } }
  items.forEach(m => { m.title = asked(m.title); m.regions.filter(r => r.kr).forEach(setSido); });
  chapters.forEach(c => items.filter(m => m.chapter === c.name).forEach((m, i) => m.k = i + 1));
  byId = Object.fromEntries(items.map(x => [x.id, x]));
  people = [...new Set(items.map(x => x.author))].sort((a, b) => a.localeCompare(b, 'ko'));
  document.getElementById('foot').textContent = `원고 업로드 ${day(d.asOf)} 기준입니다. 지도: Natural Earth, 통계청 행정구역 경계(2018).`;
  addEventListener('hashchange', route); route();
  if (SITE.judge) fetch(SITE.judge).then(r => r.json()).then(j => { const now = () => JSON.stringify([KEPT, REDO]), was = now(); setStore(j); if (now() !== was && card.hidden && !document.getElementById('leadpw')?.value) redraw(); }).catch(() => {});
}).catch(() => { view.innerHTML = '<p class="wrap">자료를 불러오지 못했습니다. 새로고침해 주세요.</p>'; });
/* 글씨 크기: 고른 크기를 이 기기에 기억합니다. 위쪽 메뉴의 글씨는 바뀌지 않아 탭 자리가 그대로입니다. */
const sizes = document.getElementById('size');
try { sizes.value = localStorage.getItem('textsize') || 'm'; } catch {}
if (!sizes.value) sizes.value = 'm';
const setSize = () => { document.documentElement.dataset.size = sizes.value; };
sizes.addEventListener('change', () => { closeCard(); setSize(); try { localStorage.setItem('textsize', sizes.value); } catch {} });
setSize();
/* 위쪽 메뉴의 높이에 맞춰, 따라 내려오는 칸의 자리를 정합니다. */
new ResizeObserver(() => document.documentElement.style.setProperty('--head', headH() + 'px')).observe(document.querySelector('header'));
