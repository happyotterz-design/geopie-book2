const view = document.getElementById('view');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const get = f => fetch('data/' + f, {cache: 'no-cache'}).then(r => { if (!r.ok) throw new Error(f); return r.json(); });
const day = d => d.slice(2).replaceAll('-', '. ');
let CODES, SITE = {}, NOTICE = '', D, items, byId, FB, MAPS, PAGES = {}, TERMS = {}, people, chapters;

const last = m => m.uploads[m.uploads.length - 1];
/* 처리 칸이 '반영'으로 시작하면 고친 것입니다. 새 파일을 올린 뒤 아직 확인하지 않았으면 'new'입니다. */
const fixed = x => /^반영/.test(x.state);
const checked = f => [f.date, f.seen || '', ...f.items.flatMap(x => [x.added || '', x.done || ''])].sort().pop();
function status(m) {
  const f = FB[m.id];
  if (!f) return {c: 'none', t: '피드백 준비 중', n: 0, d: 0};
  const n = f.items.length, d = f.items.filter(fixed).length;
  if (last(m) > checked(f)) return {c: 'new', t: '수정본 확인 중', n, d};
  if (d >= n) return {c: 'done', t: '수정 완료', n, d};
  return {c: 'wait', t: d ? `남은 곳 ${n - d}개` : `고칠 곳 ${n}개`, n, d};
}
const st = m => { const s = status(m); return `<span class="st ${s.c}">${s.t}</span>`; };
/* 책 번호는 분류표 순서에서 나옵니다. 챕터는 권마다 Ⅰ부터, 원고는 챕터마다 1부터.
   ref는 '1권 Ⅰ-3', full은 첫 줄 '3. 제목', 둘째 줄 '(지역) 이름'. 피드백 엑셀의 번호(tag, '장인형 1')는 사람별 화면과 원고 화면에만 씁니다. */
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
const row = m => `<li><a class="row" href="#m-${m.id}"><b class="t">${full(m)}</b><span class="d small soft">${day(last(m))}</span>${st(m)}</a></li>`;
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
const homeMap = (kr = 0) => inBook(() => `<div class="slide"${kr ? ' hidden' : ''}>${mapSvg(false, places(false), true)}</div><div class="slide kr"${kr ? '' : ' hidden'}>${mapSvg(true, places(true), true)}</div>`);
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
const CAPTION = '한 군데라도 번호로 가리키면 그 원고의 사진, 그림, 표에 모두 번호를 붙입니다. [번호 예시: 유동한 선생님 원고의 그림 2](#m-p141-fig2)';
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
/* 공지: notice.md에서 '## 2026-12-22 제목' 아래에 적은 글이 공지 하나입니다. */
function noticeHtml() {
  const list = NOTICE.replace(/<!--[\s\S]*?-->/g, '').split(/^## +/m).slice(1).map(t => { const [head, ...body] = t.trim().split('\n'), h = head.match(/^(\d{4}-\d\d-\d\d)?\s*(.*)$/); return {d: h[1] || '', t: h[2], b: body.join('\n').trim()}; });
  if (!list.length) return '<p class="soft">아직 올라온 공지가 없습니다.</p>';
  /* 날짜에서 7일 동안 NEW를 붙입니다. */
  const fresh = d => d && Date.now() - new Date(d + 'T00:00') < 7 * 864e5;
  const one = (x, i) => `<details class="post"${i ? '' : ' open'}><summary><h3>${esc(x.t)}</h3>${fresh(x.d) ? '<b class="new">NEW</b>' : ''}${x.d ? `<time class="soft small">${day(x.d)}</time>` : ''}</summary><div>${noticeBody(x.b)}</div></details>`;
  return list.slice(0, 5).map(one).join('') + (list.length > 5 ? `<details class="old"><summary>지난 공지 ${list.length - 5}개</summary>${list.slice(5).map(x => one(x, 1)).join('')}</details>` : '');
}
/* 추가 피드백(2차부터)이 남은 사람과, 피드백 뒤에 수정본을 올린 사람. 추가 피드백을 다 고치면 목록에서 빠집니다. */
const more = m => (FB[m.id]?.items || []).filter(x => turn(x) > 1 && !fixed(x));
function whoList(pick, line, none) {
  const l = people.map(n => ({n, ms: items.filter(m => m.author === n && pick(m))})).filter(x => x.ms.length).map(x => ({...x, ...line(x)})).sort((a, b) => b.d.localeCompare(a.d));
  return l.length ? `<ul class="who">${l.map(x => `<li><a href="#${person(x.n)}">${esc(x.n)}</a><span>${x.t}</span><time>${day(x.d)}</time></li>`).join('')}</ul>` : `<p class="soft">${none}</p>`;
}
const total = n => items.filter(m => m.author === n).length;
function home() {
  const n = b => items.filter(m => m.book === b).length;
  return `<div class="hero"><section class="wrap"><div class="notice"><h2>공지사항</h2>${noticeHtml()}</div>
  <div class="must"><h1>반드시 지켜야 할 공통 규칙</h1>
  <div class="rules">${Object.entries(CODES.areas).map(([k, h]) => `<details open><summary>${k}. ${esc(h)}</summary><dl>${CODES.codes.filter(r => r.code[0] === k).map(r => `<div><dt><b class="code">${r.code}</b> ${esc(r.name)}</dt><dd>${rich(r.rule + (r.code === 'C-2' ? '\n' + CAPTION : ''))}</dd></div>`).join('')}</dl></details>`).join('')}</div><p class="soft">분량은 자유입니다. 짝수 쪽 맞추기는 조판할 때 합니다.</p></div>
  <h2 class="ask-name">내 이름을 누르면 내 원고의 피드백이 나옵니다</h2>
  <p>전체 원고 ${items.length}편, 1권 ${n(1)}편과 2권 ${n(2)}편입니다. 1차 수정은 2026년 12월 말까지입니다.</p>${nameList()}
  ${SITE.on ? `<p class="drive"><a class="btn up" href="${esc(SITE.drive)}" target="_blank" rel="noopener">수정 원고 업로드 <small>구글 드라이브</small></a> ${esc(SITE.note)}</p>` : ''}
  <div class="whos"><section><h2>추가 피드백 있는 사람</h2>${whoList(m => more(m).length, x => ({d: x.ms.flatMap(m => more(m).map(q => q.added || FB[m.id].date)).sort().pop(), t: `고칠 곳 ${x.ms.reduce((n, m) => n + more(m).length, 0)}개`}), '아직 없습니다. 수정본을 확인한 뒤 새로 고칠 곳이 있으면 이름이 나옵니다.')}</section>
  <section><h2>수정본 올린 사람</h2>${whoList(m => m.again, x => ({d: x.ms.map(m => m.again).sort().pop(), t: `${total(x.n)}편 중 ${x.ms.length}편`}), '아직 없습니다. 피드백을 받은 뒤 새 파일을 올리면 이름이 나옵니다.')}</section></div></section></div>
  <section class="hero maps2"><div class="wrap"><h2>원고가 다루는 곳</h2>${bookPick()}<div class="slides">${homeMap()}</div>
  <div class="dots"><button data-map="0" aria-pressed="true">세계</button><button data-map="1" aria-pressed="false">한국</button></div>
  <p class="small">분홍 점에 마우스를 대면 지역과 원고가 나옵니다. <a href="#map-world">지도에서 원고 찾기</a></p></div></section>`;
}
function chaptersView() {
  return `<section class="wrap"><h1>챕터별 원고</h1><p>책에 실릴 순서대로입니다. 챕터마다 한국, 세계 순서로 놓고 그 안에서 쉬운 내용을 앞에 두었습니다. 챕터 구성은 아직 확정 전입니다.</p>
  <div class="tools"><input type="search" id="find" placeholder="제목, 이름, 핵심 내용으로 찾기" aria-label="원고 찾기"></div>
  <p id="none" hidden>찾는 원고가 없습니다. 다른 낱말로 찾아 보세요.</p>
  ${chapters.map((c, i) => { const l = items.filter(m => m.chapter === c.name);
    return `${i === 0 || chapters[i - 1].book !== c.book ? `<h2 class="chap" id="b${c.book}">${c.book}권 ${c.book === 1 ? '자연·환경편' : '사회·문화편'}</h2>` : ''}<section class="chap" data-chap><h3>${part(c)}. ${esc(c.name)} <span class="soft small">${l.length}편</span></h3><p class="soft">${esc(c.about)}</p><ul class="ms">${l.map(m => row(m)).join('')}</ul></section>`; }).join('')}</section>`;
}
function peopleView() { return `<section class="wrap"><h1>사람별 원고</h1><p>이름을 누르면 원고마다 업로드한 날짜와 피드백, 수정 상황이 나옵니다.</p>${nameList()}</section>`; }
/* '1번과 같이'처럼 다른 원고를 가리키는 말에 그 원고 링크를 겁니다. */
const firstNote = (m, t) => esc(t).replace(/^(\d+)번과 같이/, (x, n) => { const o = items.find(y => y.author === m.author && y.num === +n); return o && o !== m ? `<a href="#m-${o.id}">${esc(tag(o))}번</a>과 같이` : x; });
function progress(m) {
  const f = FB[m.id], s = status(m), ev = m.uploads.map((d, i) => ({d, t: i ? '다시 올림' : '처음 올림'}));
  if (f) ev.push({d: f.date, t: '피드백', fb: 1});
  ev.sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : 0);
  const line = `<ol class="line">${ev.map(e => `<li${e.fb ? ' class="fb"' : ''}><strong>${day(e.d)}</strong>${e.t}</li>`).join('')}</ol>`;
  if (!f) return line + '<p class="soft">피드백을 준비하고 있습니다. 나오면 이 자리에 표시됩니다.</p>';
  return `${line}${s.c === 'new' ? '<p style="margin:0">새로 올린 원고를 확인하고 있습니다. 끝나면 고친 곳과 새 요청이 여기에 나옵니다.</p>' : ''}${rounds(f)}${f.first && !f.items.some(fixed) ? `<p><strong>먼저 볼 점</strong> ${firstNote(m, f.first)}</p>` : ''}`;
}
/* 수정 요청: 항목마다 할 일을 짧은 말로 앞세웁니다. 규칙 이름과 요청 문장에서 고릅니다. */
const say = {
  graph: x => /제목|▲/.test(x.fix) ? '사진·그림 제목 고치기' : /가운데|캡션/.test(x.fix) ? '캡션 자리 맞추기' : '사진·그림 고치기',
  body: x => /^\[설명\] 표시/.test(x.now) ? '[설명] 표시 넣기' : /박스가 없음/.test(x.now) ? '용어 박스 만들기' : /줄여|합쳐|합치|빼|삭제|지워|남겨/.test(x.fix) ? '본문·박스 정리하기' : /넣어|더해|만들어/.test(x.fix) ? '내용 넣기' : '본문·박스 고치기',
};
const DO = {
  'A-1': x => /없음|없습/.test(x.now) ? '출처 넣기' : /출처/.test(x.now) && /출처:/.test(x.fix) ? '출처 형식 맞추기' : '출처 고치기',
  'A-2': () => '작업 흔적 지우기',
  'A-3': () => '‘~입니다’로 통일하기',
  'A-4': x => /최종/.test(x.now) && !/파일은/.test(x.now) ? '게시글에 최종 표시하기' : '파일 이름 맞추기',
  'B-1': x => /질문|평서문|물음|문장/.test(x.why) || /[?？]$/.test(x.fix) ? '제목을 질문으로 바꾸기' : '제목 고치기',
  'B-2': x => /더 넣|늘려|추가|채워/.test(x.fix) ? '질문 더 넣기' : /줄여|합치|합쳐|남겨/.test(x.fix) ? '질문 줄이기' : /삭제|빼|지워/.test(x.fix) ? '겹치는 질문 지우기' : '질문 수 맞추기',
  'B-3': x => /똑같이|맞춰|맞추|한 문장으로 통일/.test(x.fix) ? '질문과 답변 짝 맞추기' : /답(변)?을? ?(하나 더 )?넣/.test(x.fix) ? '빠진 답변 채우기' : '질문과 답변 고치기',
  'B-4': () => '답변 짧게 줄이기',
  'B-5': x => /삭제|빼/.test(x.fix) ? '눈높이에 안 맞는 부분 빼기' : '더 쉽게 쓰기',
  'B-6': () => '서로 다른 답 2개 넣기',
  'C-1': say.graph, 'C-2': say.graph,
  'C-3': () => '제작·구입 요청 정리하기',
  'D-1': () => '첫 줄을 질문으로 시작하기',
  'D-2': () => '소제목 빼기',
  'D-3': x => /없/.test(x.now) ? '볼드와 색인 용어 넣기' : '볼드와 색인 용어 맞추기',
  'D-4': x => /없음/.test(x.now) ? '다루는 지역 적기' : '지역 표기 고치기',
  'D-5': say.body,
  'E-1': x => /확인|출처|근거|자료/.test(x.fix) ? '사실·수치 확인하기' : '사실·수치 바로잡기',
  'E-2': () => '바뀐 지역 이름으로 고치기',
  'E-3': x => /통일/.test(x.fix) ? '용어 하나로 통일하기' : '맞춤법·표현 고치기',
  'E-4': () => '저작권 확인하기',
  'E-5': () => '겹치는 주제 조정하기',
};
const todo = x => DO[x.code] ? DO[x.code](x) : x.rule + ' 고치기';
const code = c => c ? `<b class="code" title="${esc(CODES.codes.find(r => r.code === c)?.rule.replace(/\[([^\]]+)\]\(.*?\)/g, '$1'))}">${esc(c)}</b> ` : '';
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
/* 따옴표 안의 글끼리 짝을 지어 견줍니다. 짝이 맞지 않으면 표시하지 않습니다. */
function pair(now, fix, whole) {
  const parts = t => t.split(/(“[^”]*”)/), quoted = t => parts(t).filter(p => p[0] === '“').map(p => p.slice(1, -1));
  const qa = quoted(now), qb = quoted(fix);
  if (whole && !qa.length && !qb.length) return diff(now, fix);
  if (!qa.length || qa.length !== qb.length) return [esc(now), esc(fix)];
  const ds = qa.map((q, i) => diff(q, qb[i]));
  return [now, fix].map((t, k) => { let i = 0; return parts(t).map(p => p[0] === '“' ? `“${ds[i++][k]}”` : esc(p)).join(''); });
}
/* 회차: 새로 올린 원고에서 나온 요청은 2차, 3차로 셉니다. 가장 최근 회차에 '새로 추가'를 붙입니다. */
const turn = x => x.round || 1;
const lastTurn = f => Math.max(1, ...f.items.map(turn));
function fixSummary(m) {
  const f = FB[m.id]; if (!f) return '';
  const left = f.items.filter(x => !fixed(x)), done = f.items.length - left.length;
  return `<dl class="sum">${KINDS.map(([k, , c]) => {
    const l = left.filter(x => x.kind === k), g = new Map(); if (!l.length) return '';
    for (const x of l) { const t = code(x.code) + esc(todo(x)); g.set(t, (g.get(t) || 0) + 1); }
    return `<div class="${c}"><dt><b>${k}</b> ${l.length}개</dt><dd>${[...g].map(([t, n]) => `<span>${t}${n > 1 ? ` <b class="n">${n}개</b>` : ''}</span>`).join('')}</dd></div>`;
  }).join('')}${done ? `<div class="ok"><dt><b>고침</b> ${done}개</dt><dd>목록 아래에 흐리게 모아 두었습니다.</dd></div>` : ''}</dl>`;
}
function fixes(m) {
  const f = FB[m.id]; if (!f) return '';
  const top = lastTurn(f), left = f.items.filter(x => !fixed(x)), done = f.items.filter(fixed).sort((a, b) => (b.done || '').localeCompare(a.done || ''));
  const body = x => { const [a, b] = pair(x.now, x.fix, x.code === 'B-1');
    return `<div class="ba"><div><b>지금</b><p>${a}</p></div><div><b>이렇게</b><p>${b}</p></div></div>${x.why ? `<details class="why"><summary>이유</summary><p>${esc(x.why)}</p></details>` : ''}`; };
  let n = 0;
  return KINDS.map(([k, say, c]) => {
    const l = left.filter(x => x.kind === k), open = !n; if (!l.length) return '';
    l.sort((a, b) => turn(b) - turn(a));
    return `<details class="grp ${c}"${open ? ' open' : ''}><summary><b>${k} ${l.length}개</b> <span>${say}</span></summary><ol class="fix">${l.map(x => `<li><h4><i>${++n}</i>${code(x.code)}${esc(todo(x))}${top > 1 && turn(x) === top ? ` <em>새로 추가${x.added ? ' ' + day(x.added) : ''}</em>` : ''}${x.state ? ` <em>${esc(x.state)}</em>` : ''}<span>${esc(x.where)}</span></h4>${body(x)}</li>`).join('')}</ol></details>`;
  }).join('') + (done.length ? `<section class="past"><h4>고친 내용 ${done.length}개</h4><ul>${done.map(x => `<li><details><summary>${code(x.code)}${esc(todo(x))} <span>${esc(x.where)}</span>${x.done ? `<time>${day(x.done)} 고침</time>` : ''}</summary>${body(x)}</details></li>`).join('')}</ul></section>` : '');
}
/* 진행 막대는 회차마다 따로 그려, 새 요청이 생겨도 앞서 고친 만큼이 그대로 보입니다. */
const rounds = f => Array.from({length: lastTurn(f)}, (_, i) => f.items.filter(x => turn(x) === i + 1)).map((l, i, all) => { if (!l.length) return ''; const d = l.filter(fixed).length;
  return `<p style="margin:10px 0 0">${all.length > 1 ? `<strong>${i + 1}차</strong> ` : ''}고칠 곳 ${l.length}개 가운데 <strong>${d}개</strong>를 고쳤습니다.</p><div class="bar"><i style="width:${d / l.length * 100}%"></i></div>`; }).join('');
function personView(k) {
  const n = people[k - 1]; if (!n) return peopleView();
  const l = items.filter(m => m.author === n).sort((a, b) => a.num - b.num), t = l.reduce((a, m) => { const s = status(m); a.n += s.n; a.d += s.d; a.f += s.n ? 1 : 0; return a; }, {n: 0, d: 0, f: 0});
  return `<section class="wrap"><p class="small"><a href="#people">사람별 원고</a></p><h1>${esc(n)} 선생님</h1>${SITE.on && SITE.folders?.[n] ? `<p><a class="btn up" href="${esc(SITE.folders[n])}" target="_blank" rel="noopener">수정 원고 업로드 <small>내 구글 드라이브 폴더</small></a></p>` : ''}<p>원고 ${l.length}편 가운데 ${t.f}편에 피드백이 있습니다.${t.n ? ` 고칠 곳 ${t.n}개 중 ${t.d}개를 고쳤습니다.` : ''}</p>
  ${l.map(m => `<article class="card"><div class="head"><h3><span class="num">${m.num}번</span> <a href="#m-${m.id}">${esc(m.title)}${place(m)}</a></h3>${st(m)}</div><p class="soft small" style="margin:4px 0">${ref(m)} · ${esc(m.chapter)}${m.final ? '' : ' · 패들렛 제목에 최종 표시 없음'}</p>${progress(m)}${FB[m.id] ? `${fixSummary(m)}<details><summary>수정 요청 자세히 보기</summary>${fixes(m)}</details>` : ''}</article>`).join('')}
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
const PAGE = {photo: '사진', q: '질문', a: '예시 답변', qa: '질문과 예시 답변', body: '본문', box: '박스', tail: '참고 자료'};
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
  return l.map((b, at) => {
    const cap = b.cap ? `<figcaption>${blocks(m, b.cap)}</figcaption>` : '';
    if (b.p) {
      const k = ask ? askKind(b, seen) : '', cl = [isCap(b, l[at - 1]) ? 'capt' : b.a === 'c' ? 'mid' : b.a ? 'end' : '', k, b.n && !k ? 'li' : ''].filter(Boolean).join(' ');
      seen ||= k === 'ask';
      const t = b.p.map(([t, bold, c], i) => { if (k === 'ask' && !i) t = t.replace(DOT, ''); const h = link(t).replace(/\n/g, '<br>'); return bold || c ? `<${bold ? 'strong' : 'span'}${c ? ` style="--c:${c}" class="ink"` : ''}>${h}</${bold ? 'strong' : 'span'}>` : h; }).join('');
      return b.h ? `<h3>${t.replace(/[[\]]/g, '')}</h3>` : `<p${cl ? ` class="${cl}"` : ''}>${b.n && !k ? `<i>${esc(b.n)}</i>` : ''}${t}</p>`;
    }
    if (b.img) return `<figure style="width:${Math.max(b.w, 12)}%"><img src="img/${m.id}/${b.img}" width="${b.s[0]}" height="${b.s[1]}" loading="lazy" alt="${esc((b.cap || []).map(plainText).join(' ').replace(/^▲\s*/, '') || m.title + ' 원고 사진')}">${cap}</figure>`;
    if (!b.tbl) return '';
    if (b.tbl.length === 1 && b.tbl[0].length === 1) return `<div class="box"${b.tbl[0][0].bg ? ` data-bg style="--bgc:${b.tbl[0][0].bg}"` : ''}>${blocks(m, b.tbl[0][0].b, ask)}</div>${cap}`;
    const cols = Math.max(...b.tbl.map(r => r.reduce((n, c) => n + (c.c || 1), 0)));
    return `<figure class="tbl" style="width:${b.w > 60 ? 100 : b.w}%"><div><table class="${cols > 3 ? 'many' : ''}">${b.tbl.map(r => `<tr>${r.map(c => `<td${c.c ? ` colspan="${c.c}"` : ''}${c.r ? ` rowspan="${c.r}"` : ''}${c.bg ? ' data-bg' : ''} style="width:${c.w}%${c.bg ? `;--bgc:${c.bg}` : ''}">${blocks(m, c.b, ask && !c.bg)}</td>`).join('')}</tr>`).join('')}</table></div>${cap}</figure>`;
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
/* 원고 끝의 색인용 용어 설명과 다루는 지역은 책에서 빼고(색인과 지도로 갑니다) 원고 위 작업 칸에 모아 둡니다. 참고 자료는 남깁니다. */
function splitTail(m) {
  const work = [], rest = []; let to = rest;
  for (const b of (PAGES[m.id] || []).filter(p => p.k === 'tail').flatMap(p => p.b)) { if (b.h) to = /색인|위치|지역|표기/.test(plainText(b)) && !/자료/.test(plainText(b)) ? work : rest; to.push(b); }
  return {work, rest};
}
const tailNote = m => { const {work} = splitTail(m);
  return work.length ? `<details class="tailnote"><summary>원고 끝에 적은 ${m.terms.length ? '색인용 용어 설명' : '지역'} 보기</summary><p class="small">책에서는 원고 끝에 넣지 않습니다. 용어 설명은 <a href="#book${m.book}-index">${m.book}권 색인</a>에, 지역은 지도에 모읍니다.</p>${blocks(m, work)}</details>` : '';
};
const noTerms = m => m.terms.length ? '' : '<p class="small" style="margin:6px 0 0"><strong>색인용 용어 설명:</strong> 원고에 아직 없습니다.</p>';
const termNote = m => { const {site, none} = TERMS[m.id] || {site: [], none: []};
  return (site.length ? `<p class="small" style="margin:6px 0 0"><strong>색인용 용어 볼드:</strong> ${esc(site.join(', '))}. 원고 파일에는 아직 굵게 되어 있지 않아 이 화면에서만 굵게 보입니다.</p>` : '')
    + (none.length ? `<p class="small" style="margin:6px 0 0"><strong>본문에 없는 색인용 용어:</strong> ${esc(none.join(', '))}</p>` : ''); };
/* 사진 쪽 첫머리에 적힌 제목이 있으면 그 제목을 쓰고, 두 번 나오지 않게 뺍니다. */
function sheets(m, ps) {
  const nt = s => s.replace(/[^0-9A-Za-z가-힣]/g, ''), T = nt(m.title).slice(0, 6), first = ps[0].b;
  const i = first.slice(0, 3).findIndex(b => b.p && !b.a?.includes('r') && plainText(b).length < 90 && !plainText(b).includes('▲') && (nt(plainText(b)).includes(T) || /^\s*(\[.*\]|Q\..*)\s*$/s.test(plainText(b)) && !/출처/.test(plainText(b))));
  const title = i < 0 ? m.title : plainText(first[i]).replace(/^\s*[[<【]\s*|\s*[\]>】]\s*$/g, '').replace(/^Q\.?\s*/, '').trim();
  ps = ps.map(p => p.k === 'tail' ? {...p, b: splitTail(m).rest} : p).filter(p => p.b.length);
  return ps.map((p, n) => `<article class="page sheet pg-${p.k}">${n ? `<h2>${PAGE[p.k]}</h2>` : `<p class="chapname">${part(chapters.find(c => c.name === m.chapter))}. ${esc(m.chapter)}</p><h1>${full(m, asked(title))}</h1>`}${blocks(m, n ? p.b : p.b.filter((b, j) => j !== i), /^(q|a|qa)$/.test(p.k))}<p class="folio">${ref(m)} · ${PAGE[p.k]}</p></article>`).join('');
}
function indexData(only) {
  const g = new Map();
  const add = (w, m, d) => { const k = w.replace(/\s/g, '').toLowerCase(); if (!g.has(k)) g.set(k, {w, ms: [], d: ''}); const e = g.get(k); if (!e.ms.includes(m)) e.ms.push(m); if (d && !e.d) e.d = d; };
  for (const m of items) if (!only || m.book === only) { m.terms.forEach(([w, d]) => add(w, m, d)); m.topics.forEach(w => add(w, m)); }
  const CH = 'ㄱㄱㄴㄷㄷㄹㅁㅂㅂㅅㅅㅇㅈㅈㅊㅋㅌㅍㅎ';
  const key = w => { const c = w.charCodeAt(0) - 0xac00; return c >= 0 && c < 11172 ? CH[Math.floor(c / 588)] : 'A–Z·숫자'; };
  const out = {}; [...g.values()].sort((a, b) => a.w.localeCompare(b.w, 'ko')).forEach(e => (out[key(e.w)] ??= []).push(e));
  return Object.entries(out).sort(([a], [b]) => (a[0] === 'A') - (b[0] === 'A') || a.localeCompare(b, 'ko'));
}
const indexHtml = only => `<div class="idx long">${indexData(only).map(([k, l]) => `<section data-k="${k}"><h2>${k}</h2>${l.map(e => `<div data-w="${esc(e.w + e.d)}"><strong>${esc(e.w)}</strong> ${e.ms.map(m => `<a href="#m-${m.id}" title="${esc(m.title)} (${esc(m.author)})">${only ? short(m) : ref(m)}</a>`).join('')}${e.d ? `<p>${esc(e.d)}</p>` : ''}</div>`).join('')}</section>`).join('')}</div>`;
function bookView(b, p) {
  const pages = bookPages(b), i = Math.max(0, pages.indexOf(p)), m = byId[p], sub = b === 1 ? '자연·환경편' : '사회·문화편';
  const cs = chapters.filter(c => c.book === b);
  const link = (x, t) => `<a href="${pageHref(b, x)}"${x === p ? ' aria-current="page"' : ''}>${t}</a>`;
  const toc = `<aside class="toc"><div class="tabs"><a href="#book1"${b === 1 ? ' aria-current="page"' : ''}>1권</a><a href="#book2"${b === 2 ? ' aria-current="page"' : ''}>2권</a></div><details><summary>목차 펼치기</summary>${link('cover', '표지')}${link('toc', '목차')}${link('how', '질문 방법')}${link('korea', '한국지도')}${link('world', '세계지도')}${cs.map(c => `<h3>${part(c)}. ${esc(c.name)}</h3>${items.filter(x => x.chapter === c.name).map(x => link(x.id, full(x))).join('')}`).join('')}<h3>끝부분</h3>${link('index', '색인')}</details></aside>`;
  let page, stamp = '';
  if (m) {
    const f = FB[m.id], s = status(m);
    stamp = `<div class="stamp"><div class="head"><span><strong>${ref(m)}</strong> · 패들렛 ${day(last(m))} 파일</span>${st(m)}</div>${f ? `<details><summary>${s.d ? `고친 곳 ${s.d}개, 남은 곳 ${s.n - s.d}개` : `고칠 곳 ${s.n}개`} 확인하기</summary>${fixSummary(m)}${fixes(m)}</details>` : ''}<p class="small" style="margin:6px 0 0"><a href="#${person(m.author)}">${esc(m.author)} 선생님 원고 모두 보기</a> (피드백 엑셀 번호: ${esc(tag(m))})</p>${termNote(m)}${noTerms(m)}${tailNote(m)}</div>`;
    page = PAGES[m.id] ? sheets(m, PAGES[m.id]) : '<article class="page"><p>원고를 불러오지 못했습니다. 새로고침해 주세요.</p></article>';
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
  return `<section class="wrap"><h1>${name} 색인</h1><div class="tabs">${[0, 1, 2].map(k => `<a href="#index-${k || 'all'}"${k === b ? ' aria-current="page"' : ''}>${k ? '책 ' + k : '전체'}</a>`).join('')}</div><p>${b ? `책 ${b}에 실리는 원고의 낱말만 모았습니다.` : '두 책의 낱말을 함께 모았습니다. 낱말 옆에 몇 권인지 나옵니다.'} 설명이 붙은 낱말은 선생님이 [색인용 용어 설명]에 쓴 것이고, 나머지는 패들렛의 핵심 주제와 박스 개념에서 가져왔습니다. 색인용 설명이 아직 없는 ${b ? name + ' ' : ''}원고는 ${n}편입니다.</p>
  <div class="tools"><input type="search" id="find" placeholder="낱말 찾기" aria-label="낱말 찾기"></div><div class="jump">${indexData(b).map(([k]) => `<button data-jump="${k}">${k}</button>`).join('')}</div><p id="none" hidden>찾는 낱말이 없습니다.</p>${indexHtml(b)}</section>`;
}
/* 요청 사항: 원고에 적힌 사진 구입, 지도 제작 같은 요청(data/requests.json). id가 비면 책 전체에 해당합니다.
   date(추가일)가 처음 모은 날보다 뒤면 '새로 추가'입니다. 확인은 구글 시트에서 하고 여기에는 보여 주기만 합니다. */
let ASKS = [];
const CHECKS = [['lead', '집필 대표 확인'], ['pub', '출판사 확인']];
function asksView() {
  const at = new Map(items.map((m, i) => [m.id, i])), l = ASKS.map((x, i) => ({...x, i})).sort((a, b) => (at.get(a.id) ?? -1) - (at.get(b.id) ?? -1) || a.i - b.i);
  const from = ASKS.map(x => x.date).filter(Boolean).sort()[0], isNew = x => x.date > from, news = l.filter(isNew).length;
  const check = (t, d) => `<span class="chk${d ? ' ok' : ''}">${t} <b>${d ? `✓${/^\d{4}-/.test(d) ? ' ' + day(d) : ''}` : '확인 전'}</b></span>`;
  const kinds = [...new Set(l.filter(x => byId[x.id]).map(x => x.kind))], n = k => l.filter(x => byId[x.id] && x.kind === k).length;
  const source = s => s.split('\n').map(u => /^https?:/.test(u) ? `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(u.split('/')[2])}</a>` : esc(u)).join(', ');
  const line = x => { const m = byId[x.id], to = m ? `#m-${m.id}${x.fig ? `-fig${x.fig}` : ''}` : x.link, head = esc(m ? m.title : x.kind);
    return `<li class="${m ? '' : 'all'}" data-k="${m ? esc(x.kind) : ''}"${isNew(x) ? ' data-new' : ''}><div class="who1"><strong>${m ? esc(m.author) : '전체 원고'}</strong> <span>${m ? ref(m) : ''}</span></div>
    <div class="what"><p class="tt">${to ? `<a class="go" href="${esc(to)}">${head}</a>` : head}</p><p>${isNew(x) ? `<b class="fresh">새로 추가 ${day(x.date)}</b>` : ''}${m ? `<b class="kind">${esc(x.kind)}</b>` : ''}<span class="soft">${esc(x.where)}</span></p><p>${esc(x.text).replace(/\n/g, '<br>')}</p>${x.source ? `<p class="soft">출처: ${source(x.source)}</p>` : ''}${x.note ? `<p class="soft">참고: ${esc(x.note)}</p>` : ''}</div>
    <div class="chks">${CHECKS.map(([k, t]) => check(t, x[k])).join('')}</div></li>`; };
  const list = `<div class="kinds" role="group" aria-label="요청 종류"><button data-kind="" aria-pressed="true">전체 ${l.length}</button>${news ? `<button data-kind="새로 추가" aria-pressed="false">새로 추가 ${news}</button>` : ''}${kinds.map(k => `<button data-kind="${esc(k)}" aria-pressed="false">${esc(k)} ${n(k)}</button>`).join('')}</div>
  <ol class="asks">${l.map(line).join('')}</ol>`;
  if (!SITE.ask) return `<section class="wrap"><h1>요청 사항</h1>${list}</section>`;
  return `<section class="wrap sheetwrap"><h1>요청 사항</h1><p class="ask-add"><a class="btn" href="${esc(SITE.ask)}" target="_blank" rel="noopener"><span aria-hidden="true">+</span> 요청 사항 추가하기</a> <span>누르면 구글 시트가 새 창으로 열립니다. <strong>마지막 줄 바로 아래 빈 줄</strong>에 적어 주세요. 아래 표에 바로 적어도 됩니다.</span></p>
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
async function route() {
  const h = location.hash.slice(1) || 'home'; let m, tab = '#home', html, bk = h.match(/^book([12])(?:-(toc|how|world|korea|index))?$/);
  const fig = h.match(/^m-(p\d+)-fig(\d+)$/); // #m-p141-fig2: 그림 2가 있는 자리로
  if ((m = byId[fig ? fig[1] : h.slice(2)]) && h.startsWith('m-') || bk) {
    if (m && !PAGES[m.id]) { PAGES[m.id] = await get(`pages/${m.id}.json`).catch(() => null); if (PAGES[m.id]) TERMS[m.id] = boldTerms(m, PAGES[m.id]); if (location.hash.slice(1) !== h) return; }
    html = m ? bookView(m.book, m.id) : bookView(+bk[1], bk[2] || 'cover'); tab = '#book1';
  } else if (h === 'chapters') { html = chaptersView(); tab = '#chapters'; }
  else if (h.startsWith('person-')) { html = personView(+h.slice(7)); tab = '#people'; }
  else if (h === 'people') { html = peopleView(); tab = '#people'; }
  else if (h.startsWith('index')) { html = indexView(+h.slice(6) || 0); tab = '#index-all'; }
  else if (h === 'how') { html = howView(); tab = '#how'; }
  else if (h === 'requests') { html = asksView(); tab = '#requests'; }
  else if (h.startsWith('map-')) { html = mapView(h === 'map-korea'); tab = '#map-world'; }
  else html = home();
  hideTip(); view.innerHTML = html;
  document.querySelectorAll('nav a').forEach(a => a.getAttribute('href') === tab ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  const now = document.querySelector('nav [aria-current]'); if (now) now.parentNode.scrollLeft = now.offsetLeft - now.parentNode.offsetLeft - 60;
  if (matchMedia('(max-width:640px)').matches) view.querySelectorAll('.rules details').forEach(d => d.open = false);
  const t = view.querySelector('.toc details');
  if (t && matchMedia('(min-width:861px)').matches) { t.open = true; const c = t.querySelector('[aria-current]'), box = t.parentNode; if (c) box.scrollTop = c.offsetTop - box.offsetTop - 200; }
  scrollTo(0, 0);
  const at = fig && [...view.querySelectorAll('.sheet figcaption,.sheet .capt')].find(e => new RegExp(`(그림|사진|표|지도)\\s*${fig[2]}(?!\\d)`).test(e.textContent));
  if (at) { const f = at.closest('figure') || at, img = [...view.querySelectorAll('.sheet img')]; img.forEach(i => i.loading = 'eager'); f.classList.add('here'); markFig(fig[2]); f.scrollIntoView({block: 'center'}); }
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
  if (mb) { hideTip(); mapBook = +mb.dataset.mapbook; const s = view.querySelector('.slides');
    if (s) { s.innerHTML = homeMap(+view.querySelector('[data-map][aria-pressed=true]').dataset.map); view.querySelectorAll('[data-mapbook]').forEach(x => x.setAttribute('aria-pressed', x === mb)); }
    else { const y = scrollY; route().then(() => { scrollTo(0, y); view.querySelector(`[data-mapbook="${mapBook}"]`).focus({preventScroll: true}); }); }
    return; }
  const mp = e.target.closest('[data-map]'); if (mp) { hideTip(); view.querySelectorAll('.slide').forEach((x, i) => x.hidden = i !== +mp.dataset.map); view.querySelectorAll('[data-map]').forEach(x => x.setAttribute('aria-pressed', x === mp)); return; }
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
  if (e.key === 'Escape') hideTip();
  const b = view.querySelectorAll('.turn:first-child .btn'); if (b.length && e.key === 'ArrowLeft') b[0].click(); if (b.length && e.key === 'ArrowRight') b[1].click();
});
Promise.all([get('manuscripts.json'), get('feedback.json'), get('maps.json'), get('codes.json'), get('site.json').catch(() => ({})), get('requests.json').catch(() => []), ...['notice.md', 'data/how.md'].map(u => fetch(u, {cache: 'no-cache'}).then(r => r.ok ? r.text() : '').catch(() => ''))]).then(([d, f, m, c, site, asks, notice, how]) => {
  HOW = how; ASKS = asks;
  CODES = c;
  SITE = site; NOTICE = notice; if (SITE.on) document.querySelector('nav').insertAdjacentHTML('beforeend', `<a href="${esc(SITE.drive)}" target="_blank" rel="noopener" class="up">수정 원고 업로드 <small>구글 드라이브</small></a>`);
  D = d; items = d.items; chapters = d.chapters; FB = f; MAPS = m;
  items.forEach(m => { m.title = asked(m.title); m.regions.filter(r => r.kr).forEach(setSido); });
  chapters.forEach(c => items.filter(m => m.chapter === c.name).forEach((m, i) => m.k = i + 1));
  byId = Object.fromEntries(items.map(x => [x.id, x]));
  people = [...new Set(items.map(x => x.author))].sort((a, b) => a.localeCompare(b, 'ko'));
  document.getElementById('foot').textContent = `패들렛 업로드 ${day(d.asOf)} 기준입니다. 지도: Natural Earth, 통계청 행정구역 경계(2018).`;
  addEventListener('hashchange', route); route();
}).catch(() => { view.innerHTML = '<p class="wrap">자료를 불러오지 못했습니다. 새로고침해 주세요.</p>'; });
/* 글씨 크기: 고른 크기를 이 기기에 기억합니다. */
const sizes = document.getElementById('size');
function setSize(v) { document.documentElement.dataset.size = v; sizes.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.value === v)); }
sizes.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; setSize(b.value); try { localStorage.setItem('size', b.value); } catch {} });
let kept; try { kept = localStorage.getItem('size'); } catch {}
setSize(['s', 'm', 'l', 'xl'].includes(kept) ? kept : 'm');
