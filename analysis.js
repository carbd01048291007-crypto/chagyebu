/* 내 운행 분석 — 폰에 있는 기록만으로 계산한다. 어디에도 보내지 않는다.
   남는 돈 = 운행료 − 수수료 − 교통비 − 도로비 (식비·보험료 등은 콜마다 나눌 수 없어서 빼지 않음) */
const Analysis = (() => {
  const css = document.createElement('style');
  css.textContent = `
#tab-ana .seg+.chips{margin:10px 0 12px}
#tab-ana .card>.note{margin-top:12px}
.find{margin:0;padding:0;list-style:none}.find li{padding:11px 0;border-top:1px solid var(--line);font-size:16px;line-height:1.5;word-break:keep-all}.find li:first-child{border-top:0;padding-top:0}.find li:last-child{padding-bottom:0}
.find b{font-weight:800}.find small{display:block;font-size:14px;color:var(--sub);margin-top:1px}
.bars .b{padding:10px 0}.bars .b:first-child{padding-top:0}.bars .b:last-child{padding-bottom:0}
.bars .t{display:flex;justify-content:space-between;align-items:baseline;gap:10px;font-size:16px}.bars .t span{min-width:0;word-break:keep-all}.bars .t small{font-size:14px;color:var(--sub);margin-left:6px;white-space:nowrap}.bars .t b{white-space:nowrap;font-weight:700}
.bars .g{height:8px;margin-top:6px;border-radius:0 4px 4px 0;background:var(--fill)}.bars .g i{display:block;height:100%;min-width:3px;border-radius:0 4px 4px 0;background:#8fb0ea}
.bars .best .g i{background:var(--blue)}.bars .best .t b{font-weight:800}.bars .few .g i{background:#c3cad6}.bars .few .t b{color:var(--sub);font-weight:600}
.cmp{display:grid;grid-template-columns:auto 1fr 1fr;gap:10px 12px;font-size:16px;align-items:baseline}.cmp>*{text-align:right}.cmp>.h{font-size:14px;color:var(--sub);font-weight:600}.cmp>.k{text-align:left;color:var(--sub)}.cmp>.now{font-weight:800}`;
  document.head.appendChild(css);

  const MIN = 3; // 이보다 적으면 우연일 수 있어서 '제일 좋은 곳'으로 뽑지 않음
  const PROV = /^(경기|강원|충북|충남|전북|전남|경북|경남|충청북|충청남|전라북|전라남|경상북|경상남|제주)(도|특별자치도)$|^(경기|강원|충북|충남|전북|전남|경북|경남)$/;
  const METRO = '서울 부산 대구 인천 광주 대전 울산 세종'.split(' ');
  const CITIES = '수원 성남 의정부 안양 부천 광명 평택 동두천 안산 고양 과천 구리 남양주 오산 시흥 군포 의왕 하남 용인 파주 이천 안성 김포 화성 양주 포천 여주 연천 가평 양평 춘천 원주 강릉 동해 태백 속초 삼척 홍천 횡성 영월 평창 정선 철원 화천 양구 인제 고성 양양 청주 충주 제천 보은 옥천 영동 증평 진천 괴산 음성 단양 천안 공주 보령 아산 서산 논산 계룡 당진 금산 부여 서천 청양 홍성 예산 태안 전주 군산 익산 정읍 남원 김제 완주 진안 무주 장수 임실 순창 고창 부안 목포 여수 순천 나주 광양 담양 곡성 구례 고흥 보성 화순 장흥 강진 해남 영암 무안 함평 영광 장성 완도 진도 신안 포항 경주 김천 안동 구미 영주 영천 상주 문경 경산 의성 청송 영양 영덕 청도 고령 성주 칠곡 예천 봉화 울진 울릉 창원 진주 통영 사천 김해 밀양 거제 양산 의령 함안 창녕 남해 하동 산청 함양 거창 합천 제주 서귀포'.split(' ');
  const ALLC = METRO.concat(CITIES);
  // 주소 글자에서 시·군과 동네 뽑기: "경기 안성시 일죽면 …" → { city:'안성', spot:'안성 일죽면' }
  function area(s) {
    s = String(s || '').replace(/[()\[\],./:;]/g, ' ').replace(/([가-힣]{2,5}시)(?=[가-힣]+[구군읍면동])/g, '$1 ').replace(/([가-힣]{1,4}구)(?=[가-힣]+\d?동)/g, '$1 ');
    const w = s.split(/\s+/).filter(Boolean); let gg = false, city = '', gu = '', dong = '';
    for (const t of w) {
      if (PROV.test(t)) { if (/^경기/.test(t)) gg = true; continue; }
      if (!city) {
        const m = t.match(/^([가-힣]{2,4}?)(특별시|광역시|특별자치시|시|군)?$/);
        if (m && ALLC.includes(m[1])) { city = m[1] === '광주' && (gg || m[2] === '시') ? '경기 광주' : m[1]; continue; }
      }
      if (!gu && /^[가-힣]{1,4}구$/.test(t)) { gu = t; continue; }
      if (!dong && /^[가-힣]{1,5}\d{0,2}(동|읍|면)$/.test(t)) dong = t.replace(/\d+(?=동$)/, '');
    }
    if (!city && !gu && !dong) return null;
    const part = METRO.includes(city) ? gu || dong : dong || gu;
    return { city: city || part, spot: [city, part].filter(Boolean).join(' ') };
  }

  const left = t => t.fare - t.fee - tripCost(t), sum = L => L.reduce((s, t) => s + left(t), 0);
  const hour = t => +t.t.slice(11, 13);
  const BINS = [[6, '아침 6~9시'], [9, '오전 9~12시'], [12, '낮 12~3시'], [15, '오후 3~6시'], [18, '저녁 6~9시'], [21, '밤 9~12시'], [0, '밤 12~3시'], [3, '새벽 3~6시']];
  const binOf = t => BINS.find(b => b[0] === Math.floor(hour(t) / 3) * 3)[1];
  function group(L, key) { const m = new Map(); L.forEach(t => { const k = key(t); if (k) m.has(k) ? m.get(k).push(t) : m.set(k, [t]); }); return m; }
  // 차이가 5%도 안 나면 '제일 좋다'고 하지 않음
  const best = R => { const ok = R.filter(r => r.n >= MIN); if (ok.length < 2) return null; const b = ok.reduce((x, y) => y.v > x.v ? y : x), o = ok.filter(r => r !== b); return b.v > 0 && b.v >= 1.05 * o.reduce((s, r) => s + r.v, 0) / o.length ? b : null; };
  function bars(R, unit) {
    const top = Math.max(...R.map(r => r.v), 1), b = best(R);
    return `<div class="bars">${R.map(r => `<div class="b${r === b ? ' best' : r.n < MIN ? ' few' : ''}"><div class="t"><span>${r.k}<small>${r.n}${unit}${r.sub ? `, ${r.sub}` : ''}</small></span><b>${won(r.v)}원</b></div><div class="g"><i style="width:${Math.max(r.v, 0) / top * 100}%"></i></div></div>`).join('')}</div>`;
  }

  // 모든 숫자는 여기서 계산 (화면과 따로 두어 검사하기 쉽게)
  function compute(trips, today, days, kind) {
    const from = days ? ymd(new Date(+new Date(today + 'T12:00') - (days - 1) * 864e5)) : '';
    const K = trips.filter(t => kind === '전체' || t.kind === kind), L = K.filter(t => { const d = workDay(t.t); return d >= from && d <= today; });
    const row = (k, g) => ({ k, n: g.length, v: sum(g) / g.length });
    const hg = group(L, binOf), hours = BINS.filter(b => hg.has(b[1])).map(b => row(b[1], hg.get(b[1])));
    const wg = group(L, t => '일월화수목금토'[new Date(workDay(t.t) + 'T12:00').getDay()]);
    const week = [...'월화수목금토일'].filter(d => wg.has(d)).map(d => { const g = wg.get(d), n = new Set(g.map(t => workDay(t.t))).size; return { k: d + '요일', n, v: sum(g) / n }; });
    const lv = kind === '대리' ? 'spot' : 'city', pg = group(L, t => { const a = area(t.from); return a && a[lv]; });
    const places = [...pg].map(([k, g]) => { const b = [...group(g, binOf)].sort((x, y) => y[1].length - x[1].length)[0]; return { ...row(k, g), sub: g.length >= MIN && b[1].length * 2 > g.length ? `주로 ${b[0]}` : '' }; }).sort((a, b) => b.n - a.n || b.v - a.v);
    const kinds = ['대리', '탁송'].map(k => [k, L.filter(t => t.kind === k)]).filter(x => x[1].length).map(([k, g]) => row(k === '대리' ? '대리운전' : '탁송', g));
    // 이번 달 1일~오늘 과 지난달 같은 날짜까지
    const dd = +today.slice(8), p = new Date(+today.slice(0, 4), +today.slice(5, 7) - 2, 1), pm = ymd(p).slice(0, 7), pd = Math.min(dd, daysIn(p.getFullYear(), p.getMonth() + 1));
    const A = K.filter(t => { const d = workDay(t.t); return d.slice(0, 7) === today.slice(0, 7) && d <= today; }), B = K.filter(t => { const d = workDay(t.t); return d.slice(0, 7) === pm && +d.slice(8) <= pd; });
    const a = { n: A.length, s: sum(A), v: A.length ? sum(A) / A.length : 0 }, b = { n: B.length, s: sum(B), v: B.length ? sum(B) / B.length : 0 };
    return { L, n: L.length, avg: L.length ? sum(L) / L.length : 0, hours, week, places, kinds, noAddr: L.filter(t => !area(t.from)).length, lv,
      month: { a, b, dd, pd, m: +today.slice(5, 7), pm: p.getMonth() + 1, byCount: (a.n - b.n) * b.v, byAvg: (a.v - b.v) * a.n } };
  }

  let days = 30, kind = '전체';
  const card = (h, body, note) => `<div class="card"><h3>${h}</h3>${body}${note ? `<div class="note">${note}</div>` : ''}</div>`;
  function draw() {
    const R = compute(DB.trips, ymd(workToday()), days, kind), box = $('#anaBody');
    chips($('#anaKind'), ['전체', '대리', '탁송'], kind, v => { kind = v; draw(); });
    if (!R.n) { box.innerHTML = card('아직 분석할 기록이 없어요', '<div class="note" style="font-size:16px">콜카드를 캡처해서 콜을 넣으면, 나한테 많이 남는 시간과 동네를 알려 줘요.</div>'); return; }
    const F = [], bh = best(R.hours), bw = best(R.week), bk = best(R.kinds);
    const pOK = R.places.filter(p => p.n >= MIN), pv = pOK.slice().sort((x, y) => y.v - x.v);
    if (bh) F.push(`<b>${bh.k}</b>에 1콜당 제일 많이 남아요<small>평균 ${won(bh.v)}원, ${bh.n}콜</small>`);
    if (bw) F.push(`<b>${bw.k}</b>에 하루 번 돈이 제일 많아요<small>하루 평균 ${won(bw.v)}원, ${bw.n}일 일했어요</small>`);
    if (pOK.length) F.push(`<b>${pOK[0].k}</b>에서 콜을 제일 많이 잡았어요<small>${pOK[0].n}콜${pOK[0].sub ? `, ${pOK[0].sub}` : ''}</small>`);
    if (pv.length >= 2 && pv[0].v >= 1.1 * pv.at(-1).v) F.push(`<b>${pv[0].k}</b> 출발이 제일 많이 남고, <b>${pv.at(-1).k}</b> 출발이 제일 적게 남아요<small>1콜 평균 ${won(pv[0].v)}원, ${won(pv.at(-1).v)}원</small>`);
    if (bk) { const o = R.kinds.find(x => x !== bk); F.push(`1콜에 남는 돈은 <b>${bk.k}</b>이 ${won(bk.v - o.v)}원 더 많아요<small>걸린 시간은 빼고 금액만 비교했어요</small>`); }
    let h = card(`${R.n}콜, 1콜에 평균 ${won(R.avg)}원 남았어요`, F.length ? `<ul class="find">${F.map(x => `<li>${x}</li>`).join('')}</ul>` : `<div class="note" style="font-size:16px">기록이 더 필요해요. 같은 시간이나 같은 동네에서 ${MIN}콜 은 쌓이고 차이가 뚜렷해야 어디가 좋은지 알려 줘요.</div>`);
    const M = R.month, sg = v => `${v < 0 ? '−' : '+'}${won(Math.abs(v))}원`;
    if (M.a.n && M.b.n) {
      const d = M.a.s - M.b.s, why = [];
      if (M.a.n !== M.b.n) why.push(`콜이 ${Math.abs(M.a.n - M.b.n)}건 ${M.a.n > M.b.n ? '늘어서' : '줄어서'} ${sg(M.byCount)}`);
      if (Math.round(M.byAvg)) why.push(`1콜에 남는 돈이 ${M.byAvg > 0 ? '늘어서' : '줄어서'} ${sg(M.byAvg)}`);
      h += card(Math.round(d) ? `지난달보다 ${won(Math.abs(d))}원 ${d > 0 ? '더 벌었어요' : '덜 벌었어요'}` : '지난달과 똑같이 벌었어요',
        `<div class="cmp"><span></span><span class="h">${M.pm}월 1~${M.pd}일</span><span class="h">${M.m}월 1~${M.dd}일</span><span class="k">콜 수</span><span>${M.b.n}콜</span><span class="now">${M.a.n}콜</span><span class="k">1콜 평균</span><span>${won(M.b.v)}</span><span class="now">${won(M.a.v)}</span><span class="k">번 돈</span><span>${won(M.b.s)}</span><span class="now">${won(M.a.s)}</span></div>`, why.length ? why.join('<br>') : '');
    }
    const few = X => X.some(r => r.n < MIN) ? ` 회색은 ${MIN}번이 안 돼서 아직 믿기 어려워요.` : '';
    h += card('시간대별 1콜 평균', bars(R.hours, '콜'), `기록에 적힌 시각으로 나눴어요.${few(R.hours)}`);
    h += card('요일별 하루 평균', bars(R.week, '일'), `그 요일에 일한 날만 세었어요.${few(R.week)}`);
    h += card(R.lv === 'spot' ? '콜을 많이 잡은 동네' : '콜을 많이 잡은 시·군', R.places.length ? bars(R.places.slice(0, 7), '콜') : '<div class="empty">출발지를 넣은 기록이 없어요</div>', `콜이 많은 순서예요. 금액은 1콜에 남는 돈이에요.${R.lv === 'city' ? ' <b>대리</b>를 고르면 동네까지 나와요.' : ''}${R.noAddr ? ` 출발지를 모르는 ${R.noAddr}콜은 뺐어요.` : ''}`);
    box.innerHTML = h + '<div class="note" style="padding:2px 4px 8px">남는 돈은 운행료에서 수수료, 교통비, 도로비를 뺀 금액이에요. 내 폰에 있는 기록으로만 계산하고, 어디에도 보내지 않아요.</div>';
  }
  $('#anaSeg').onclick = e => { const b = e.target.closest('button'); if (!b) return; days = +b.dataset.d; $$('#anaSeg button').forEach(x => x.classList.toggle('on', x === b)); draw(); };
  return { draw, compute, area, left, METRO, CITIES };
})();
