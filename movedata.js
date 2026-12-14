/* 크롬으로 옮기기 — 카톡 같은 앱 안의 창에서는 마이크 허용도 설치도 저장되지 않아서 크롬으로 열어 준다.
   기록은 창마다 따로 저장되므로 복사(클립보드)로 옮긴다. 기록을 주소에 넣거나 서버로 보내지 않는다. */
const Move = (() => {
  const TAG = 'CHAGYEBU1:', base = location.origin + location.pathname, body = () => $('#mvBody');
  const cnt = () => DB.trips.length + DB.expenses.length;
  const btn = (k, t, gray) => `<button type="button" class="btn${gray ? ' gray' : ''}" data-mv="${k}">${t}</button>`;
  const say = (t, k) => `<div class="card" style="margin-top:8px"><div style="font-size:17px;line-height:1.6;word-break:keep-all">${t}</div>${k || ''}</div>`;
  async function copy(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch (e) { }
    const a = document.createElement('textarea'); a.value = text; a.readOnly = true; a.style.cssText = 'position:fixed;top:0;left:0;opacity:0'; document.body.appendChild(a); a.select(); a.setSelectionRange(0, text.length);
    let ok = false; try { ok = document.execCommand('copy'); } catch (e) { } a.remove(); return ok;
  }
  const goChrome = q => { location.href = 'intent://' + (base + '?' + q).replace(/^https?:\/\//, '') + '#Intent;scheme=' + location.protocol.replace(':', '') + ';package=com.android.chrome;end'; };
  // 크롬이 안 열리면(앱이 막은 경우) 손으로 하는 순서를 보여 줌
  const ifStuck = () => setTimeout(() => { if (!document.hidden) { openSheet('#mvSheet'); manual(); } }, 2200);
  function open() {
    if (!cnt()) { goChrome('install=1'); return ifStuck(); }
    $('#mvTitle').textContent = '크롬으로 옮기기'; openSheet('#mvSheet');
    body().innerHTML = say(`기록 <b>${cnt()}건</b>을 복사하고 <b>크롬</b>을 열어요.<br>크롬이 열리면 <b>[기록 가져오기]</b>를 한 번 눌러 주세요.`, btn('go', '크롬으로 열기') + btn('manual', '크롬이 안 열려요', 1));
  }
  function manual() {
    $('#mvTitle').textContent = '크롬에서 직접 열기';
    body().innerHTML = say(`① 아래 [주소 복사]를 눌러요<br>② <b>크롬 앱</b>을 열고, 맨 위 주소칸을 길게 눌러 <b>붙여넣기</b> 해요${cnt() ? '<br>③ 여기로 돌아와서 [기록 복사]를 눌러요<br>④ 크롬 차계부의 <b>설정 → 복사한 기록 가져오기</b>를 눌러요' : ''}`, btn('url', '주소 복사') + (cnt() ? btn('data', '기록 복사', 1) : ''));
  }
  // ---------- 크롬 쪽: 가져오기 ----------
  function receive() {
    $('#mvTitle').textContent = '기록 가져오기'; openSheet('#mvSheet');
    body().innerHTML = say('복사해 둔 기록을 이곳으로 옮겨요. 붙여넣어도 되는지 물어보면 <b>[허용]</b>을 눌러 주세요.', btn('read', '기록 가져오기'));
  }
  function paste(msg) {
    body().innerHTML = say(`${msg}<br>아래 칸을 <b>길게 눌러 [붙여넣기]</b> 한 다음 버튼을 눌러 주세요.`, '<textarea id="mvText" rows="3" style="margin-top:12px" placeholder="여기를 길게 눌러 붙여넣기"></textarea>' + btn('text', '이 기록 넣기'));
  }
  function take(text) {
    let d; try { text = text.trim(); if (!text.startsWith(TAG)) throw 0; d = JSON.parse(text.slice(TAG.length)); if (!Array.isArray(d.trips) || !Array.isArray(d.expenses)) throw 0; } catch (e) { return false; }
    const T = d.trips.filter(t => t && t.id && typeof t.fare === 'number' && /^\d{4}-\d\d-\d\dT\d\d:\d\d/.test(t.t)), E = d.expenses.filter(x => x && x.id && typeof x.amt === 'number');
    if (!cnt() && d.settings) DB.settings = Object.assign(DEFAULT().settings, d.settings);
    // 이미 있는 기록은 그대로 두고 없는 것만 더함
    const a = new Set(DB.trips.map(t => t.id)), b = new Set(DB.expenses.map(x => x.id)), nt = T.filter(t => !a.has(t.id)), ne = E.filter(x => !b.has(x.id));
    DB.trips.push(...nt); DB.expenses.push(...ne); DB.settings.tutDone = true; save(); render(); if (!$('#tab-set').classList.contains('hide')) fillSettings();
    copy(' '); // 손님 주소가 든 글을 복사칸에 남겨 두지 않음
    const n = nt.length + ne.length; $('#mvTitle').textContent = '다 옮겼어요';
    body().innerHTML = say(n ? `운행 <b>${nt.length}건</b>, 경비 <b>${ne.length}건</b>을 가져왔어요.<br>이제부터는 <b>크롬 차계부</b>에만 기록해 주세요.` : '새로 가져올 기록이 없어요. 이미 다 들어 있어요.', btn('done', '확인'));
    return true;
  }
  const ACT = {
    go: async () => { const ok = await copy(TAG + JSON.stringify(DB)); if (!ok) { toast('기록을 복사하지 못했어요'); return manual(); } goChrome('move=1'); ifStuck(); },
    manual, url: async () => toast(await copy(base) ? '주소를 복사했어요. 크롬 주소칸에 붙여 넣으세요' : '주소를 복사하지 못했어요'),
    data: async () => toast(await copy(TAG + JSON.stringify(DB)) ? '기록을 복사했어요. 크롬 차계부로 가세요' : '기록을 복사하지 못했어요'),
    read: async () => { let t = ''; try { t = await navigator.clipboard.readText(); } catch (e) { return paste('복사한 기록을 바로 읽지 못했어요.'); } if (!take(t)) paste('복사한 차계부 기록을 찾지 못했어요.'); },
    text: () => { if (!take($('#mvText').value)) toast('차계부 기록이 아니에요. 다시 복사해 주세요'); },
    done: () => $('#mvSheet').classList.remove('show')
  };
  $('#mvSheet').addEventListener('click', e => { const b = e.target.closest('[data-mv]'); if (b) ACT[b.dataset.mv](); });
  $('#mvBtn').onclick = receive;
  $('#mvCopy').onclick = async () => {
    if (!cnt()) return toast('복사할 기록이 없어요');
    $('#mvTitle').textContent = '기록 복사하기'; openSheet('#mvSheet');
    body().innerHTML = await copy(TAG + JSON.stringify(DB)) ? say(`운행 <b>${DB.trips.length}건</b>, 경비 <b>${DB.expenses.length}건</b>을 복사했어요.<br>이제 옮길 차계부를 열고 <b>[복사한 기록 가져오기]</b>를 눌러 주세요.<br>그 전에 다른 글을 복사하면 안 돼요.`, btn('done', '확인')) : say('기록을 복사하지 못했어요. <b>[백업 파일 저장]</b>을 써 주세요.', btn('done', '확인'));
  };
  if (location.search.includes('move=1')) { history.replaceState(null, '', location.pathname); if (!inApp) receive(); }
  return { open, take, copy };
})();
