/* =========================================================
 * HIREKOTO MOTION LAB — 評価アプリ本体
 * データはすべて端末内（localStorage）に保存。外部送信なし。
 * ========================================================= */
(function () {
  'use strict';

  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const load = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? d; } catch (e) { return d; } };
  const store = (k, v) => {
    try { localStorage.setItem(k, JSON.stringify(v)); return true; }
    catch (e) { alert('保存できませんでした。端末の保存容量（このアプリの上限は約5MB）がいっぱいの可能性があります。履歴からCSVを書き出し、古い記録を削除してください。'); return false; }
  };
  const T = id => window.TESTS.find(t => t.id === id);
  const num = v => (v === '' || v == null || isNaN(+v)) ? null : +v;
  const fmt = s => (s == null ? '—' : s.toFixed(2));
  // ストップウォッチ表示 mm:ss.00
  const fmtSW = s => { s = Math.max(0, s || 0); const mm = Math.floor(s / 60), ss = s - mm * 60; return `${String(mm).padStart(2, '0')}:${ss.toFixed(2).padStart(5, '0')}`; };
  // 共通のストップウォッチ部品（id: clock / clock-sub / clock-bar）
  const swHTML = (sec, running, label, sub, pct) => `<div class="sw ${running ? 'run' : ''}">
      <div class="swlabel">${running ? '<span class="recdot"></span>計測中・経過時間' : (label || '経過時間')}</div>
      <div id="clock" class="clock ${running ? 'run' : ''}">${fmtSW(sec)}</div>
      <div id="clock-sub" class="small mono muted" style="text-align:center;min-height:1.4em">${sub || ''}</div>
      ${pct != null ? `<div class="progress"><i id="clock-bar" style="width:${Math.min(100, pct)}%"></i></div>` : ''}
    </div>`;
  const fmtMS = s => { s = Math.max(0, Math.floor(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  const today = ts => { const d = new Date(ts); return `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
  const sexLabel = s => s === 'M' ? '男性' : s === 'F' ? '女性' : '';
  const IMG = window.HK_IMG || { dragon: 'assets/dragon.png', bone: 'assets/bone_still.png', boneRun: 'assets/bone_run.gif' };
  const AIDS = ['なし', 'T字杖', '四点杖', '歩行器', 'シルバーカー', '装具', 'その他'];

  const S = {
    view: 'home', testId: null, tab: 'method',
    patient: load('hk_patient', {}),
    records: load('hk_records', []),
    m: null, histPid: null, modal: null, cmp: {},
  };

  // ---------- audio / speech / wake lock ----------
  let actx = null;
  function beep(freq = 880, dur = 0.15, times = 1) {
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      if (actx.state === 'suspended') actx.resume();
      for (let i = 0; i < times; i++) {
        const o = actx.createOscillator(), g = actx.createGain();
        o.frequency.value = freq; o.connect(g); g.connect(actx.destination);
        const st = actx.currentTime + i * (dur + 0.08);
        g.gain.setValueAtTime(0.3, st); g.gain.exponentialRampToValueAtTime(0.001, st + dur);
        o.start(st); o.stop(st + dur + 0.02);
      }
    } catch (e) { /* 音が出せない環境 */ }
  }
  function speak(text) {
    if (!('speechSynthesis' in window)) return;
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'ja-JP'; u.rate = 0.95;
    const v = speechSynthesis.getVoices().find(v => v.lang && v.lang.startsWith('ja'));
    if (v) u.voice = v;
    speechSynthesis.cancel(); speechSynthesis.speak(u);
  }
  let wl = null;
  async function wake(on) {
    try {
      if (on && 'wakeLock' in navigator && !wl) wl = await navigator.wakeLock.request('screen');
      else if (!on && wl) { await wl.release(); wl = null; }
    } catch (e) { /* 非対応 */ }
  }
  function toast(msg) {
    const d = document.createElement('div'); d.className = 'toast'; d.textContent = msg;
    document.body.appendChild(d); setTimeout(() => d.remove(), 2200);
  }

  // ---------- measurement state ----------
  function initM(t) {
    switch (t.kind) {
      case 'timer': return { mode: t.defaultMode || null, adopt: t.adopt || 'best', running: false, t0: 0, steps: 0, aid: 'なし', trials: [] };
      case 'count30': return { phase: 'ready', count: 0, t0: 0, half: false, arms: false };
      case 'sixmwt': return { phase: 'pre', L: 30, laps: 0, t0: 0, voice: true, spoken: {}, rests: [], resting: null, extra: '', pre: {}, post: {}, stopped: null, aid: 'なし', o2: '', elapsed: 0 };
      case 'sls': return { cap: 60, side: 'R', running: false, t0: 0, trials: { R: [], L: [] } };
      case 'fbs': return { scores: Array(14).fill(null), active: null, tStart: 0, el: {}, beeped: false };
      case 'gait': return { phase: 'pre', note: '', frames: null, result: null, analyzing: false };
      case 'cog': return { sc: t.items.map(() => ({})), series: 0, ver: (t.versions || [{}])[0].id || null, note: '', edu: null, veg: 0, vegRun: false, vegLast: 0, vegDone: false, beeped: false };
      case 'rom': return { phase: 'pre', motion: 'flex', side: 'R', type: 'active', method: 'camera', trials: [], recording: false, peak: null, pain: '', arc: '' };
    }
    return {};
  }

  // ---------- records ----------
  function patientRecs(pid, testId) {
    return S.records.filter(r => r.pid === pid && (!testId || r.test === testId)).sort((a, b) => b.ts - a.ts);
  }
  function lastRec(testId) { return S.patient.id ? patientRecs(S.patient.id, testId)[0] : null; }
  function saveRecord(rec) {
    if (!S.patient.id) { toast('先に患者IDを入力してください'); openPatient(); return false; }
    const p = S.patient;
    S.records.push(Object.assign({ id: Date.now() + '-' + Math.random().toString(36).slice(2, 7), ts: Date.now(), pid: p.id, age: p.age || null, sex: p.sex || '' }, rec));
    store('hk_records', S.records);
    toast('保存しました（端末内）');
    return true;
  }
  function prevCompare(t, mode, value, higherBetter) {
    if (!S.patient.id || value == null) return '';
    const prev = patientRecs(S.patient.id, t.id).find(r => (r.mode || null) === (mode || null));
    if (!prev || prev.value == null) return '';
    const d = value - prev.value;
    const better = higherBetter ? d > 0 : d < 0;
    const col = Math.abs(d) < 1e-9 ? 'var(--muted)' : better ? 'var(--green)' : 'var(--red)';
    const dp = prev.unit === 'm/s' ? 2 : prev.unit === '回' || prev.unit === '点' || prev.unit === 'm' ? 0 : 2;
    return `<div class="small" style="margin-top:6px">前回（${today(prev.ts)}）: ${esc(prev.text)} → <b style="color:${col}">${d > 0 ? '+' : ''}${d.toFixed(dp)} ${prev.unit}</b></div>`;
  }
  function flagsHTML(fl) { return fl.length ? `<ul class="flags">${fl.map(f => `<li class="${f.level}">${f.text}</li>`).join('')}</ul>` : ''; }

  // ======================================================
  // views
  // ======================================================
  function renderTop() {
    const p = S.patient;
    $('#top').innerHTML = `
      <div class="brand"><img src="${IMG.dragon}" alt="ひれまる"><div>MOTION LAB<small>HIREKOTO · REHAB</small></div></div>
      <div class="sp"></div>
      <button class="navbtn ${S.view !== 'history' ? 'on' : ''}" data-act="home">評価テスト</button>
      <button class="navbtn ${S.view === 'history' ? 'on' : ''}" data-act="history">履歴</button>
      <button class="pchip" data-act="patient">${p.id ? `患者 <b class="mono">${esc(p.id)}</b> ${p.age ? p.age + '歳' : ''} ${sexLabel(p.sex)}` : '患者を設定'}</button>`;
  }

  function render() {
    renderTop();
    let h = '';
    if (S.view === 'home') h = vHome();
    else if (S.view === 'test') h = vTest();
    else if (S.view === 'history') h = vHistory();
    $('#main').innerHTML = h;
    $('#modal').innerHTML = S.modal === 'patient' ? vPatientModal() : '';
    mountCam(); mountCmp();
    startTick();
  }

  // ---------- home ----------
  function vHome() {
    const p = S.patient;
    return `
      <div class="hero">
        <img src="${IMG.dragon}" alt="ひれまる">
        <div style="flex:1">
          <h1>評価テストを選んでください</h1>
          <p>${p.id ? `患者 <b class="mono">${esc(p.id)}</b>　${p.age ? p.age + '歳' : ''} ${sexLabel(p.sex)}` : 'まず患者情報（匿名ID・年齢・性別）を入力すると、基準値と比べられます。'}</p>
        </div>
        <button class="btn pri" data-act="patient">${p.id ? '患者を変更' : '患者情報を入力'}</button>
      </div>
      <div class="label">Assessment Menu</div>
      <div class="tgrid">
        ${window.TESTS.map(t => {
          const last = lastRec(t.id);
          return `<button class="tcard c-${t.color}" data-act="open" data-id="${t.id}">
            <div class="cat">${t.category}</div><div class="ab">${t.short}</div><div class="nm">${t.name}</div>
            ${last ? `<div class="last">前回 ${esc(last.text)}</div>` : ''}</button>`;
        }).join('')}
      </div>
      <div class="navi k" style="margin-top:22px;justify-content:flex-end">
        <div class="bubble mg" style="max-width:640px"><small>KOTONE · TIP</small>各テストの「方法」タブで、正しい手順と教示を確認してから測定しましょう。結果はこの端末の中だけに保存されます。氏名は入力せず、匿名IDを使ってください。</div>
        <img src="${IMG.bone}" alt="ことね">
      </div>`;
  }

  // ---------- test ----------
  function vTest() {
    const t = T(S.testId);
    const tabs = [['method', '方法'], ['measure', '測定'], ...(t.kind === 'rom' || t.kind === 'gait' ? [['compare', '介入前後の比較']] : []), ['interp', '基準値・解釈'], ['refs', '出典']];
    const body = S.tab === 'method' ? tMethod(t) : S.tab === 'measure' ? tMeasure(t) : S.tab === 'compare' ? tCompare(t) : S.tab === 'interp' ? tInterp(t) : tRefs(t);
    return `<div class="c-${t.color}">
      <div class="thead"><button class="btn sm noprint" data-act="home">← 一覧</button>
        <div><h2>${t.name}</h2><div class="en">${t.short} · ${t.en}</div></div></div>
      <div class="tabs">${tabs.map(([k, l]) => `<button class="tab ${S.tab === k ? 'on' : ''}" data-act="tab" data-tab="${k}">${l}</button>`).join('')}</div>
      ${body}</div>`;
  }

  const list = (a, tag = 'ul') => `<${tag}>${a.map(x => `<li>${x}</li>`).join('')}</${tag}>`;

  function tMethod(t) {
    return `
      <div class="navi"><img src="${IMG.dragon}" alt="ひれまる"><div class="bubble"><small>HIREMARU · NAVI</small>${t.purpose}</div></div>
      <div class="cols">
        <div>
          <div class="card sec"><h4>準備するもの・環境</h4>${list(t.equipment)}</div>
          <div class="card sec"><h4>開始肢位・セッティング</h4>${list(t.setup)}</div>
          <div class="card sec"><h4>教示（毎回同じ言い方で）</h4><div class="quote">${t.instruction}</div></div>
          <div class="card sec"><h4>手順</h4>${list(t.procedure, 'ol')}</div>
          ${t.encouragement ? `<div class="card sec"><h4>標準の声かけ（これ以外の励ましはしない）</h4>${t.encouragement.map(e => `<div class="encour"><span class="t">${fmtMS(e.at)}</span>${e.text}</div>`).join('')}</div>` : ''}
          ${t.kind === 'fbs' ? `<div class="card sec"><h4>14項目</h4><ol>${t.items.map(i => `<li>${i.title}</li>`).join('')}</ol></div>` : ''}
          ${t.kind === 'cog' ? `<div class="card sec"><h4>${t.items.length}項目（満点 ${t.max}点）</h4><ol>${t.items.map(i => `<li>${i.title}（${cogItemMax(i)}点）</li>`).join('')}</ol></div>` : ''}
        </div>
        <div>
          <div class="card sec"><h4>終了の条件</h4>${list(t.end)}</div>
          <div class="card sec"><h4>試行回数・採用値</h4><div>${t.trials}</div></div>
          <div class="warnbox sec"><h4>安全管理・注意点</h4>${list(t.safety)}</div>
          ${t.camera ? `<div class="card sec"><h4>カメラの設置（動画解析用・予定）</h4><div class="small">${t.camera}</div></div>` : ''}
          ${t.copyrightNote ? `<div class="warnbox sec"><h4>検査用紙について</h4><div class="small">${t.copyrightNote}</div></div>` : ''}
          <button class="btn pri" style="width:100%;margin-top:6px" data-act="tab" data-tab="measure">測定へ進む →</button>
        </div>
      </div>`;
  }

  function tInterp(t) {
    const crit = (window.TEST_CRITERIA || {})[t.id] || [];
    const recs = S.patient.id ? patientRecs(S.patient.id, t.id) : [];
    return `<div class="cols">
      <div>
        <div class="card sec"><h4>判定の目安</h4>${list(crit)}</div>
        ${t.normsTable ? `<div class="card sec"><h4>基準値</h4><table class="norm"><tr>${t.normsTable.head.map(h => `<th>${h}</th>`).join('')}</tr>
          ${t.normsTable.rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</table>
          <div class="small muted" style="margin-top:6px">${t.normsTable.caption}</div></div>` : ''}
        <div class="card sec small muted">カットオフ値は対象集団（地域在住高齢者、脳卒中、施設入所者など）で異なります。結果は評価の補助として使い、臨床所見と合わせて判断してください。</div>
      </div>
      <div>
        <div class="card sec"><h4>この患者の記録</h4>
          ${!S.patient.id ? '<div class="muted small">患者を設定すると、過去の記録が表示されます。</div>' :
            recs.length ? `${spark(recs.slice().reverse())}<table class="hist">${recs.map(r => `<tr><td>${today(r.ts)}</td><td><b>${esc(r.text)}</b></td></tr>`).join('')}</table>` :
            '<div class="muted small">まだ記録がありません。</div>'}
        </div>
      </div></div>`;
  }

  function tRefs(t) {
    return `<div class="card sec"><h4>出典・参考資料</h4><ol class="refs">${t.refs.map(r => `<li>${esc(r.t)}${r.u ? `<br><a href="${r.u}" target="_blank" rel="noopener">${esc(r.u)}</a>` : ''}</li>`).join('')}</ol></div>
      <div class="card sec small muted">このアプリの手順と基準値は、上の文献と公的マニュアルを要約したものです。施設で定めた手順書がある場合は、そちらを優先してください。このアプリは医療機器ではありません。</div>`;
  }

  function tMeasure(t) {
    switch (t.kind) {
      case 'timer': return mTimer(t);
      case 'count30': return mCount30(t);
      case 'sixmwt': return m6MWT(t);
      case 'sls': return mSLS(t);
      case 'fbs': return mFBS(t);
      case 'cog': return mCog(t);
      case 'rom': return mROM(t);
      case 'gait': return mGait(t);
    }
    return '';
  }

  // ---------- timer tests (5xSTS, TUG, 5m, 10m) ----------
  function mTimer(t) {
    const m = S.m;
    const modeLabel = id => (t.modes || []).find(o => o.id === id)?.label || '';
    const seg = t.modes && t.modes.length === 1 ? `<span class="pchip cond">条件: <b>${t.modes[0].label}</b>（院内標準）</span>` : t.modes ? `<div class="seg">${t.modes.map(o => `<button class="${m.mode === o.id ? 'on' : ''}" data-act="mode" data-v="${o.id}" ${m.running ? 'disabled' : ''}>${o.label}</button>`).join('')}</div>` : '';
    const aid = (t.walk || t.id === 'tug') ? `<label class="aidsel"><span>歩行補助具</span><select class="in" style="width:auto" data-bind="aid">${AIDS.map(a => `<option ${m.aid === a ? 'selected' : ''}>${a}</option>`).join('')}</select></label>` : '';
    const groups = t.modes ? t.modes.map(o => o.id) : [null];
    const results = groups.map(g => {
      const tr = m.trials.filter(x => x.mode === g);
      if (!tr.length) return '';
      const times = tr.map(x => x.time);
      const adopted = m.adopt === 'mean' ? times.reduce((a, b) => a + b, 0) / times.length : Math.min(...times);
      const speed = t.walk ? t.distance / adopted : null;
      const fl = t.interpret(adopted, S.patient, g);
      const stepsTr = tr.filter(x => x.steps > 0);
      let gaitExtra = '';
      if (t.walk && stepsTr.length) {
        const cad = stepsTr.map(x => x.steps / x.time * 60), sl = stepsTr.map(x => t.distance / x.steps);
        const avg = a => a.reduce((p, c) => p + c, 0) / a.length;
        gaitExtra = `<div class="grid2" style="margin-top:8px"><div class="card"><div class="small muted">ケイデンス</div><b class="mono">${avg(cad).toFixed(1)} 歩/分</b></div><div class="card"><div class="small muted">平均歩幅</div><b class="mono">${(avg(sl) * 100).toFixed(1)} cm</b></div></div>`;
      }
      return `<div class="result" style="margin-top:12px">
        <div class="small muted">${g ? modeLabel(g) + ' · ' : ''}${m.adopt === 'mean' ? '平均' : '最良値'}（${tr.length}回）</div>
        <div class="val">${fmt(adopted)}<small> 秒</small>${t.walk ? `　<span style="color:var(--green)">${speed.toFixed(2)}</span><small> m/s</small>` : ''}</div>
        ${prevCompare(t, g, t.walk ? speed : adopted, !!t.walk)}
        ${gaitExtra}${flagsHTML(fl)}
        <button class="btn mg" style="margin-top:10px;width:100%" data-act="tsave" data-mode="${g || ''}">この結果を保存</button></div>`;
    }).join('');

    return `<div class="cols">
      <div class="card">
        <div class="row" style="justify-content:space-between">${seg}${aid}</div>
        ${swHTML(m.running ? (performance.now() - m.t0) / 1000 : (m.trials.length ? m.trials[m.trials.length - 1].time : 0), m.running, m.trials.length ? '直前の計測' : '経過時間')}
        <button class="bigbtn ${m.running ? 'stop' : ''}" data-act="${m.running ? 'tstop' : 'tstart'}">${m.running ? '■ ストップ' : '▶ スタート'}</button>
        ${t.walk ? `<button class="btn" style="width:100%;margin-top:10px;min-height:64px;font-size:20px" data-act="step">👣 歩数 +1　<b id="steps" class="mono">${m.steps}</b></button>
          <div class="small muted" style="margin-top:4px">測定区間内の歩数を数えると、ケイデンスと歩幅を計算します（あとで表の中で修正できます）。</div>` : ''}
        <div class="small muted" style="margin-top:10px">${t.id === 'tug' ? '「はい」の合図でスタートを押し、背中が背もたれについたらストップ。' : t.walk ? '足が開始線を越えたらスタート、終了線を越えたらストップ。' : '「はい」の合図でスタートを押し、5回目の着座でストップ。'}</div>
      </div>
      <div>
        <div class="card">
          <div class="row" style="justify-content:space-between"><b>試行の記録</b>
            <div class="seg"><button class="${m.adopt === 'best' ? 'on' : ''}" data-act="adopt" data-v="best">最良値</button><button class="${m.adopt === 'mean' ? 'on' : ''}" data-act="adopt" data-v="mean">平均</button></div></div>
          ${m.trials.length ? `<table class="trials"><tr><th>#</th>${t.modes ? '<th>条件</th>' : ''}<th>時間</th>${t.walk ? '<th>速度</th><th>歩数</th>' : ''}${aid ? '<th>補助具</th>' : ''}<th></th></tr>
            ${m.trials.map((x, i) => `<tr><td>${i + 1}</td>${t.modes ? `<td>${modeLabel(x.mode)}</td>` : ''}<td class="mono">${fmt(x.time)} s</td>
              ${t.walk ? `<td class="mono">${(t.distance / x.time).toFixed(2)}</td><td><input class="in" style="width:80px;min-height:36px" type="number" inputmode="numeric" value="${x.steps || ''}" data-bind="trials.${i}.steps" data-num="1"></td>` : ''}
              ${aid ? `<td class="small">${esc(x.aid)}</td>` : ''}<td><button class="btn sm danger" data-act="tdel" data-i="${i}">削除</button></td></tr>`).join('')}</table>` :
            '<div class="muted small" style="margin-top:8px">まだ試行がありません。練習の後で計測してください。</div>'}
        </div>
        ${results}
      </div></div>`;
  }

  // ---------- CS-30 ----------
  function mCount30(t) {
    const m = S.m;
    const total = m.count + (m.half ? 1 : 0);
    const fl = m.phase === 'done' ? t.interpret(total, S.patient) : [];
    return `<div class="cols">
      <div class="card">
        ${(() => { const el = m.phase === 'count' ? Math.min(30, (performance.now() - m.t0) / 1000) : m.phase === 'done' ? 30 : 0;
          return swHTML(el, m.phase === 'count', m.phase === 'done' ? '30秒終了' : '経過時間', `残り ${(30 - el).toFixed(1)} 秒`, el / 30 * 100); })()}
        ${m.phase === 'ready' ? `<button class="bigbtn" data-act="cstart">▶ スタート（30秒）</button>
          <div class="small muted" style="margin-top:10px">「はい」の合図と同時にスタート。30秒で音が鳴って自動で終了します。</div>` : ''}
        ${m.phase === 'count' ? `<button class="bigbtn" style="min-height:240px" data-act="cinc"><div class="counter" id="ccount">${m.count}</div>立ち上がるたびにタップ</button>
          <div class="row" style="margin-top:10px"><button class="btn" data-act="cdec">−1 修正</button><button class="btn danger" data-act="creset">中止</button></div>` : ''}
        ${m.phase === 'done' ? `<div class="counter">${total}<span style="font-size:30px;color:var(--muted)"> 回</span></div>
          <div class="row" style="justify-content:center"><button class="btn sm" data-act="cdec">−1</button><button class="btn sm" data-act="cinc2">+1</button></div>
          <label class="row" style="margin-top:12px"><input type="checkbox" data-bind="half" ${m.half ? 'checked' : ''} style="width:24px;height:24px"> 30秒の時点で半分以上立ち上がっていた（+1回）</label>
          <label class="row" style="margin-top:6px"><input type="checkbox" data-bind="arms" ${m.arms ? 'checked' : ''} style="width:24px;height:24px"> 上肢を使った（標準の方法ではないので参考値）</label>
          <button class="btn" style="margin-top:12px" data-act="creset">もう一度測る</button>` : ''}
      </div>
      <div>${m.phase === 'done' ? `<div class="result"><div class="small muted">結果</div><div class="val">${total}<small> 回 / 30秒</small></div>
          ${prevCompare(t, null, total, true)}${flagsHTML(fl)}
          <button class="btn mg" style="margin-top:10px;width:100%" data-act="csave">この結果を保存</button></div>` :
        `<div class="navi"><img src="${IMG.dragon}" alt=""><div class="bubble"><small>HIREMARU · CHECK</small>椅子は壁につけた？腕は胸の前で組んだ？　立ったときに膝と腰が伸び切っているかを見て数えよう！</div></div>`}</div>
    </div>`;
  }

  // ---------- 6MWT ----------
  function vitals(key, d) {
    const v = S.m[key];
    const f = (k, l, ph) => `<div class="field"><label>${l}</label><input class="in" type="number" inputmode="decimal" placeholder="${ph}" value="${v[k] ?? ''}" data-bind="${key}.${k}" data-num="1"></div>`;
    return `<div class="grid3">${f('hr', '心拍数 (拍/分)', '例 78')}${f('spo2', 'SpO2 (%)', '例 97')}${f('sbp', '収縮期血圧', '例 128')}${f('dbp', '拡張期血圧', '例 76')}${f('dysp', '呼吸困難 Borg (0-10)', '例 0.5')}${f('fat', '下肢疲労 Borg (0-10)', '例 1')}</div>${d || ''}`;
  }
  function m6MWT(t) {
    const m = S.m, p = S.patient;
    if (m.phase === 'pre') {
      const pre = m.pre;
      const ci = [];
      if (pre.hr > 120) ci.push('安静時の心拍数が120拍/分を超えている（相対的禁忌）');
      if (pre.sbp > 180) ci.push('収縮期血圧が180mmHgを超えている（相対的禁忌）');
      if (pre.dbp > 100) ci.push('拡張期血圧が100mmHgを超えている（相対的禁忌）');
      if (pre.spo2 && pre.spo2 < 88) ci.push('安静時のSpO2が低い。主治医の指示（酸素など）を確認する');
      return `<div class="cols"><div>
        <div class="card sec"><h4>コース設定</h4>
          <div class="row"><div class="seg">${[30, 20, 15, 10].map(L => `<button class="${m.L === L ? 'on' : ''}" data-act="six-L" data-v="${L}">${L}m</button>`).join('')}</div>
          <span class="small muted">片道の距離（ATSの推奨は30m）</span></div>
          ${m.L !== 30 ? '<div class="small" style="color:var(--yellow);margin-top:6px">30m未満のコースでは距離が短くなる傾向があります。30mの予測値や、他の施設の結果とは比べにくくなります。</div>' : ''}
          <div class="grid2" style="margin-top:10px"><div class="field"><label>歩行補助具</label><select class="in" data-bind="aid">${AIDS.map(a => `<option ${m.aid === a ? 'selected' : ''}>${a}</option>`).join('')}</select></div>
            <div class="field"><label>酸素（L/分・方法）</label><input class="in" value="${esc(m.o2)}" placeholder="なし" data-bind="o2"></div></div>
          <label class="row" style="margin-top:10px"><input type="checkbox" data-bind="voice" ${m.voice ? 'checked' : ''} style="width:24px;height:24px"> 標準の声かけを端末が音声で読み上げる</label>
        </div>
        <div class="card sec"><h4>開始前のバイタル（10分以上座って休んだ後）</h4>${vitals('pre')}</div>
        ${ci.length ? `<div class="warnbox sec"><h4>確認してください</h4>${list(ci)}</div>` : ''}
        </div><div>
        <div class="card sec"><h4>予測値の計算に使う情報</h4>
          <div class="small">${p.age && p.sex && p.height && p.weight ? `${p.age}歳 ${sexLabel(p.sex)} ${p.height}cm ${p.weight}kg → 予測値 <b>${Math.round(window.predict6MWD(p).pred)} m</b>` : '患者情報に年齢、性別、身長、体重を入力すると、予測値を計算できます。'}</div>
          <button class="btn sm" style="margin-top:8px" data-act="patient">患者情報を編集</button></div>
        <div class="navi"><img src="${IMG.dragon}" alt=""><div class="bubble"><small>HIREMARU · CHECK</small>ウォーミングアップはなし！教示を読んだら、スタートラインで「はい、スタート」。検者は一緒に歩かないよ。</div></div>
        <button class="bigbtn" data-act="six-start">▶ 6分間歩行スタート</button>
      </div></div>`;
    }
    if (m.phase === 'run') {
      const dist = m.laps * m.L * 2;
      const elNow = (performance.now() - m.t0) / 1000;
      return `<div class="cols"><div class="card">
          ${m.resting != null ? '<div class="mono" style="color:var(--yellow);text-align:center">休憩中（タイマーは止めない）</div>' : ''}
          ${swHTML(Math.min(elNow, 360), true, '', `残り ${fmtMS(Math.ceil(Math.max(0, 360 - elNow)))}`, elNow / 3.6)}
          <button class="bigbtn" style="min-height:200px;margin-top:14px" data-act="lap">往復 +1<div style="font-size:18px;color:var(--muted);margin-top:6px"><span class="mono">${m.laps}</span> 往復 ＝ <b class="mono" style="color:#fff">${dist} m</b></div></button>
          <div class="row" style="margin-top:10px">
            <button class="btn" data-act="lapundo">往復 −1</button>
            <button class="btn" data-act="six-rest">${m.resting != null ? '歩行再開' : '立ち止まった（休憩）'}</button>
            <button class="btn danger" data-act="six-abort">中止する</button>
          </div>
          <div class="small muted" style="margin-top:6px">1往復＝${m.L * 2}m（片道${m.L}m）。スタートラインに戻ってきたらタップ。</div>
        </div>
        <div class="card"><h4 style="margin:0 0 8px">声かけ（${m.voice ? '音声で読み上げる' : '音声オフ'}）</h4>
          ${t.encouragement.map(e => `<div class="encour" data-at="${e.at}"><span class="t">${fmtMS(e.at)}</span>${e.text}</div>`).join('')}
          ${m.rests.length ? `<div class="small muted" style="margin-top:8px">休憩: ${m.rests.map(r => `${fmtMS(r.s)}〜${r.e != null ? fmtMS(r.e) : ''}`).join(', ')}</div>` : ''}
        </div></div>`;
    }
    // post
    const extra = num(m.extra) || 0;
    const dist = m.laps * m.L * 2 + extra;
    const pred = window.predict6MWD(p);
    const fl = t.interpret(dist, p, { pred: m.L === 30 ? pred : null });
    if (m.L !== 30) fl.unshift({ level: 'warn', text: `${m.L}mコースのため、30mコースの予測値とは比べていません` });
    if (num(m.post.spo2) != null && num(m.post.spo2) < 88) fl.push({ level: 'warn', text: `終了時のSpO2が ${m.post.spo2}%（運動による低酸素血症の可能性）` });
    return `<div class="cols"><div>
        <div class="card sec"><h4>${m.stopped ? `途中で中止（${fmtMS(m.elapsed)}）理由: ${esc(m.stopped)}` : '6分間が終了しました'}</h4>
          <div class="grid2"><div class="field"><label>往復の回数</label><input class="in" type="number" inputmode="numeric" value="${m.laps}" data-bind="laps" data-num="1" data-rerender="1"></div>
          <div class="field"><label>最後の端数の距離 (m)</label><input class="in" type="number" inputmode="decimal" value="${esc(m.extra)}" placeholder="0" data-bind="extra" data-rerender="1"></div></div></div>
        <div class="card sec"><h4>終了直後のバイタル</h4>${vitals('post')}</div>
      </div><div>
        <div class="result"><div class="small muted">6分間歩行距離（6MWD）</div><div class="val">${dist}<small> m</small></div>
          ${prevCompare(t, null, dist, true)}${flagsHTML(fl)}
          <button class="btn mg" style="margin-top:10px;width:100%" data-act="six-save">この結果を保存</button></div>
        <button class="btn" style="margin-top:10px" data-act="six-reset">最初からやり直す</button>
      </div></div>`;
  }

  // ---------- 片脚立位 ----------
  function mSLS(t) {
    const m = S.m;
    const best = s => m.trials[s].length ? Math.max(...m.trials[s].map(x => x.time)) : null;
    const bR = best('R'), bL = best('L');
    const side = s => s === 'R' ? '右脚で支持' : '左脚で支持';
    const res = s => {
      const b = best(s); if (b == null) return '';
      return `<div class="card" style="margin-top:10px"><div class="small muted">${side(s)}（最良値）</div><div class="val mono" style="font-size:34px;font-weight:800">${b.toFixed(2)}<small style="font-size:16px;color:var(--muted)"> 秒</small></div>${flagsHTML(t.interpret(b))}</div>`;
    };
    return `<div class="cols">
      <div class="card">
        <div class="row" style="justify-content:space-between">
          <div class="seg">${['R', 'L'].map(s => `<button class="${m.side === s ? 'on' : ''}" data-act="sls-side" data-v="${s}" ${m.running ? 'disabled' : ''}>${side(s)}</button>`).join('')}</div>
          <span class="pchip">上限 <b>60秒</b>（院内標準）</span>
        </div>
        ${(() => { const last = m.trials[m.side][m.trials[m.side].length - 1]; const el = m.running ? (performance.now() - m.t0) / 1000 : (last ? last.time : 0);
          return swHTML(el, m.running, last && !m.running ? '直前の計測' : '経過時間', `上限 ${m.cap}秒まで あと ${Math.max(0, m.cap - el).toFixed(1)} 秒`, el / m.cap * 100); })()}
        <button class="bigbtn ${m.running ? 'stop' : ''}" data-act="${m.running ? 'sls-stop' : 'sls-start'}">${m.running ? '■ ストップ（足がついた）' : '▶ スタート（足が離れた）'}</button>
        <div class="small muted" style="margin-top:10px">上げた足が床につく、支持脚がずれる、手が腰から離れる、体が何かに触れる、のいずれかでストップ。上限時間に達すると自動で止まります。</div>
      </div>
      <div>
        <div class="card"><b>試行の記録（左右それぞれ2回）</b>
          <table class="trials"><tr><th>支持脚</th><th>1回目</th><th>2回目</th><th>3回目以降</th></tr>
          ${['R', 'L'].map(s => `<tr><td>${s === 'R' ? '右' : '左'}</td>${[0, 1].map(i => `<td class="mono">${m.trials[s][i] ? m.trials[s][i].time.toFixed(2) + (m.trials[s][i].capped ? '▲' : '') : '—'}</td>`).join('')}<td class="mono small">${m.trials[s].slice(2).map(x => x.time.toFixed(1)).join(', ') || '—'}</td></tr>`).join('')}
          </table>
          <div class="row" style="margin-top:8px"><button class="btn sm danger" data-act="sls-undo">直前の試行を削除</button><span class="small muted">▲＝上限時間に到達</span></div>
        </div>
        ${res('R')}${res('L')}
        ${bR != null || bL != null ? `${prevCompare(t, null, Math.max(bR ?? 0, bL ?? 0), true)}<button class="btn mg" style="margin-top:10px;width:100%" data-act="sls-save">この結果を保存</button>` : ''}
      </div></div>`;
  }

  // ---------- FBS ----------
  function mFBS(t) {
    const m = S.m;
    const tot = m.scores.reduce((a, b) => a + (b ?? 0), 0);
    const done = m.scores.filter(s => s != null).length;
    const fl = done === 14 ? t.interpret(tot) : [];
    return `
      ${t.items.map((it, i) => {
        const hasT = it.timer || it.stopwatch;
        const el = m.active === i ? null : m.el[i];
        return `<div class="fitem ${m.scores[i] != null ? 'scored' : ''}">
          <h5><span class="no">${it.n}</span>${it.title}
            ${hasT ? `<span class="minitimer"><span id="ft-${i}" class="mono ${m.active === i ? 'swrun' : ''}">${m.active === i ? fmtSW((performance.now() - m.tStart) / 1000) : fmtSW(el || 0)}</span>${it.timer ? `<span class="muted small">/ ${it.timer}s</span>` : ''}
              <button class="btn sm ${m.active === i ? 'mg' : ''}" data-act="ftimer" data-i="${i}">${m.active === i ? '■' : '▶'}</button></span>` : ''}</h5>
          <div class="ins">${it.instr}</div>
          <div class="scores">${[4, 3, 2, 1, 0].map(s => `<button class="sbtn ${m.scores[i] === s ? 'on' : ''}" data-act="fscore" data-i="${i}" data-s="${s}"><b>${s}</b>${it.c[s]}</button>`).join('')}</div>
        </div>`;
      }).join('')}
      ${done === 14 ? `<div class="result" style="margin-bottom:14px"><div class="small muted">合計</div><div class="val">${tot}<small> / 56点</small></div>${prevCompare(t, null, tot, true)}${flagsHTML(fl)}</div>` : ''}
      <div class="fbsbar"><div><div class="small muted">合計（採点済み ${done}/14）</div><div class="tot">${tot}<span class="small muted"> / 56</span></div></div>
        <div style="flex:1"></div>
        <button class="btn" data-act="freset">リセット</button>
        <button class="btn mg" data-act="fsave" ${done < 14 ? 'disabled' : ''}>結果を保存</button></div>`;
  }


  // ---------- 認知機能検査（HDS-R / MMSE-J） ----------
  function cogItemMax(it) { return it.veg ? 5 : it.parts.reduce((a, p) => a + Math.max(...p.o.map(o => o[0])), 0); }
  function vegScore(n) { return n <= 5 ? 0 : Math.min(5, n - 5); }
  function cogItemScore(t, m, i) {
    const it = t.items[i];
    if (it.veg) return m.vegDone ? vegScore(m.veg) : null;
    const r = m.sc[i];
    if (!it.parts.every((p, k) => r[k] != null)) return null;
    return it.parts.reduce((a, p, k) => a + r[k], 0);
  }
  function cogTotals(t, m) {
    const sc = t.items.map((_, i) => cogItemScore(t, m, i));
    return { sc, tot: sc.reduce((a, b) => a + (b ?? 0), 0), done: sc.filter(v => v != null).length };
  }
  function mCog(t) {
    const m = S.m, { sc, tot, done } = cogTotals(t, m), n = t.items.length;
    const words = t.series ? t.series[m.series] : null;
    const fl = done === n ? t.interpret(tot).concat(t.subNotes ? t.subNotes(m) : []) : [];
    const verLabel = t.versions ? (t.versions.find(v => v.id === m.ver) || {}).label : '';
    const items = t.items.map((it, i) => {
      const s = sc[i];
      let body = '';
      if (it.veg) {
        const el = m.vegRun ? (performance.now() - m.vegLast) / 1000 : 0;
        body = `<div class="vegbox">
          <div class="vegcount"><span class="small muted">答えた数</span><b class="mono" id="veg-n">${m.veg}</b><span class="small muted">個 → <b style="color:var(--violet)">${vegScore(m.veg)}点</b></span></div>
          <div class="vegbtns">
            <button class="btn" data-act="veg-dec" ${m.veg <= 0 ? 'disabled' : ''}>−1</button>
            <button class="bigbtn vegplus" data-act="veg-inc">＋1　言えた</button>
          </div>
          <div class="vegtimer"><span class="small muted">最後の回答から</span>
            <span class="mono ${m.vegRun ? 'swrun' : ''}" id="veg-t">${fmtSW(el)}</span><span class="small muted">/ 10s</span>
            ${m.vegRun ? `<button class="btn sm mg" data-act="veg-stop">■ 打ち切り（採点）</button>` : `<button class="btn sm" data-act="veg-start">▶ 計時スタート</button>${!m.vegDone ? `<button class="btn sm" data-act="veg-done">採点する</button>` : ''}`}
          </div></div>`;
      } else {
        body = it.parts.map((p, k) => {
          const lab = p.w != null ? `${'abc'[p.w]}) ${words[p.w]}${p.hint ? `<span class="muted small">（${p.hint}）</span>` : ''}` : p.l;
          const locked = it.stopIfFirstFail && k > 0 && m.sc[i][0] === 0;
          return `<div class="cpart"><span class="pl">${lab}</span><div class="copts">${p.o.map(([v, l]) => `<button class="copt ${m.sc[i][k] === v ? 'on' : ''}" data-act="cog-pick" data-i="${i}" data-k="${k}" data-v="${v}" ${locked && v !== 0 ? 'disabled' : ''}><b>${v}</b>${l !== String(v) ? `<span>${l}</span>` : ''}</button>`).join('')}</div>${locked ? '<span class="small muted">打ち切り</span>' : ''}</div>`;
        }).join('');
      }
      const pick = it.seriesPick ? `<div class="seg" style="margin:6px 0">${t.series.map((w, k) => `<button class="${m.series === k ? 'on' : ''}" data-act="cog-series" data-v="${k}">系列${k + 1}: ${w.join('・')}</button>`).join('')}</div>`
        : it.verPick ? `<div class="seg" style="margin:6px 0">${t.versions.map(v => `<button class="${m.ver === v.id ? 'on' : ''}" data-act="cog-ver" data-v="${v.id}">${v.label}</button>`).join('')}</div>` : '';
      return `<div class="fitem cog ${s != null ? 'scored' : ''}">
        <h5><span class="no">${it.n}</span>${it.title}<span class="cmax mono">${s != null ? s : '–'} / ${cogItemMax(it)}</span></h5>
        ${it.instr ? `<div class="ins">${it.instr}</div>` : ''}
        ${it.note ? `<div class="small muted" style="margin:-4px 0 8px">${it.note}</div>` : ''}
        ${pick}${body}</div>`;
    }).join('');
    return `
      ${t.copyrightNote ? `<div class="navi"><img src="${IMG.dragon}" alt="ひれまる"><div class="bubble"><small>HIREMARU · NOTE</small>${t.copyrightNote}</div></div>` : ''}
      <div class="card" style="margin-bottom:12px"><div class="row" style="gap:12px;flex-wrap:wrap">
        ${t.id === 'mmsej' ? `<label class="aidsel"><span>教育年数</span><input class="in" style="width:90px" type="number" inputmode="numeric" min="0" max="30" placeholder="年" value="${m.edu ?? ''}" data-bind="edu" data-num="1"></label>` : ''}
        <input class="in" style="flex:1;min-width:200px" placeholder="検査時の状態メモ（例: 難聴あり・補聴器使用、眼鏡なし）" value="${esc(m.note)}" data-bind="note"></div></div>
      ${items}
      ${done === n ? `<div class="result" style="margin-bottom:14px"><div class="small muted">合計</div><div class="val">${tot}<small> / ${t.max}点</small></div>${prevCompare(t, t.versions ? m.ver : null, tot, true)}${flagsHTML(fl)}</div>` : ''}
      <div class="fbsbar"><div><div class="small muted">合計（採点済み ${done}/${n}）</div><div class="tot cogtot">${tot}<span class="small muted"> / ${t.max}</span></div></div>
        <div style="flex:1"></div>
        <button class="btn" data-act="cog-reset">リセット</button>
        <button class="btn mg" data-act="cog-save" ${done < n ? 'disabled' : ''}>結果を保存</button></div>`;
  }

  // ---------- history ----------
  function spark(recs) {
    if (new Set(recs.map(r => r.mode || '')).size > 1) return ''; // 条件が混ざっているときは描かない
    const vals = recs.map(r => r.value).filter(v => v != null);
    if (vals.length < 2) return '';
    const w = 300, h = 60, mn = Math.min(...vals), mx = Math.max(...vals), rg = mx - mn || 1;
    const pts = vals.map((v, i) => `${(i / (vals.length - 1)) * (w - 10) + 5},${h - 8 - ((v - mn) / rg) * (h - 16)}`).join(' ');
    return `<svg class="spark" viewBox="0 0 ${w} ${h}" width="100%" height="${h}"><polyline points="${pts}" fill="none" stroke="var(--cyan)" stroke-width="2.5"/>${pts.split(' ').map(p => `<circle cx="${p.split(',')[0]}" cy="${p.split(',')[1]}" r="3.5" fill="#fff"/>`).join('')}</svg>`;
  }
  function vHistory() {
    const pids = [...new Set(S.records.map(r => r.pid))];
    const pid = S.histPid ?? S.patient.id ?? pids[0] ?? '';
    const recs = pid === '*' ? S.records.slice().sort((a, b) => b.ts - a.ts) : patientRecs(pid);
    const byTest = window.TESTS.map(t => ({ t, rs: recs.filter(r => r.test === t.id) })).filter(x => x.rs.length);
    return `
      <div class="row" style="justify-content:space-between">
        <div class="row"><b>患者ID</b><select class="in" style="width:auto" data-act="histpid">
          <option value="*" ${pid === '*' ? 'selected' : ''}>すべて</option>${pids.map(x => `<option ${x === pid ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select></div>
        <div class="row noprint"><button class="btn" data-act="csv">CSV書き出し</button><button class="btn" data-act="print">印刷</button></div>
      </div>
      ${byTest.length ? `<div class="label">Trend</div><div class="tgrid">${byTest.map(({ t, rs }) => `<div class="tcard c-${t.color}" style="min-height:0"><div class="cat">${t.short}</div><div class="nm">最新 <b>${esc(rs[0].text)}</b>（${rs.length}件）</div>${pid !== '*' ? spark(rs.slice().reverse()) : ''}</div>`).join('')}</div>` : ''}
      <div class="label">Records</div>
      ${recs.length ? `<div class="card"><table class="hist"><tr><th>日時</th><th>患者ID</th><th>テスト</th><th>結果</th><th class="noprint"></th></tr>
        ${recs.map(r => `<tr><td>${today(r.ts)}</td><td class="mono">${esc(r.pid)}</td><td>${esc(T(r.test)?.short || r.test)}</td><td><b>${esc(r.text)}</b></td>
          <td class="noprint"><button class="btn sm danger" data-act="rdel" data-id="${r.id}">削除</button></td></tr>`).join('')}</table></div>` :
        `<div class="navi k"><div class="bubble mg"><small>KOTONE</small>まだ記録がありません。テストを測定して「保存」すると、ここに並びます。</div><img src="${IMG.bone}" alt=""></div>`}`;
  }

  // ---------- patient modal ----------
  function vPatientModal() {
    const p = S.patient;
    return `<div class="modal" data-act="modal-bg"><div class="card" data-stop="1">
      <h3 style="margin-top:0">患者情報（匿名）</h3>
      <div class="small" style="color:var(--yellow);margin-bottom:10px">氏名や診察券番号は入力しないでください。院内で決めた匿名IDを使いましょう。</div>
      <div class="grid2">
        <div class="field"><label>患者ID（匿名）</label><input class="in" id="p-id" value="${esc(p.id || '')}" placeholder="例 R-0042"></div>
        <div class="field"><label>性別</label><select class="in" id="p-sex"><option value="">—</option><option value="M" ${p.sex === 'M' ? 'selected' : ''}>男性</option><option value="F" ${p.sex === 'F' ? 'selected' : ''}>女性</option></select></div>
        <div class="field"><label>年齢</label><input class="in" id="p-age" type="number" inputmode="numeric" value="${p.age || ''}"></div>
        <div class="field"><label>身長 (cm)</label><input class="in" id="p-height" type="number" inputmode="decimal" value="${p.height || ''}"></div>
        <div class="field"><label>体重 (kg)</label><input class="in" id="p-weight" type="number" inputmode="decimal" value="${p.weight || ''}"></div>
      </div>
      <div class="row" style="margin-top:14px;justify-content:flex-end">
        ${p.id ? '<button class="btn" data-act="pclear">患者を解除</button>' : ''}
        <button class="btn" data-act="pcancel">キャンセル</button><button class="btn pri" data-act="psave">保存</button></div>
    </div></div>`;
  }
  function openPatient() { S.modal = 'patient'; render(); }


  // ======================================================
  // 肩関節挙上（ROM）: カメラ＋角度計
  // ======================================================
  let _lmRef = null;
  const CAM = { box: null, video: null, canvas: null, ctx: null, peakCanvas: null, stream: null, active: false, src: null, raf: 0, smooth: null, smoothT: null, lastT: -1, status: '', lastRes: null };
  function camBox() {
    if (CAM.box) return CAM.box;
    const box = document.createElement('div'); box.className = 'cambox';
    box.innerHTML = '<video playsinline muted></video><canvas></canvas><div class="camstatus"></div>';
    CAM.box = box; CAM.video = box.querySelector('video'); CAM.canvas = box.querySelector('canvas'); CAM.ctx = CAM.canvas.getContext('2d');
    CAM.peakCanvas = document.createElement('canvas');
    CAM.video.addEventListener('loadedmetadata', () => { CAM.canvas.width = CAM.video.videoWidth; CAM.canvas.height = CAM.video.videoHeight; });
    return box;
  }
  function camStatus(msg) { CAM.status = msg; const e = CAM.box && CAM.box.querySelector('.camstatus'); if (e) { e.textContent = msg; e.style.display = msg ? 'block' : 'none'; } }
  function mountCam() {
    const slot = document.getElementById('camslot');
    if (!slot) return;
    slot.appendChild(camBox());
    camStatus(CAM.status);
    if (CAM.active && CAM.video.paused && CAM.src === 'camera') CAM.video.play().catch(() => {});
  }
  async function startCamera(facing) {
    stopCam();
    camBox();
    const why = cameraBlockedReason();
    if (why) { camStatus(why); render(); return; }
    try {
      camStatus('カメラを起動中…');
      window.HKPose.enableTilt();
      // 端末によって対応する条件が違うので、条件をゆるめながら順に試す（Android対策）
      const tries = [
        { video: { facingMode: { ideal: facing || 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false },
        { video: { facingMode: { ideal: facing || 'environment' } }, audio: false },
        { video: true, audio: false },
      ];
      let lastErr = null;
      for (const c of tries) {
        try { CAM.stream = await navigator.mediaDevices.getUserMedia(c); break; }
        catch (e) { lastErr = e; if (e.name === 'NotAllowedError' || e.name === 'SecurityError') break; }
      }
      if (!CAM.stream) throw lastErr || new Error('camera');
      CAM.video.srcObject = CAM.stream; CAM.video.removeAttribute('src'); CAM.src = 'camera';
      CAM.video.setAttribute('playsinline', ''); CAM.video.muted = true;
      await CAM.video.play();
      await beginDetect();
    } catch (e) {
      camStatus(cameraErrorText(e));
      render();
    }
  }
  // カメラが使えない環境の判定
  function inFrame() { try { return window.self !== window.top; } catch (e) { return true; } }
  function cameraBlockedReason() {
    if (!window.isSecureContext) return '📷 このページは https で開かれていないため、ライブカメラを使えません（ファイルを直接開いた場合も同じです）。下の「カメラアプリで撮影」を使うか、院内サーバー版（https）で開いてください。';
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return '📷 このブラウザではライブカメラを使えません。ChromeかSafariの最新版で開くか、下の「カメラアプリで撮影」を使ってください。';
    return '';
  }
  function cameraErrorText(e) {
    const n = e && e.name;
    const frame = inFrame() ? 'アプリのプレビュー画面の中ではカメラを使えないことがあります。ChromeかSafariで直接開いてください。' : '';
    if (n === 'NotAllowedError' || n === 'SecurityError') return `📷 カメラの使用が許可されていません。${frame}Androidでは、Chromeのアドレスバー左のアイコン→「権限」→カメラを「許可」。iPadやiPhoneでは、設定→Safari→カメラを「許可」にしてから再読み込みしてください。`;
    if (n === 'NotFoundError' || n === 'OverconstrainedError') return '📷 使えるカメラが見つかりませんでした。「前面カメラ」を試すか、「カメラアプリで撮影」を使ってください。';
    if (n === 'NotReadableError' || n === 'AbortError') return '📷 カメラを開けませんでした。ほかのアプリ（カメラ、ビデオ通話など）がカメラを使っていないか確認し、閉じてからもう一度試してください。';
    return `📷 カメラを起動できませんでした。${frame}「カメラアプリで撮影」で動画を撮って読み込むこともできます。（${(e && (e.message || e.name)) || ''}）`;
  }
  async function startFile(file) {
    stopCam();
    camBox();
    CAM.video.srcObject = null; CAM.video.src = URL.createObjectURL(file); CAM.src = 'file';
    CAM.video.loop = false;
    await new Promise(r => CAM.video.addEventListener('loadeddata', r, { once: true }));
    CAM.video.pause();
    await beginDetect();
    render();
  }
  async function beginDetect() {
    try {
      _lmRef = await window.HKPose.load(camStatus);
    } catch (e) {
      camStatus('AIモデルを読み込めませんでした。院内サーバー版を使うか、インターネットに接続してください。（' + (e.message || e) + '）');
      return;
    }
    camStatus('');
    CAM.active = true; CAM.smooth = window.HKPose.smoother(5); CAM.smoothT = window.HKPose.smoother(5); CAM.lastT = -1;
    cancelAnimationFrame(CAM.raf); CAM.raf = requestAnimationFrame(camLoop);
    wake(true);
    render();
  }
  function stopCam() {
    cancelAnimationFrame(CAM.raf);
    if (CAM.stream) { CAM.stream.getTracks().forEach(t => t.stop()); CAM.stream = null; }
    if (CAM.video) { CAM.video.pause(); if (CAM.src === 'file' && CAM.video.src) URL.revokeObjectURL(CAM.video.src); CAM.video.srcObject = null; CAM.video.removeAttribute('src'); }
    if (REC) { try { REC.onstop = null; REC.stop(); } catch (e) { } REC = null; }
    CAM.active = false; CAM.src = null; CAM.lastRes = null;
    if (S.m && S.m.recording) S.m.recording = false;
    wake(false);
  }
  function camLoop() {
    if (!CAM.active) return;
    const v = CAM.video, m = S.m, t = S.testId && T(S.testId);
    if (m && t && t.kind === 'gait' && !m.analyzing && v.readyState >= 2 && v.videoWidth) {
      if (CAM.canvas.width !== v.videoWidth) { CAM.canvas.width = v.videoWidth; CAM.canvas.height = v.videoHeight; }
      if (v.currentTime !== CAM.lastT || CAM.src === 'camera') {
        CAM.lastT = v.currentTime;
        CAM.ctx.drawImage(v, 0, 0, CAM.canvas.width, CAM.canvas.height);
        if (m.frames && CAM.src === 'file') {
          const fr = m.frames; let best = null, bd = 1e9;
          for (const f of fr) { const d = Math.abs(f.t - v.currentTime); if (d < bd) { bd = d; best = f; } }
          if (bd < 0.05) gaitDrawOverlay(CAM.ctx, best, CAM.canvas.width, CAM.canvas.height);
        }
        if (REC) { CAM.ctx.fillStyle = '#ff5d6c'; CAM.ctx.beginPath(); CAM.ctx.arc(30, 30, 12, 0, 7); CAM.ctx.fill(); }
        if (CAM.src === 'file') { const sk = document.getElementById('rom-seek'); if (sk && v.duration) sk.value = v.currentTime / v.duration * 1000; }
      }
    }
    if (m && t && t.kind === 'rom' && v.readyState >= 2 && v.videoWidth) {
      if (CAM.canvas.width !== v.videoWidth) { CAM.canvas.width = v.videoWidth; CAM.canvas.height = v.videoHeight; }
      const w = CAM.canvas.width, h = CAM.canvas.height, ctx = CAM.ctx;
      const newFrame = v.currentTime !== CAM.lastT || CAM.src === 'camera';
      if (newFrame) {
        CAM.lastT = v.currentTime;
        ctx.drawImage(v, 0, 0, w, h);
        let res = null;
        try { res = window.HKPose_detect ? window.HKPose_detect(v) : landmarkerDetect(v); } catch (e) { res = null; }
        const lm = res && res.landmarks && res.landmarks[0];
        if (lm) {
          const a = window.HKPose.shoulderAngle(lm, w, h, m.motion, m.side);
          const ok = a.vis >= 0.5;
          const val = ok ? CAM.smooth(a.value) : null, tr = ok ? CAM.smoothT(a.trunk) : null;
          window.HKPose.draw(ctx, lm, w, h, a, ok ? '#ff4fa3' : '#888');
          CAM.lastRes = { val, tr, rel: a.rel, vis: a.vis };
          if (m.recording && ok && (m.peak == null || val > m.peak.angle)) {
            m.peak = { angle: val, trunk: tr, rel: a.rel };
            const pc = CAM.peakCanvas; const sc = 360 / w; pc.width = 360; pc.height = Math.round(h * sc);
            pc.getContext('2d').drawImage(CAM.canvas, 0, 0, pc.width, pc.height);
          }
        } else CAM.lastRes = { val: null, vis: 0 };
        updateRomLive();
      }
    }
    CAM.raf = requestAnimationFrame(camLoop);
  }
  function landmarkerDetect(v) { return _lmRef ? _lmRef.detectForVideo(v, window.HKPose.nextTs()) : null; }
  function updateRomLive() {
    const r = CAM.lastRes || {}, m = S.m;
    setText('rom-live', r.val != null ? Math.round(r.val) + '°' : '—');
    setText('rom-trunk', r.tr != null ? `${r.tr > 0 ? '+' : ''}${Math.round(r.tr)}°` : '—');
    const te = document.getElementById('rom-trunk'); if (te) te.style.color = r.tr != null && Math.abs(r.tr) > 10 ? 'var(--red)' : '';
    setText('rom-rel', r.rel != null ? Math.round(r.rel) + '°' : '—');
    setText('rom-peak', m.peak ? Math.round(m.peak.angle) + '°' : '—');
    setText('rom-vis', r.vis ? (r.vis >= 0.5 ? `検出OK（${Math.round(r.vis * 100)}%）` : '肩・肘・腰が見えにくい') : '人物が見つかりません');
    const tl = window.HKPose.getTilt();
    setText('rom-tilt', tl ? `傾き 左右${tl.roll.toFixed(1)}° / 前後${tl.pitch.toFixed(1)}°` : '');
    const tle = document.getElementById('rom-tilt'); if (tle) tle.style.color = tl && (tl.roll > 3 || tl.pitch > 5) ? 'var(--yellow)' : '';
    if (CAM.src === 'file') { const sk = document.getElementById('rom-seek'); if (sk && CAM.video.duration) sk.value = CAM.video.currentTime / CAM.video.duration * 1000; }
  }

  function mROM(t) {
    const m = S.m;
    const mo = t.motions.find(x => x.id === m.motion);
    const sideL = s => s === 'R' ? '右' : '左';
    const typeL = s => s === 'active' ? '自動' : '他動';
    const seg = (act, cur, opts) => `<div class="seg">${opts.map(([v, l]) => `<button class="${cur === v ? 'on' : ''}" data-act="${act}" data-v="${v}" ${m.recording ? 'disabled' : ''}>${l}</button>`).join('')}</div>`;
    const best = (mo_, sd, ty) => { const tr = m.trials.filter(x => (x.phase || 'pre') === m.phase && x.motion === mo_ && x.side === sd && x.type === ty); return tr.length ? tr.reduce((a, b) => b.rec5 > a.rec5 ? b : a) : null; };
    const summary = ['active', 'passive'].map(ty => {
      const rows = t.motions.map(mm => {
        const r = best(mm.id, 'R', ty), l = best(mm.id, 'L', ty);
        if (!r && !l) return '';
        const d = r && l ? r.rec5 - l.rec5 : null;
        const cell = x => x ? `<b class="mono">${x.rec5}°</b> <span class="small muted">${Math.round(x.rec5 / mm.ref * 100)}%${x.method === 'camera' ? ' 📷' : ''}</span>` : '—';
        return `<tr><td>${mm.label}</td><td>${cell(r)}</td><td>${cell(l)}</td><td class="mono">${d == null ? '—' : (d > 0 ? '右+' : d < 0 ? '左+' : '') + Math.abs(d) + '°'}</td></tr>`;
      }).join('');
      return rows ? `<div class="small muted" style="margin-top:8px">${typeL(ty)}運動</div><table class="trials"><tr><th>運動</th><th>右</th><th>左</th><th>左右差</th></tr>${rows}</table>` : '';
    }).join('');

    return `
      <div class="card" style="margin-bottom:12px"><div class="row" style="gap:12px">
        ${gaitSeg(m)}
        ${seg('rom-motion', m.motion, t.motions.map(x => [x.id, x.label]))}
        ${seg('rom-side', m.side, [['R', '右'], ['L', '左']])}
        ${seg('rom-type', m.type, [['active', '自動'], ['passive', '他動']])}
        ${seg('rom-method', m.method, [['camera', '📷 カメラ'], ['gonio', '📐 角度計']])}
      </div></div>
      <div class="cols">
        <div>
          ${m.method === 'camera' ? `
          <div class="card">
            <div id="camslot"></div>
          ${cameraBlockedReason() ? `<div class="camnote">${cameraBlockedReason()}</div>` : ''}
            <div class="row" style="margin-top:10px">
              ${CAM.active ? `<button class="btn" data-act="rom-camstop">カメラ停止</button>` : `<button class="btn pri" data-act="rom-cam" data-v="environment">📷 背面カメラで起動</button><button class="btn" data-act="rom-cam" data-v="user">前面カメラ</button>`}
              <label class="btn filebtn">📹 カメラアプリで撮影<input type="file" accept="video/*" capture="environment" id="rom-file"></label>
              <label class="btn filebtn">🎞 動画を読み込む<input type="file" accept="video/*" id="rom-file2"></label>
              <span id="rom-tilt" class="small mono muted"></span>
            </div>
            ${CAM.src === 'file' && !m.autoBusy ? `<button class="bigbtn" style="margin-top:10px;min-height:72px;font-size:20px" data-act="rom-auto">🔍 動画から最大角度を自動で探す</button>` : ''}
            ${m.autoBusy ? `<div style="margin-top:10px"><div class="small">解析中… <span id="g-prog-t">0%</span></div><div class="progress"><i id="g-prog" style="width:0%"></i></div></div>` : ''}
            ${CAM.src === 'file' ? `<div class="row" style="margin-top:8px"><button class="btn sm" data-act="rom-play">${CAM.video && !CAM.video.paused ? '❚❚ 一時停止' : '▶ 再生'}</button>
              ${[0.25, 0.5, 1].map(r => `<button class="btn sm" data-act="rom-rate" data-v="${r}">${r}×</button>`).join('')}
              <input type="range" id="rom-seek" min="0" max="1000" value="0" style="flex:1"></div>
              <div class="small muted" style="margin-top:4px">動画は1コマずつ解析されます。最大挙上の場面で一時停止して、少しずつ動かして確認できます。</div>` : ''}
            <div class="navi" style="margin-top:12px"><img src="${IMG.dragon}" alt=""><div class="bubble"><small>HIREMARU · CAMERA</small>${mo.label}は<b>${mo.view}</b>から撮影。${mo.cam}</div></div>
          </div>` : `
          <div class="card">
            <h4 style="margin:0 0 8px">角度計の値を入力</h4>
            <div class="small muted" style="margin-bottom:8px">軸: 肩峰 ／ 基本軸: 肩峰を通る床への垂直線 ／ 移動軸: 上腕骨</div>
            <div class="row"><input class="in" style="width:140px;font-size:28px" type="number" inputmode="numeric" id="rom-manual" placeholder="角度">
              <span style="font-size:24px">°</span><button class="btn pri" data-act="rom-add">追加</button></div>
          </div>`}
          <div class="card" style="margin-top:12px">
            <div class="grid2">
              <div class="field"><label>痛み（NRS 0〜10）</label><select class="in" data-bind="pain"><option value="">なし／未評価</option>${[...Array(11).keys()].map(i => `<option ${String(m.pain) === String(i) ? 'selected' : ''}>${i}</option>`).join('')}</select></div>
              <div class="field"><label>痛みが出る角度（有痛弧）</label><input class="in" data-bind="arc" value="${esc(m.arc)}" placeholder="例 60〜120°"></div>
            </div>
          </div>
        </div>
        <div>
          ${m.method === 'camera' ? `
          <div class="result">
            <div class="row" style="justify-content:space-between"><span class="small muted">${sideL(m.side)} ${mo.label}（${typeL(m.type)}）</span><span id="rom-vis" class="small"></span></div>
            <div class="grid2" style="margin-top:6px">
              <div><div class="small muted">現在の角度</div><div class="val" id="rom-live">—</div></div>
              <div><div class="small muted">最大角度</div><div class="val" id="rom-peak" style="color:var(--magenta)">—</div></div>
            </div>
            <div class="grid2" style="margin-top:6px">
              <div class="card"><div class="small muted">体幹の傾き（代償）</div><b class="mono" id="rom-trunk">—</b></div>
              <div class="card"><div class="small muted">体幹に対する角度（参考）</div><b class="mono" id="rom-rel">—</b></div>
            </div>
            <button class="bigbtn ${m.recording ? 'stop' : ''}" style="margin-top:12px;min-height:90px" data-act="${m.recording ? 'rom-stop' : 'rom-rec'}" ${CAM.active ? '' : 'disabled'}>${m.recording ? '■ 停止して記録' : '● 計測開始'}</button>
            <div class="small muted" style="margin-top:6px">計測開始を押してから腕を上げてもらい、最大挙上位で2〜3秒止めたら「停止して記録」。その間の最大角度を記録します。</div>
          </div>` : ''}
          <div class="card" style="margin-top:12px"><b>記録</b>
            ${m.trials.length ? `<table class="trials"><tr><th>運動</th><th>側</th><th>角度</th><th>体幹</th><th>方法</th><th></th></tr>
              ${m.trials.map((x, i) => `<tr><td class="small">${t.motions.find(y => y.id === x.motion).label}<br><span class="muted">${PH[x.phase || 'pre']}・${typeL(x.type)}${x.pain !== '' && x.pain != null ? '・痛み' + x.pain : ''}</span></td><td>${sideL(x.side)}</td>
                <td><b class="mono">${x.rec5}°</b>${x.raw != null ? `<br><span class="small muted mono">実測 ${x.raw.toFixed(1)}°</span>` : ''}</td>
                <td class="mono small" style="${x.trunk != null && Math.abs(x.trunk) > 10 ? 'color:var(--red)' : ''}">${x.trunk != null ? (x.trunk > 0 ? '+' : '') + Math.round(x.trunk) + '°' : '—'}</td>
                <td>${x.snap ? `<img src="${x.snap}" style="width:90px;border-radius:6px;display:block">` : x.method === 'camera' ? '📷' : '📐'}</td>
                <td><button class="btn sm danger" data-act="rom-del" data-i="${i}">削除</button></td></tr>`).join('')}</table>` : '<div class="small muted" style="margin-top:6px">まだ記録がありません。</div>'}
          </div>
          ${m.trials.some(x => (x.phase || 'pre') === 'pre') && m.trials.some(x => x.phase === 'post') ? `<div class="result" style="margin-top:12px;border-color:var(--yellow)"><div class="small muted">今回の介入前 → 介入後</div>${romCompareTable(t, m.trials.filter(x => (x.phase || 'pre') === 'pre'), m.trials.filter(x => x.phase === 'post'), false)}</div>` : ''}
          ${summary ? `<div class="result" style="margin-top:12px"><div class="small muted">まとめ・${PH[m.phase]}（各条件の最大値・5°刻み・参考可動域に対する%）</div>${summary}
            ${flagsHTML(romFlags(t))}
            <button class="btn mg" style="margin-top:10px;width:100%" data-act="rom-save">まとめて保存</button></div>` : ''}
        </div>
      </div>`;
  }
  function romFlags(t) {
    const m = S.m, out = [];
    const tr = m.trials.filter(x => x.method === 'camera' && x.trunk != null && Math.abs(x.trunk) > 10);
    if (tr.length) out.push({ level: 'warn', text: `体幹の傾きが10°を超えた記録が${tr.length}件あります。代償動作で角度が大きく出ている可能性があります` });
    const pairs = {};
    m.trials.forEach(x => { const k = x.motion + '-' + x.type; (pairs[k] = pairs[k] || {})[x.side] = Math.max((pairs[k][x.side] ?? -1), x.rec5); });
    Object.entries(pairs).forEach(([k, v]) => {
      if (v.R != null && v.L != null && Math.abs(v.R - v.L) >= 20) {
        const [mo, ty] = k.split('-');
        out.push({ level: 'warn', text: `${t.motions.find(x => x.id === mo).label}（${ty === 'active' ? '自動' : '他動'}）で左右差が ${Math.abs(v.R - v.L)}° あります` });
      }
    });
    if (m.trials.some(x => x.method === 'camera')) out.push({ level: 'info', text: '📷 はカメラ（AI姿勢推定）の値です。参考値として扱い、必要に応じて角度計で確認してください' });
    return out;
  }
  function addRomTrial(raw, extra) {
    const m = S.m;
    m.trials.push(Object.assign({ phase: m.phase, motion: m.motion, side: m.side, type: m.type, raw, rec5: Math.round(raw / 5) * 5, pain: m.pain, arc: m.arc, method: m.method }, extra || {}));
  }


  // ======================================================
  // 歩行分析（動画）
  // ======================================================
  const PH = { pre: '介入前', post: '介入後' };
  const loadGait = () => load('hk_gait', []);
  let REC = null; // MediaRecorder
  function gaitSeg(m) {
    return `<div class="seg c-yellow">${Object.entries(PH).map(([k, l]) => `<button class="${m.phase === k ? 'on' : ''}" data-act="phase" data-v="${k}">${l}</button>`).join('')}</div>`;
  }
  // 波形グラフ（0〜100%）。series: [{ vals, sd, color, dash, label }]
  function curveSVG(title, series, stance) {
    const all = series.flatMap(s => s.vals ? s.vals.map((v, i) => [v + (s.sd ? s.sd[i] : 0), v - (s.sd ? s.sd[i] : 0)]).flat() : []);
    if (!all.length) return '';
    let lo = Math.floor(Math.min(...all) / 10) * 10, hi = Math.ceil(Math.max(...all) / 10) * 10; if (hi - lo < 20) hi = lo + 20;
    const W = 340, H = 170, L = 34, R = 8, Tp = 22, B = 22;
    const X = p => L + (W - L - R) * p / 100, Y = v => Tp + (H - Tp - B) * (hi - v) / (hi - lo);
    const grid = [];
    for (let v = lo; v <= hi; v += (hi - lo) > 60 ? 20 : 10) grid.push(`<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="#1c2650"/><text x="${L - 4}" y="${Y(v) + 4}" fill="#8a97c2" font-size="10" text-anchor="end">${v}</text>`);
    for (let p = 0; p <= 100; p += 20) grid.push(`<text x="${X(p)}" y="${H - 6}" fill="#8a97c2" font-size="10" text-anchor="middle">${p}%</text>`);
    const zero = lo < 0 && hi > 0 ? `<line x1="${L}" x2="${W - R}" y1="${Y(0)}" y2="${Y(0)}" stroke="#3a4a80"/>` : '';
    const st = stance ? `<line x1="${X(stance)}" x2="${X(stance)}" y1="${Tp}" y2="${H - B}" stroke="#ffd166" stroke-dasharray="3 4" opacity=".7"/><text x="${X(stance) + 3}" y="${Tp + 10}" fill="#ffd166" font-size="9">TO</text>` : '';
    const paths = series.filter(s => s.vals).map(s => {
      const d = s.vals.map((v, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join('');
      const band = s.sd ? `<path d="${s.vals.map((v, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)},${Y(v + s.sd[i]).toFixed(1)}`).join('')}${s.vals.map((v, i) => i).reverse().map(i => `L${X(i).toFixed(1)},${Y(s.vals[i] - s.sd[i]).toFixed(1)}`).join('')}Z" fill="${s.color}" opacity=".13"/>` : '';
      return band + `<path d="${d}" fill="none" stroke="${s.color}" stroke-width="2.4" ${s.dash ? 'stroke-dasharray="6 5"' : ''}/>`;
    }).join('');
    const legend = series.filter(s => s.vals).map((s, i) => `<tspan fill="${s.color}" dx="${i ? 12 : 0}">${s.dash ? '┅' : '━'} ${s.label}</tspan>`).join('');
    return `<svg viewBox="0 0 ${W} ${H}" width="100%" class="curve"><text x="${L}" y="14" fill="#e8eeff" font-size="12" font-weight="700">${title}</text><text x="${W - R}" y="14" font-size="10" text-anchor="end">${legend}</text>${grid.join('')}${zero}${st}${paths}</svg>`;
  }
  const f1 = v => v == null || !isFinite(v) ? '—' : (Math.round(v * 10) / 10).toFixed(1);
  function gaitResultHTML(res) {
    const G = window.HKGait, R = res.sides.R, Lf = res.sides.L, tp = res.temporal;
    if (!R.ok && !Lf.ok) return `<div class="warnbox"><h4>歩行周期を検出できませんでした</h4><ul><li>真横から撮っているか</li><li>2歩行周期（4〜5歩）以上が画面に映っているか</li><li>足元（踵とつま先）まで映っているか</li><li>歩き始めと止まるところを除いた、一定の速さの部分を撮れているか</li></ul></div>`;
    const sym = (a, b) => a && b ? (Math.min(a, b) / Math.max(a, b) * 100).toFixed(0) + '%' : '—';
    const near = (R.visMean || 0) >= (Lf.visMean || 0) ? 'R' : 'L';
    const rows = G.METRIC_LABELS.map(([k, l, ref]) => `<tr><td class="small">${l}</td><td class="mono">${R.metrics ? f1(R.metrics[k]) + '°' : '—'}</td><td class="mono">${Lf.metrics ? f1(Lf.metrics[k]) + '°' : '—'}</td><td class="small muted">${ref}</td></tr>`).join('');
    const ch = k => curveSVG({ hip: '股関節 屈曲(+)/伸展(−)', knee: '膝関節 屈曲', ankle: '足関節 背屈(+)/底屈(−)' }[k], [
      { vals: R.curves?.[k]?.mean, sd: R.curves?.[k]?.sd, color: '#00c8ff', label: `右${near === 'R' ? '' : '（遠い側）'}` },
      { vals: Lf.curves?.[k]?.mean, sd: Lf.curves?.[k]?.sd, color: '#ff4fa3', label: `左${near === 'L' ? '' : '（遠い側）'}` }], R.stance || Lf.stance);
    return `
      <div class="grid4" style="margin-bottom:10px">
        <div class="card"><div class="small muted">ケイデンス</div><b class="mono" style="font-size:22px">${tp.cadence ? tp.cadence.toFixed(0) : '—'}</b><span class="small muted"> 歩/分</span></div>
        <div class="card"><div class="small muted">歩行周期 右/左</div><b class="mono">${f1(tp.strideR)} / ${f1(tp.strideL)}</b><span class="small muted"> 秒</span></div>
        <div class="card"><div class="small muted">立脚期 右/左</div><b class="mono">${tp.stanceR ? tp.stanceR.toFixed(0) : '—'} / ${tp.stanceL ? tp.stanceL.toFixed(0) : '—'}</b><span class="small muted"> %</span></div>
        <div class="card"><div class="small muted">対称性（立脚期）</div><b class="mono">${sym(tp.stanceR, tp.stanceL)}</b></div>
      </div>
      <div style="display:grid;gap:8px">${ch('hip')}${ch('knee')}${ch('ankle')}</div>
      <table class="trials" style="margin-top:8px"><tr><th>指標（平均波形から）</th><th>右</th><th>左</th><th>目安</th></tr>${rows}
        <tr><td class="small">検出した歩行周期の数</td><td>${R.cycles?.length || 0}</td><td>${Lf.cycles?.length || 0}</td><td></td></tr></table>
      ${flagsHTML([
        { level: 'info', text: `カメラに近い側は${near === 'R' ? '右' : '左'}脚と推定。${near === 'R' ? '左' : '右'}脚（遠い側）は隠れやすく、精度が下がります` },
        ...(Math.min(R.cycles?.length || 0, Lf.cycles?.length || 0) < 2 ? [{ level: 'warn', text: '歩行周期が1つしか検出されなかった側があります。もう少し長く（4〜5歩以上）撮ると平均が安定します' }] : []),
        { level: 'info', text: '足関節の角度は誤差が大きい傾向があります（参考値）' },
      ])}`;
  }
  function mGait(t) {
    const m = S.m;
    return `
      <div class="card" style="margin-bottom:12px"><div class="row" style="gap:12px">${gaitSeg(m)}
        <input class="in" style="flex:1;min-width:220px" placeholder="介入の内容・メモ（例: 歩行練習4週、短下肢装具あり）" value="${esc(m.note)}" data-bind="note"></div></div>
      <div class="cols even">
        <div class="card">
          <div id="camslot"></div>
          ${cameraBlockedReason() ? `<div class="camnote">${cameraBlockedReason()}</div>` : ''}
          ${m.analyzing ? `<div style="margin-top:10px"><div class="small">解析中… <span id="g-prog-t">0%</span></div><div class="progress"><i id="g-prog" style="width:0%"></i></div>
            <button class="btn sm danger" style="margin-top:8px" data-act="g-cancel">中止</button></div>` : `
          <div class="row" style="margin-top:10px">
            ${CAM.src === 'camera' ? (REC ? `<button class="btn mg" data-act="g-recstop"><span class="recdot"></span> 録画停止</button>` : `<button class="btn pri" data-act="g-rec">● 録画開始</button><button class="btn" data-act="rom-camstop">カメラ停止</button>`)
              : `<button class="btn pri" data-act="g-cam">📷 カメラで撮影</button>`}
            <label class="btn filebtn">📹 カメラアプリで撮影<input type="file" accept="video/*" capture="environment" id="g-file"></label>
            <label class="btn filebtn">🎞 動画を読み込む<input type="file" accept="video/*" id="g-file2"></label>
          </div>
          ${CAM.src === 'file' ? `<div class="row" style="margin-top:8px"><button class="btn sm" data-act="rom-play">${CAM.video && !CAM.video.paused ? '❚❚' : '▶'}</button>
              ${[0.25, 0.5, 1].map(r => `<button class="btn sm" data-act="rom-rate" data-v="${r}">${r}×</button>`).join('')}
              <button class="btn sm" data-act="g-step" data-v="-1">◀ 1コマ</button><button class="btn sm" data-act="g-step" data-v="1">1コマ ▶</button>
              <input type="range" id="rom-seek" min="0" max="1000" value="0" style="flex:1;min-width:120px"></div>
            <button class="bigbtn" style="margin-top:10px;min-height:80px;font-size:22px" data-act="g-analyze">🔍 この動画を解析する</button>` : ''}`}
          <div class="navi" style="margin-top:12px"><img src="${IMG.dragon}" alt=""><div class="bubble"><small>HIREMARU · CAMERA</small>歩行路の<b>真横</b>、中央から3〜4m、腰の高さに端末を垂直に置こう。画面の外から歩き始めて、4〜5歩が映るように！</div></div>
        </div>
        <div>
          ${m.result ? `<div class="result"><div class="row" style="justify-content:space-between"><b>解析結果（${PH[m.phase]}）</b><span class="small muted">${m.result.frames}コマ・${m.result.duration.toFixed(1)}秒</span></div>
              <div style="margin-top:8px">${gaitResultHTML(m.result)}</div>
              ${(m.result.sides.R.ok || m.result.sides.L.ok) ? `<button class="btn mg" style="margin-top:10px;width:100%" data-act="g-save">「${PH[m.phase]}」として保存</button>` : ''}</div>`
            : `<div class="navi k"><div class="bubble mg"><small>KOTONE · GAIT</small>動画を撮るか読み込んで「解析する」を押すと、股関節・膝・足関節の角度の波形と、ケイデンスや立脚期の割合が出ます。保存すると「介入前後の比較」タブで比べられます。</div><img src="${IMG.bone}" alt=""></div>`}
        </div>
      </div>`;
  }
  function gaitDrawOverlay(ctx, f, w, h) {
    if (!f || !f.lm) return;
    window.HKPose.draw(ctx, f.lm, w, h, null);
    const dir = S.m.result ? S.m.result.dir : 1;
    ctx.font = `bold ${Math.round(w / 45)}px ui-monospace,monospace`;
    for (const side of ['R', 'L']) {
      const a = window.HKGait.frameAngles(f, dir, side), S2 = window.HKGait.SIDE[side];
      if (a.vis < 0.5) continue;
      const col = side === 'R' ? '#00c8ff' : '#ff4fa3';
      const lab = (i, txt) => { const x = f.lm[i].x * w + 10, y = f.lm[i].y * h; ctx.fillStyle = 'rgba(5,8,20,.75)'; const tw = ctx.measureText(txt).width; ctx.fillRect(x - 4, y - w / 45, tw + 8, w / 36); ctx.fillStyle = col; ctx.fillText(txt, x, y); };
      lab(S2.knee, `${side} 膝 ${Math.round(a.knee)}°`);
      lab(S2.hip, `${side} 股 ${Math.round(a.hip)}°`);
    }
  }

  // ---------- 介入前後の比較 ----------
  const CMP = { box: null, v: [], off: [0, 0] };
  function cmpBox() {
    if (CMP.box) return CMP.box;
    const box = document.createElement('div'); box.className = 'cmpbox';
    box.innerHTML = `<div class="grid2">${[0, 1].map(i => `<div><div class="small muted" style="margin-bottom:4px">${i ? '介入後' : '介入前'}の動画</div><div class="cmpv"><video playsinline muted></video><div class="cmpempty">動画を選択</div></div>
      <div class="row" style="margin-top:6px"><label class="btn sm" style="position:relative;overflow:hidden">🎞 選ぶ<input type="file" accept="video/*" data-cmp="${i}" style="position:absolute;inset:0;opacity:0"></label>
      <button class="btn sm" data-act="cmp-mark" data-i="${i}">今の位置を基準に</button><span class="small mono muted" data-cmpoff="${i}">基準 0.00s</span></div></div>`).join('')}</div>
      <div class="row" style="margin-top:10px"><button class="btn pri" data-act="cmp-play">▶ / ❚❚ 同時再生</button>
        ${[0.25, 0.5, 1].map(r => `<button class="btn sm" data-act="cmp-rate" data-v="${r}">${r}×</button>`).join('')}
        <button class="btn sm" data-act="cmp-step" data-v="-1">◀ 1コマ</button><button class="btn sm" data-act="cmp-step" data-v="1">1コマ ▶</button>
        <button class="btn sm" data-act="cmp-reset">基準位置に戻す</button></div>
      <div class="small muted" style="margin-top:6px">両方の動画で同じ場面（例: 右の初期接地）を表示して「今の位置を基準に」を押すと、そこから同時に再生されます。</div>`;
    CMP.box = box; CMP.v = [...box.querySelectorAll('video')];
    box.querySelectorAll('input[data-cmp]').forEach(inp => inp.addEventListener('change', () => {
      const i = +inp.dataset.cmp, f = inp.files[0]; if (!f) return;
      const v = CMP.v[i]; if (v.src) URL.revokeObjectURL(v.src); v.preload = 'auto'; v.src = URL.createObjectURL(f); CMP.off[i] = 0;
      v.addEventListener('loadeddata', () => { v.currentTime = 0.01; }, { once: true }); // 最初のコマを表示する
      v.parentNode.querySelector('.cmpempty').style.display = 'none';
      box.querySelector(`[data-cmpoff="${i}"]`).textContent = '基準 0.00s';
    }));
    return box;
  }
  function mountCmp() { const slot = document.getElementById('cmpslot'); if (slot) slot.appendChild(cmpBox()); }

  function tCompare(t) {
    if (!S.patient.id) return `<div class="navi k"><div class="bubble mg"><small>KOTONE</small>比べるには患者を設定してください。</div><img src="${IMG.bone}" alt=""></div>`;
    return t.kind === 'gait' ? cmpGait() : cmpRom(t);
  }
  function pickDefaults(list, key) {
    // 既定: 最新の「介入前」と、それより後の最新の「介入後」
    const asc = list.slice().sort((a, b) => a.ts - b.ts);
    const pre = asc.filter(x => x.phase === 'pre').pop() || asc[asc.length - 2] || asc[0];
    const post = asc.filter(x => x.phase === 'post' && x.ts >= pre.ts).pop() || asc[asc.length - 1];
    return [S.cmp[key + 'Pre'] ?? pre?.id, S.cmp[key + 'Post'] ?? post?.id];
  }
  const optLabel = x => `${today(x.ts)}　${PH[x.phase] || ''}${x.note ? '・' + esc(x.note).slice(0, 18) : ''}`;
  function delta(a, b, unit = '°', dp = 1) {
    if (a == null || b == null || !isFinite(a) || !isFinite(b)) return '—';
    const d = b - a; const col = Math.abs(d) < 0.05 ? 'var(--muted)' : 'var(--yellow)';
    return `<b class="mono" style="color:${col}">${d > 0 ? '+' : ''}${d.toFixed(dp)}${unit}</b>`;
  }
  function cmpGait() {
    const list = loadGait().filter(g => g.pid === S.patient.id).sort((a, b) => b.ts - a.ts);
    if (list.length < 1) return `<div class="navi k"><div class="bubble mg"><small>KOTONE</small>この患者の保存済みの歩行解析がありません。「測定」タブで解析して保存してください。</div><img src="${IMG.bone}" alt=""></div>`;
    const [preId, postId] = pickDefaults(list.slice().reverse(), 'gait');
    const pre = list.find(x => x.id === preId), post = list.find(x => x.id === postId);
    const side = S.cmp.side || 'R';
    const sel = (key, cur) => `<select class="in" data-cmpsel="${key}">${list.map(x => `<option value="${x.id}" ${x.id === cur ? 'selected' : ''}>${optLabel(x)}</option>`).join('')}</select>`;
    const sp = x => x && x.sides[side];
    const ch = k => curveSVG({ hip: '股関節', knee: '膝関節', ankle: '足関節' }[k], [
      { vals: sp(pre)?.curves?.[k]?.mean, color: '#8a97c2', dash: true, label: '介入前' },
      { vals: sp(post)?.curves?.[k]?.mean, sd: sp(post)?.curves?.[k]?.sd, color: side === 'R' ? '#00c8ff' : '#ff4fa3', label: '介入後' }], sp(post)?.stance);
    const mrow = window.HKGait.METRIC_LABELS.map(([k, l]) => `<tr><td class="small">${l}</td><td class="mono">${f1(sp(pre)?.metrics?.[k])}°</td><td class="mono">${f1(sp(post)?.metrics?.[k])}°</td><td>${delta(sp(pre)?.metrics?.[k], sp(post)?.metrics?.[k])}</td></tr>`).join('');
    const tp = (x, k) => x?.temporal?.[k];
    return `
      <div class="card"><div class="grid2"><div class="field"><label>介入前</label>${sel('gaitPre', preId)}</div><div class="field"><label>介入後</label>${sel('gaitPost', postId)}</div></div>
        <div class="row" style="margin-top:10px"><div class="seg">${['R', 'L'].map(s => `<button class="${side === s ? 'on' : ''}" data-act="cmp-side" data-v="${s}">${s === 'R' ? '右脚' : '左脚'}</button>`).join('')}</div>
        ${pre === post ? '<span class="small" style="color:var(--yellow)">同じ解析が選ばれています</span>' : ''}</div></div>
      <div class="charts" style="margin-top:12px">${ch('hip')}${ch('knee')}${ch('ankle')}</div>
      <div class="cols" style="margin-top:12px">
        <div class="card"><b>${side === 'R' ? '右' : '左'}脚の指標</b><table class="trials"><tr><th>指標</th><th>介入前</th><th>介入後</th><th>変化</th></tr>${mrow}</table></div>
        <div class="card"><b>時間の指標</b><table class="trials"><tr><th></th><th>介入前</th><th>介入後</th><th>変化</th></tr>
          <tr><td>ケイデンス（歩/分）</td><td class="mono">${f1(tp(pre, 'cadence'))}</td><td class="mono">${f1(tp(post, 'cadence'))}</td><td>${delta(tp(pre, 'cadence'), tp(post, 'cadence'), '')}</td></tr>
          <tr><td>立脚期 右（%）</td><td class="mono">${f1(tp(pre, 'stanceR'))}</td><td class="mono">${f1(tp(post, 'stanceR'))}</td><td>${delta(tp(pre, 'stanceR'), tp(post, 'stanceR'), '')}</td></tr>
          <tr><td>立脚期 左（%）</td><td class="mono">${f1(tp(pre, 'stanceL'))}</td><td class="mono">${f1(tp(post, 'stanceL'))}</td><td>${delta(tp(pre, 'stanceL'), tp(post, 'stanceL'), '')}</td></tr>
          <tr><td>歩行周期 右（秒）</td><td class="mono">${f1(tp(pre, 'strideR'))}</td><td class="mono">${f1(tp(post, 'strideR'))}</td><td>${delta(tp(pre, 'strideR'), tp(post, 'strideR'), 's', 2)}</td></tr>
          </table>
          ${pre?.snaps?.[side] || post?.snaps?.[side] ? `<div class="grid2" style="margin-top:10px">${[pre, post].map((x, i) => `<div><div class="small muted">${i ? '介入後' : '介入前'}・${side === 'R' ? '右' : '左'}の初期接地</div>${x?.snaps?.[side] ? `<img src="${x.snaps[side]}" style="width:100%;border-radius:8px">` : '—'}</div>`).join('')}</div>` : ''}
        </div>
      </div>
      <div class="label">2画面の動画比較</div>
      <div class="card"><div id="cmpslot"></div></div>
      <div class="row noprint" style="margin-top:12px"><button class="btn" data-act="print">比較を印刷</button><button class="btn danger" data-act="g-del" data-id="${postId}">介入後の解析を削除</button></div>`;
  }
  function cmpRom(t) {
    const recs = S.records.filter(r => r.pid === S.patient.id && r.test === 'shoulder');
    // 保存のまとまり（batch）ごとに分ける
    const batches = {};
    recs.forEach(r => { const b = r.batch || String(r.ts); (batches[b] = batches[b] || { id: b, ts: r.ts, phase: r.phase, note: r.note, recs: [] }).recs.push(r); });
    const list = Object.values(batches).sort((a, b) => b.ts - a.ts);
    if (!list.length) return `<div class="navi k"><div class="bubble mg"><small>KOTONE</small>この患者の保存済みの肩関節の記録がありません。「測定」タブで測って保存してください。</div><img src="${IMG.bone}" alt=""></div>`;
    const [preId, postId] = pickDefaults(list.slice().reverse(), 'rom');
    const pre = list.find(x => x.id === preId), post = list.find(x => x.id === postId);
    const sel = (key, cur) => `<select class="in" data-cmpsel="${key}">${list.map(x => `<option value="${x.id}" ${x.id === cur ? 'selected' : ''}>${optLabel(x)}（${x.recs.length}件）</option>`).join('')}</select>`;
    const toEntries = b => (b ? b.recs : []).map(r => { const [motion, side, type] = r.mode.split('-'); return { motion, side, type, rec5: r.value, snap: r.detail?.snap, method: r.detail?.method }; });
    return `
      <div class="card"><div class="grid2"><div class="field"><label>介入前</label>${sel('romPre', preId)}</div><div class="field"><label>介入後</label>${sel('romPost', postId)}</div></div></div>
      <div class="card" style="margin-top:12px">${romCompareTable(t, toEntries(pre), toEntries(post), true)}</div>
      <div class="row noprint" style="margin-top:12px"><button class="btn" data-act="print">比較を印刷</button></div>`;
  }
  function romCompareTable(t, preL, postL, withSnaps) {
    const keyOf = x => `${x.motion}-${x.side}-${x.type}`;
    const bestBy = L => { const o = {}; L.forEach(x => { const k = keyOf(x); if (!o[k] || x.rec5 > o[k].rec5) o[k] = x; }); return o; };
    const A = bestBy(preL), B = bestBy(postL);
    const keys = [...new Set([...Object.keys(A), ...Object.keys(B)])];
    const order = k => { const [mo, sd, ty] = k.split('-'); return t.motions.findIndex(x => x.id === mo) * 10 + (sd === 'R' ? 0 : 1) + (ty === 'active' ? 0 : 5); };
    keys.sort((a, b) => order(a) - order(b));
    if (!keys.length) return '<div class="small muted">比較できる記録がありません。</div>';
    const rows = keys.map(k => {
      const [mo, sd, ty] = k.split('-'); const mm = t.motions.find(x => x.id === mo); const a = A[k], b = B[k];
      const cell = x => x ? `<b class="mono">${x.rec5}°</b><span class="small muted"> ${Math.round(x.rec5 / mm.ref * 100)}%${x.method === 'camera' ? ' 📷' : ''}</span>` : '—';
      const snaps = withSnaps && (a?.snap || b?.snap) ? `<tr><td></td><td colspan="4"><div class="grid2">${[a, b].map(x => x?.snap ? `<img src="${x.snap}" style="width:100%;border-radius:6px">` : '<div class="small muted">画像なし</div>').join('')}</div></td></tr>` : '';
      return `<tr><td class="small">${mm.label}</td><td>${sd === 'R' ? '右' : '左'}・${ty === 'active' ? '自動' : '他動'}</td><td>${cell(a)}</td><td>${cell(b)}</td><td>${delta(a?.rec5, b?.rec5, '°', 0)}</td></tr>${snaps}`;
    }).join('');
    return `<table class="trials"><tr><th>運動</th><th>条件</th><th>介入前</th><th>介入後</th><th>変化</th></tr>${rows}</table>`;
  }

  function shrinkSnap(url) { return url; } // 画像は保存時にすでに360px幅
  async function captureAt(time, f) {
    await new Promise(r => { const done = () => { CAM.video.removeEventListener('seeked', done); r(); }; CAM.video.addEventListener('seeked', done); CAM.video.currentTime = time; setTimeout(done, 1500); });
    const w = CAM.canvas.width, h = CAM.canvas.height;
    CAM.ctx.drawImage(CAM.video, 0, 0, w, h); gaitDrawOverlay(CAM.ctx, f, w, h);
    const pc = document.createElement('canvas'); pc.width = 320; pc.height = Math.round(h * 320 / w);
    pc.getContext('2d').drawImage(CAM.canvas, 0, 0, pc.width, pc.height);
    return pc.toDataURL('image/jpeg', 0.7);
  }
  // ======================================================
  // tick (timers)
  // ======================================================
  const setBar = pct => { const e = document.getElementById('clock-bar'); if (e) e.style.width = Math.min(100, Math.max(0, pct)) + '%'; };
  const setText = (id, v) => { const e = document.getElementById(id); if (e) e.textContent = v; };
  function tick() {
    const m = S.m, t = S.testId && T(S.testId);
    let again = false;
    if (m && t && S.view === 'test') {
      const now = performance.now();
      if (t.kind === 'timer' && m.running) { setText('clock', fmtSW((now - m.t0) / 1000)); again = true; }
      if (t.kind === 'count30' && m.phase === 'count') {
        const rem = Math.max(0, 30 - (now - m.t0) / 1000);
        setText('clock', fmtSW(30 - rem)); setText('clock-sub', `残り ${rem.toFixed(1)} 秒`); setBar((30 - rem) / 30 * 100);
        if (rem <= 0) { m.phase = 'done'; beep(660, 0.7); wake(false); render(); return; }
        again = true;
      }
      if (t.kind === 'sixmwt' && m.phase === 'run') {
        const el = (now - m.t0) / 1000;
        setText('clock', fmtSW(Math.min(el, 360)));
        setText('clock-sub', '残り ' + fmtMS(Math.ceil(Math.max(0, 360 - el))));
        setBar(el / 3.6);
        t.encouragement.forEach(e => {
          if (el >= e.at && !m.spoken[e.at]) { m.spoken[e.at] = true; if (m.voice) speak(e.text); beep(1000, 0.12); }
        });
        document.querySelectorAll('.encour[data-at]').forEach(d => {
          const at = +d.dataset.at;
          d.classList.toggle('done', el >= at + 8);
          d.classList.toggle('now', el >= at && el < at + 8);
        });
        if (el >= 360) { m.phase = 'post'; m.elapsed = 360; if (m.resting != null) { m.rests[m.rests.length - 1].e = 360; m.resting = null; } beep(660, 0.8); wake(false); render(); return; }
        again = true;
      }
      if (t.kind === 'sls' && m.running) {
        const el = (now - m.t0) / 1000;
        if (el >= m.cap) { slsStop(m.cap, true); return; }
        setText('clock', fmtSW(el)); setText('clock-sub', `上限 ${m.cap}秒まで あと ${Math.max(0, m.cap - el).toFixed(1)} 秒`); setBar(el / m.cap * 100); again = true;
      }
      if (t.kind === 'cog' && m.vegRun) {
        const el = (now - m.vegLast) / 1000;
        setText('veg-t', fmtSW(el));
        if (el >= 10 && !m.beeped) { m.beeped = true; beep(880, 0.25, 2); toast('10秒たちました。打ち切りを判断してください'); }
        again = true;
      }
      if (t.kind === 'fbs' && m.active != null) {
        const el = (now - m.tStart) / 1000, it = t.items[m.active];
        setText('ft-' + m.active, fmtSW(el));
        if (it.timer && el >= it.timer && !m.beeped) { m.beeped = true; beep(880, 0.25, 2); }
        again = true;
      }
    }
    if (!again && tickTimer) { clearInterval(tickTimer); tickTimer = null; }
  }
  // 表示の更新は25回/秒。画面の描画タイミング（rAF）に頼らないので、省電力モードでも止まらない
  let tickTimer = null;
  function startTick() { if (!tickTimer) tickTimer = setInterval(tick, 40); }

  function slsStop(time, capped) {
    const m = S.m;
    m.running = false;
    m.trials[m.side].push({ time, capped: !!capped });
    if (capped) beep(660, 0.6); else beep(520, 0.12);
    wake(false); render();
  }

  // ======================================================
  // events
  // ======================================================
  const ACT = {
    home() { stopCam(); S.view = 'home'; S.testId = null; render(); window.scrollTo(0, 0); },
    history() { stopCam(); S.view = 'history'; render(); window.scrollTo(0, 0); },
    open(d) { stopCam(); S.cmp = {}; S.view = 'test'; S.testId = d.id; S.tab = 'method'; S.m = initM(T(d.id)); render(); window.scrollTo(0, 0); },
    tab(d) { if (d.tab !== 'measure') stopCam(); S.tab = d.tab; render(); window.scrollTo(0, 0); },
    patient() { openPatient(); },
    pcancel() { S.modal = null; render(); },
    'modal-bg'(d, e) { if (e.target.closest('[data-stop]')) return; S.modal = null; render(); },
    psave() {
      const id = $('#p-id').value.trim();
      if (!id) { toast('患者IDを入力してください'); return; }
      S.patient = { id, sex: $('#p-sex').value, age: num($('#p-age').value), height: num($('#p-height').value), weight: num($('#p-weight').value) };
      store('hk_patient', S.patient); S.modal = null; render();
    },
    pclear() { S.patient = {}; store('hk_patient', {}); S.modal = null; render(); },

    // timer tests
    mode(d) { S.m.mode = d.v; render(); },
    adopt(d) { S.m.adopt = d.v; render(); },
    tstart() { const m = S.m; m.running = true; m.steps = 0; m.t0 = performance.now(); beep(880, 0.08); wake(true); render(); },
    tstop() {
      const m = S.m; if (!m.running) return;
      const time = (performance.now() - m.t0) / 1000;
      m.running = false; m.trials.push({ mode: m.mode, time, steps: m.steps, aid: m.aid }); beep(520, 0.1); wake(false); render();
    },
    step() { S.m.steps++; setText('steps', S.m.steps); },
    tdel(d) { S.m.trials.splice(+d.i, 1); render(); },
    tsave(d) {
      const t = T(S.testId), m = S.m, g = d.mode || null;
      const tr = m.trials.filter(x => x.mode === g); if (!tr.length) return;
      const times = tr.map(x => x.time);
      const adopted = m.adopt === 'mean' ? times.reduce((a, b) => a + b, 0) / times.length : Math.min(...times);
      const ml = g ? `（${t.modes.find(o => o.id === g).label}）` : '';
      const rec = t.walk
        ? { test: t.id, mode: g, value: +(t.distance / adopted).toFixed(3), unit: 'm/s', text: `${(t.distance / adopted).toFixed(2)} m/s・${adopted.toFixed(2)}秒${ml}`, detail: { trials: tr, adopt: m.adopt } }
        : { test: t.id, mode: g, value: +adopted.toFixed(2), unit: '秒', text: `${adopted.toFixed(2)}秒${ml}`, detail: { trials: tr, adopt: m.adopt } };
      if (saveRecord(rec)) render();
    },

    // CS-30
    cstart() { const m = S.m; m.phase = 'count'; m.count = 0; m.half = false; m.t0 = performance.now(); beep(880, 0.2); wake(true); render(); },
    cinc() { S.m.count++; setText('ccount', S.m.count); beep(1200, 0.04); },
    cinc2() { S.m.count++; render(); },
    cdec() { S.m.count = Math.max(0, S.m.count - 1); if (S.m.phase === 'count') setText('ccount', S.m.count); else render(); },
    creset() { S.m = initM(T(S.testId)); wake(false); render(); },
    csave() {
      const m = S.m, total = m.count + (m.half ? 1 : 0);
      if (saveRecord({ test: 'cs30', mode: null, value: total, unit: '回', text: `${total}回${m.arms ? '（上肢使用）' : ''}`, detail: { count: m.count, half: m.half, arms: m.arms } })) render();
    },

    // 6MWT
    'six-L'(d) { S.m.L = +d.v; render(); },
    'six-start'() {
      const m = S.m; m.phase = 'run'; m.t0 = performance.now(); m.laps = 0; m.spoken = {}; m.rests = []; m.resting = null; m.stopped = null;
      beep(880, 0.25); wake(true);
      if (m.voice) speak('スタート'); // iOSではユーザー操作の中で一度発話しておくと、その後の読み上げが有効になる
      render();
    },
    lap() { S.m.laps++; beep(1200, 0.05); render(); },
    lapundo() { S.m.laps = Math.max(0, S.m.laps - 1); render(); },
    'six-rest'() {
      const m = S.m, el = (performance.now() - m.t0) / 1000;
      if (m.resting == null) { m.resting = el; m.rests.push({ s: el, e: null }); }
      else { m.rests[m.rests.length - 1].e = el; m.resting = null; if (m.voice) speak('歩けるようになったら、また歩き始めてください。'); }
      render();
    },
    'six-abort'() {
      const reason = prompt('中止の理由を入力してください（例: 胸痛、SpO2低下、強い呼吸困難）');
      if (reason === null) return;
      const m = S.m; m.elapsed = (performance.now() - m.t0) / 1000; m.stopped = reason || '理由未記入'; m.phase = 'post';
      if (m.resting != null) { m.rests[m.rests.length - 1].e = m.elapsed; m.resting = null; }
      speechSynthesis && speechSynthesis.cancel(); wake(false); render();
    },
    'six-reset'() { if (confirm('入力した内容を消して最初からやり直しますか？')) { S.m = initM(T(S.testId)); render(); } },
    'six-save'() {
      const m = S.m, dist = m.laps * m.L * 2 + (num(m.extra) || 0);
      const pred = m.L === 30 ? window.predict6MWD(S.patient) : null;
      const text = `${dist} m${m.L !== 30 ? `（${m.L}mコース）` : ''}${pred ? `・予測値の${Math.round(dist / pred.pred * 100)}%` : ''}${m.stopped ? '・途中中止' : ''}`;
      if (saveRecord({ test: 'sixmwt', mode: null, value: dist, unit: 'm', text, detail: { L: m.L, laps: m.laps, extra: num(m.extra), pre: m.pre, post: m.post, rests: m.rests, stopped: m.stopped, elapsed: m.elapsed, aid: m.aid, o2: m.o2 } })) render();
    },

    // SLS
    'sls-side'(d) { S.m.side = d.v; render(); },
    'sls-start'() { const m = S.m; m.running = true; m.t0 = performance.now(); beep(880, 0.08); wake(true); render(); },
    'sls-stop'() { const m = S.m; if (m.running) slsStop((performance.now() - m.t0) / 1000, false); },
    'sls-undo'() {
      const m = S.m, s = m.trials[m.side].length ? m.side : (m.trials.R.length ? 'R' : 'L');
      m.trials[s].pop(); render();
    },
    'sls-save'() {
      const m = S.m;
      const best = s => m.trials[s].length ? Math.max(...m.trials[s].map(x => x.time)) : null;
      const bR = best('R'), bL = best('L');
      const text = `右 ${bR != null ? bR.toFixed(1) + '秒' : '—'} / 左 ${bL != null ? bL.toFixed(1) + '秒' : '—'}（上限${m.cap}秒）`;
      if (saveRecord({ test: 'sls', mode: null, value: Math.max(bR ?? 0, bL ?? 0), unit: '秒', text, detail: { R: m.trials.R, L: m.trials.L, cap: m.cap } })) render();
    },

    // FBS
    fscore(d) {
      const m = S.m, i = +d.i, s = +d.s;
      m.scores[i] = s;
      if (i === 1 && s === 4 && m.scores[2] == null) { m.scores[2] = 4; toast('項目2が4点なので、項目3も4点にしました'); }
      render();
    },
    ftimer(d) {
      const m = S.m, i = +d.i, now = performance.now();
      if (m.active === i) { m.el[i] = (now - m.tStart) / 1000; m.active = null; beep(520, 0.08); }
      else { if (m.active != null) m.el[m.active] = (now - m.tStart) / 1000; m.active = i; m.tStart = now; m.beeped = false; beep(880, 0.08); }
      render();
    },
    freset() { if (confirm('FBSの採点をすべて消しますか？')) { S.m = initM(T('fbs')); render(); } },
    fsave() {
      const m = S.m, tot = m.scores.reduce((a, b) => a + (b ?? 0), 0);
      if (saveRecord({ test: 'fbs', mode: null, value: tot, unit: '点', text: `${tot}/56点`, detail: { scores: m.scores } })) render();
    },

    // 認知機能検査
    'cog-pick'(d) {
      const t = T(S.testId), m = S.m, i = +d.i, k = +d.k, v = +d.v, it = t.items[i];
      m.sc[i][k] = v;
      if (it.stopIfFirstFail && k === 0 && v === 0) m.sc[i][1] = 0;
      render();
    },
    'cog-series'(d) { S.m.series = +d.v; render(); },
    'cog-ver'(d) { S.m.ver = d.v; render(); },
    'veg-inc'() {
      const m = S.m; m.veg++;
      if (m.vegRun) { m.vegLast = performance.now(); m.beeped = false; }
      beep(1200, 0.04); render();
    },
    'veg-dec'() { const m = S.m; if (m.veg > 0) m.veg--; render(); },
    'veg-start'() { const m = S.m; m.vegRun = true; m.vegLast = performance.now(); m.beeped = false; m.vegDone = false; beep(880, 0.08); render(); startTick(); },
    'veg-stop'() { const m = S.m; m.vegRun = false; m.vegDone = true; beep(520, 0.08); render(); },
    'veg-done'() { S.m.vegDone = true; render(); },
    'cog-reset'() { const t = T(S.testId); if (confirm(`${t.short}の採点をすべて消しますか？`)) { S.m = initM(t); render(); } },
    'cog-save'() {
      const t = T(S.testId), m = S.m, { sc, tot } = cogTotals(t, m);
      const ver = t.versions ? (t.versions.find(v => v.id === m.ver) || {}).label : null;
      const extra = [ver ? `注意課題: ${ver}` : '', m.edu != null ? `教育${m.edu}年` : '', m.note ? m.note : ''].filter(Boolean).join('・');
      const detail = { items: sc, parts: m.sc, note: m.note || '' };
      if (t.series) { detail.series = m.series + 1; detail.veg = m.veg; }
      if (ver) detail.version = m.ver;
      if (m.edu != null) detail.edu = m.edu;
      if (saveRecord({ test: t.id, mode: ver ? m.ver : null, value: tot, unit: '点', text: `${tot}/${t.max}点${extra ? '（' + extra + '）' : ''}`, detail })) render();
    },

    // 肩関節挙上（ROM）
    'rom-motion'(d) { S.m.motion = d.v; S.m.peak = null; if (CAM.smooth) { CAM.smooth = window.HKPose.smoother(5); CAM.smoothT = window.HKPose.smoother(5); } render(); },
    'rom-side'(d) { S.m.side = d.v; S.m.peak = null; if (CAM.smooth) { CAM.smooth = window.HKPose.smoother(5); CAM.smoothT = window.HKPose.smoother(5); } render(); },
    'rom-type'(d) { S.m.type = d.v; render(); },
    'rom-method'(d) { if (d.v !== 'camera') stopCam(); S.m.method = d.v; render(); },
    'rom-cam'(d) { startCamera(d.v); },
    'rom-camstop'() { stopCam(); render(); },
    'rom-play'() { const v = CAM.video; if (!v) return; if (v.paused) v.play(); else v.pause(); setTimeout(render, 50); },
    'rom-rate'(d) { if (CAM.video) CAM.video.playbackRate = +d.v; },
    'rom-rec'() { const m = S.m; m.recording = true; m.peak = null; beep(880, 0.1); render(); },
    'rom-stop'() {
      const m = S.m; m.recording = false; beep(520, 0.1);
      if (m.peak) addRomTrial(m.peak.angle, { trunk: m.peak.trunk, rel: m.peak.rel, snap: CAM.peakCanvas.toDataURL('image/jpeg', 0.7), method: 'camera' });
      else toast('角度を検出できませんでした。肩・肘・腰が映っているか確認してください');
      m.peak = null; render();
    },
    'rom-add'() {
      const v = num($('#rom-manual').value);
      if (v == null || v < 0 || v > 200) { toast('0〜200の角度を入力してください'); return; }
      addRomTrial(v, { method: 'gonio' }); render();
    },
    async 'rom-auto'() {
      const m = S.m;
      if (!_lmRef) { try { _lmRef = await window.HKPose.load(camStatus); } catch (e) { toast('AIモデルを読み込めませんでした'); return; } }
      m.autoBusy = true; render();
      const w = CAM.video.videoWidth, h = CAM.video.videoHeight; CAM.canvas.width = w; CAM.canvas.height = h;
      const frames = await window.HKGait.processVideo(CAM.video, { detectForVideo: v => _lmRef.detectForVideo(v, window.HKPose.nextTs()) }, {
        fps: 15, onProgress: (p, f) => { const e = document.getElementById('g-prog'); if (e) e.style.width = (p * 100) + '%'; setText('g-prog-t', Math.round(p * 100) + '%'); CAM.ctx.drawImage(CAM.video, 0, 0, w, h); if (f.lm) window.HKPose.draw(CAM.ctx, f.lm, w, h, null); },
      });
      // 各コマの角度 → 中央値フィルタ → 最大値
      const sm = window.HKPose.smoother(3); let best = null;
      frames.forEach(f => {
        if (!f.lm) return;
        const a = window.HKPose.shoulderAngle(f.lm, w, h, m.motion, m.side);
        if (a.vis < 0.5) return;
        const v = sm(a.value);
        if (!best || v > best.v) best = { v, f, a };
      });
      m.autoBusy = false;
      if (!best) { toast('肩・肘・腰を検出できませんでした。撮影の向きと距離を確認してください'); render(); return; }
      await new Promise(r => { const done = () => { CAM.video.removeEventListener('seeked', done); r(); }; CAM.video.addEventListener('seeked', done); CAM.video.currentTime = best.f.t; setTimeout(done, 1500); });
      CAM.ctx.drawImage(CAM.video, 0, 0, w, h); window.HKPose.draw(CAM.ctx, best.f.lm, w, h, best.a, '#ff4fa3');
      const pc = CAM.peakCanvas; pc.width = 360; pc.height = Math.round(h * 360 / w); pc.getContext('2d').drawImage(CAM.canvas, 0, 0, pc.width, pc.height);
      addRomTrial(best.v, { trunk: best.a.trunk, rel: best.a.rel, snap: pc.toDataURL('image/jpeg', 0.7), method: 'camera' });
      CAM.lastT = -1; toast(`最大角度 ${Math.round(best.v)}°（${best.f.t.toFixed(1)}秒の場面）を記録しました`); render();
    },
    'rom-del'(d) { S.m.trials.splice(+d.i, 1); render(); },
    'rom-save'() {
      const t = T('shoulder'), m = S.m, groups = {};
      m.trials.forEach(x => { const k = `${x.phase || 'pre'}|${x.motion}-${x.side}-${x.type}`; if (!groups[k] || x.rec5 > groups[k].rec5) groups[k] = x; });
      if (!S.patient.id) { saveRecord({}); return; }
      const batch = { pre: 'b' + Date.now() + 'pre', post: 'b' + Date.now() + 'post' };
      Object.entries(groups).forEach(([pk, x]) => {
        const k = pk.split('|')[1], ph = x.phase || 'pre';
        const mo = t.motions.find(y => y.id === x.motion);
        S.records.push({ id: Date.now() + '-' + Math.random().toString(36).slice(2, 7), ts: Date.now(), pid: S.patient.id, age: S.patient.age || null, sex: S.patient.sex || '',
          test: 'shoulder', mode: k, value: x.rec5, unit: '°', phase: ph, batch: batch[ph],
          text: `${x.side === 'R' ? '右' : '左'} ${mo.label} ${x.rec5}°（${PH[ph]}・${x.type === 'active' ? '自動' : '他動'}・${x.method === 'camera' ? 'カメラ' : '角度計'}${x.pain !== '' && x.pain != null ? '・痛みNRS' + x.pain : ''}）`,
          detail: { raw: x.raw, trunk: x.trunk ?? null, rel: x.rel ?? null, method: x.method, pain: x.pain, arc: x.arc, snap: x.snap ? shrinkSnap(x.snap) : null } });
      });
      store('hk_records', S.records); toast(`${Object.keys(groups).length}件を保存しました（端末内）`); render();
    },

    phase(d) { S.m.phase = d.v; render(); },
    // 歩行分析
    'g-cam'() { startCamera('environment'); },
    'g-rec'() {
      if (!CAM.stream || typeof MediaRecorder === 'undefined') { toast('この端末では録画できません。カメラアプリで撮影して読み込んでください'); return; }
      const type = ['video/mp4', 'video/webm;codecs=vp9', 'video/webm'].find(x => MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(x)) || '';
      const chunks = []; REC = new MediaRecorder(CAM.stream, type ? { mimeType: type } : undefined);
      REC.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
      REC.onstop = () => { const blob = new Blob(chunks, { type: REC && REC.mimeType || type || 'video/mp4' }); REC = null; S.m.result = null; S.m.frames = null; startFile(blob); };
      REC.start(); beep(880, 0.1); render();
    },
    'g-recstop'() { if (REC) { beep(520, 0.1); REC.stop(); } },
    'g-step'(d) { const v = CAM.video; if (!v || CAM.src !== 'file') return; v.pause(); v.currentTime = Math.max(0, Math.min(v.duration, v.currentTime + (+d.v) / 30)); },
    async 'g-analyze'() {
      const m = S.m;
      if (!_lmRef) { toast('AIモデルの読み込みを待っています…'); try { _lmRef = await window.HKPose.load(camStatus); } catch (e) { toast('AIモデルを読み込めませんでした'); return; } }
      m.analyzing = true; m.cancel = false; render();
      const w = CAM.video.videoWidth, h = CAM.video.videoHeight; CAM.canvas.width = w; CAM.canvas.height = h;
      let tsBase = window.HKPose.nextTs();
      const frames = await window.HKGait.processVideo(CAM.video, { detectForVideo: (v) => _lmRef.detectForVideo(v, window.HKPose.nextTs()) }, {
        fps: 30, cancel: () => m.cancel,
        onProgress: (p, f) => {
          const e = document.getElementById('g-prog'); if (e) e.style.width = (p * 100) + '%'; setText('g-prog-t', Math.round(p * 100) + '%');
          CAM.ctx.drawImage(CAM.video, 0, 0, w, h); if (f.lm) window.HKPose.draw(CAM.ctx, f.lm, w, h, null);
        },
      });
      m.analyzing = false;
      if (m.cancel) { render(); return; }
      m.frames = frames; m.result = window.HKGait.analyze(frames);
      // 初期接地の瞬間の画像（左右）
      m.snaps = {};
      for (const sd of ['R', 'L']) {
        const s2 = m.result.sides[sd]; if (!s2.ok || !s2.cycles.length) continue;
        const tt = s2.cycles[0].t0; let bf = frames[0]; frames.forEach(f => { if (Math.abs(f.t - tt) < Math.abs(bf.t - tt)) bf = f; });
        m.snaps[sd] = await captureAt(tt, bf);
      }
      CAM.lastT = -1; render();
    },
    'g-cancel'() { S.m.cancel = true; },
    'g-save'() {
      const m = S.m, r = m.result; if (!r) return;
      if (!S.patient.id) { toast('先に患者IDを入力してください'); openPatient(); return; }
      const slim = sd => { const x = r.sides[sd]; return { ok: x.ok, visMean: x.visMean, curves: x.curves || null, metrics: x.metrics || null, stance: x.stance ?? null, strideTime: x.strideTime ?? null, cycles: x.cycles ? x.cycles.length : 0 }; };
      const id = 'g' + Date.now();
      const sess = { id, ts: Date.now(), pid: S.patient.id, phase: m.phase, note: m.note, dir: r.dir, temporal: r.temporal, sides: { R: slim('R'), L: slim('L') }, snaps: m.snaps || {} };
      const all = loadGait(); all.push(sess);
      if (!store('hk_gait', all)) return;
      const km = sd => r.sides[sd].metrics ? Math.round(r.sides[sd].metrics.kneeSwingMax) + '°' : '—';
      saveRecord({ test: 'gait', mode: m.phase, value: r.temporal.cadence ? Math.round(r.temporal.cadence) : null, unit: '歩/分',
        text: `${PH[m.phase]}・ケイデンス ${r.temporal.cadence ? Math.round(r.temporal.cadence) : '—'}歩/分・膝遊脚期最大 右${km('R')}/左${km('L')}${m.note ? '・' + m.note : ''}`, detail: { gaitId: id } });
      render();
    },
    'g-del'(d) {
      if (!confirm('選択中の「介入後」の歩行解析を削除しますか？')) return;
      store('hk_gait', loadGait().filter(g => g.id !== d.id)); S.records = S.records.filter(r => !(r.detail && r.detail.gaitId === d.id)); store('hk_records', S.records);
      S.cmp.gaitPost = null; render();
    },
    // 比較
    'cmp-side'(d) { S.cmp.side = d.v; render(); },
    'cmp-play'() { const vs = CMP.v.filter(v => v.src); if (!vs.length) return; const play = vs.some(v => v.paused); vs.forEach(v => play ? v.play() : v.pause()); },
    'cmp-rate'(d) { CMP.v.forEach(v => v.playbackRate = +d.v); },
    'cmp-step'(d) { CMP.v.forEach(v => { if (v.src) { v.pause(); v.currentTime = Math.max(0, v.currentTime + (+d.v) / 30); } }); },
    'cmp-mark'(d) { const i = +d.i, v = CMP.v[i]; if (!v.src) return; CMP.off[i] = v.currentTime; CMP.box.querySelector(`[data-cmpoff="${i}"]`).textContent = `基準 ${v.currentTime.toFixed(2)}s`; },
    'cmp-reset'() { CMP.v.forEach((v, i) => { if (v.src) { v.pause(); v.currentTime = CMP.off[i]; } }); },

    // history
    rdel(d) {
      if (!confirm('この記録を削除しますか？')) return;
      S.records = S.records.filter(r => r.id !== d.id); store('hk_records', S.records); render();
    },
    print() { window.print(); },
    csv() {
      const head = ['日時', '患者ID', '年齢', '性別', 'テスト', '条件', '値', '単位', '結果', '詳細'];
      const rows = S.records.slice().sort((a, b) => a.ts - b.ts).map(r => [today(r.ts), r.pid, r.age ?? '', sexLabel(r.sex), T(r.test)?.name || r.test, r.mode || '', r.value ?? '', r.unit, r.text, JSON.stringify(r.detail || {})]);
      const csv = '﻿' + [head, ...rows].map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\r\n');
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
      a.download = `hirekoto_records_${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a); a.click(); a.remove();
    },
  };

  const FAST = new Set(['cinc', 'step', 'lap', 'veg-inc']);
  document.addEventListener('click', e => {
    const el = e.target.closest('[data-act]');
    if (!el || el.tagName === 'SELECT') return;
    if (el.disabled) return;
    if (FAST.has(el.dataset.act)) return; // pointerdownで処理済み
    const fn = ACT[el.dataset.act];
    if (fn) fn(el.dataset, e);
  });
  // 端末で素早くタップしてもカウントを取りこぼさないよう、カウント系はpointerdownでも受け付ける
  document.addEventListener('pointerdown', e => {
    const el = e.target.closest('[data-act="cinc"],[data-act="step"],[data-act="lap"],[data-act="veg-inc"]');
    if (!el) return;
    e.preventDefault();
    ACT[el.dataset.act](el.dataset, e);
  });
  document.addEventListener('change', e => {
    const el = e.target;
    if ((el.id === 'rom-file' || el.id === 'rom-file2') && el.files && el.files[0]) { S.m.method = 'camera'; startFile(el.files[0]); return; }
    if ((el.id === 'g-file' || el.id === 'g-file2') && el.files && el.files[0]) { S.m.result = null; S.m.frames = null; startFile(el.files[0]); return; }
    if (el.dataset.cmpsel) { S.cmp[el.dataset.cmpsel] = el.value; render(); return; }
    if (el.dataset.act === 'histpid') { S.histPid = el.value; render(); return; }
    if (el.dataset.bind) bind(el, true);
  });
  document.addEventListener('input', e => { const el = e.target;
    if (el.id === 'rom-seek' && CAM.video && CAM.video.duration) { CAM.video.currentTime = el.value / 1000 * CAM.video.duration; return; } if (el.dataset.bind && el.type !== 'checkbox' && el.tagName !== 'SELECT') bind(el, false); });

  function bind(el, isChange) {
    const path = el.dataset.bind.split('.');
    let o = S.m;
    for (let i = 0; i < path.length - 1; i++) o = o[path[i]];
    const k = path[path.length - 1];
    const v = el.type === 'checkbox' ? el.checked : el.dataset.num ? num(el.value) : el.value;
    o[k] = v;
    // 入力中はフォーカスを保つため、再描画はchange時（入力確定時）だけ
    if (isChange && (el.dataset.rerender || el.type === 'checkbox' || el.tagName === 'SELECT' || S.m && T(S.testId)?.kind === 'sixmwt')) render();
  }

  // 一部のiOSでは音声リストの読み込みが遅いので、先に呼んでおく
  if ('speechSynthesis' in window) { speechSynthesis.getVoices(); }

  // 戻る操作や再読み込みで計測中のデータを失わないよう確認する
  window.addEventListener('beforeunload', e => {
    const m = S.m; if (m && (m.running || m.phase === 'count' || m.phase === 'run')) { e.preventDefault(); e.returnValue = ''; }
  });

  // 想定外のエラーを画面に表示（Androidなどで動かないときに原因がわかるように）
  window.addEventListener('error', e => { try { toast('エラー: ' + (e.message || '').slice(0, 120)); } catch (x) { } });
  window.addEventListener('unhandledrejection', e => { try { toast('エラー: ' + String(e.reason && (e.reason.message || e.reason)).slice(0, 120)); } catch (x) { } });

  render();
})();
