/* 탁송 콜의 차량 사진 찾기
   - 안드로이드 크롬: 카메라 폴더를 한 번 골라 두면, 그 뒤로는 콜 날짜에 찍은 사진을 알아서 찾아 준다.
   - 아이폰 등 폴더를 못 여는 폰: 갤러리를 열어 직접 고른다.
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
  async function scan(dir, onCount, old) {
    const known = new Map((old || []).map(x => [x.p.join('/'), x.t])), out = []; let n = 0;
    async function walk(d, path, depth) {
      for await (const [name, h] of d.entries()) {
        if (name.startsWith('.')) continue;
        if (h.kind === 'directory') { if (depth < 2 && !/screenshot|스크린샷|캡처/i.test(name)) await walk(h, [...path, name], depth + 1); continue; }
        if (!IMG.test(name)) continue;
        const p = [...path, name]; let t = timeOf(name) || known.get(p.join('/'));
        if (!t) { try { t = (await h.getFile()).lastModified; } catch (e) { continue; } }
        out.push({ p, t }); if (++n % 100 === 0) onCount(n);
      }
    }
    await walk(dir, [], 0); return out;
  }
  const opener = (dir, p) => async () => { let d = dir; for (const s of p.slice(0, -1)) d = await d.getDirectoryHandle(s); return (await d.getFileHandle(p[p.length - 1])).getFile(); };

  let trip = null, day = null, run = 0, picked = null;
  const body = () => $('#phBody'), hm = t => { const d = new Date(t); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
  const esc = s => String(s || '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const span = () => { const s = new Date(day + 'T00:00'); s.setHours(DB.settings.dayStart); return [s.getTime(), s.getTime() + DAY]; };
  const canDir = () => typeof window.showDirectoryPicker === 'function';

  function open(t) {
    trip = t; day = workDay(t.t); picked = null;
    $('#phInfo').innerHTML = `<b>${esc(t.from) || '출발지 없음'} → ${esc(t.to) || '도착지 없음'}</b><br>기록 시각 ${t.t.slice(5, 10).replace('-', '/')} ${t.t.slice(11, 16)}${t.memo ? ' · ' + esc(t.memo) : ''}`;
    openSheet('#photoSheet'); find();
  }
  function dayLbl() { const d = new Date(day + 'T12:00'); $('#phDay').textContent = `${d.getMonth() + 1}월 ${d.getDate()}일 (${'일월화수목금토'[d.getDay()]})`; }
  const btn = (id, txt, gray) => `<button class="btn ${gray ? 'gray' : ''}" id="${id}">${txt}</button>`;
  const bind = () => { const on = (id, f) => { const b = $('#' + id); if (b) b.onclick = f; }; on('phPick', pickDir); on('phGal', () => $('#phFile').click()); on('phAgain', () => find(true)); };

  async function find(force) {
    const my = ++run; dayLbl(); $('#phNav').classList.toggle('hide', !!picked);
    if (picked) return draw(picked, my);
    if (!canDir()) { body().innerHTML = `<div class="card"><h3>갤러리에서 고르기</h3><div class="note" style="font-size:15px">이 폰은 사진을 자동으로 찾을 수 없어요. 갤러리를 열어 <b>${$('#phDay').textContent}</b> 사진을 골라 주세요. 여러 장 골라도 돼요.</div>${btn('phGal', '갤러리 열기')}</div>`; return bind(); }
    const dir = await get('dir'); if (my !== run) return;
    if (!dir) return askDir();
    try {
      if (await dir.queryPermission({ mode: 'read' }) !== 'granted' && await dir.requestPermission({ mode: 'read' }) !== 'granted') return askDir('사진을 보려면 <b>허용</b>이 필요해요. 폴더를 다시 골라 주세요.');
      if (my !== run) return;
      const [a, b] = span(); let ix = await get('index');
      if (force || !ix || ix.at < b) { // 지난 날짜는 전에 만든 목록으로 바로 찾음
        body().innerHTML = '<div class="empty">🔎 사진을 찾고 있어요… <span id="phCnt"></span><br>사진이 많으면 처음에는 조금 걸려요.</div>';
        const list = await scan(dir, n => { const c = $('#phCnt'); if (c && my === run) c.textContent = won(n) + '장째'; }, ix && ix.list);
        ix = { at: Date.now(), list }; await put('index', ix);
      }
      if (my !== run) return;
      draw(ix.list.filter(x => x.t >= a && x.t < b).map(x => ({ t: x.t, name: x.p[x.p.length - 1], file: opener(dir, x.p) })), my, ix.list.length);
    } catch (e) { console.warn(e); if (my === run) askDir('사진 폴더를 열지 못했어요. 폴더를 다시 골라 주세요.'); }
  }
  function askDir(msg) {
    body().innerHTML = `<div class="card"><h3>📁 사진 폴더 고르기 (처음 한 번)</h3>${msg ? `<div class="note" style="font-size:15px;color:var(--red)">${msg}</div>` : ''}
      <div style="font-size:16px;line-height:1.9">① 아래 파란 버튼을 눌러요<br>② <b>DCIM</b> → <b>Camera</b> 폴더로 들어가요<br>③ 맨 아래 <b>[이 폴더 사용]</b>을 눌러요<br>④ <b>[허용]</b>을 눌러요</div>
      ${btn('phPick', '사진 폴더 고르기')}${btn('phGal', '갤러리에서 직접 고르기', 1)}<div class="note" style="margin-top:10px">사진은 이 폰 안에서만 봐요. 다른 곳으로 보내지 않아요.</div></div>`; bind();
  }
  async function pickDir() {
    try { const d = await showDirectoryPicker({ id: 'camera', mode: 'read', startIn: 'pictures' }); await put('dir', d); await put('index', null); find(true); }
    catch (e) { if (e.name !== 'AbortError') askDir('이 폴더는 열 수 없어요. <b>DCIM → Camera</b> 폴더를 골라 주세요.'); }
  }

  function draw(list, my, total) {
    list.sort((a, b) => a.t - b.t);
    const more = (canDir() ? btn('phAgain', '🔄 새 사진까지 다시 찾기', 1) + btn('phPick', '📁 사진 폴더 바꾸기', 1) : '') + btn('phGal', '갤러리에서 직접 고르기', 1);
    if (!list.length) { body().innerHTML = `<div class="empty" style="font-size:16px">${total === 0 ? '이 폴더에는 사진이 없어요.<br><b>DCIM → Camera</b> 폴더가 맞는지 봐 주세요.' : '이 날 찍은 사진이 없어요.<br>위의 ◀ ▶로 앞뒤 날짜를 찾아보세요.'}</div>${more}`; return bind(); }
    const gs = []; list.forEach(x => { const g = gs[gs.length - 1]; if (g && x.t - g[g.length - 1].t <= GAP) g.push(x); else gs.push([x]); });
    const at = new Date(trip.t).getTime(), far = g => Math.max(0, g[0].t - at, at - g[g.length - 1].t), near = gs.reduce((m, g) => far(g) < far(m) ? g : m);
    let n = 0; const flat = gs.flat();
    body().innerHTML = `<div class="note" style="font-size:14px">사진 ${list.length}장을 찍은 시각끼리 묶었어요. 누르면 크게 보여요.</div>` + gs.map(g => `<div class="phGrp${g === near && !picked ? ' near' : ''}"><h4>${!picked && g[0].t >= new Date(day + 'T00:00').getTime() + DAY ? '다음날 ' : ''}${picked ? `${new Date(g[0].t).getMonth() + 1}/${new Date(g[0].t).getDate()} ` : ''}${hm(g[0].t)}${g.length > 1 ? ' ~ ' + hm(g[g.length - 1].t) : ''} · ${g.length}장${g === near && !picked ? '<span>이 콜과 가까운 시각</span>' : ''}</h4><div class="phGrid">${g.map(x => `<button data-i="${n++}" aria-label="${hm(x.t)} 사진">${hm(x.t)}</button>`).join('')}</div></div>`).join('') + more;
    bind();
    const bs = [...body().querySelectorAll('[data-i]')]; bs.forEach(b => b.onclick = () => big(flat, +b.dataset.i));
    const nearEl = body().querySelector('.near'); if (nearEl && gs.length > 1) nearEl.scrollIntoView({ block: 'center' });
    // 화면에 보이는 것만 한 장씩 작게 만들어 폰이 느려지지 않게 함
    const q = []; let busy = false;
    const next = async () => {
      if (busy) return; busy = true;
      while (q.length && my === run) {
        const b = q.shift();
        try { const im = await createImageBitmap(await flat[+b.dataset.i].file(), { resizeWidth: 320, resizeQuality: 'low' }), c = document.createElement('canvas'); c.width = im.width; c.height = im.height; c.getContext('2d').drawImage(im, 0, 0); im.close(); b.replaceChildren(c); } catch (e) { b.textContent = '미리보기 안 됨'; }
      }
      busy = false;
    };
    const io = new IntersectionObserver(es => { es.forEach(e => { if (e.isIntersecting) { io.unobserve(e.target); q.push(e.target); } }); next(); }, { root: $('#photoSheet .box'), rootMargin: '300px' });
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

  const move = n => { const d = new Date(day + 'T12:00'); d.setDate(d.getDate() + n); day = ymd(d); find(); };
  $('#phPrev').onclick = () => move(-1); $('#phNext').onclick = () => move(1);
  $('#phFile').onchange = e => { const fs = [...e.target.files]; e.target.value = ''; if (!fs.length) return; picked = fs.map(f => ({ t: timeOf(f.name) || f.lastModified, name: f.name, file: async () => f })); find(); };
  $('#tPhoto').onclick = () => open({ ...T, t: $('#tTime').value || T.t, from: $('#tFrom').value, to: $('#tTo').value, memo: $('#tMemo').value });
  return { open, timeOf };
})();
