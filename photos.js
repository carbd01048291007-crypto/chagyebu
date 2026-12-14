/* 탁송 콜의 차량 사진 찾기
   - 안드로이드 크롬: 카메라 폴더를 한 번 골라 두면, 그 뒤로는 사진 안에 저장된 촬영 시각(EXIF)을 읽어
     콜을 한 시간대에 찍은 사진을 알아서 찾아 준다.
   - 아이폰 등 폴더를 못 여는 폰: 갤러리를 열어 넉넉히 고르면, 그중 콜 시간대 사진만 골라 준다.
   사진은 폰 안에서만 읽고, 어디에도 올리거나 복사하지 않는다. */
const Photos = (() => {
  const IMG = /\.(jpe?g|png|webp|heic|heif)$/i, DAY = 864e5, GAP = 20 * 6e4; // 20분 넘게 쉬면 다른 묶음
  const css = document.createElement('style');
  css.textContent = `
#photoSheet{z-index:22}#photoSheet .box{height:92vh}
.phNav{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:8px 0}
.phNav button{border:0;background:#fff;border-radius:10px;min-width:48px;height:44px;font-size:18px}.phNav b{font-size:16px;text-align:center}
.phGrp{background:#fff;border-radius:14px;padding:12px;margin-top:10px}.phGrp.near{outline:3px solid var(--blue)}
.phGrp h4{margin:0 0 8px;font-size:15px;display:flex;justify-content:space-between;gap:8px}.phGrp h4{white-space:nowrap}.phGrp h4 span{color:var(--blue)}
.phHit{background:#fff;border-radius:18px;padding:16px 18px;margin-top:8px}.phHit>b{font-size:18px;font-weight:800}.phWin{display:flex;align-items:center;gap:8px;margin:12px 0 8px}.phWin input{flex:1;min-width:0;font-weight:700;padding:12px 4px;text-align:center}.phWin input::-webkit-calendar-picker-indicator{display:none}.phWin input::-webkit-datetime-edit{display:flex;justify-content:center}
.phLen{display:flex;gap:6px;margin:0 0 10px}.phLen button{flex:1;min-height:44px;border:0;border-radius:12px;background:var(--fill);font-size:15px;font-weight:700;color:inherit}.phLen button.on{background:var(--blue);color:#fff}
.phRest{margin-top:14px}.phRest summary{cursor:pointer;min-height:48px;display:flex;align-items:center;justify-content:center;background:var(--fill);border-radius:14px;font-weight:700;font-size:16px;list-style:none}.phRest summary::-webkit-details-marker{display:none}
.phGrid{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}
.phGrid button{position:relative;border:0;padding:0;aspect-ratio:1;border-radius:8px;overflow:hidden;background:#dfe5ef;color:var(--sub);font-size:12px}
.phGrid canvas{width:100%;height:100%;object-fit:cover;display:block}
#phBig{position:fixed;inset:0;z-index:40;background:#000;display:flex;flex-direction:column}
#phBig .im{flex:1;min-height:0;display:flex;align-items:center;justify-content:center;overflow:auto}#phBig img{max-width:100%;max-height:100%;object-fit:contain}
#phBig .bar2{display:flex;gap:8px;padding:10px 12px calc(12px + env(safe-area-inset-bottom));background:#111}
#phBig .bar2 button{flex:1;min-height:48px;border:0;border-radius:10px;font-size:16px;font-weight:700;background:#333;color:#fff}#phBig .bar2 .sh{background:var(--blue);flex:1.5}
#phBig .cap{color:#fff;text-align:center;padding:12px;font-size:15px}`;
  document.head.appendChild(css);

  // ---- 폴더와 사진 목록 기억 (폰 안 저장소) ----
  const idb = (mode, fn) => new Promise((ok, no) => {
    const r = indexedDB.open('chagyebu-photos', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onerror = () => no(r.error);
    r.onsuccess = () => { const q = fn(r.result.transaction('kv', mode).objectStore('kv')); q.onsuccess = () => { ok(q.result); r.result.close(); }; q.onerror = () => { no(q.error); r.result.close(); }; };
  });
  const get = k => idb('readonly', s => s.get(k)).catch(() => null), put = (k, v) => idb('readwrite', s => s.put(v, k)).catch(() => null);

  // 파일 이름에서 찍은 시각: 20261214_083012.jpg(삼성), IMG_20261214_083012, PXL_(픽셀은 세계 표준시), 카톡 1765...
  function timeOf(name) {
    const m = name.match(/(20\d\d)[-_.]?(0[1-9]|1[0-2])[-_.]?([0-3]\d)[-_ .T]?([01]\d|2[0-3])[-_.]?([0-5]\d)[-_.]?([0-5]\d)/);
    if (m) { const a = [+m[1], m[2] - 1, +m[3], +m[4], +m[5], +m[6]]; return /^PXL_/i.test(name) ? Date.UTC(...a) : new Date(...a).getTime(); }
    const e = name.match(/(?:^|\D)(1[5-9]\d{11})(?:\D|$)/); return e ? +e[1] : 0;
  }
  // 사진 안에 저장된 촬영 시각(EXIF). 파일 앞부분만 읽고, 없으면 0
  function exifAt(u) {
    for (let i = 0; i + 14 < u.length; i++) { // JPEG·HEIC·WebP는 "Exif\0\0", PNG는 "eXIf", WebP는 "EXIF"+크기 뒤가 촬영 정보
      if (u[i + 1] !== 0x78 && u[i + 1] !== 0x58) continue;
      const s = String.fromCharCode(u[i], u[i + 1], u[i + 2], u[i + 3]), at = s === 'Exif' && !u[i + 4] && !u[i + 5] ? i + 6 : s === 'eXIf' ? i + 4 : s === 'EXIF' ? i + 8 : -1;
      if (at >= 0 && ((u[at] === 0x49 && u[at + 1] === 0x49) || (u[at] === 0x4d && u[at + 1] === 0x4d))) return at;
    }
    return -1;
  }
  function exifTime(buf) {
    const u = new Uint8Array(buf), v = new DataView(buf), o = exifAt(u); if (o < 0) return 0;
    try {
      const le = u[o] === 0x49, u16 = p => v.getUint16(p, le), u32 = p => v.getUint32(p, le);
      const tags = p => { const m = {}; for (let i = 0, n = u16(p); i < n; i++) { const e = p + 2 + i * 12; m[u16(e)] = e; } return m; };
      const text = e => { const n = u32(e + 4), p = n > 4 ? o + u32(e + 8) : e + 8; return String.fromCharCode(...u.subarray(p, p + n)); };
      const a = tags(o + u32(o + 4)); if (!a[0x8769]) return 0;
      const b = tags(o + u32(a[0x8769] + 8)), e = b[0x9003] || b[0x9004]; if (!e) return 0;
      const m = text(e).match(/(\d{4}):(\d\d):(\d\d) (\d\d):(\d\d):(\d\d)/); if (!m || +m[1] < 2000) return 0;
      const d = [+m[1], m[2] - 1, +m[3], +m[4], +m[5], +m[6]], z = b[0x9011] && text(b[0x9011]).match(/([+-])(\d\d):(\d\d)/);
      return z ? Date.UTC(...d) - (z[1] === '-' ? -1 : 1) * (+z[2] * 60 + +z[3]) * 6e4 : new Date(...d).getTime();
    } catch (e) { return 0; }
  }
  // 카메라가 사진 안에 넣어 둔 작은 그림. 큰 원본을 줄이는 것보다 훨씬 빠르다. 없으면 null
  function exifThumb(buf) {
    const u = new Uint8Array(buf), v = new DataView(buf), o = exifAt(u); if (o < 0) return null;
    try {
      const le = u[o] === 0x49, u16 = p => v.getUint16(p, le), u32 = p => v.getUint32(p, le);
      const tags = p => { const m = {}; for (let i = 0, n = u16(p); i < n; i++) { const e = p + 2 + i * 12; m[u16(e)] = e; } return m; };
      const d0 = o + u32(o + 4), a = tags(d0), nx = u32(d0 + 2 + u16(d0) * 12); if (!nx) return null;
      const b = tags(o + nx); if (!b[0x201] || !b[0x202]) return null;
      const at = o + u32(b[0x201] + 8), n = u32(b[0x202] + 8); if (u[at] !== 0xff || u[at + 1] !== 0xd8 || !n || at + n > u.length) return null;
      return { blob: new Blob([u.slice(at, at + n)], { type: 'image/jpeg' }), turn: a[0x112] ? u16(a[0x112] + 8) : 1 };
    } catch (e) { return null; }
  }
  async function thumb(f) {
    let im = null, turn = 1;
    try { const e = exifThumb(await f.slice(0, 262144).arrayBuffer()); if (e) { im = await createImageBitmap(e.blob); turn = e.turn; } } catch (e) { im = null; turn = 1; }
    if (!im) im = await createImageBitmap(f, { resizeWidth: 320, resizeQuality: 'low' });
    const deg = { 3: 180, 6: 90, 8: 270 }[turn] || 0, side = deg % 180, c = document.createElement('canvas'), g = c.getContext('2d');
    c.width = side ? im.height : im.width; c.height = side ? im.width : im.height;
    g.translate(c.width / 2, c.height / 2); g.rotate(deg * Math.PI / 180); g.drawImage(im, -im.width / 2, -im.height / 2); im.close(); return c;
  }
  const shotAt = async f => { try { return exifTime(await f.slice(0, 262144).arrayBuffer()); } catch (e) { return 0; } };
  // 여러 장을 8장씩 나눠 처리 (한꺼번에 열면 폰이 느려짐)
  const pool = async (L, fn) => { let i = 0; await Promise.all(Array.from({ length: 8 }, async () => { while (i < L.length) await fn(L[i++]); })); };

  async function scan(dir, onCount, old) {
    const known = new Map((old || []).map(x => [x.p.join('/'), x])), out = [], noName = []; let n = 0;
    async function walk(d, path, depth) {
      for await (const [name, h] of d.entries()) {
        if (name.startsWith('.')) continue;
        if (h.kind === 'directory') { if (depth < 2 && !/screenshot|스크린샷|캡처/i.test(name)) await walk(h, [...path, name], depth + 1); continue; }
        if (!IMG.test(name)) continue;
        const p = [...path, name]; const k = known.get(p.join('/')), x = k || { p, t: timeOf(name) };
        if (!x.t) noName.push([x, h]); // 이름에 날짜가 없는 사진은 화면을 먼저 보여 준 뒤에 읽음
        out.push(x); if (++n % 100 === 0) onCount(n);
      }
    }
    await walk(dir, [], 0);
    return { list: out, noName };
  }
  // 한 번 연 사진은 기억해 두고 다시 씀
  const files = new Map();
  const opener = (dir, p) => () => {
    const k = p.join('/'); if (files.has(k)) return files.get(k);
    const q = (async () => { let d = dir; for (const s of p.slice(0, -1)) d = await d.getDirectoryHandle(s); return (await d.getFileHandle(p[p.length - 1])).getFile(); })();
    files.set(k, q); q.catch(() => files.delete(k)); return q;
  };
  // 사진 목록 만들기. 이미 만들고 있으면 같이 기다림
  let gen = 0, making = null;
  const count = n => { const c = $('#phCnt'); if (c) c.textContent = won(n) + '장째'; };
  function index(dir, old) {
    if (making) return making;
    const g = gen, at = Date.now();
    const job = (async () => { const r = await scan(dir, count, old && old.list), ix = { at, list: r.list.filter(x => x.t) }; if (g === gen) await put('index2', ix); return { ix, all: r.list, noName: r.noName, g }; })();
    making = job; const end = () => { if (making === job) making = null; }; job.then(end, end); return job;
  }

  // 콜을 한 시간대 [시작, 끝]. 기록 시각은 보통 콜이 끝나고 캡처한 시각이다.
  //  - 직접 고친 시간이 있으면 그대로
  //  - 끝: 기록 시각 + 20분 (도착 사진을 나중에 찍는 경우). 곧바로 다음 콜을 했으면 10분
  //  - 시작: 콜카드에 적힌 접수 시각 → 없으면 바로 앞 콜이 끝난 뒤, 거리로 어림한 시간 안에서
  function windowOf(t, trips) {
    if (t.ps && t.pe) return [new Date(t.ps).getTime(), new Date(t.pe).getTime()];
    const at = new Date(t.t).getTime(), H = 36e5, km = +((t.memo || '').match(/(\d+(?:\.\d+)?)\s*km/i) || [])[1] || 0, len = km ? Math.min(km / 55 + .75, 9) * H : 3 * H;
    const next = trips.some(x => { const d = new Date(x.t).getTime() - at; return x.id !== t.id && d > 20 * 6e4 && d < 6 * H; }), end = at + (next ? 10 : 20) * 6e4;
    const st = t.start ? new Date(t.start).getTime() : 0;
    if (st && st < at && at - st < 14 * H) return [st - 10 * 6e4, end];
    // 20분 안에 이어진 기록은 나중에 몰아서 넣은 것이라 앞 콜로 보지 않음
    const prev = Math.max(0, ...trips.filter(x => x.id !== t.id).map(x => new Date(x.t).getTime()).filter(x => x < at - 20 * 6e4));
    return [Math.max(at - len, prev), end];
  }

  let trip = null, day = null, run = 0, picked = null, win = [0, 0];
  const body = () => $('#phBody'), hm = t => { const d = new Date(t); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
  const esc = s => String(s || '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const span = () => { const s = new Date(day + 'T00:00'); s.setHours(DB.settings.dayStart); return [s.getTime(), s.getTime() + DAY]; };
  const canDir = () => typeof window.showDirectoryPicker === 'function';

  function open(t) {
    trip = t; day = workDay(t.t); picked = null; win = windowOf(t, DB.trips);
    $('#phInfo').innerHTML = `<b>${esc(t.from) || '출발지 없음'} → ${esc(t.to) || '도착지 없음'}</b><br>기록 시각 ${t.t.slice(5, 10).replace('-', '/')} ${t.t.slice(11, 16)}${t.memo ? ' · ' + esc(t.memo) : ''}`;
    body().innerHTML = ''; openSheet('#photoSheet'); find();
  }
  function dayLbl() { const d = new Date(day + 'T12:00'); $('#phDay').textContent = `${d.getMonth() + 1}월 ${d.getDate()}일 (${'일월화수목금토'[d.getDay()]})`; }
  const btn = (id, txt, gray) => `<button class="btn ${gray ? 'gray' : ''}" id="${id}">${txt}</button>`;
  const bind = () => { const on = (id, f) => { const b = $('#' + id); if (b) b.onclick = f; }; on('phPick', pickDir); on('phGal', () => $('#phFile').click()); on('phAgain', () => { files.clear(); find(true); }); };

  async function find(force) {
    const my = ++run; dayLbl(); $('#phNav').classList.toggle('hide', !!picked);
    if (picked) return draw(picked, my);
    if (!canDir()) { body().innerHTML = `<div class="card"><h3>갤러리에서 고르기</h3><div class="note" style="font-size:15px">이 폰은 사진을 자동으로 찾을 수 없어요. 갤러리를 열어 <b>${$('#phDay').textContent}</b> 사진을 넉넉히 골라 주세요. 촬영 시각을 읽어서 <b>이 콜 시간대 사진만</b> 골라 드려요.</div>${btn('phGal', '갤러리 열기')}</div>`; return bind(); }
    const dir = await get('dir'); if (my !== run) return;
    if (!dir) return askDir();
    try {
      if (await dir.queryPermission({ mode: 'read' }) !== 'granted' && await dir.requestPermission({ mode: 'read' }) !== 'granted') return askDir('사진을 보려면 <b>허용</b>이 필요해요. 폴더를 다시 골라 주세요.');
      if (my !== run) return;
      const [a, b] = span(), mine = day === workDay(trip.t), [from, to] = win; let ix = await get('index2'), sig = null;
      // 바뀐 것이 있을 때만 다시 그림
      const show = () => {
        if (my !== run) return;
        const L = ix.list.filter(x => (x.t >= a && x.t < b) || (mine && x.t >= from && x.t <= to)), s = L.map(x => x.p.join('/') + x.t).join('|');
        if (s !== sig) { sig = s; draw(L.map(x => ({ t: x.t, name: x.p[x.p.length - 1], file: opener(dir, x.p) })), my, ix.list.length); }
      };
      // 이 콜 시간 앞뒤 1시간 사진만 사진 안의 촬영 시각으로 한 번 더 맞춤 (읽은 것은 기억해 둠)
      const check = async () => {
        const todo = mine ? ix.list.filter(x => !x.x && x.t >= from - 36e5 && x.t <= to + 36e5) : []; if (!todo.length) return;
        const g = gen; await pool(todo, async x => { try { x.t = await shotAt(await opener(dir, x.p)()) || x.t; x.x = 1; } catch (e) { } });
        if (g === gen) await put('index2', ix); show();
      };
      const wait = t => { if (my !== run) return; let w = $('#phWait'); if (!w && t) { w = document.createElement('div'); w.id = 'phWait'; w.className = 'note'; w.style.cssText = 'text-align:center;margin-top:10px'; body().prepend(w); } if (w) t ? w.innerHTML = t : w.remove(); };
      if (ix && !force) { show(); await check(); if (my !== run) return; }
      // 목록을 만든 뒤에 찍은 사진이 있을 수 있을 때만 다시 훑음
      const last = Math.min(mine ? to : b, Date.now() - 6e4);
      if (force || !ix || ix.at < last) {
        if (ix && !force) wait('새로 찍은 사진도 살펴보고 있어요… <span id="phCnt"></span>');
        else body().innerHTML = '<div class="empty">사진을 찾고 있어요… <span id="phCnt"></span><br>처음 한 번만 조금 걸려요.</div>';
        const r = await index(dir, ix); ix = r.ix; if (my !== run) return;
        show(); await check();
        if (r.noName.length) { // 이름에 날짜가 없는 사진은 화면을 보여 준 뒤에 천천히 읽음
          wait('날짜가 안 적힌 사진을 확인하고 있어요…'); const left = r.noName.splice(0);
          await pool(left, async ([x, h]) => { try { const f = await h.getFile(); x.t = await shotAt(f) || f.lastModified; x.x = 1; } catch (e) { } });
          ix.list = r.all.filter(x => x.t); if (r.g === gen) await put('index2', ix); show();
        }
        wait('');
      }
    } catch (e) { console.warn(e); if (my === run) askDir('사진 폴더를 열지 못했어요. 폴더를 다시 골라 주세요.'); }
  }
  function askDir(msg) {
    body().innerHTML = `<div class="card"><h3>사진 폴더 고르기 (처음 한 번)</h3>${msg ? `<div class="note" style="font-size:15px;color:var(--red)">${msg}</div>` : ''}
      <div style="font-size:16px;line-height:1.9">① 아래 파란 버튼을 눌러요<br>② <b>DCIM</b> → <b>Camera</b> 폴더로 들어가요<br>③ 맨 아래 <b>[이 폴더 사용]</b>을 눌러요<br>④ <b>[허용]</b>을 눌러요</div>
      ${btn('phPick', '사진 폴더 고르기')}${btn('phGal', '갤러리에서 직접 고르기', 1)}<div class="note" style="margin-top:10px">사진은 이 폰 안에서만 봐요. 다른 곳으로 보내지 않아요.</div></div>`; bind();
  }
  async function pickDir() {
    try { const d = await showDirectoryPicker({ id: 'camera', mode: 'read', startIn: 'pictures' }); gen++; making = null; files.clear(); await put('dir', d); await put('index2', null); find(true); }
    catch (e) { if (e.name !== 'AbortError') askDir('이 폴더는 열 수 없어요. <b>DCIM → Camera</b> 폴더를 골라 주세요.'); }
  }

  function draw(list, my, total) {
    list.sort((a, b) => a.t - b.t);
    const more = (canDir() ? btn('phAgain', '새 사진까지 다시 찾기', 1) + btn('phPick', '사진 폴더 바꾸기', 1) : '') + btn('phGal', '갤러리에서 직접 고르기', 1);
    if (!list.length) { body().innerHTML = `<div class="empty" style="font-size:16px">${total === 0 ? '이 폴더에는 사진이 없어요.<br><b>DCIM → Camera</b> 폴더가 맞는지 봐 주세요.' : '이 날 찍은 사진이 없어요.<br>위의 ◀ ▶로 앞뒤 날짜를 찾아보세요.'}</div>${more}`; return bind(); }
    const mine = picked || day === workDay(trip.t), inWin = x => mine && x.t >= win[0] && x.t <= win[1];
    const pack = L => { const gs = []; L.forEach(x => { const g = gs[gs.length - 1]; if (g && x.t - g[g.length - 1].t <= GAP) g.push(x); else gs.push([x]); }); return gs; };
    const hit = list.filter(inWin), rest = list.filter(x => !inWin(x)), flat = [...hit, ...rest]; let n = 0;
    const grp = (g, near) => `<div class="phGrp${near ? ' near' : ''}"><h4>${!picked && g[0].t >= new Date(day + 'T00:00').getTime() + DAY ? '다음날 ' : ''}${picked ? `${new Date(g[0].t).getMonth() + 1}/${new Date(g[0].t).getDate()} ` : ''}${hm(g[0].t)}${g.length > 1 ? ' ~ ' + hm(g[g.length - 1].t) : ''} · ${g.length}장</h4><div class="phGrid">${g.map(x => `<button data-i="${n++}" aria-label="${hm(x.t)} 사진">${hm(x.t)}</button>`).join('')}</div></div>`;
    const head = mine ? `<div class="phHit"><b>${hit.length ? `이 콜 사진 ${hit.length}장을 찾았어요` : '이 시간대에 찍은 사진이 없어요'}</b><div class="phWin"><input type="time" id="phS" aria-label="콜 시작 시각" value="${hm(win[0])}"><span>~</span><input type="time" id="phE" aria-label="콜 끝난 시각" value="${hm(win[1])}"></div><div class="phLen">${[1, 2, 3, 5].map(h => `<button data-h="${h}" class="${Math.abs(win[1] - win[0] - h * 36e5) < 12e4 ? 'on' : ''}">${h}시간</button>`).join('')}</div><div class="note">사진에 저장된 촬영 시각으로 찾았어요. 시간이 다르면 위에서 고쳐 주세요.</div></div>` : '';
    const A = pack(hit).map(g => grp(g, true)).join(''), B = pack(rest).map(g => grp(g)).join('');
    body().innerHTML = head + A + (!B ? '' : mine ? `<details class="phRest"${hit.length ? '' : ' open'}><summary>${picked ? '고른' : '그날'} 다른 사진 ${rest.length}장</summary>${B}</details>` : B) + more;
    bind();
    const bs = [...body().querySelectorAll('[data-i]')]; bs.forEach(b => b.onclick = () => { const i = +b.dataset.i; i < hit.length ? big(hit, i) : big(rest, i - hit.length); });
    ['#phS', '#phE'].forEach(s => { const el = $(s); if (el) el.onchange = setWin; });
    body().querySelectorAll('[data-h]').forEach(b => b.onclick = () => keepWin(win[1] - b.dataset.h * 36e5, win[1]));
    // 화면에 보이는 것만 한 장씩 작게 만들어 폰이 느려지지 않게 함
    const q = []; let busy = 0;
    const next = async () => {
      if (busy >= 4) return; busy++;
      while (q.length && my === run) { const b = q.shift(); try { b.replaceChildren(await thumb(await flat[+b.dataset.i].file())); } catch (e) { b.textContent = '미리보기 안 됨'; } }
      busy--;
    };
    const io = new IntersectionObserver(es => { es.forEach(e => { if (e.isIntersecting) { io.unobserve(e.target); q.push(e.target); } }); for (let k = 0; k < 4; k++) next(); }, { root: $('#photoSheet .box'), rootMargin: '300px' });
    bs.forEach(b => io.observe(b));
  }

  function big(list, i) {
    const el = document.createElement('div'); el.id = 'phBig'; let url = null, f = null, seq = 0;
    el.innerHTML = '<div class="cap"></div><div class="im"></div><div class="bar2"><button class="pv" aria-label="이전 사진"><svg class="i" aria-hidden="true"><use href="#i-l"/></svg></button><button class="sh">보내기</button><button class="nx" aria-label="다음 사진"><svg class="i" aria-hidden="true"><use href="#i-r"/></svg></button><button class="cl">닫기</button></div>';
    document.body.appendChild(el); const q = s => el.querySelector(s);
    const show = async k => {
      i = (k + list.length) % list.length; const my = ++seq, x = list[i], d = new Date(x.t); f = null;
      q('.cap').textContent = `${d.getMonth() + 1}월 ${d.getDate()}일 ${hm(x.t)} · ${i + 1}/${list.length}`;
      try { const g = await x.file(); if (my !== seq) return; f = g; if (url) URL.revokeObjectURL(url); url = URL.createObjectURL(f); const im = new Image(); im.alt = '차량 사진'; im.onerror = () => { q('.im').innerHTML = '<div class="cap">이 사진은 여기서 볼 수 없어요. 갤러리에서 열어 주세요.</div>'; }; im.src = url; q('.im').replaceChildren(im); }
      catch (e) { if (my === seq) q('.im').innerHTML = '<div class="cap">사진을 열지 못했어요. 지워진 사진일 수 있어요.</div>'; }
    };
    q('.pv').onclick = () => show(i - 1); q('.nx').onclick = () => show(i + 1);
    q('.cl').onclick = () => { seq++; if (url) URL.revokeObjectURL(url); el.remove(); };
    q('.sh').onclick = async () => { if (!f) return; const data = { files: [f] }; if (!navigator.canShare || !navigator.canShare(data)) return toast('이 폰에서는 보내기가 안 돼요. 갤러리에서 보내 주세요'); try { await navigator.share(data); } catch (e) { if (e.name !== 'AbortError') toast('보내지 못했어요'); } };
    show(i);
  }

  // 시간대를 직접 고치면 그 콜에 저장해 두고 다시 찾음
  function setWin() {
    const s = $('#phS').value, e = $('#phE').value; if (!s || !e) return;
    const base = workDay(trip.t), on = h => { const d = new Date(`${base}T${h}`); return +h.slice(0, 2) < DB.settings.dayStart ? new Date(+d + DAY) : d; }; // 새벽 시각은 다음날
    const a = on(s); let b = on(e); if (b <= a) b = new Date(+b + DAY);
    keepWin(+a, +b + 59999);
  }
  function keepWin(a, b) {
    win = [a, b]; trip.ps = localDT(new Date(a)); trip.pe = localDT(new Date(b));
    const r = DB.trips.find(x => x.id === trip.id); if (r) { r.ps = trip.ps; r.pe = trip.pe; save(); }
    if (T && T.id === trip.id) { T.ps = trip.ps; T.pe = trip.pe; }
    find();
  }
  const move = n => { const d = new Date(day + 'T12:00'); d.setDate(d.getDate() + n); day = ymd(d); find(); };
  $('#phPrev').onclick = () => move(-1); $('#phNext').onclick = () => move(1);
  $('#phFile').onchange = async e => { const fs = [...e.target.files]; e.target.value = ''; if (!fs.length) return; run++; body().innerHTML = '<div class="empty">촬영 시각을 읽고 있어요…</div>'; const L = fs.map(f => ({ t: 0, f, name: f.name, file: async () => f })); await pool(L, async x => { x.t = await shotAt(x.f) || timeOf(x.name) || x.f.lastModified; }); picked = L; find(); };
  $('#tPhoto').onclick = () => open({ ...T, ...($('#tTime').value !== T.t && { ps: '', pe: '' }), t: $('#tTime').value || T.t, from: $('#tFrom').value, to: $('#tTo').value, memo: $('#tMemo').value });
  return { open, timeOf, exifTime, exifThumb, windowOf };
})();
