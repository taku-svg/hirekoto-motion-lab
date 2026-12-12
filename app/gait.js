/* =========================================================
 * HIREKOTO MOTION LAB — 歩行分析（矢状面・動画）
 * 真横から撮った歩行動画を1コマずつ姿勢推定し、
 * 股関節・膝関節・足関節の角度と、歩行周期ごとの波形を求める。
 *  - 初期接地（IC）と足尖離地（TO）は Zeni ら(2008)の方法:
 *    骨盤に対する踵の前後位置が最大 = IC、つま先の位置が最小 = TO
 * ========================================================= */
(function () {
  'use strict';
  const I = { lSh: 11, rSh: 12, lHip: 23, rHip: 24, lKnee: 25, rKnee: 26, lAnk: 27, rAnk: 28, lHeel: 29, rHeel: 30, lToe: 31, rToe: 32, nose: 0 };
  const SIDE = {
    R: { hip: I.rHip, knee: I.rKnee, ank: I.rAnk, heel: I.rHeel, toe: I.rToe },
    L: { hip: I.lHip, knee: I.lKnee, ank: I.lAnk, heel: I.lHeel, toe: I.lToe },
  };
  const deg = r => r * 180 / Math.PI;
  const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

  // 進行方向（+1: 画面右へ、−1: 左へ）。骨盤の移動、だめなら顔の向き
  function direction(frames) {
    const pts = frames.filter(f => f.lm).map(f => mid(f.lm[I.lHip], f.lm[I.rHip]).x * f.w);
    if (pts.length > 5 && Math.abs(pts[pts.length - 1] - pts[0]) > frames[0].w * 0.05) return Math.sign(pts[pts.length - 1] - pts[0]);
    let s = 0; frames.forEach(f => { if (f.lm) s += f.lm[I.nose].x - mid(f.lm[I.lSh], f.lm[I.rSh]).x; });
    return Math.sign(s) || 1;
  }

  // 1コマの関節角度（度）。+は屈曲／背屈
  function frameAngles(f, dir, side) {
    const lm = f.lm, w = f.w, h = f.h, S = SIDE[side];
    const P = i => ({ x: lm[i].x * w, y: lm[i].y * h, v: lm[i].visibility ?? 1 });
    const sh = mid(P(I.lSh), P(I.rSh)), hip = P(S.hip), knee = P(S.knee), ank = P(S.ank), heel = P(S.heel), toe = P(S.toe);
    const a = v => deg(Math.atan2(v.x * dir, v.y)); // 下向き=0、前向き=+90
    const trunkDown = { x: hip.x - sh.x, y: hip.y - sh.y };
    const thigh = { x: knee.x - hip.x, y: knee.y - hip.y };
    const shank = { x: ank.x - knee.x, y: ank.y - knee.y };
    const hipA = a(thigh) - a(trunkDown);
    const kneeA = a(thigh) - a(shank);
    const up = { x: knee.x - ank.x, y: knee.y - ank.y }, foot = { x: toe.x - heel.x, y: toe.y - heel.y };
    const c = (up.x * foot.x + up.y * foot.y) / (Math.hypot(up.x, up.y) * Math.hypot(foot.x, foot.y) || 1);
    const ankA = 90 - deg(Math.acos(Math.max(-1, Math.min(1, c))));
    const pel = mid(P(I.lHip), P(I.rHip));
    return {
      hip: hipA, knee: kneeA, ankle: ankA,
      vis: Math.min(hip.v, knee.v, ank.v), visFoot: Math.min(heel.v, toe.v),
      heelRel: (heel.x - pel.x) * dir, toeRel: (toe.x - pel.x) * dir,
    };
  }

  // 欠損を線形補間し、移動平均で平滑化
  function fillSmooth(arr, win = 5) {
    const n = arr.length, out = arr.slice();
    let last = -1;
    for (let i = 0; i < n; i++) {
      if (out[i] != null && isFinite(out[i])) {
        if (last >= 0 && i - last > 1) for (let k = last + 1; k < i; k++) out[k] = out[last] + (out[i] - out[last]) * (k - last) / (i - last);
        else if (last < 0) for (let k = 0; k < i; k++) out[k] = out[i];
        last = i;
      }
    }
    if (last < 0) return arr.map(() => null);
    for (let k = last + 1; k < n; k++) out[k] = out[last];
    const h = Math.floor(win / 2);
    return out.map((_, i) => { let s = 0, c = 0; for (let k = Math.max(0, i - h); k <= Math.min(n - 1, i + h); k++) { s += out[k]; c++; } return s / c; });
  }

  // 局所最大の検出（window秒の範囲で最大、かつ平均より大きい）
  function peaks(sig, times, winSec, wantMax) {
    const n = sig.length, idx = [];
    const mean = sig.reduce((a, b) => a + b, 0) / n;
    for (let i = 1; i < n - 1; i++) {
      const v = sig[i];
      if (wantMax ? v <= mean : v >= mean) continue;
      let ok = true;
      for (let k = i - 1; k >= 0 && times[i] - times[k] <= winSec; k--) if (wantMax ? sig[k] > v : sig[k] < v) { ok = false; break; }
      if (ok) for (let k = i + 1; k < n && times[k] - times[i] <= winSec; k++) if (wantMax ? sig[k] >= v : sig[k] <= v) { ok = false; break; }
      if (ok) idx.push(i);
    }
    return idx;
  }

  const interp = (times, vals, t) => {
    let k = 0; while (k < times.length - 2 && times[k + 1] < t) k++;
    const t0 = times[k], t1 = times[k + 1]; const r = t1 > t0 ? (t - t0) / (t1 - t0) : 0;
    return vals[k] + (vals[k + 1] - vals[k]) * Math.max(0, Math.min(1, r));
  };

  /**
   * frames: [{ t: 秒, lm: 33点(正規化) | null, w, h }]
   * 戻り値: { dir, sides: { R:{...}, L:{...} }, temporal }
   */
  function analyze(frames) {
    const dir = direction(frames);
    const times = frames.map(f => f.t);
    const res = { dir, sides: {}, frames: frames.length, duration: times[times.length - 1] - times[0] };
    for (const side of ['R', 'L']) {
      const raw = frames.map(f => f.lm ? frameAngles(f, dir, side) : null);
      const pick = (k, vk = 'vis') => raw.map(r => r && r[vk] >= 0.5 ? r[k] : null);
      const series = {
        hip: fillSmooth(pick('hip')), knee: fillSmooth(pick('knee')), ankle: fillSmooth(pick('ankle', 'visFoot')),
        heel: fillSmooth(pick('heelRel', 'visFoot'), 3), toe: fillSmooth(pick('toeRel', 'visFoot'), 3),
      };
      const visMean = raw.filter(Boolean).reduce((a, r) => a + r.vis, 0) / (raw.filter(Boolean).length || 1);
      if (series.heel[0] == null) { res.sides[side] = { ok: false, visMean, series }; continue; }
      const ic = peaks(series.heel, times, 0.35, true);
      const to = peaks(series.toe, times, 0.35, false);
      // 歩行周期（IC→次のIC）
      let cycles = [];
      for (let i = 0; i < ic.length - 1; i++) {
        const t0 = times[ic[i]], t1 = times[ic[i + 1]];
        const toIn = to.map(j => times[j]).find(tt => tt > t0 && tt < t1);
        cycles.push({ t0, t1, dur: t1 - t0, stance: toIn != null ? (toIn - t0) / (t1 - t0) * 100 : null });
      }
      if (cycles.length) { // 長すぎる・短すぎる周期を除く（中央値の0.6〜1.5倍）
        const md = cycles.map(c => c.dur).sort((a, b) => a - b)[Math.floor(cycles.length / 2)];
        cycles = cycles.filter(c => c.dur > md * 0.6 && c.dur < md * 1.5 && c.dur > 0.5 && c.dur < 3);
      }
      const norm = k => cycles.map(c => Array.from({ length: 101 }, (_, p) => interp(times, series[k], c.t0 + c.dur * p / 100)));
      const mean = curves => curves.length ? curves[0].map((_, p) => curves.reduce((a, c) => a + c[p], 0) / curves.length) : null;
      const sd = (curves, m) => curves.length > 1 ? m.map((v, p) => Math.sqrt(curves.reduce((a, c) => a + (c[p] - v) ** 2, 0) / (curves.length - 1))) : null;
      const curves = {};
      for (const k of ['hip', 'knee', 'ankle']) { const cs = norm(k); const m = mean(cs); curves[k] = m ? { mean: m.map(v => +v.toFixed(1)), sd: sd(cs, m)?.map(v => +v.toFixed(1)) || null } : null; }
      const stanceVals = cycles.map(c => c.stance).filter(v => v != null);
      const stance = stanceVals.length ? stanceVals.reduce((a, b) => a + b, 0) / stanceVals.length : null;
      res.sides[side] = {
        ok: cycles.length > 0, visMean, series, ic: ic.map(i => times[i]), to: to.map(i => times[i]), cycles, curves,
        strideTime: cycles.length ? cycles.reduce((a, c) => a + c.dur, 0) / cycles.length : null,
        stance,
        metrics: curves.knee ? metricsOf(curves, stance) : null,
      };
    }
    // ケイデンス: 両側のICの数と時間から
    const allIC = [...(res.sides.R.ic || []), ...(res.sides.L.ic || [])].sort((a, b) => a - b);
    res.temporal = {
      cadence: allIC.length >= 3 ? (allIC.length - 1) / (allIC[allIC.length - 1] - allIC[0]) * 60 : null,
      strideR: res.sides.R.strideTime, strideL: res.sides.L.strideTime,
      stanceR: res.sides.R.stance, stanceL: res.sides.L.stance,
    };
    return res;
  }

  function metricsOf(curves, stancePct) {
    const st = Math.round(stancePct ?? 60); // 立脚期の終わり（%）
    const seg = (arr, a, b) => arr.slice(a, b + 1);
    const k = curves.knee.mean, h = curves.hip.mean, a = curves.ankle ? curves.ankle.mean : null;
    const max = x => Math.max(...x), min = x => Math.min(...x);
    return {
      kneeIC: k[0], kneeStanceMax: max(seg(k, 0, Math.min(40, st))), kneeStanceMin: min(seg(k, 10, st)), kneeSwingMax: max(seg(k, st, 100)), kneeROM: max(k) - min(k),
      hipMax: max(h), hipMin: min(h), hipROM: max(h) - min(h),
      ankMax: a ? max(seg(a, 0, st)) : null, ankMin: a ? min(a) : null, ankROM: a ? max(a) - min(a) : null,
    };
  }

  const METRIC_LABELS = [
    ['kneeIC', '膝 初期接地時の屈曲', '約5°'],
    ['kneeStanceMax', '膝 荷重応答期の最大屈曲', '約15〜20°'],
    ['kneeStanceMin', '膝 立脚期の最小屈曲（伸展）', '約0〜5°'],
    ['kneeSwingMax', '膝 遊脚期の最大屈曲', '約60°'],
    ['hipMax', '股 最大屈曲', '約30°'],
    ['hipMin', '股 最大伸展（−が伸展）', '約−10°'],
    ['ankMax', '足 立脚期の最大背屈', '約10°'],
    ['ankMin', '足 最大底屈（−が底屈）', '約−15〜−20°'],
  ];

  // ---------- 動画を1コマずつ解析 ----------
  async function processVideo(video, landmarker, opts) {
    const fps = opts.fps || 30, dt = 1 / fps;
    const t0 = opts.start || 0, t1 = Math.min(opts.end || video.duration, video.duration);
    const frames = [];
    let ts = performance.now();
    video.pause();
    for (let t = t0; t <= t1 + 1e-6; t += dt) {
      if (opts.cancel && opts.cancel()) break;
      await seek(video, t);
      ts += 1000 / fps;
      let lm = null;
      try { const r = landmarker.detectForVideo(video, ts); lm = r.landmarks && r.landmarks[0] ? r.landmarks[0].map(p => ({ x: p.x, y: p.y, visibility: p.visibility })) : null; } catch (e) { lm = null; }
      frames.push({ t, lm, w: video.videoWidth, h: video.videoHeight });
      opts.onProgress && opts.onProgress((t - t0) / (t1 - t0 || 1), frames[frames.length - 1]);
    }
    return frames;
  }
  function seek(video, t) {
    return new Promise(res => {
      if (Math.abs(video.currentTime - t) < 1e-4 && video.readyState >= 2) return res();
      const done = () => { video.removeEventListener('seeked', done); clearTimeout(to); res(); };
      const to = setTimeout(done, 1500);
      video.addEventListener('seeked', done);
      video.currentTime = t;
    });
  }

  window.HKGait = { analyze, processVideo, frameAngles, direction, fillSmooth, peaks, METRIC_LABELS, SIDE };
})();
