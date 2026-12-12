/* =========================================================
 * HIREKOTO MOTION LAB — カメラ＋姿勢推定（MediaPipe Pose Landmarker）
 * 推定はすべてiPadの中で行う。映像はどこにも送らない。
 * ========================================================= */
(function () {
  'use strict';

  const MP_VER = '1.4.0';
  // ① アプリと同じ場所に置いたファイル（院内サーバー配布用・オフライン可）
  // ② 見つからなければ公式CDNから読み込む（インターネット接続が必要）
  const SOURCES = [
    { lib: './mediapipe/vision_bundle.mjs', wasm: './mediapipe/wasm', model: './mediapipe/pose_landmarker_full.task' },
    { lib: `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MP_VER}/vision_bundle.mjs`, wasm: `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MP_VER}/wasm`,
      model: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/latest/pose_landmarker_full.task' },
  ];

  // MediaPipe の点番号（左右は「本人から見た」左右）
  const LM = { nose: 0, lSh: 11, rSh: 12, lEl: 13, rEl: 14, lWr: 15, rWr: 16, lHip: 23, rHip: 24 };
  const BONES = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28]];

  let landmarker = null, loading = null;

  async function load(onStatus) {
    if (landmarker) return landmarker;
    if (loading) return loading;
    loading = (async () => {
      let lastErr = null;
      for (const src of SOURCES) {
        try {
          onStatus && onStatus(src.lib.startsWith('http') ? 'インターネットからAIモデルを読み込み中…' : 'AIモデルを読み込み中…');
          const vision = await import(src.lib);
          const fileset = await vision.FilesetResolver.forVisionTasks(src.wasm);
          for (const delegate of ['GPU', 'CPU']) {
            try {
              landmarker = await vision.PoseLandmarker.createFromOptions(fileset, {
                baseOptions: { modelAssetPath: src.model, delegate },
                runningMode: 'VIDEO', numPoses: 1,
                minPoseDetectionConfidence: 0.5, minPosePresenceConfidence: 0.5, minTrackingConfidence: 0.5,
              });
              return landmarker;
            } catch (e) { lastErr = e; }
          }
        } catch (e) { lastErr = e; }
      }
      loading = null;
      throw lastErr || new Error('AIモデルを読み込めませんでした');
    })();
    return loading;
  }

  // ---------- 角度計算（画像の2D座標） ----------
  const deg = r => r * 180 / Math.PI;
  const px = (p, w, h) => ({ x: p.x * w, y: p.y * h, v: p.visibility ?? 1 });

  /**
   * 肩の挙上角度を計算する。
   * 基本軸: 肩峰を通る床への垂直線（日整会・リハ医学会の測定法）＝ 画像の鉛直線
   * 移動軸: 上腕骨（肩→肘）
   * motion: 'flex' 屈曲 / 'ext' 伸展（カメラは真横） / 'abd' 外転（カメラは正面か背面）
   * side: 'R' | 'L'（本人の右・左）
   */
  function shoulderAngle(lm, w, h, motion, side) {
    const S = side === 'R' ? LM.rSh : LM.lSh, E = side === 'R' ? LM.rEl : LM.lEl, H = side === 'R' ? LM.rHip : LM.lHip;
    const oS = side === 'R' ? LM.lSh : LM.rSh, oH = side === 'R' ? LM.lHip : LM.rHip;
    const sh = px(lm[S], w, h), el = px(lm[E], w, h), hip = px(lm[H], w, h);
    const osh = px(lm[oS], w, h), ohip = px(lm[oH], w, h), nose = px(lm[LM.nose], w, h);
    const vis = Math.min(sh.v, el.v, hip.v);
    const u = { x: el.x - sh.x, y: el.y - sh.y };            // 上腕（下向きが+y）
    const shMid = { x: (sh.x + osh.x) / 2, y: (sh.y + osh.y) / 2 }, hipMid = { x: (hip.x + ohip.x) / 2, y: (hip.y + ohip.y) / 2 };
    const t = { x: shMid.x - hipMid.x, y: shMid.y - hipMid.y }; // 体幹（上向き）

    let angle, trunk, dir;
    if (motion === 'abd') {
      // 外向き＝肩から見て反対側の肩と逆の方向
      dir = Math.sign(sh.x - osh.x) || 1;
      angle = deg(Math.atan2(u.x * dir, u.y));
      // 体幹の側屈（反対側に傾くと外転角度が大きく見える）: +は反対側への傾き
      trunk = deg(Math.atan2(-t.x * dir, -t.y));
    } else {
      // 顔の向き（鼻が肩より前）で前方向を決める
      dir = Math.sign(nose.x - shMid.x) || 1;
      angle = deg(Math.atan2(u.x * dir, u.y)); // +前方（屈曲）、−後方（伸展）
      // 体幹の前後傾: +は後ろに反る（屈曲を大きく見せる代償）
      trunk = deg(Math.atan2(-t.x * dir, -t.y));
    }
    if (angle < -150) angle += 360; // 真上を少し越えた場合
    let value;
    if (motion === 'ext') value = Math.max(0, -angle);
    else value = Math.max(0, angle);
    // 体幹に対する上腕の角度（参考）
    const tl = Math.hypot(t.x, t.y), ul = Math.hypot(u.x, u.y);
    const rel = tl && ul ? deg(Math.acos(Math.max(-1, Math.min(1, (-t.x * u.x + -t.y * u.y) / (tl * ul))))) : null;
    return { value, trunk, rel, vis, pts: { sh, el, hip } };
  }

  // ---------- 描画 ----------
  function draw(ctx, lm, w, h, hi, color) {
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(0,200,255,.85)'; ctx.lineWidth = Math.max(3, w / 250);
    ctx.shadowColor = '#00c8ff'; ctx.shadowBlur = 8;
    for (const [a, b] of BONES) {
      if ((lm[a].visibility ?? 1) < 0.3 || (lm[b].visibility ?? 1) < 0.3) continue;
      ctx.beginPath(); ctx.moveTo(lm[a].x * w, lm[a].y * h); ctx.lineTo(lm[b].x * w, lm[b].y * h); ctx.stroke();
    }
    ctx.shadowBlur = 0;
    if (hi) {
      const { sh, el } = hi.pts;
      // 基本軸（鉛直線）と移動軸（上腕）
      const L = Math.hypot(el.x - sh.x, el.y - sh.y) * 1.25;
      ctx.setLineDash([10, 8]); ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(sh.x, sh.y); ctx.lineTo(sh.x, sh.y + L); ctx.stroke(); ctx.setLineDash([]);
      ctx.strokeStyle = color || '#ff4fa3'; ctx.lineWidth = Math.max(5, w / 160); ctx.shadowColor = color || '#ff4fa3'; ctx.shadowBlur = 12;
      ctx.beginPath(); ctx.moveTo(sh.x, sh.y); ctx.lineTo(sh.x + (el.x - sh.x) * 1.25, sh.y + (el.y - sh.y) * 1.25); ctx.stroke();
      ctx.shadowBlur = 0;
      // 角度の弧
      const a0 = Math.PI / 2, a1 = Math.atan2(el.y - sh.y, el.x - sh.x);
      ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(sh.x, sh.y, L * 0.35, Math.min(a0, a1), Math.max(a0, a1)); ctx.stroke();
      ctx.fillStyle = '#fff';
      for (const p of [sh, el]) { ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(5, w / 200), 0, Math.PI * 2); ctx.fill(); }
    }
  }

  // ---------- 中央値フィルタ（ブレを抑える） ----------
  function smoother(n = 5) {
    const buf = [];
    return v => { buf.push(v); if (buf.length > n) buf.shift(); const s = buf.slice().sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };
  }

  // ---------- iPadの傾き（加速度センサー） ----------
  let tilt = null;
  async function enableTilt() {
    try {
      if (typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function') {
        const r = await DeviceMotionEvent.requestPermission(); if (r !== 'granted') return false;
      }
      window.addEventListener('devicemotion', e => {
        const g = e.accelerationIncludingGravity; if (!g || g.x == null) return;
        const ang = (screen.orientation && screen.orientation.angle) || window.orientation || 0;
        const landscape = Math.abs(ang) === 90;
        const gx = Math.abs(g.x), gy = Math.abs(g.y), gz = Math.abs(g.z), gm = Math.hypot(g.x, g.y, g.z) || 9.8;
        // roll: 画面の上下方向と重力のずれ（画像が回転して見える量）／ pitch: 前後の傾き
        const roll = landscape ? deg(Math.atan2(gy, gx)) : deg(Math.atan2(gx, gy));
        const pitch = deg(Math.asin(Math.min(1, gz / gm)));
        tilt = { roll, pitch };
      });
      return true;
    } catch (e) { return false; }
  }

  // 推定のタイムスタンプは単調増加でなければならないので、全体で共有する
  let lastTs = 0;
  const nextTs = () => (lastTs = Math.max(performance.now(), lastTs + 1));

  window.HKPose = { nextTs, load, shoulderAngle, draw, smoother, enableTilt, getTilt: () => tilt, LM };
})();
