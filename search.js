/* AI 콜 찾기 — "청주에서 인천"처럼 말하듯 적으면 내 기록에서 찾아 준다.
   폰 안에서 규칙으로 말뜻을 풀어 찾는다. 기록은 어디에도 보내지 않는다.
   말로 찾을 때만 목소리를 글자로 바꾸는 일을 폰의 음성 인식(크롬은 구글, 아이폰은 애플)이 한다. */
const Search = (() => {
  const css = document.createElement('style');
  css.textContent = `
.glow{position:relative;isolation:isolate;border:0;background:none;padding:0}
.glow>.ring,.glow>.halo{position:absolute;inset:-2.5px;border-radius:inherit;overflow:hidden;z-index:-2;pointer-events:none}
.glow>.halo{inset:-3px;filter:blur(7px);opacity:.75;animation:aiPulse 2.4s ease-in-out infinite}
.glow>.ring::before,.glow>.halo::before{content:"";position:absolute;left:50%;top:50%;width:120%;min-width:150px;aspect-ratio:1;margin:0;transform:translate(-50%,-50%);background:conic-gradient(#175cd3,#38bdf8 14%,#fff 20%,#38bdf8 26%,#175cd3 42%,#14b8a6 62%,#a5f3fc 70%,#14b8a6 78%,#175cd3);animation:aiSpin 3.2s linear infinite}
.glow>.in{position:absolute;inset:0;border-radius:inherit;z-index:-1}
@keyframes aiSpin{from{transform:translate(-50%,-50%) rotate(0)}to{transform:translate(-50%,-50%) rotate(360deg)}}
@keyframes aiPulse{50%{opacity:.35}}
#aiBar{display:flex;align-items:center;gap:9px;width:calc(100% - 6px);margin:3px 3px 16px;min-height:54px;border-radius:16px;padding:0 7px 0 14px;text-align:left}#aiBar>.in{background:#fff}
#aiBar .nm{font-size:16px;font-weight:800;color:var(--blue);white-space:nowrap}#aiBar .i{color:var(--blue)}
#aiBar .ex{flex:1;min-width:0;font-size:15px;color:var(--sub);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#aiBar .mc{display:grid;place-items:center;width:44px;height:44px;margin-right:-4px;border-radius:12px;background:var(--blue2)}
#aiBar .go{background:var(--blue);color:#fff;border-radius:11px;padding:10px 13px;font-size:15px;font-weight:700;white-space:nowrap}
#aiSheet .box{display:flex;flex-direction:column;height:92%;max-height:none;padding-bottom:0;overflow:hidden}
#aiSheet h2 .i.ai{width:24px;height:24px;color:var(--blue);vertical-align:-4px;margin-right:6px}
#aiLog{flex:1;min-height:0;overflow:auto;overscroll-behavior:contain;margin:0 -18px;padding:8px 18px 16px}
.aiMe{width:fit-content;max-width:86%;margin:16px 0 10px auto;background:var(--blue);color:#fff;border-radius:18px 18px 5px 18px;padding:11px 15px;font-size:16px;font-weight:600;word-break:break-word}
.aiMsg{background:#fff;border-radius:5px 18px 18px 18px;padding:15px 16px;font-size:16px;line-height:1.5;word-break:keep-all}
.aiMsg>b:first-child{display:block;font-size:18px;font-weight:800;letter-spacing:-.3px}.aiMsg .s{color:var(--sub);font-size:15px}
.aiMsg .list{margin-top:12px;border-top:1px solid var(--line)}.aiMsg .list .it:first-child{padding-top:14px}
.aiMsg .it .tm{white-space:nowrap}
.mg{margin:10px 0 12px;padding:0;list-style:none;counter-reset:m}.mg li{position:relative;counter-increment:m;padding:5px 0 5px 34px;font-size:16px;line-height:1.5;word-break:keep-all}.mg li::before{content:counter(m);position:absolute;left:0;top:6px;width:24px;height:24px;border-radius:50%;background:var(--blue2);color:var(--blue);font-size:14px;font-weight:800;display:grid;place-items:center}.mg b{overflow-wrap:anywhere}.mh{display:block;font-size:16px;margin-top:6px}#micCard .s{color:var(--sub);font-size:15px;line-height:1.5;word-break:keep-all;margin-top:8px}
#aiLog .chips{margin-top:10px}#aiLog .chips button{color:var(--blue);text-align:left}
#aiForm{display:flex;gap:11px;align-items:center;margin:0 -18px;padding:11px 21px calc(13px + env(safe-area-inset-bottom)) 18px;background:var(--bg);border-top:1px solid var(--line)}
#aiIn{position:relative;flex:1;min-width:0}#aiQ{border-radius:16px;padding-right:54px}
#aiMic{position:absolute;right:4px;top:50%;margin-top:-22px;width:44px;height:44px;border:0;border-radius:13px;background:var(--blue2);color:var(--blue);display:grid;place-items:center}
#aiForm.hear #aiMic{background:var(--red);color:#fff;animation:aiHear 1.1s ease-in-out infinite}#aiForm.hear #aiQ{outline:2px solid var(--red);outline-offset:-1px;border-color:transparent}#aiForm.hear #aiQ::placeholder{color:var(--red)}
@keyframes aiHear{50%{box-shadow:0 0 0 7px rgba(212,44,58,.2)}}
#aiGo{flex:none;width:76px;height:50px;border-radius:15px;color:#fff;font-size:17px;font-weight:800}#aiGo>.in{background:var(--blue)}
@media (max-width:350px){#aiBar{padding-left:11px;gap:7px}#aiBar .nm{font-size:15px}}
@media (prefers-reduced-motion:reduce){.glow>.ring::before,.glow>.halo::before,.glow>.halo,#aiForm.hear #aiMic{animation:none}}`;
  document.head.appendChild(css);

  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const { area, left, METRO, CITIES } = Analysis, ALLC = METRO.concat(CITIES);
  // 도 이름 → 시·군 (CITIES가 도 순서대로 적혀 있음)
  const PROV = {}; [['경기', '수원'], ['강원', '춘천'], ['충북', '청주'], ['충남', '천안'], ['전북', '전주'], ['전남', '목포'], ['경북', '포항'], ['경남', '창원'], ['제주', '제주']].forEach(([p, c], i, A) => { const a = CITIES.indexOf(c), b = A[i + 1] ? CITIES.indexOf(A[i + 1][1]) : CITIES.length; if (a >= 0 && b > a) PROV[p] = CITIES.slice(a, b); });
  const LONG = { 경기도: '경기', 강원도: '강원', 충청북도: '충북', 충청남도: '충남', 전라북도: '전북', 전라남도: '전남', 경상북도: '경북', 경상남도: '경남', 제주도: '제주' };
  // 콜카드에 시 이름 없이 구만 적힌 경우
  const GU = { 서울: '강남 서초 송파 강동 광진 성동 동대문 중랑 성북 강북 도봉 노원 은평 서대문 마포 양천 구로 금천 영등포 동작 관악 종로 용산', 인천: '부평 계양 미추홀 연수 남동', 청주: '흥덕 상당 서원 청원', 대전: '유성 대덕', 수원: '장안 권선 팔달 영통', 성남: '분당 수정 중원', 용인: '처인 기흥 수지', 고양: '덕양 일산동 일산서' };
  const GUCITY = {}; Object.entries(GU).forEach(([c, g]) => g.split(' ').forEach(x => GUCITY[x + '구'] = c));
  const flat = s => String(s || '').replace(/\s+/g, '');
  const cityOf = addr => { const a = area(addr); if (!a) return ''; if (ALLC.includes(a.city) || a.city === '경기 광주') return a.city; const g = (addr.match(/[가-힣]{2,4}구(?=\s|$|[가-힣]+동)/) || [])[0]; return GUCITY[g] || ''; };
  // 찾는 곳 하나가 주소와 맞는지
  function hitPart(p, addr) {
    if (!addr) return false; const c = cityOf(addr);
    if (PROV[p] && p !== '제주') return c === '경기 광주' ? p === '경기' : PROV[p].includes(c) || flat(addr).startsWith(p);
    if (ALLC.includes(p)) return c ? c === p || (p === '광주' && c === '경기 광주') || (c !== p && new RegExp('(^|[\\s(])' + p).test(addr)) : new RegExp('(^|[\\s(])' + p).test(addr);
    return flat(addr).includes(p);
  }
  const hit = (place, addr) => place.every(p => hitPart(p, addr));
  const cityName = w => { if (LONG[w]) return LONG[w]; if (PROV[w] || ALLC.includes(w)) return w; const m = w.match(/^(.{2,4}?)(특별시|광역시|특별자치시|시|군)$/); return m && ALLC.includes(m[1]) ? m[1] : ''; };

  const STOP = /^(콜|콜들|운행|운행한|기록|내역|목록|손님|차|거|것|건|곳|데|좀|내|나|내가|제가|나의|다|모두|전부|전체|모든|그|그때|혹시|언제|얼마|얼마나|얼마야|어디|뭐|뭐야|몇|몇번|몇콜|몇건|몇개|번|개|일|때|동안|중|중에|중에서|수행한|수행했던|총|합계|평균|돈|콜이|콜을|콜만|콜은|운행을|기록을|있나|있어|있나요|있었어|있었나|줘|주세요|해줘|해주세요|했지|했어|했던|한|하던|갔어|갔지|벌었어|벌었지|벌었나|벌었니|벌었어요|남았어|남았지|순으로|순서로|이|가|은|는|에|로|을|를)$/;
  const VERB = /^(찾아|찾기|찾을|보여|검색|알려|조회|궁금|부탁|받았|받은|벌었|벌은|했|하였|왔|있었|있는|남았|잡았|잡은|탔|운전한|운전했|어떻게|어떤|무슨|싶)/;
  const TOD = { 새벽: [0, 6], 아침: [6, 9], 오전: [6, 12], 점심: [11, 14], 낮: [12, 18], 오후: [12, 18], 저녁: [18, 21], 밤: [21, 27] };
  const DOW = '일월화수목금토';
  const day = (d, n) => { const x = new Date(d + 'T12:00'); x.setDate(x.getDate() + n); return ymd(x); };

  const hasWord = (t, w) => { const all = flat([t.from, t.to, t.memo, t.order, t.app].join(' ')).toLowerCase(), z = w.replace(/(이|가|은|는|을|를|에|의|만|도)$/, ''); return all.includes(w.toLowerCase()) || z.length >= 2 && all.includes(z.toLowerCase()); };
  // "십오만 원"처럼 한글로 적힌 숫자 (음성 인식이 가끔 이렇게 적음)
  const num = k => { let n = 0, d = 0; for (const c of k) { const u = { 십: 10, 백: 100 }[c]; if (u) { n += (d || 1) * u; d = 0; } else d = '일이삼사오육칠팔구'.indexOf(c) + 1; } return n + d; };
  // 말을 풀어서 찾을 조건으로 바꿈
  function parse(text, trips, today, apps) {
    const q = { from: null, to: null, any: [], words: [], label: [] };
    text = (' ' + text).replace(/(\s)([일이삼사오육칠팔구십백]+)(?=\s*만(?:\s|원|$)|\s*만\s*[일이삼사오육칠팔구\d]\s*천|\s*천\s*원)/g, (m, a, k) => a + num(k)).replace(/(만\s*)([일이삼사오육칠팔구])(?=\s*천)/g, (m, a, k) => a + num(k)).replace(/(\s)(십이|십일|시|십|일|이|삼|사|오|유|육|칠|팔|구)월(?=\s|달|에)/g, (m, a, k) => a + num({ 시: '십', 유: '육' }[k] || k) + '월').replace(/(월\s*)([일이삼사오육칠팔구십]+)일(?=\s|에|$)/g, (m, a, k) => a + num(k) + '일');
    let s = ' ' + text.replace(/[?!.~"'“”‘’]+(?=\s|$)/g, ' ').replace(/,(?=\d{3})/g, '').replace(/[,]/g, ' ') + ' ';
    const cut = (re, f) => { s = s.replace(re, (...a) => { const r = f(...a); return r === false ? a[0] : ' '; }); };
    const range = (a, b, l) => { if (q.d0) return false; q.d0 = a; q.d1 = b; q.label.push(l); };
    const Y = +today.slice(0, 4), M = +today.slice(5, 7), P = '(?:에는|에도|에|의|부터)?(?=\\s)';
    const mon = (y, m) => [`${y}-${pad(m)}-01`, `${y}-${pad(m)}-31`], R = x => new RegExp('(?<=\\s)' + x + P);
    // 날짜
    let yy = 0; cut(R('(?:(20\\d\\d)년|작년|지난해|올해)'), (m, y) => { yy = y ? +y : /올해/.test(m) ? Y : Y - 1; });
    cut(R('(\\d{1,2})\\s*(?:월|\\/)\\s*(\\d{1,2})일?'), (m, a, b) => { if (+a < 1 || +a > 12 || +b < 1 || +b > 31) return false; const md = `${pad(a)}-${pad(b)}`, y = yy || (`${Y}-${md}` > today ? Y - 1 : Y); return range(`${y}-${md}`, `${y}-${md}`, `${+a}월 ${+b}일`); });
    cut(R('(\\d{1,2})월(?:달)?'), (m, a) => { if (+a < 1 || +a > 12) return false; const y = yy || (+a > M ? Y - 1 : Y); return range(...mon(y, +a), `${y !== Y ? y + '년 ' : ''}${+a}월`); });
    cut(R('(?:최근|지난)\\s*(\\d{1,3})\\s*(일|주|주일|달|개월)(?:간|동안)?'), (m, n, u) => range(day(today, 1 - n * (u === '일' ? 1 : u[0] === '주' ? 7 : 30)), today, `최근 ${n}${u}`));
    cut(R('(오늘|어제|그저께|그제|엊그제)'), (m, w) => { const d = day(today, w === '오늘' ? 0 : w === '어제' ? -1 : -2); return range(d, d, w); });
    const wd = (new Date(today + 'T12:00').getDay() + 6) % 7;
    cut(R('(이번|지난|저번)\\s*주'), (m, w) => { const a = day(today, -wd - (w === '이번' ? 0 : 7)); return range(a, day(a, 6), `${w === '이번' ? '이번' : '지난'} 주`); });
    cut(R('(이번|지난|저번)\\s*달'), (m, w) => { const now = w === '이번', y = now || M > 1 ? Y : Y - 1; return range(...mon(y, now ? M : M > 1 ? M - 1 : 12), `${now ? '이번' : '지난'} 달`); });
    cut(R('(\\d{1,2})일'), (m, a) => { if (+a < 1 || +a > 31) return false; const b = today.slice(0, 8) + pad(a), x = b > today ? `${M > 1 ? Y : Y - 1}-${pad(M > 1 ? M - 1 : 12)}-${pad(a)}` : b; return range(x, x, `${+x.slice(5, 7)}월 ${+a}일`); });
    if (yy && !q.d0) range(`${yy}-01-01`, `${yy}-12-31`, `${yy}년`);
    cut(R('([일월화수목금토])요일(?:날)?(?:마다)?'), (m, w) => { q.dow = DOW.indexOf(w); q.label.push(w + '요일'); });
    cut(R('주말'), () => { q.weekend = 1; q.label.push('주말'); });
    // 금액
    cut(/(?<=\s)(\d+(?:\.\d+)?)\s*(만\s*(\d)?천?\s*원?|천\s*원?|원)\s*(이상|넘는|넘게|넘은|초과|부터|이하|미만|안\s*되는|아래|밑|까지|짜리|대)?(?:으로|인|의)?(?=\s)/g, (m, n, u, c, w) => {
      const v = u[0] === '만' ? n * 1e4 + (c ? c * 1e3 : 0) : u[0] === '천' ? n * 1e3 : +n; if (!v) return false; const l = won(v) + '원';
      if (/넘|초과/.test(w)) { q.min = v + 1; q.label.push(l + ' 넘는'); } else if (/이상|부터/.test(w)) { q.min = v; q.label.push(l + ' 이상'); } else if (/미만|안|아래|밑/.test(w)) { q.max = v - 1; q.label.push(l + ' 미만'); } else if (/이하|까지/.test(w)) { q.max = v; q.label.push(l + ' 이하'); } else if (w === '대') { q.min = v; q.max = v + (v % 1e5 ? 9999 : 99999); q.label.push(l + '대'); } else { q.min = q.max = v; q.label.push(l); }
    });
    // 순서
    cut(/(?<=\s)(?:제일|가장|젤)?\s*(비싼|비쌌던|비싸게|높은|많이\s*(?:남은|남는|남긴|번|벌었던|받은))(?=\s)/, (m, w) => { q.sort = /남|번|벌/.test(w) ? 'left' : 'fare'; });
    cut(/(?<=\s)(?:제일|가장|젤)?\s*(싼|쌌던|싸게|낮은|적게\s*(?:남은|남는|번|받은))(?=\s)/, (m, w) => { q.sort = /남|번/.test(w) ? '-left' : '-fare'; });
    cut(/(?<=\s)(?:제일|가장|젤)?\s*(오래된|처음|첫)(?=\s)/, () => { q.sort = 'old'; });
    cut(/(?<=\s)(?:제일|가장|젤)?\s*(최근에?|마지막|최신)(?=\s)/, () => { q.sort = 'new'; });
    s = s.replace(/(?<=\s)(제일|가장|젤)(?=\s)/g, ' ');

    // 낱말 하나씩
    s = s.replace(/\s*(?:→|⇒|>|-{1,2}>|~|–|—|(?<=[가-힣])-(?=[가-힣]))\s*/g, '에서 ');
    const T = s.split(/\s+/).filter(Boolean), places = [];
    const known = w => cityName(w) || (w.length >= 2 && trips.some(t => flat(t.from).includes(w) || flat(t.to).includes(w)) ? w : '');
    const appOf = w => { const z = w.replace(/(에서|으로|로|앱|꺼|거|만|콜)+$/, ''); return apps.find(a => a !== '기타' && (a === w || a === z || (z.length >= 2 && a === { 카카오: '카카오대리', 카대: '카카오대리', 티맵: '티맵대리', 아이콘: '아이드라이버', 슈퍼: '슈퍼드라이버' }[z]))); };
    T.forEach((w, i) => {
      const app = appOf(w); if (app) { q.app = app; q.label.push(app); return; }
      const k = w.match(/^(대리|탁송)(운전)?(만|은|는|을|를|콜|콜만|기록|중에|으로|로)?$/); if (k) { q.kind = k[1]; q.label.push(k[1]); return; }
      const td = w.match(/^(새벽|아침|오전|점심|낮|오후|저녁|밤)(에|에만|에는|시간|시간대|시간에|콜)?$/); if (td) { q.tod = TOD[td[1]]; q.label.push(td[1]); return; }
      const last = places[places.length - 1];
      if (/^(출발|출발한|출발하는|출발해서|에서|떠난)$/.test(w)) { if (last) last.r = 'from'; return; }
      if (/^(도착|도착한|도착하는|까지|가는|간|갔던|갔었던|들어간|향한|행)$|^(갔|다녀)/.test(w)) { if (last && last.r !== 'from') last.r = 'to'; return; }
      if (STOP.test(w) || VERB.test(w)) return;
      // 조사 떼기: 적은 그대로 맞는 곳이 있으면 그대로 씀 (구로, 종로)
      let r = '', b = w, n = known(w);
      if (!n) {
        const m = w.match(/^(.{2,}?)(에서부터|에서|서|출발|발|부터|까지|에게|으로|로|에|도착|행|가는|간|쪽에서|쪽으로|쪽|만|의|이랑|랑|하고|과|와)$/);
        if (m) { b = m[1]; n = known(b); const z = m[2]; if (/에서|^서$|출발|발|부터/.test(z)) r = 'from'; else if (/까지|로$|도착|행|가는|간|^에$/.test(z)) r = 'to'; if (!n && !r) b = w; if (!n && /^(서|발|행|로|에|간)$/.test(z)) { r = r && /^(에|로)$/.test(z) ? r : ''; } }
        // "청주인천"처럼 붙여 쓴 경우
        if (!n) { const c = ALLC.find(c => b.startsWith(c) && b.length > c.length && cityName(b.slice(c.length))); if (c) { places.push({ p: [c], r: 'from' }, { p: [cityName(b.slice(c.length))], r: r || 'to' }); return; } }
      }
      const isCity = !!cityName(b);
      if (!n && !r && !/(시|군|구|동|읍|면|리|역)$/.test(b)) { q.words.push(w); return; }
      const p = cityName(b) || b;
      // "청주 가경동", "경기 안성"은 한 곳으로
      if (last && !last.r && last.i === i - 1 && (!isCity || (PROV[last.p[last.p.length - 1]] || []).includes(p) || last.p[0] === '경기' && p === '광주')) { last.p.push(p); last.i = i; last.r = r; } else places.push({ p: [p], r, i });
    });
    // 출발·도착 정하기
    places.forEach(x => { if (x.r && !q[x.r]) q[x.r] = x.p; else x.r = ''; });
    const rest = places.filter(x => !x.r);
    if (rest.length >= 2 && !q.from && !q.to) { q.from = rest.shift().p; q.to = rest.shift().p; }
    else if (rest.length && q.from && !q.to) q.to = rest.shift().p;
    else if (rest.length && q.to && !q.from) q.from = rest.shift().p;
    q.any = rest.map(x => x.p);
    // 기록에 없는 낱말은 다른 조건이 있으면 빼고 찾고, 뺐다고 알려 줌
    const has = w => trips.some(t => hasWord(t, w)), other = q.from || q.to || q.any.length || q.label.length || q.sort || q.words.some(has);
    if (other) { q.skip = q.words.filter(w => !has(w)); q.words = q.words.filter(has); }
    q.words.forEach(w => q.label.push(`'${w}'`));
    return q;
  }

  function find(q, trips) {
    const L = trips.filter(t => {
      const d = workDay(t.t), h = +t.t.slice(11, 13), w = new Date(d + 'T12:00').getDay();
      if (q.from && !hit(q.from, t.from)) return false;
      if (q.to && !hit(q.to, t.to)) return false;
      if (!q.any.every(p => hit(p, t.from) || hit(p, t.to))) return false;
      if (q.kind && t.kind !== q.kind || q.app && t.app !== q.app) return false;
      if (q.d0 && (d < q.d0 || d > q.d1) || q.dow != null && w !== q.dow || q.weekend && w % 6) return false;
      if (q.tod && !(h >= q.tod[0] && h < q.tod[1] || h + 24 < q.tod[1])) return false;
      if (q.min && t.fare < q.min || q.max && t.fare > q.max) return false;
      return q.words.every(w => hasWord(t, w));
    });
    const by = { fare: (a, b) => b.fare - a.fare, '-fare': (a, b) => a.fare - b.fare, left: (a, b) => left(b) - left(a), '-left': (a, b) => left(a) - left(b), old: (a, b) => a.t < b.t ? -1 : 1 }[q.sort] || ((a, b) => a.t < b.t ? 1 : -1);
    return L.sort(by);
  }
  const route = q => [q.from && q.to ? `${q.from.join(' ')} → ${q.to.join(' ')}` : q.from ? q.from.join(' ') + ' 출발' : q.to ? q.to.join(' ') + ' 도착' : '', ...q.any.map(p => p.join(' '))].filter(Boolean).join(', ');
  const title = q => [route(q), ...q.label].filter(Boolean).join(', ');
  const empty = q => !q.from && !q.to && !q.any.length && !q.label.length && !q.sort;

  // ---------- 화면 ----------
  const log = () => $('#aiLog'), avg = (L, f) => Math.round(L.reduce((s, t) => s + f(t), 0) / L.length / 100) * 100;
  const dt = t => { const d = new Date(t.t); return `${d.getFullYear() !== new Date().getFullYear() ? String(d.getFullYear()).slice(2) + '년 ' : ''}${d.getMonth() + 1}/${d.getDate()}(${DOW[d.getDay()]}) ${t.t.slice(11, 16)}`; };
  const item = t => `<div class="it" data-id="${esc(t.id)}" role="button" tabindex="0"><div class="r1"><span class="tag${t.kind === '탁송' ? ' tk' : ''}">${esc(t.kind)}</span><span class="tm">${dt(t)}</span><span class="a">${won(t.fare)}원</span></div>${t.from || t.to ? `<div class="rt${t.from && t.to ? ' two' : ''}">${t.from ? `<div>${esc(t.from)}</div>` : ''}${t.to ? `<div class="to">${esc(t.to)}</div>` : ''}</div>` : ''}<div class="m">${esc(t.app)}, 남은 돈 ${won(left(t))}원${t.memo ? `<br>${esc(t.memo)}` : ''}</div></div>`;
  const chips = A => A.length ? `<div class="chips">${A.map(x => `<button type="button" data-q="${esc(x)}">${esc(x)}</button>`).join('')}</div>` : '';
  let lastQ = null, lastEl = null, shown = 5;

  function answer(q) {
    const L = find(q, DB.trips), n = L.length, name = title(q), skip = q.skip && q.skip.length ? `<div class="s">${q.skip.map(w => `‘${esc(w)}’`).join(', ')}은(는) 기록에 없는 말이라 빼고 찾았어요.</div>` : '';
    if (n) {
      const head = { fare: '운행료가 비싼 순서예요. ', '-fare': '운행료가 싼 순서예요. ', left: '많이 남은 순서예요. ', '-left': '적게 남은 순서예요. ', old: '오래된 순서예요. ' }[q.sort] || '';
      const lo = Math.min(...L.map(t => t.fare)), hi = Math.max(...L.map(t => t.fare));
      return `<b>${name ? esc(name) + ' ' : '모든 '}콜 ${n}개를 찾았어요</b><div class="s">${head}${n > 1 ? `운행료는 평균 ${won(avg(L, t => t.fare))}원${lo < hi ? ` (${won(lo)}~${won(hi)}원)` : ''}, 남은 돈은 모두 ${won(L.reduce((s, t) => s + left(t), 0))}원이에요.` : '누르면 자세히 볼 수 있어요.'}</div>${skip}<div class="list">${L.slice(0, shown).map(item).join('')}</div>${n > shown ? `<button type="button" class="btn gray" data-more>${n - shown}개 더 보기</button>` : ''}`;
    }
    // 없으면 가까운 것을 알려 줌
    const tip = [], cnt = x => find({ any: [], words: [], label: [], ...x }, DB.trips).length, nm = p => p.join(' ');
    if (q.from && q.to) { if (cnt({ from: q.to, to: q.from })) tip.push(`${nm(q.to)}에서 ${nm(q.from)}`); if ((q.label.length) && cnt({ from: q.from, to: q.to })) tip.push(`${nm(q.from)}에서 ${nm(q.to)}`); }
    if (q.from && cnt({ from: q.from })) tip.push(`${nm(q.from)} 출발`); if (q.to && cnt({ to: q.to })) tip.push(`${nm(q.to)} 도착`);
    q.any.forEach(p => { if (q.label.length && cnt({ any: [p] })) tip.push(nm(p)); });
    return `<b>${name ? esc(name) + ' ' : ''}콜은 없어요</b><div class="s">${tip.length ? '대신 이런 콜은 있어요.' : '출발지나 도착지를 다르게 적어 보세요.'}</div>${skip}${chips(tip.slice(0, 4))}`;
  }
  function ask(text) {
    text = text.trim(); if (!text) return $('#aiQ').focus();
    $('#aiQ').value = ''; log().querySelector('.hello')?.remove();
    const me = document.createElement('div'); me.className = 'aiMe'; me.textContent = text;
    const el = document.createElement('div'); el.className = 'aiMsg';
    let body = text; const more = lastQ && text.match(/^\s*(그\s*중에서?|그중|거기서|여기서)\s+(.+)/); if (more) body = more[2];
    let q = parse(body, DB.trips, ymd(workToday()), DB.settings.apps.map(a => a.name));
    if (more) q = { ...lastQ, ...Object.fromEntries(Object.entries(q).filter(([, v]) => v != null && !(Array.isArray(v) && !v.length))), any: lastQ.any.concat(q.any), words: lastQ.words.concat(q.words), label: lastQ.label.concat(q.label) };
    shown = 5;
    if (!DB.trips.length) el.innerHTML = '<b>아직 찾을 콜이 없어요</b><div class="s">콜카드를 캡처해서 콜을 먼저 넣어 주세요.</div>';
    else if (empty(q)) { el.innerHTML = `<b>무엇을 찾을지 잘 모르겠어요</b><div class="s">이렇게 적어 보세요.</div>${chips(examples())}`; }
    else { lastQ = q; lastEl = el; el.innerHTML = answer(q); }
    log().append(me, el); me.scrollIntoView({ block: 'start' });
  }
  function examples() {
    const m = new Map(); DB.trips.forEach(t => { const a = cityOf(t.from), b = cityOf(t.to); if (a && b && a !== b) { const k = `${a}에서 ${b}`; m.set(k, (m.get(k) || 0) + 1); } });
    const top = [...m].sort((a, b) => b[1] - a[1]).slice(0, 2).map(x => x[0]);
    return [...(top.length ? top : ['청주에서 인천']), '지난달 탁송', '10만원 이상', '제일 비싼 콜'].slice(0, 5);
  }
  function open(noKey) {
    if (!log().children.length) log().innerHTML = `<div class="hello"><div class="aiMsg"><b>어떤 콜을 찾을까요?</b><div class="s">말하듯이 적거나, 마이크를 누르고 말하면 내 기록에서 찾아 드려요. 날짜, 금액, 대리와 탁송, 메모로도 찾을 수 있어요.</div></div>${chips(examples())}<div class="note" style="margin-top:14px">이 폰 안에 있는 기록에서만 찾고, 기록은 밖으로 보내지 않아요. 말로 찾을 때는 목소리를 글자로 바꾸려고 폰의 음성 인식(구글이나 애플)을 써요.</div><button type="button" class="btn gray" data-micset>마이크를 매번 물어보나요?</button></div>`;
    else if (lastEl) lastEl.innerHTML = answer(lastQ);
    openSheet('#aiSheet'); fit(); if (!noKey) $('#aiQ').focus();
  }
  // 자판이 올라와도 입력칸이 가려지지 않게
  const vv = window.visualViewport, fit = () => { const s = $('#aiSheet').style; if (!vv || !$('#aiSheet').classList.contains('show')) return; s.top = vv.offsetTop + 'px'; s.height = vv.height + 'px'; s.bottom = 'auto'; };
  if (vv) { vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit); }

  // ---------- 말로 찾기 ----------
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition, HINT = $('#aiQ').placeholder; let rec = null;
  const say = (a, b) => { const el = document.createElement('div'); el.className = 'aiMsg'; el.style.marginTop = '12px'; el.innerHTML = `<b>${a}</b><div class="s">${b}</div>`; log().append(el); el.scrollIntoView({ block: 'nearest' }); };
  const KEYMIC = '아래 자판에 있는 <b>마이크 그림</b>을 누르고 말해도 돼요. 말이 글자로 적히면 [검색]을 눌러 주세요.';
  function hear(on) { $('#aiForm').classList.toggle('hear', on); $('#aiQ').placeholder = on ? '마이크를 켜고 있어요…' : HINT; $('#aiMic').setAttribute('aria-label', on ? '그만 듣기' : '말로 찾기'); $('#aiMic').setAttribute('aria-pressed', on); }
  // 허용을 기억할지는 인터넷 앱이 정한다(웹페이지가 바꿀 수 없음). getUserMedia로 먼저 물어봐도 저장되지 않고
  // 창만 하나 늘었다(2026-12-14). 두 번 이어서 또 물으면 설정 순서와 자판 마이크를 알려 준다
  const MICK = 'chagyebu_micask', asked = () => { try { return +localStorage.getItem(MICK) || 0; } catch (e) { return 0; } }, setAsked = n => { try { localStorage.setItem(MICK, n); } catch (e) { } };
  const SAM = /SamsungBrowser/.test(UA), OTHER = /Whale|EdgA|Firefox|OPR/.test(UA), APP = isIOS ? '사파리' : SAM ? '삼성 인터넷' : inApp ? (/KAKAOTALK/i.test(UA) ? '카카오톡 안의 창' : /NAVER\(/i.test(UA) ? '네이버 앱 안의 창' : '다른 앱 안에 딸린 창') : OTHER ? '다른 인터넷 앱' : '크롬';
  const li = A => `<ol class="mg">${A.map(x => `<li>${x}</li>`).join('')}</ol>`;
  function guide() {
    const phone = n => `<b class="mh">폰 설정도 확인해 주세요</b>${li([`폰 <b>설정</b> → <b>애플리케이션</b> → <b>${n}</b>`, '<b>권한</b> → <b>마이크</b>', '<b>앱 사용 중에만 허용</b>을 골라요. (“항상 확인”이면 매번 물어봐요)'])}`;
    const open1 = n => isApp ? [`바탕화면의 차계부 말고 <b>${n}</b> 앱을 열고, 거기서 차계부 주소로 들어가요.<button type="button" class="btn gray" data-copy>차계부 주소 복사</button>`] : [];
    let s;
    if (isIOS) s = li(['아이폰 <b>설정</b> → <b>앱</b> → <b>Safari</b>', '맨 아래쪽 <b>마이크</b>를 눌러요', '<b>허용</b>을 골라요']);
    else if (inApp) return `<div class="s">지금 쓰는 앱: <b>${APP}</b> (크롬이 아니에요)</div><div style="margin-top:8px">이 창은 마이크 허용을 저장하지 못해서 매번 물어봐요. 설정으로도 바꿀 수 없어요. <b>크롬</b>으로 열면 돼요. 넣어 둔 기록도 같이 옮길 수 있어요.</div><button type="button" class="btn" data-tochrome>크롬으로 열기</button>`;
    else if (SAM) s = li(['삼성 인터넷 앱을 열고 오른쪽 아래 <b>≡</b> → <b>설정</b>', '<b>사이트 및 다운로드</b> → <b>사이트 권한</b>', '<b>마이크</b>를 눌러 켜고, <b>' + location.hostname + '</b>가 있으면 <b>허용</b>으로 바꿔요']) + '<div class="s">폰마다 메뉴 이름이 조금 다를 수 있어요.</div>' + phone('삼성 인터넷');
    else if (OTHER) s = li(['인터넷 앱의 <b>설정</b> → <b>사이트 권한</b>', '<b>마이크</b>에서 차계부 주소를 <b>허용</b>으로 바꿔요']);
    else s = li([...open1('크롬'), '오른쪽 위 <b>⋮</b> → <b>사이트 제어</b> → <b>권한</b>', '<b>마이크</b>를 <b>허용</b>으로 바꿔요']) + phone('Chrome');
    if (notChrome) s += '<button type="button" class="btn gray" data-tochrome>크롬으로 옮겨서 쓰기</button>';
    return `<div class="s">지금 쓰는 앱: <b>${APP}</b></div>${s}<div class="s">바꾼 다음 차계부를 닫았다가 다시 열어 주세요. 그래도 물어보면 자판의 <b>마이크 그림</b>을 쓰세요. 그건 묻지 않아요.</div><button type="button" class="btn" data-micback>설정했어요, 마이크 써 보기</button>`;
  }
  const showGuide = () => { log().querySelector('.keymic')?.remove(); say('마이크 허용 설정하기', guide()); const el = log().lastElementChild; el.classList.add('keymic'); el.scrollIntoView({ block: 'start' }); };
  const denied = () => showGuide();
  function keyMic() {
    if (!log().querySelector('.keymic')) { say('자판의 마이크로 말해 주세요', '이 폰은 마이크 버튼을 쓸 때마다 허용을 다시 물어봐요. 자판에 있는 <b>마이크 그림</b>은 묻지 않아요. 말한 다음 [검색]을 눌러 주세요.<button type="button" class="btn gray" data-micset>마이크 허용 설정하기</button>'); log().lastElementChild.classList.add('keymic'); }
    $('#aiQ').focus();
  }
  function mic() {
    if (rec) return rec.going ? rec.stop() : quiet(); // 다시 누르면 그만 듣고 지금까지 들은 말로 찾음
    if (SR && asked() >= (inApp ? 1 : 2)) return inApp && isAnd ? showGuide() : keyMic(); // 앱 안의 창은 허용이 저장되지 않음
    if (!SR) { say('이 화면에서는 마이크 버튼을 쓸 수 없어요', KEYMIC); return $('#aiQ').focus(); }
    const r = rec = new SR(); let heard = '', err = '', t0 = 0, blur = false, on = false; const onBlur = () => { blur = true; };
    r.onstart = () => {
      if (on || r !== rec) return; on = true; window.removeEventListener('blur', onBlur); $('#aiQ').placeholder = '듣고 있어요…';
      if (isAnd) { const ms = Date.now() - t0; setAsked(ms > 2500 || blur && ms > 700 ? asked() + 1 : 0); } // 허용 창이 떴는지 어림
    };
    r.lang = 'ko-KR'; r.interimResults = true; r.maxAlternatives = 1;
    r.onresult = e => { if (r !== rec) return; heard = e.results[e.results.length - 1][0].transcript.trim(); $('#aiQ').value = heard; };
    r.onerror = e => { err = e.error; };
    r.onend = () => {
      window.removeEventListener('blur', onBlur); if (r !== rec) return; rec = null; hear(false);
      if (heard) return ask(heard);
      if (err === 'not-allowed' || err === 'service-not-allowed') denied();
      else if (err === 'network') say('인터넷이 안 되어 말을 알아듣지 못했어요', '글자로 적으면 인터넷 없이도 찾을 수 있어요.');
      else if (err === 'audio-capture' || err === 'language-not-supported') say('마이크가 되지 않아요', KEYMIC);
      else if (err !== 'aborted') say('말소리를 듣지 못했어요', '마이크를 누르고 빨간색으로 바뀌면 말해 주세요.');
    };
    $('#aiQ').blur(); $('#aiQ').value = ''; hear(true);
    t0 = Date.now(); r.going = true; window.addEventListener('blur', onBlur);
    try { r.start(); } catch (e) { rec = null; hear(false); say('마이크가 되지 않아요', KEYMIC); }
  }
  const quiet = () => { if (!rec) return; const r = rec; rec = null; hear(false); $('#aiQ').value = ''; try { r.abort(); } catch (e) { } };
  $('#aiMic').onclick = mic;
  // 창을 닫거나 앱을 벗어나면 바로 그만 들음
  new MutationObserver(() => { if (!$('#aiSheet').classList.contains('show')) quiet(); }).observe($('#aiSheet'), { attributes: true, attributeFilter: ['class'] });
  document.addEventListener('visibilitychange', () => { if (document.hidden) quiet(); });

  // 첫 화면에서 마이크 그림을 누르면 열자마자 듣기 시작
  $('#aiBar').onclick = e => { const m = e.target.closest('.mc'); open(m); if (m) mic(); };
  $('#aiForm').onsubmit = e => { e.preventDefault(); if (rec) return rec.going ? rec.stop() : quiet(); const v = $('#aiQ').value; if (v.trim()) $('#aiQ').blur(); ask(v); };
  function micTap(e) {
    if (e.target.closest('[data-micset]')) { showGuide(); return true; }
    if (e.target.closest('[data-tochrome]')) { $('#aiSheet').classList.remove('show'); Move.open(); return true; }
    if (e.target.closest('[data-copy]')) { navigator.clipboard.writeText(location.origin + location.pathname).then(() => toast('주소를 복사했어요. 크롬 주소칸에 붙여 넣으세요'), () => toast('복사하지 못했어요')); return true; }
    if (e.target.closest('[data-micback]')) { setAsked(0); log().querySelector('.keymic')?.remove(); if (!$('#aiSheet').classList.contains('show')) open(true); mic(); return true; }
  }
  // 설정 탭에도 같은 순서를 보여 줌
  $('#micCard').innerHTML = `<summary>마이크 허용 설정하기<svg class="i" aria-hidden="true"><use href="#i-r"/></svg></summary><div class="note" style="margin-top:8px">AI 콜 찾기에서 마이크를 쓸 때마다 허용을 물어보면 이렇게 바꿔 주세요.</div>${guide()}`;
  $('#micCard').addEventListener('click', micTap);
  const tap = e => {
    if (micTap(e)) return;
    const c = e.target.closest('[data-q]'); if (c) return ask(c.dataset.q);
    if (e.target.closest('[data-more]')) { const el = e.target.closest('.aiMsg'); if (el !== lastEl) return toast('다시 검색하면 더 볼 수 있어요'); shown += 20; el.innerHTML = answer(lastQ); return; }
    const it = e.target.closest('[data-id]'); if (!it) return;
    const t = DB.trips.find(x => x.id === it.dataset.id); t ? openTrip(t) : toast('지운 기록이에요');
  };
  $('#aiLog').onclick = tap; $('#aiLog').onkeydown = e => { if (e.key === 'Enter' && e.target.matches('[data-id]')) tap(e); };
  // 찾은 콜을 고치거나 지우고 돌아오면 결과도 새로 맞춤
  new MutationObserver(() => { if (!$('#tripSheet').classList.contains('show') && lastEl && $('#aiSheet').classList.contains('show')) lastEl.innerHTML = answer(lastQ); }).observe($('#tripSheet'), { attributes: true, attributeFilter: ['class'] });
  return { open, ask, parse, find, title };
})();
