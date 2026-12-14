/* 콜카드 캡처 읽기 — 칸(표)을 먼저 찾고 칸마다 따로 읽는다.
   로지·아이드라이버: 어두운 바탕에 흰 칸 / 콜마너: 회색 바탕에 검은 칸 / 카카오·티맵·슈퍼드라이버: 화면별 규칙 */
const Capture = (() => {
  const mk = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
  const won = s => { // "150000원", "150,000 원", "20,000P" → 숫자
    const m = String(s).replace(/[oOㅇ](?=[\d,.])|(?<=[\d,.])[oOㅇ]/g, '0').match(/\d{1,3}(?:\s?[,.]\s?\d{3})+|\d{4,7}/);
    if (!m) return 0;
    let v = m[0].replace(/\D/g, '');
    return +v;
  };
  // 이미지 일부를 잘라 글자 읽기 좋게(검은 글자·흰 바탕, 대비 키움) 만들기
  function crop(img, x, y, w, h, scale, invert, gain = 1) {
    const c = mk(w * scale + 40, h * scale + 40), g = c.getContext('2d', { willReadFrequently: true });
    g.fillStyle = invert ? '#000' : '#fff'; g.fillRect(0, 0, c.width, c.height);
    g.imageSmoothingQuality = 'high';
    g.drawImage(img, x, y, w, h, 20, 20, w * scale, h * scale);
    const d = g.getImageData(0, 0, c.width, c.height), p = d.data;
    for (let i = 0; i < p.length; i += 4) {
      let v = invert ? 255 - Math.min(255, Math.max(p[i], p[i + 1], p[i + 2]) * gain) : (p[i] * 3 + p[i + 1] * 6 + p[i + 2]) / 10;
      p[i] = p[i + 1] = p[i + 2] = v;
    }
    g.putImageData(d, 0, 0);
    return c;
  }
  // 어둡게 찍힌 사진: 흐리게 만든 배경을 빼서 글자만 남김
  function flatten(img, W, r) {
    const H = Math.round(img.height * W / img.width), c = mk(W + 40, H + 40), g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(img, 20, 20, W, H);
    const w = c.width, h = c.height, d = g.getImageData(0, 0, w, h), p = d.data, v = new Float32Array(w * h), k = Math.round(r * 1.1);
    for (let i = 0; i < v.length; i++) v[i] = p[i * 4] * 0.3 + p[i * 4 + 1] * 0.6 + p[i * 4 + 2] * 0.1;
    // 상자 흐림 세 번 = 부드러운 흐림 (ctx.filter는 아이폰에서 안 됨)
    const u = Float32Array.from(v), tmp = new Float32Array(w * h);
    const pass = (src, dst, n, m, sx, sy) => { for (let j = 0; j < m; j++) { let a = 0; const at = i => src[j * sy + Math.min(n - 1, Math.max(0, i)) * sx]; for (let i = -k; i <= k; i++) a += at(i); for (let i = 0; i < n; i++) { dst[j * sy + i * sx] = a / (2 * k + 1); a += at(i + k + 1) - at(i - k); } } };
    for (let n = 0; n < 2; n++) { pass(u, tmp, w, h, 1, w); pass(tmp, u, h, w, w, 1); }
    for (let i = 0; i < v.length; i++) { const z = 255 - Math.max(0, Math.min(255, (v[i] - u[i]) * 3)); p[i * 4] = p[i * 4 + 1] = p[i * 4 + 2] = z; p[i * 4 + 3] = 255; }
    g.putImageData(d, 0, 0); return c;
  }
  async function ocr(w, canvas, psm) {
    await w.setParameters({ tessedit_pageseg_mode: String(psm) });
    const { data } = await w.recognize(canvas, {}, { text: true, blocks: true });
    return (data.blocks || []).flatMap(b => b.paragraphs.flatMap(p => p.lines))
      .map(l => ({ x1: l.bbox.x1 - 20, x: l.bbox.x0 - 20, y: l.bbox.y0 - 20, y1: l.bbox.y1 - 20, t: l.text.trim(), c: l.confidence })).filter(l => l.t).sort((a, b) => a.y - b.y);
  }
  // 두 크기로 읽어서 더 또렷하게 읽힌 쪽을 고름
  const score = ls => ls.reduce((a, l) => a + (l.c - 45) * l.t.replace(/[^가-힣A-Za-z0-9]/g, '').length, 0);
  async function best(w, img, box, scales, invert, gain, psm) {
    let top = null;
    for (const s of scales) {
      const ls = (await ocr(w, crop(img, ...box, s, invert, gain), psm)).map(l => ({ ...l, x: l.x / s, x1: l.x1 / s, y: l.y / s, y1: l.y1 / s }));
      const v = score(ls); if (!top || v > top.v) top = { v, ls };
      if (ls.length && ls.every(l => l.c > 93)) break;
    }
    return top.ls;
  }
  // 같은 모양 칸이 세로로 늘어선 줄 찾기. on(밝기) = 칸 바탕인지
  function findCells(px, W, H, on) {
    const K = Math.round(W * 0.012), hist = new Uint32Array(W);
    for (let y = 0; y < H; y += 2) {
      const r = y * W;
      for (let x = 2; x < W * 0.6; x++) if (on(px[r + x]) && !on(px[r + x - 2]) ) { let ok = true; for (let k = 1; k < K; k++) if (!on(px[r + x + k])) { ok = false; break; } if (ok) { hist[x]++; x += K; } }
    }
    const sum = x => { let s = 0; for (let k = -4; k <= 4; k++) s += hist[x + k] || 0; return s; };
    let bx = 0, bs = 0; for (let x = Math.round(W * 0.1); x < W * 0.6; x++) { const s = sum(x); if (s > bs) { bs = s; bx = x; } }
    if (!bs) return null;
    const cells = []; const px0 = bx + 6; let st = -1;
    for (let y = 0; y <= H; y++) {
      let n = 0; if (y < H) for (let k = 2; k <= 11; k++) if (on(px[y * W + bx + k])) n++;
      const o = n >= 4;
      if (o && st < 0) st = y;
      if (!o && st >= 0) {
        // 글자 획이 칸 왼쪽에 붙어 끊긴 것이면(오른쪽은 아직 칸 바탕) 이어서 봄
        if (y < H) { let on2 = 0, t = 0; for (let x = bx + Math.round(W * 0.2); x < W * 0.9 && x < bx + W * 0.62; x += 3) { t++; if (on(px[y * W + x])) on2++; } if (t && on2 > t * 0.5) continue; }
        const h = y - st;
        if (h > W * 0.02) { // 오른쪽 끝: 칸 위쪽 여백 줄을 따라가며 찾기
          const ends = [0.1, 0.5, 0.9].map(q => { const yy = Math.min(y - 3, st + Math.max(3, Math.round(h * q))); let x = px0, miss = 0, last = px0; while (x < W && miss < W * 0.035) { if (on(px[yy * W + x])) { last = x; miss = 0; } else miss++; x++; } return last; });
          const r = Math.max(...ends.slice(0, 1), ends[2]);
          let left = 0; for (let yy = st; yy < y; yy += 3) if (!on(px[yy * W + bx - 8])) left++;
          if (r - bx > W * 0.15 && left > (h / 3) * 0.7) cells.push({ x: bx, y: st, w: r - bx, h });
        }
        st = -1;
      }
    }
    return cells.length >= 2 ? cells : null;
  }
  const LABELS = [['fareType', /요\s*금\s*구\s*분|금구분/], ['dep', /^.?입\s*금\s*액|금액$/], ['depSum', /입금합|금합/], ['cut', /차\s*감/], ['net', /수\s*익/], ['fare', /^.{0,2}요\s*금?$|^요.{0,4}금$|^.?\s*금$/],
    ['from', /출\s*발|발\s*지$/], ['to', /도\s*착|착\s*지$/], ['dist', /^출\s*도/], ['order', /오\s*더|운\s*행\s*번|더\s*[번정]/], ['time', /접\s*수|수\s*시\s*간/], ['disp', /배\s*차\s*시/],
    ['branch', /지\s*사/], ['cust', /고\s*객/], ['car', /차\s*종|차\s*량/], ['tel', /^전화/], ['vendor', /발\s*주/], ['room', /상\s*황/], ['cash', /^현/], ['memo', /메\s*모|적\s*요|특\s*이|추\s*가/]];
  const labelOf = t => { const s = t.replace(/[^가-힣0-9]/g, ''); const f = LABELS.find(([, re]) => re.test(s)); return f && f[0]; };
  const junk = t => t.replace(/\b[A-Z]{2,3}\)/g, '').split(' ').filter(x => !/^[A-Za-z=_—|~.,'"`©®°]+$/.test(x) || /^(LH|KT|SK|GS|CU|KCAR|IC|JC|LG|[A-D])$/.test(x)).join(' ');
  const join = ls => ls.map(l => l.t).reduce((a, t) => a + (a && !(/[가-힣]$/.test(a) && /^[가-힣]/.test(t)) ? ' ' : '') + t, '').trim();

  const SI = '서울|부산|대구|인천|광주|대전|울산|세종|경기|강원|충북|충남|전북|전남|경북|경남|제주';
  const CAR = /\d\s*\.?\d*\s*(톤|t\b|T\b)|톤|트럭|덤프|카고|버스|스타리아|포터|봉고|렉카|믹서|탑차|지게차/;
  const DROP = /^(톨포|톨비포함|톨비|유료포함|홈서비스|왕복|경유|공차|오토|스틱|수동|모레까지|내일.*|오늘.*|키\s.*|\+*|ⓓ?탁|.?탁|이체|카|\d+시.{0,5}|\d+일)$/;
  // 탁송 콜에는 탁) 확) 축) 탁송) 확대) 축소) 문구가 붙고, 대리운전 콜에는 없음
  const isTak = t => /탁\s*송|확\s*대|축\s*소|(^|[\s)/(*ⓓ])(탁|확|축)\s*\)/.test(t || '');
  // 출발지·도착지 칸 정리 → 주소만, 꼬리표(탁송·차종)는 따로
  function addr(raw, pre, isFrom) {
    let s = raw.replace(/금액\s*[:;].*$/s, '').replace(/\s+/g, ' ').trim();
    const full = s.match(/상\s*세\s*[:;]\s*(.+)$/); // 로지: "상세:" 뒤가 정식 주소
    if (full) s = s.slice(0, full.index);
    s = s.replace(/^\s*\[[^\]]*\]\s*/, '').replace(/[※★◆●♥]/g, '');
    // "경기 평택시 월곡동)평택시 이화로 298" → 앞은 동네, 뒤가 주소
    let m = s.match(new RegExp(`^((?:${SI})\\s?[^)/]{2,20})\\)(.+)$`));
    if (m) {
      const parts = m[2].replace(/\s톨포$/, '').split('/').map(x => x.trim()).filter(x => x && !DROP.test(x) && !/^[^가-힣A-Za-z0-9]+$/.test(x));
      const city = (m[1].match(/([가-힣]+)(?:특별시|광역시|시|군)?\s/) || [])[1];
      const gu = (m[1].match(/\s([가-힣]{2,4}?)(?:시|군|구)/) || [])[1];
      const det = parts.join(' ');
      return (gu && det.includes(gu) || city && det.startsWith(city) ? det : m[1] + ' ' + det).replace(/\s+/g, ' ').trim();
    }
    while ((m = s.match(/^\s*([^)(\s]{1,8})\)\s*/))) { if (CAR.test(m[1]) || (!/탁|확|축|대|후|스|^[A-Z|lI!ㅣT]{1,2}$|\d+[시일]|즉|급/.test(m[1]) && /[가-힣]{3,}/.test(m[1]))) pre.car = pre.car || m[1]; s = s.slice(m[0].length); }
    const parts = s.split('/').map(x => x.trim()).filter(Boolean);
    const keep = [];
    parts.forEach(p => { if (CAR.test(p) && p.length <= 14) pre.car = pre.car || p; else if (!DROP.test(p) && !/^[^가-힣A-Za-z0-9]+$/.test(p)) keep.push(p); });
    if (full) return full[1].replace(/[-]0(?=\s)/, '').replace(/(\S+ \S+) \1$/, '$1').trim();
    return (keep.join(' ') || s).replace(/\s+/g, ' ').trim();
  }
  // "경기 화성시만세구 남양읍남양리 / 이체/화성남양리인쌩맥주" (콜마너) → 첫 줄 + 둘째 줄
  const addrCM = ls => { const t = ls.filter(l => l.c >= 35 || /[가-힣]{5}/.test(l.t)).map(l => junk(l.t)).filter(x => /[가-힣]{2}|\d/.test(x)); return [t[0], t[1]].filter(Boolean).join(' ').replace(/^[가-힣]{1,2}\)/, '').replace(/\s[가-힣]{1,3}\)/g, ' ').replace(/(이체|카|후불|즉후)\//g, '').replace(/[{[].*$/, '').replace(/\s+/g, ' ').trim(); };

  const ORD = {
    로지: [['room', 'name', 'vendor', 'fare', 'dep', 'cust', 'memo', 'memo', 'tel', 'tel', 'from', 'to', 'cust', 'order', 'car'], ['from', 'to', 'memo']],
    아이드라이버: [['vendor', 'room', 'memo', 'cust', 'cust', 'from', 'to', 'fare', 'fareType', 'order', 'time', 'car', 'car', 'memo'], ['vendor', 'room', 'memo', 'cust', 'from', 'to', 'fare', 'fareType', 'order', 'time', 'car', 'car', 'memo']],
    콜마너: [['branch', 'cust', 'from', 'to', 'dist', 'memo', 'fare', 'cash', 'depSum', 'cut', 'room', 'time', 'disp', 'order']]
  };
  async function readTable(w, img, sc, cells, dark, px, W, orange) {
    // 칸 이름(왼쪽)도 칸마다 따로 읽기
    const read = async c => {
      if (!c) return [];
      if (c.lines) return c.lines;
      const b = 1150 / (c.w * sc), p = dark ? 2 : 5, fit = v => Math.min(3, Math.max(0.6, v));
      return c.lines = await best(w, img, [(c.x + p) * sc, (c.y + p) * sc, (c.w - p * 2) * sc, (c.h - p * 2) * sc], [fit(b), fit(b * 0.75), fit(b * 1.4)], dark, 1, 6);
    };
    // 한 줄이 두 줄로 갈라지거나 첫 글자가 깨졌으면 다른 방식(한 덩어리 글)으로 다시 읽음
    read.again = async (c, ls) => {
      const odd = ls.some((l, i) => /^[|ㅣ!]\S*[가-힣]/.test(l.t) && !/^.\)/.test(l.t) || ls.some((o, j) => j > i && Math.min(l.y1, o.y1) - Math.max(l.y, o.y) > (Math.min(l.y1 - l.y, o.y1 - o.y)) * 0.5));
      if (!c || dark || !odd) return ls;
      const p = 5, b = 1150 / (c.w * sc), L = await best(w, img, [(c.x + p) * sc, (c.y + p) * sc, (c.w - p * 2) * sc, (c.h - p * 2) * sc], [b, b * 0.75].map(v => Math.min(3, Math.max(0.6, v))), false, 1, 4);
      const ko = a => (join(a).match(/[가-힣]/g) || []).length; return L.length && ko(L) >= ko(ls) * 0.6 && !/^[|ㅣ!]\S*[가-힣]/.test(L[0].t) ? c.lines = L : ls;
    };
    const c0 = cells[0]; let cardL = Math.max(0, c0.x - c0.w * 0.42);
    const ys = []; cells.forEach(c => { for (let y = c.y + 2; y < c.y + c.h; y += 4) ys.push(y); });
    for (let x = c0.x - 12; x > cardL; x--) if (ys.filter(y => px[y * W + x] > 75).length > ys.length * 0.85) { cardL = x + 3; break; } /* 접는 폰: 카드 바깥 바탕색 */
    const byName = {}, labels = [], ks = Math.min(3, Math.max(0.7, 300 / ((c0.x - cardL) * sc)));
    const last = cells[cells.length - 1], lw = c0.x - cardL - 9;
    const all = await ocr(w, crop(img, (cardL + 2) * sc, (c0.y - 8) * sc, lw * sc, (last.y + last.h - c0.y + 16) * sc, ks, true, 1.4), 6);
    all.forEach(l => { l.cy = c0.y - 8 + (l.y + l.y1) / 2 / ks / sc; });
    for (const c of cells) { c.k = null; c.label = all.filter(l => l.cy > c.y - 6 && l.cy < c.y + c.h + 6).map(l => l.t).join(''); c.k = labelOf(c.label); }
    for (const c of cells) if (!c.k && c.h > 14) { const ls = await ocr(w, crop(img, (cardL + 5) * sc, (c.y + 4) * sc, (lw - 5) * sc, (c.h - 8) * sc, ks, true, 1.5), 6); c.label += '~' + ls.map(l => l.t).join(''); c.k = labelOf(ls.map(l => l.t).join('')); }
    // 칸 순서는 프로그램마다 정해져 있으니, 읽힌 이름에 가장 잘 맞는 자리로 나머지를 채움
    let fit = { v: -1 };
    for (const [app, lists] of Object.entries(ORD)) if ((app === '콜마너') === dark) for (const L of lists) for (let o = -cells.length + 1; o < L.length; o++) {
      let v = 0; cells.forEach((c, i) => { if (!c.k) return; const e = L[i + o]; if (e === c.k) v += 1; else v -= 0.5; }); v += cells.filter((c, i) => L[i + o]).length * 0.05;
      if (v > fit.v) fit = { v, app, L, o };
    }
    if (fit.v < 1.5 && !dark) { // 칸 이름을 거의 못 읽었으면 '150,000 원' 칸을 요금으로 보고 자리를 맞춤
      fit = {};
      for (let i = 0; i < cells.length; i++) {
        if (cells[i].h < 25 || !/^\D{0,3}\d[\d,. ]*\s*원/.test(join(await read(cells[i])))) continue;
        const app = orange > 0.06 ? '아이드라이버' : '로지', L = ORD[app][0]; fit = { v: 2, app, L, o: L.indexOf('fare') - i }; break;
      }
    }
    if (fit.L) cells.forEach((c, i) => { c.k = fit.L[i + fit.o] || c.k; });
    cells.forEach(c => { labels.push({ t: c.label }); if (c.k && !byName[c.k]) byName[c.k] = c; });
    byName._app = fit.v >= 1.5 ? fit.app : null;
    return { byName, read, labels };
  }

  async function rowsTable(w, img, sc, cells, dark, orange, lime, px, W) {
    const pre = {}; const { byName: B, read, labels } = await readTable(w, img, sc, cells, dark, px, W, orange);
    const lt = labels.map(l => l.t.replace(/\s/g, '')).join('|');
    pre.app = dark ? '콜마너' : B._app || (orange > lime ? '아이드라이버' : '로지');
    // 이름을 못 읽은 칸은 순서로 메움: 출발지 다음 = 도착지, (아이드라이버) 도착지 다음 = 요금
    const at = c => cells.indexOf(c), nx = (c, d) => c && cells[at(c) + d];
    if (pre.app === '로지' && !B.dep && B.fare) B.dep = nx(B.fare, 1);
    if (!B.fare) { if (pre.app === '아이드라이버') B.fare = nx(B.to, 1) || nx(B.fareType, -1); else if (pre.app === '로지') B.fare = nx(B.dep, -1); else B.fare = nx(B.cash, -1); }
    if (!B.to) B.to = pre.app === '아이드라이버' ? nx(B.fare, -1) : nx(B.from, 1);
    if (!B.from) B.from = nx(B.to, -1);
    let fareT = join(await read(B.fare)); pre.fare = won(fareT);
    const bad = v => !v || v < 3000 || v > 3000000 || v % 100;
    if (bad(pre.fare)) { // 요금 칸을 잘못 짚었으면 '숫자+원'인 칸 찾기
      pre.fare = 0;
      for (const c of cells) { if (c.h > cells[0].w * 0.25) continue; const t = join(await read(c)); if (/^\s*\d[\d,. ]*\s*원/.test(t) && !bad(won(t))) { pre.fare = won(t); B.fare = c; break; } }
    }
    if (!pre.fare && pre.app === '아이드라이버') { // 특이사항이 길어서 콜카드 위쪽만 캡처된 화면: 요금 칸이 아래에 있음
      const all = []; for (const c of cells) all.push(join(await read(c))); const t = all.join('\n'), m = t.match(/(?:후불|현금|선불)\s*[:;]?\s*(\d[\d,. ]{3,})/), v = m ? won(m[1]) : 0;
      pre.partial = true; if (!bad(v)) pre.fare = v; pre.kind = '탁송'; pre.from = ''; pre.to = '';
      pre.note = '콜카드 <b>위쪽만</b> 캡처된 것 같아요. 아래로 내려서 <b>출발지·도착지·요금</b>이 보이게 캡처한 화면을 고르면 다 채워져요. 이미 넣은 콜이면 ✕로 닫으세요.';
      pre._raw = all; return pre;
    }
    const L1 = await read.again(B.from, await read(B.from)), L2 = await read.again(B.to, await read(B.to));
    const clean = ls => join(ls.filter(l => l.c >= 50 && /[가-힣]{2}|\d{2}/.test(l.t)).map(l => ({ t: junk(l.t) })));
    const j1 = clean(L1), ko2 = t => /[가-힣]{2}/.test(t || '') ? t : '';
    if (pre.app === '콜마너') {
      pre.kind = isTak([j1, clean(L2), join(await read(B.memo))].join('\n')) || /탁송/.test(join(await read(B.branch))) ? '탁송' : '대리';
      pre.from = addrCM(L1); pre.to = addrCM(L2);
      const cut = B.cut ? await read(B.cut) : [];
      const total = cut.find(l => /^합|계/.test(l.t)); let fee = total ? won(total.t) || +(total.t.match(/:\s*(\d{3,})/) || [])[1] || 0 : 0;
      const net = (fareT.match(/수익.{0,3}[:;]\s*([\d,. ]+)/) || [])[1];
      const f2 = net && won(net) && won(net) < pre.fare ? pre.fare - won(net) : 0;
      if (!fee || fee < f2 || fee > pre.fare * 0.5) fee = f2;
      if (fee) pre.fee = fee;
      const km = join(await read(B.dist)).match(/([\d.]+)\s*k/i); if (km) pre.km = +km[1];
      const tm = join(await read(B.disp || B.time)).match(/(20\d\d)\D(\d\d)\D(\d\d)\s*(오전|오후)?\D*(\d{1,2})[:;.](\d\d)/);
      if (tm) pre.when = new Date(+tm[1], tm[2] - 1, +tm[3], (+tm[5] % 12) + (tm[4] === '오전' ? 0 : 12), +tm[6]);
      const od = join(await read(B.order)).match(/\d{8,}/); if (od) pre.order = od[0];
    } else {
      if (!pre.fare) { const m = j1.match(/금액\s*[:;]\s*([\d,]+)/); if (m) pre.fare = won(m[1]); }
      const memoT = join(await read(B.memo)), tak = isTak([join(L1), join(L2), memoT].join('\n'));
      // 문구가 없으면 대리. 출발지 글자를 거의 못 읽었으면 문구를 놓쳤을 수 있어 탁송으로 두고 확인을 부탁
      const readable = (j1.match(/[가-힣]/g) || []).length >= 4;
      pre.kind = tak || !readable ? '탁송' : '대리';
      if (!tak) pre.note = readable ? '탁)·확)·축) 문구가 안 보여서 <b>대리운전</b>으로 했어요. 탁송이면 [탁송]을 눌러 주세요.' : '출발지 글자를 못 읽어서 우선 <b>탁송</b>으로 했어요. 대리운전이면 [대리운전]을 눌러 주세요.';
      pre.from = addr(j1, pre, true); pre.to = addr(clean(L2), pre, false);
      pre.from = ko2(pre.from.replace(/\s*톨포$/, '')); pre.to = ko2(pre.to.replace(/\s*톨포$/, '')); if (pre.car) pre.car = pre.car.replace(/(\d)\+/, '$1t ');
      const dep = B.dep ? won(join(await read(B.dep))) : 0; if (dep > pre.fare * 0.03 && dep < pre.fare * 0.5) pre.fee = dep;
      const ot = join(await read(B.order)).replace(/\s/g, '');
      const od = pre.app === '로지' ? ot.match(/\d{9,}/) : ot.match(/[A-Z]{4}\d{6}(?!\d)/);
      if (od) pre.order = od[0];
      if (pre.app === '아이드라이버' && !pre.order && B.order) { // 영어+숫자만 남겨 다시 읽기
        const l = B.order.lines.find(l => /\d{4}/.test(l.t));
        if (l) {
          const x0 = B.order.x + 5 + (l.x + (l.x1 - l.x) * 0.385) / sc, wd = (l.x1 - l.x) * 0.66 / sc;
          await w.setParameters({ tessedit_char_whitelist: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789:' });
          for (const k of [1150, 800, 1600]) {
            const t = (await ocr(w, crop(img, x0 * sc, (B.order.y + 5 + l.y / sc - 6) * sc, wd * sc, ((l.y1 - l.y) / sc + 12) * sc, Math.min(3, k / (B.order.w * sc)), false), 7)).map(l => l.t).join('').replace(/\s/g, '');
            const m = t.match(/([A-Z]{4})(\d{6})$/); if (m) { pre.order = m[0]; break; }
          }
          await w.setParameters({ tessedit_char_whitelist: '' });
        }
      }
      const dm = pre.app === '아이드라이버' && pre.order && pre.order.match(/(\d\d)(\d\d)(\d\d)$/); // 오더번호 끝 6자리 = 날짜
      if (dm && +dm[2] >= 1 && +dm[2] <= 12 && +dm[3] >= 1 && +dm[3] <= 31) { const tt = join(await read(B.time)).match(/(\d{1,2})\s*시\s*(\d{1,2})/); pre.when = new Date(2000 + +dm[1], dm[2] - 1, +dm[3], tt ? +tt[1] : 12, tt ? +tt[2] : 0); pre.whenDay = true; pre.noTime = !tt; }
    }
    pre._raw = cells.filter(c => c.lines).map(c => (c.k || '?') + '=' + c.lines.map(l => l.t).join('⏎'));
    pre._labels = lt;
    return pre;
  }

  const ROADISH = /[가-힣]/;
  // 카카오·티맵·슈퍼드라이버처럼 표가 아닌 화면
  async function freeForm(w, img) {
    const W = img.width, H = img.height, s = Math.min(2, 1200 / W);
    const part = (y0, y1, psm, x0 = 0, x1 = 1, gain = 2) => ocr(w, crop(img, W * x0, H * y0, W * (x1 - x0), H * (y1 - y0), s / (x1 - x0 < 0.6 ? 0.7 : 1), true, gain), psm);
    const bp = (y0, y1, gain, x0 = 0) => best(w, img, [W * x0, H * y0, W * (1 - x0), H * (y1 - y0)], [s, s * 1.5, s * 0.75], true, gain, 6);
    const all = await part(0, 1, 4, 0, 1, 1.5), txt = all.map(l => l.t).join('\n'), flat = txt.replace(/\s/g, '');
    const pre = { _text: txt };
    if (/퍼드라이버|안심케어|지원취소|운행거리|탁송지원/.test(flat)) {
      pre.app = '슈퍼드라이버'; pre.kind = '탁송';
      const yF = all.find(l => /^\W*출\s*발\s*지/.test(l.t)), yT = all.find(l => /^\W*도\s*착\s*지/.test(l.t)), head = all.find(l => /운행거리|km/i.test(l.t));
      const cl = ls => join(ls).replace(/^[^가-힣A-Za-z0-9]+/, '').replace(/^[ㅁㅇ@ㆍ]\s*/, '');
      const top = head ? head.y + 60 : H * s * 0.3;
      if (yF) pre.from = cl(all.filter(l => l.y > Math.min(top, yF.y - 250) && l.y < yF.y - 20 && ROADISH.test(l.t) && !/운행거리|기다려|확인하고/.test(l.t)));
      if (yF && yT) pre.to = cl(all.filter(l => l.y > yF.y + 20 && l.y < yT.y - 20 && ROADISH.test(l.t)));
      const r = all.find(l => /수\s*익/.test(l.t) && won(l.t)) || all.find(l => won(l.t) >= 10000 && /원/.test(l.t)); if (r) pre.fare = won(r.t);
      const care = all.find(l => /안심케어/.test(l.t) && won(l.t) || /변경/.test(l.t) && won(l.t)); if (care && pre.fare) pre.fee = won(care.t);
      const km = txt.match(/(\d{1,4})\s*km/i); if (km) pre.km = +km[1];
      pre.note = '실수익에서 안심케어 비용을 뺐어요.';
      return pre;
    }
    const kakao = /배정완료|배정취소|자동수락|콜밭|귀가지원|단독배정|고객과만날|kakao|무료보험|밀어서/.test(flat);
    if (kakao) {
      pre.app = '카카오대리'; pre.kind = '대리';
      const offer = !/배정완료|밀어서|위치정보|도착완료|배정취소/.test(flat);
      if (offer) {
        // 지도(밝음) 아래 검은 칸만 읽기
        const t = mk(60, H / 4), g = t.getContext('2d'); g.drawImage(img, 0, 0, 60, t.height); const p = g.getImageData(0, 0, 60, t.height).data;
        let y0 = 0.66; for (let y = Math.round(t.height * 0.85); y > t.height * 0.3; y--) { let n = 0; for (let x = 0; x < 60; x++) if (p[(y * 60 + x) * 4] > 200) n++; if (n > 36) { y0 = (y + 4) / t.height; break; } }
        const ls = await bp(y0, Math.min(0.87, y0 + 0.21), 1.2, 0.13), tx = ls.map(l => l.t);
        const ki = tx.findIndex(t => /카드|현금|확정/.test(t) || /\d,\d{3}/.test(t)), runI = tx.findIndex(t => /분\s*운행/.test(t));
        const body = ls.slice(0, runI > 0 ? runI : ki > 0 ? ki : 4);
        // 출발·도착 사이는 줄 간격이 더 넓음
        let gi = 1, gm = 0; for (let i = 1; i < body.length; i++) { const d = body[i].y - body[i - 1].y; if (d > gm + 3) { gm = d; gi = i; } }
        const cl = a => a.filter(l => l.c >= 45).map(l => junk(l.t)).join(' ').replace(/^[^가-힣A-Za-z0-9]+/, '').trim();
        pre.from = cl(body.slice(0, gi)); pre.to = cl(body.slice(gi));
        pre.net = won((ls[ki] || { t: '' }).t);
      } else {
        const ls = (await bp(0.2, 0.36, 1.1)).concat((await bp(0.38, 0.58, 2.2)).map(l => ({ ...l, y: l.y + H * 0.18, y1: l.y1 + H * 0.18 }))).map(l => ({ ...l, r: 0.2 + (l.y + l.y1) / 2 / H })).filter(l => /[가-힣]{2}/.test(l.t) && !/배정취소|잔여|가능/.test(l.t));
        const cl = a => a.filter(l => l.c >= 45).map(l => junk(l.t)).join(' ').replace(/^[^가-힣A-Za-z0-9]+/, '').trim();
        pre.from = cl(ls.filter(l => l.r < 0.365)); pre.to = cl(ls.filter(l => l.r >= 0.365));
        const m = await part(0.59, 0.66, 6, 0.45, 1, 1.5); const nums = m.map(l => won(l.t)).filter(v => v >= 3000);
        if (nums.length > 1 && nums[1] < nums[0]) { pre.fare = nums[0]; pre.fee = nums[0] - nums[1]; } else if (nums.length) pre.net = nums[0];
      }
      return pre;
    }
    // 티맵대리: 캡처가 막혀 있어 다른 폰으로 찍은 사진이 많음 → 번진 빛을 빼고 읽기
    let top = null;
    for (const [bw, bl] of [[900, 14], [1200, 20]]) {
      const ls = (await ocr(w, flatten(img, bw, bl), 6)).map(l => ({ ...l, t: l.t.replace(/[|\[\]{}]/g, ' ').replace(/\s+/g, ' ').trim() }));
      const t = ls.map(l => l.t).join(' '); if (!/티맵|오픈콜|지도로|위치보기|도착알림|차감\s*예정|전화하기|수익/.test(t)) continue;
      const i0 = ls.findLastIndex(l => /전화하기|대화하기|도움말|고객\s*메모/.test(l.t)), mi = ls.findIndex((l, i) => i > i0 && /지도로|위치\s*보기|모니터|안전|안내된/.test(l.t));
      const body = ls.slice(i0 + 1, mi > 0 ? mi : i0 + 6).map(l => ({ ...l, t: l.t.replace(/\([^가-힣]*(복사)?\)?\s*$|\s+\S{0,3}\s*복사.*$/g, '') })).filter(l => /[가-힣]{2}|^\W*\d[\d-]{2,}/.test(l.t) && !/하기|메모|메시지|보내|고객|상황실/.test(l.t));
      const st = body.map((l, i) => /(^|[^가-힣])[가-힣]{1,3}(시|군|구)\s*[가-힣]+/.test(l.t.replace(/\d\).*/, '')) ? i : -1).filter(i => i >= 0);
      const nums = ls.filter((l, i) => i > Math.max(mi, i0)).map(l => ({ v: won((l.t.match(/\d{1,3}\s?[,.]\s?\d{3}/) || [''])[0]), t: l.t })).filter(n => n.v >= 5000 && n.v % 100 === 0);
      const cl = a => a.map(l => junk(l.t)).join(' ').replace(/^[^가-힣]*[ㅇㅎㆍ제]\s|^[^가-힣A-Za-z0-9]+/, '').replace(/\s[0-9]\)/g, ' ').replace(/\s+[^가-힣0-9A-Za-z]+(?=\s|$)/g, '').trim();
      const c = { from: st.length ? cl(body.slice(st[0], st[1] || st[0] + 2)) : '', to: st.length > 1 ? cl(body.slice(st[1], st[1] + 2)) : '', nums, v: score(body) + nums.length * 600 + st.length * 400, body: body.map(l => l.t) };
      if (!top || c.v > top.v) top = c;
    }
    if (top && (top.nums.length || top.from)) {
      pre.app = '티맵대리'; pre.kind = '대리'; pre._raw = top.body; pre.from = top.from; pre.to = top.to;
      const hi = Math.max(0, ...top.nums.map(n => n.v)), lo = Math.min(...top.nums.map(n => n.v));
      if (top.nums.length > 1 && lo < hi && lo > hi * 0.5) { pre.fare = hi; pre.fee = hi - lo; }
      else if (hi && top.nums.some(n => /받을|원$|월$/.test(n.t))) pre.fare = hi; else if (hi) pre.net = hi;
    }
    return pre;
  }

  async function read(w, blob, rateOf) {
    const img = await createImageBitmap(blob), W = 900, H = Math.round(img.height * W / img.width), sc = img.width / W;
    const c = mk(W, H), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, W, H);
    const d = g.getImageData(0, 0, W, H).data, px = new Uint8Array(W * H), mn = new Uint8Array(W * H); let orange = 0, lime = 0;
    for (let i = 0, j = 0; j < px.length; i += 4, j++) { const r = d[i], gg = d[i + 1], b = d[i + 2]; px[j] = Math.max(r, gg, b); mn[j] = Math.min(r, gg, b); if (r > 200 && gg > 120 && gg < 195 && b < 110) orange++; else if (gg > 110 && r < gg && b < gg * 0.5) lime++; }
    orange /= px.length; lime /= px.length;
    let pre = null;
    const white = findCells(mn, W, H, v => v > 140), black = findCells(px, W, H, v => v < 20);
    const area = cs => cs ? cs.reduce((s, c) => s + c.h, 0) / H : 0;
    if (white && white.length >= 3 && area(white) > 0.25) pre = await rowsTable(w, img, sc, white, false, orange, 0.06, px, W);
    const part = pre && pre.partial;
    if (!part && (!pre || !pre.fare) && black && black.length >= 6 && area(black) > 0.3) pre = await rowsTable(w, img, sc, black, true, 0, 0, px, W) || pre;
    let ft; if (!part && (!pre || !pre.fare)) { const f = await freeForm(w, img); ft = f._text; if (f.app) pre = f; else if (!pre || !pre.fare) pre = null; }
    if (pre && !pre.fare && pre.net) { // 화면에 '실수익'만 있으면 수수료율로 원래 요금을 되돌려 계산
      const rate = rateOf(pre.app) / 100; pre.fare = Math.round(pre.net / (1 - rate) / 100) * 100; pre.fee = pre.fare - pre.net;
      pre.note = `화면에는 실수익 ${pre.net.toLocaleString()}원만 나와서, 수수료 ${rateOf(pre.app)}%로 원래 요금을 계산했어요.`;
    }
    pre = pre || { _text: ft };
    pre._dbg = { white: white && white.map(c => [c.x, c.y, c.w, c.h].join()).join(' '), black: black && black.length, H, orange: +orange.toFixed(3), lime: +lime.toFixed(3) };
    return pre;
  }
  return { read, isTak };
})();
