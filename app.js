const view = document.getElementById('view');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const get = f => fetch('data/' + f).then(r => { if (!r.ok) throw new Error(f); return r.json(); });
const day = d => d.slice(2).replaceAll('-', '. ');
let D, items, byId, FB, MAPS, PAGES = {}, TERMS = {}, people, chapters;

const RULES = [
  ['공통 및 문체', [
    ['출처', '데이터, 그래프, 사진 등 모든 자료에 (출처: OO)처럼 괄호로 적습니다.'],
    ['분량', '짝수 쪽 맞추기는 조판할 때 합니다. 지금은 자유롭게 씁니다.'],
    ['초안 흔적', '‘1페이지는 사진을 넣습니다’ 같은 템플릿 안내문은 반드시 지웁니다.'],
    ['문체', '모든 문장을 ‘~입니다’로 통일합니다. ‘~임, ~음’으로 끝난 답변도 고칩니다.']]],
  ['제목과 질문·답변', [
    ['제목', '반드시 질문 형태로 씁니다.'],
    ['질문 수', '한 영역당 2~3개입니다. 1개뿐이면 꼭 더합니다.'],
    ['답변 길이', '1~2줄 이내로 씁니다. 길어지면 본문으로 옮깁니다.'],
    ['답변 수준', '중학생 눈높이에 맞추고 ‘~입니다’로 끝냅니다.']]],
  ['사진과 시각 자료', [
    ['첫 쪽 사진', '사진 밑에 ‘▲ 제목’을 캡션 기능으로 넣고 가운데 정렬합니다.'],
    ['본문 자료', '사진, 도표, 그래프 밑에 설명하려는 내용이나 제목을 구체적으로 씁니다.'],
    ['지도 요청', '사거나 만들어야 할 지도는 출처와 요구사항을 빨간색 글씨로 적습니다. 예시 그림과 표시할 부분도 함께 알려 주세요.']]],
  ['본문 구성', [
    ['첫 줄', '제목의 질문을 첫 줄에 최대한 넣습니다. 어려우면 다른 질문으로 시작합니다.'],
    ['볼드', '중요한 단어나 설명이 필요한 단어를 원고당 1개 이상 굵게 표시합니다. 박스에 넣지 않은 단어에만 해당합니다.'],
    ['색인용 용어 설명', '본문 박스 밑에 [색인용 용어 설명]을 두고 굵게 표시한 단어를 설명합니다.'],
    ['다루는 지역', '맨 아래에 원고가 다루는 지역을 적습니다. 책 첫머리의 세계지도와 한국지도에 표시합니다.']]]];

const last = m => m.uploads[m.uploads.length - 1];
function status(m) {
  const f = FB[m.id];
  if (!f) return {c: 'none', t: '피드백 준비 중', n: 0, d: 0};
  const n = f.items.length, d = f.items.filter(x => x.state).length;
  if (d >= n) return {c: 'done', t: '수정 완료', n, d};
  if (last(m) > f.date) return {c: 'new', t: '수정본 올라옴', n, d};
  return {c: 'wait', t: d ? `${n}개 중 ${d}개 반영` : `고칠 곳 ${n}개`, n, d};
}
const st = m => { const s = status(m); return `<span class="st ${s.c}">${s.t}</span>`; };
/* 책 번호는 분류표 순서에서 나옵니다. 챕터는 권마다 Ⅰ부터, 원고는 챕터마다 1부터.
   ref는 '1권 Ⅰ-3', full은 '3. 제목 (지역) 이름'. 피드백 엑셀의 번호(tag, '장인형 1')는 사람별 화면과 원고 화면에만 씁니다. */
/* 제목은 모두 물음표 하나로 끝냅니다. '무슨 색일까?: 달빛 시리즈'처럼 물음표 뒤에 부제가 있으면 그대로 둡니다. */
const asked = t => /[?？]\s*[:：]/.test(t) ? t : t.trim().replace(/[?？!！.。\s]*$/, '') + '?';
const ROMAN = ['Ⅰ', 'Ⅱ', 'Ⅲ', 'Ⅳ', 'Ⅴ', 'Ⅵ', 'Ⅶ', 'Ⅷ', 'Ⅸ', 'Ⅹ', 'Ⅺ', 'Ⅻ'];
const part = c => ROMAN[chapters.filter(x => x.book === c.book).indexOf(c)];
const short = m => `${part(chapters.find(c => c.name === m.chapter))}-${m.k}`;
const ref = m => `${m.book}권 ${short(m)}`;
const full = m => `${m.k}. ${esc(m.title)}${place(m)} <span class="by">${esc(m.author)}</span>`;
const place = m => m.place ? ` <span class="place">(${esc(m.place)})</span>` : '';
const tag = m => `${m.author} ${m.num}`;
const row = m => `<li><a class="row" href="#m-${m.id}"><b class="t">${full(m)}</b><span class="d small soft">${day(last(m))}</span>${st(m)}</a></li>`;
const person = n => 'person-' + (people.indexOf(n) + 1);
const nameList = cur => `<ul class="names">${people.map(n => `<li><a href="#${person(n)}"${n === cur ? ' aria-current="page"' : ''}>${esc(n)} <span>${items.filter(m => m.author === n).length}편</span></a></li>`).join('')}</ul>`;

/* 지도: 태평양이 가운데 오도록 서경 30도에서 자릅니다. */
const wx = lon => (lon < -30 ? lon + 360 : lon) + 180, wy = lat => 85 - lat;
const kx = lon => (lon - 124.5) * Math.cos(Math.PI / 5) * 100, ky = lat => (38.8 - lat) * 100;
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

function home() {
  const n = b => items.filter(m => m.book === b).length;
  return `<section class="hero"><div class="wrap"><h1>내 이름을 누르면 내 원고의 피드백이 나옵니다</h1>
  <p>전체 원고 ${items.length}편, 1권 ${n(1)}편과 2권 ${n(2)}편입니다. 1차 수정은 2026년 12월 말까지입니다.</p>${nameList()}
  ${mapSvg(false, places(false), true)}<p class="small">분홍 점은 원고가 다루는 곳입니다. 점에 마우스를 대면 지역과 원고가 나옵니다. <a href="#map-world">지도에서 원고 찾기</a></p></div></section>
  <section class="wrap"><h2>반드시 지켜야 할 공통 규칙</h2><p class="soft">마지막 공지 기준입니다. 모든 원고에 똑같이 적용합니다.</p>
  <div class="rules">${RULES.map(([h, r]) => `<section><h3>${h}</h3><dl>${r.map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl></section>`).join('')}</div></section>`;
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
  return `${line}<p style="margin:0">고칠 곳 ${s.n}개 가운데 <strong>${s.d}개</strong>를 고쳤습니다.</p><div class="bar"><i style="width:${s.n ? s.d / s.n * 100 : 0}%"></i></div>${f.first ? `<p><strong>먼저 볼 점</strong> ${firstNote(m, f.first)}</p>` : ''}`;
}
const fixes = m => { const f = FB[m.id]; if (!f) return '';
  return `<ul class="fix">${f.items.map(x => `<li><p><span class="k ${x.kind === '확인' ? 'c' : x.kind === '권장' ? 's' : ''}">${esc(x.kind)}</span> <strong>${esc(x.rule)}</strong> <span class="soft">${esc(x.where)}</span>${x.state ? ` <strong>· ${esc(x.state)}</strong>` : ''}</p><p><del>지금: ${esc(x.now)}</del></p><p>이렇게: ${esc(x.fix)}</p><p class="soft small">${esc(x.why)}</p></li>`).join('')}</ul>`; };
function personView(k) {
  const n = people[k - 1]; if (!n) return peopleView();
  const l = items.filter(m => m.author === n).sort((a, b) => a.num - b.num), t = l.reduce((a, m) => { const s = status(m); a.n += s.n; a.d += s.d; a.f += s.n ? 1 : 0; return a; }, {n: 0, d: 0, f: 0});
  return `<section class="wrap"><p class="small"><a href="#people">사람별 원고</a></p><h1>${esc(n)} 선생님</h1><p>원고 ${l.length}편 가운데 ${t.f}편에 피드백이 있습니다.${t.n ? ` 고칠 곳 ${t.n}개 중 ${t.d}개를 고쳤습니다.` : ''}</p>
  ${l.map(m => `<article class="card"><div class="head"><h3><span class="num">${m.num}번</span> <a href="#m-${m.id}">${esc(m.title)}${place(m)}</a></h3>${st(m)}</div><p class="soft small" style="margin:4px 0">${ref(m)} · ${esc(m.chapter)}${m.final ? '' : ' · 패들렛 제목에 최종 표시 없음'}</p>${progress(m)}${FB[m.id] ? `<details><summary>수정 요청 ${FB[m.id].items.length}개 보기</summary>${fixes(m)}</details>` : ''}</article>`).join('')}
  <h2 style="margin-top:44px">다른 선생님</h2>${nameList(n)}</section>`;
}

/* e북 */
const bookPages = b => ['cover', 'toc', 'korea', 'world', ...items.filter(m => m.book === b).map(m => m.id), 'index'];
const pageHref = (b, p) => byId[p] ? '#m-' + p : p === 'cover' ? '#book' + b : `#book${b}-${p}`;
const bold = (t, bs) => { let h = esc(t); for (const b of bs || []) if (b.length > 1 && b.length < t.length * .8) h = h.replace(esc(b), x => `<strong>${x}</strong>`); return h; };
/* 원고 쪽: data/pages/<id>.json의 블록을 그립니다. 형식은 tools/hwp.py와 tools/pages.py에 있습니다. */
const PAGE = {photo: '사진', q: '질문', a: '예시 답변', qa: '질문과 예시 답변', body: '본문', box: '박스', tail: '색인용 용어 설명'};
const plainText = b => (b.p || []).map(t => t[0]).join('');
const link = t => esc(t).replace(/https?:\/\/[^\s<>)]+/g, u => `<a href="${u}" target="_blank" rel="noopener">${u}</a>`);
/* 질문 표의 문단: 질문이면 'ask'(앞에 점), 답이면 'ans'(질문 글에 맞춰 들여쓰기). 번호가 붙은 질문은 그대로 둡니다. */
const DOT = /^\s*[•●·▪\-–]\s*/;
function askKind(b, after) {
  const t = plainText(b).trim(), q = t.split(/\n\s*[:：]/)[0];
  if (/^[:：;]/.test(t)) return 'ans';
  if (b.a === 'c' || /^([<※]|\d+[.)]|[①-⑳]|Q\d*[.)])/.test(t)) return '';
  if (DOT.test(t) || /[?？]/.test(q) || /(까|보자|봅시다|보세요|하시오)\.?$/.test(q)) return 'ask';
  return after ? 'ans' : '';
}
function blocks(m, l, ask) {
  let seen = false;
  return l.map(b => {
    const cap = b.cap ? `<figcaption>${blocks(m, b.cap)}</figcaption>` : '';
    if (b.p) {
      const k = ask ? askKind(b, seen) : '', cl = [b.a === 'c' ? 'mid' : b.a ? 'end' : '', k].filter(Boolean).join(' ');
      seen ||= k === 'ask';
      const t = b.p.map(([t, bold, c], i) => { if (k === 'ask' && !i) t = t.replace(DOT, ''); const h = link(t).replace(/\n/g, '<br>'); return bold || c ? `<${bold ? 'strong' : 'span'}${c ? ` style="--c:${c}" class="ink"` : ''}>${h}</${bold ? 'strong' : 'span'}>` : h; }).join('');
      return b.h ? `<h3>${t.replace(/[[\]]/g, '')}</h3>` : `<p${cl ? ` class="${cl}"` : ''}>${t}</p>`;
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
const termNote = m => { const {site, none} = TERMS[m.id] || {site: [], none: []};
  return (site.length ? `<p class="small" style="margin:6px 0 0"><strong>색인용 용어 볼드:</strong> ${esc(site.join(', '))}. 원고 파일에는 아직 굵게 되어 있지 않아 이 화면에서만 굵게 보입니다.</p>` : '')
    + (none.length ? `<p class="small" style="margin:6px 0 0"><strong>본문에 없는 색인용 용어:</strong> ${esc(none.join(', '))}</p>` : ''); };
/* 사진 쪽 첫머리에 적힌 제목이 있으면 그 제목을 쓰고, 두 번 나오지 않게 뺍니다. */
function sheets(m, ps) {
  const nt = s => s.replace(/[^0-9A-Za-z가-힣]/g, ''), T = nt(m.title).slice(0, 6), first = ps[0].b;
  const i = first.slice(0, 3).findIndex(b => b.p && !b.a?.includes('r') && plainText(b).length < 90 && !plainText(b).includes('▲') && (nt(plainText(b)).includes(T) || /^\s*(\[.*\]|Q\..*)\s*$/s.test(plainText(b)) && !/출처/.test(plainText(b))));
  const title = i < 0 ? m.title : plainText(first[i]).replace(/^\s*[[<【]\s*|\s*[\]>】]\s*$/g, '').replace(/^Q\.?\s*/, '').trim();
  return ps.map((p, n) => `<article class="page sheet pg-${p.k}">${n ? `<h2>${PAGE[p.k]}</h2>` : `<p class="chapname">${part(chapters.find(c => c.name === m.chapter))}. ${esc(m.chapter)}</p><h1>${m.k}. ${esc(asked(title))}${place(m)} <span class="by">${esc(m.author)}</span></h1>`}${blocks(m, n ? p.b : p.b.filter((b, j) => j !== i), /^(q|a|qa)$/.test(p.k))}<p class="folio">${ref(m)} · ${PAGE[p.k]}</p></article>`).join('');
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
  const toc = `<aside class="toc"><div class="tabs"><a href="#book1"${b === 1 ? ' aria-current="page"' : ''}>1권</a><a href="#book2"${b === 2 ? ' aria-current="page"' : ''}>2권</a></div><details><summary>목차 펼치기</summary>${link('cover', '표지')}${link('toc', '목차')}${link('korea', '한국지도')}${link('world', '세계지도')}${cs.map(c => `<h3>${part(c)}. ${esc(c.name)}</h3>${items.filter(x => x.chapter === c.name).map(x => link(x.id, full(x))).join('')}`).join('')}<h3>끝부분</h3>${link('index', '색인')}</details></aside>`;
  let page, stamp = '';
  if (m) {
    const f = FB[m.id], s = status(m);
    stamp = `<div class="stamp"><div class="head"><span><strong>${ref(m)}</strong> · 패들렛 ${day(last(m))} 파일</span>${st(m)}</div>${f ? `<details><summary>고칠 곳 ${s.n}개 중 ${s.d}개 반영. 원고와 나란히 확인하기</summary>${fixes(m)}</details>` : ''}<p class="small" style="margin:6px 0 0"><a href="#${person(m.author)}">${esc(m.author)} 선생님 원고 모두 보기</a> (피드백 엑셀 번호: ${esc(tag(m))})</p>${termNote(m)}</div>`;
    page = PAGES[m.id] ? sheets(m, PAGES[m.id]) : '<article class="page"><p>원고를 불러오지 못했습니다. 새로고침해 주세요.</p></article>';
  } else if (p === 'toc') page = `<article class="page"><h1>목차</h1>${cs.map(c => `<h2>${part(c)}. ${esc(c.name)}</h2><ul class="contents">${items.filter(x => x.chapter === c.name).map(x => `<li><a href="#m-${x.id}"><span>${x.k}. ${esc(x.title)}${place(x)}</span><span>${esc(x.author)}</span></a></li>`).join('')}</ul>`).join('')}</article>`;
  else if (p === 'world' || p === 'korea') {
    const all = items; items = all.filter(x => x.book === b); const ps = places(p === 'korea'); items = all;
    if (p === 'world') ps.sort((a, c) => (c.home || 0) - (a.home || 0) || a.names[0].localeCompare(c.names[0], 'ko'));
    const list = l => `<ul class="spots">${l.map(q => `<li><strong>${esc(q.names.join(', '))}</strong> ${q.home ? `<a href="#book${b}-korea">한국지도에서 보기</a>` : q.ms.map(m => `<a href="#m-${m.id}">${short(m)} ${esc(m.author)}</a>`).join(', ')}</li>`).join('')}</ul>`;
    page = p === 'korea' ? `<article class="page"><h1>이 책이 다루는 곳, 한국</h1><div class="sea kr">${mapSvg(true, ps, true)}</div>${list(ps)}</article>`
      : `<div class="spread">${[0, 1].map(h => { const cut = Math.ceil(ps.length / 2); return `<article class="page"><h1>${h ? '&nbsp;' : '이 책이 다루는 곳, 세계'}</h1><div class="sea">${mapSvg(false, ps.filter(q => (q.x >= 335) === !!h), true, h)}</div>${list(h ? ps.slice(cut) : ps.slice(0, cut))}</article>`; }).join('')}</div>`; }
  else if (p === 'index') page = `<article class="page"><h1>색인</h1><p class="soft">로마자는 챕터, 숫자는 챕터 안의 원고 번호입니다. 쪽수는 조판한 뒤에 정해집니다.</p>${indexHtml(b)}</article>`;
  else page = `<article class="page cover"><div><h1>지오피 2</h1><p style="font-size:22px">사진 한 장으로 끝내는 지리수업</p></div><div><h2 style="margin:0">${b}권 ${sub}</h2><p>원고 ${items.filter(x => x.book === b).length}편 · 표지는 임시입니다</p></div></article>`;
  const nav = `<div class="turn"><button class="btn" data-go="${i ? pageHref(b, pages[i - 1]) : ''}"${i ? '' : ' disabled'}>이전</button><span class="small soft" style="align-self:center">${i + 1} / ${pages.length}</span><button class="btn" data-go="${pages[i + 1] ? pageHref(b, pages[i + 1]) : ''}"${pages[i + 1] ? '' : ' disabled'}>다음</button></div>`;
  return `<section class="wrap read">${toc}<div>${nav}${stamp}${page}<div style="height:16px"></div>${nav}</div></section>`;
}
function indexView() {
  const n = items.filter(m => !m.terms.length).length;
  return `<section class="wrap"><h1>색인</h1><p>설명이 붙은 낱말은 선생님이 [색인용 용어 설명]에 쓴 것이고, 나머지는 패들렛의 핵심 주제와 박스 개념에서 가져왔습니다. 색인용 설명이 아직 없는 원고는 ${n}편입니다.</p>
  <div class="tools"><input type="search" id="find" placeholder="낱말 찾기" aria-label="낱말 찾기"></div><div class="jump">${indexData().map(([k]) => `<button data-jump="${k}">${k}</button>`).join('')}</div><p id="none" hidden>찾는 낱말이 없습니다.</p>${indexHtml()}</section>`;
}
let pinned = [];
function mapView(kr) {
  pinned = places(kr); const no = items.filter(m => !m.regions.length);
  return `<section class="wrap"><h1>원고가 다루는 곳</h1><div class="tools"><div class="tabs"><a href="#map-world"${kr ? '' : ' aria-current="page"'}>세계</a><a href="#map-korea"${kr ? ' aria-current="page"' : ''}>한국</a></div></div>
  <p class="legend"><span><i class="dot"></i>선생님이 원고에 적은 지역</span><span><i class="dot e"></i>본문을 읽고 찍은 지역(확인 필요)</span><span>숫자는 원고 수입니다. 점을 누르면 원고로 갑니다.</span></p>
  <div class="maps ${kr ? '' : 'w'}"><div class="sea ${kr ? 'kr' : ''}">${mapSvg(kr, pinned)}</div>
  <ul class="places">${pinned.map((p, i) => `<li data-p="${i}"><strong>${esc(p.names.join(', '))}</strong>${p.home ? `<a href="#map-korea">원고 ${p.ms.length}편을 한국지도에서 보기</a>` : p.ms.map(m => `<a href="#m-${m.id}"><b>${ref(m)}</b> ${esc(m.title)} <span class="by">${esc(m.author)}</span></a>`).join('')}</li>`).join('')}</ul></div>
  <details style="margin-top:28px"><summary>지역을 정하지 못한 원고 ${no.length}편</summary><p class="soft">원고 맨 아래에 다루는 지역을 적어 주시면 지도에 찍힙니다.</p><ul class="ms">${no.map(m => row(m)).join('')}</ul></details></section>`;
}

async function route() {
  const h = location.hash.slice(1) || 'home'; let m, tab = '#home', html, bk = h.match(/^book([12])(?:-(toc|world|korea|index))?$/);
  if ((m = byId[h.slice(2)]) && h.startsWith('m-') || bk) {
    if (m && !PAGES[m.id]) { PAGES[m.id] = await get(`pages/${m.id}.json`).catch(() => null); if (PAGES[m.id]) TERMS[m.id] = boldTerms(m, PAGES[m.id]); if (location.hash.slice(1) !== h) return; }
    html = m ? bookView(m.book, m.id) : bookView(+bk[1], bk[2] || 'cover'); tab = '#book1';
  } else if (h === 'chapters') { html = chaptersView(); tab = '#chapters'; }
  else if (h.startsWith('person-')) { html = personView(+h.slice(7)); tab = '#people'; }
  else if (h === 'people') { html = peopleView(); tab = '#people'; }
  else if (h === 'index') { html = indexView(); tab = '#index'; }
  else if (h.startsWith('map-')) { html = mapView(h === 'map-korea'); tab = '#map-world'; }
  else html = home();
  hideTip(); view.innerHTML = html;
  document.querySelectorAll('nav a').forEach(a => a.getAttribute('href') === tab ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  const t = view.querySelector('.toc details');
  if (t && matchMedia('(min-width:861px)').matches) { t.open = true; const c = t.querySelector('[aria-current]'), box = t.parentNode; if (c) box.scrollTop = c.offsetTop - box.offsetTop - 200; }
  scrollTo(0, 0);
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
  pin.classList.add('on'); view.querySelector(`[data-p="${pin.dataset.i}"]`)?.classList.add('on');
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
Promise.all([get('manuscripts.json'), get('feedback.json'), get('maps.json')]).then(([d, f, m]) => {
  D = d; items = d.items; chapters = d.chapters; FB = f; MAPS = m;
  items.forEach(m => m.title = asked(m.title));
  chapters.forEach(c => items.filter(m => m.chapter === c.name).forEach((m, i) => m.k = i + 1));
  byId = Object.fromEntries(items.map(x => [x.id, x]));
  people = [...new Set(items.map(x => x.author))].sort((a, b) => a.localeCompare(b, 'ko'));
  document.getElementById('foot').textContent = `패들렛 업로드 ${day(d.asOf)} 기준입니다. 지도: Natural Earth, 통계청 행정구역 경계(2018).`;
  addEventListener('hashchange', route); route();
}).catch(() => { view.innerHTML = '<p class="wrap">자료를 불러오지 못했습니다. 새로고침해 주세요.</p>'; });
