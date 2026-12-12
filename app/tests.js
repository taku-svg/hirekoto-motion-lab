/* =========================================================
 * HIREKOTO MOTION LAB — 評価テスト定義（プロトコル・基準値・出典）
 * 文献・公的マニュアルをもとに要約した内容。施設の手順書がある場合はそちらを優先する。
 * ========================================================= */
(function () {
  'use strict';

  // ---- 基準値テーブル ----
  // Rikli & Jones (1999, 2013) Senior Fitness Test 30秒椅子立ち上がり 標準範囲（25–75パーセンタイル）
  const CS30_NORMS = {
    F: [[60, 64, 12, 17], [65, 69, 11, 16], [70, 74, 10, 15], [75, 79, 10, 15], [80, 84, 9, 14], [85, 89, 8, 13], [90, 94, 4, 11]],
    M: [[60, 64, 14, 19], [65, 69, 12, 18], [70, 74, 12, 17], [75, 79, 11, 17], [80, 84, 10, 15], [85, 89, 8, 14], [90, 94, 7, 12]],
  };
  // Bohannon (2006) 5回立ち上がり 年代別平均（秒）
  const STS5_NORMS = [[60, 69, 11.4], [70, 79, 12.6], [80, 89, 14.8]];
  // Bohannon (2006) TUG 年代別平均（秒）
  const TUG_NORMS = [[60, 69, 8.1], [70, 79, 9.2], [80, 99, 11.3]];
  // Bohannon & Andrews (2011) 快適歩行速度 年代別平均（m/s）
  const GAIT_NORMS = {
    M: [[20, 29, 1.36], [30, 39, 1.43], [40, 49, 1.43], [50, 59, 1.43], [60, 69, 1.34], [70, 79, 1.26], [80, 99, 0.97]],
    F: [[20, 29, 1.34], [30, 39, 1.34], [40, 49, 1.39], [50, 59, 1.31], [60, 69, 1.24], [70, 79, 1.13], [80, 99, 0.94]],
  };

  const findRow = (rows, age) => rows.find(r => age >= r[0] && age <= r[1]);

  const flag = (level, text) => ({ level, text }); // level: good | warn | bad | info

  // ---- 歩行テスト共通の解釈 ----
  function interpretGait(speed, p, mode) {
    const out = [];
    if (!speed) return out;
    if (mode === 'max') {
      out.push(flag('info', '最大歩行速度。快適歩行速度との差は「速度を上げる余力」の指標になる。'));
    } else {
      if (speed < 0.4) out.push(flag('bad', '0.4 m/s 未満: 屋内歩行レベル（Perry 1995、脳卒中者の分類）'));
      else if (speed < 0.8) out.push(flag('warn', '0.4〜0.8 m/s: 限定的な屋外歩行レベル（Perry 1995）'));
      else out.push(flag('good', '0.8 m/s 以上: 屋外歩行が可能なレベル（Perry 1995）'));
      if (speed < 1.0) out.push(flag('warn', '1.0 m/s 未満: サルコペニアの歩行速度低下の基準に該当（AWGS 2019）'));
      if (p && p.age && p.sex && GAIT_NORMS[p.sex]) {
        const r = findRow(GAIT_NORMS[p.sex], p.age);
        if (r) out.push(flag('info', `同年代の快適歩行速度の平均: ${r[2]} m/s（Bohannon & Andrews 2011）`));
      }
    }
    out.push(flag('info', '臨床的に意味のある変化（MCID）の目安: 0.10 m/s、小さな変化: 0.05 m/s（Perera 2006、高齢者）'));
    return out;
  }

  const WALK_CAMERA = '歩行路の中央から真横に4〜5m離して、腰の高さに置く。測定区間全体と足元が映るように（将来の動画解析用）。';

  window.TESTS = [
    // =====================================================
    {
      id: 'cs30',
      name: '30秒椅子立ち上がりテスト',
      short: 'CS-30',
      en: '30-Second Chair Stand Test',
      category: '下肢筋力',
      color: 'cyan',
      kind: 'count30',
      unit: '回',
      purpose: '下肢筋力と立ち座り動作の持久性の評価。高齢者の転倒リスクのスクリーニングにも使う。',
      equipment: ['肘掛けのない椅子（座面高 約40〜43cm、背もたれ付き）', '壁（椅子が動かないよう背もたれ側を壁につける）', 'ストップウォッチ'],
      setup: [
        '椅子の座面のやや前方に座り、背筋を伸ばす',
        '両足は肩幅程度に開き、足底を床につける（足は膝よりやや後ろ）',
        '両腕は胸の前で組む（腕は使わない）',
      ],
      instruction: '「腕を胸の前で組んだまま、30秒間できるだけ多く、立って座ってを繰り返してください。立つときは膝と腰を完全に伸ばし、座るときはお尻をしっかり座面につけてください。」',
      procedure: [
        '最初に検者がやって見せ、1〜2回練習してもらう',
        '「はい」の合図で開始し、30秒間計測する',
        '完全に立ち上がった回数を数える（膝・股関節が伸びた立位で1回）',
        '30秒の時点で半分以上立ち上がっていれば1回に数える',
      ],
      end: ['30秒が経過した時点で終了'],
      trials: '練習後に1回（Rikli & Jones の方法）',
      safety: [
        '椅子は壁につけて固定する。検者は横に立って転倒に備える',
        '膝痛・めまい・強い息切れが出たら中止する',
        '腕を使わないと立てない場合は「0回」と記録し、上肢を使った回数を別に記録する',
      ],
      camera: '椅子の真横から2〜3m離し、腰の高さに置く。将来、立ち上がり回数の自動カウントと膝・股関節角度の解析に使う予定。',
      interpret(v, p) {
        const out = [];
        if (v == null) return out;
        if (p && p.age && p.sex && CS30_NORMS[p.sex]) {
          const r = findRow(CS30_NORMS[p.sex], p.age);
          if (r) {
            if (v < r[2]) out.push(flag('bad', `同年代の標準範囲（${r[2]}〜${r[3]}回）を下回る。下肢筋力の低下と転倒リスクが考えられる（Rikli & Jones、CDC STEADI）`));
            else if (v > r[3]) out.push(flag('good', `同年代の標準範囲（${r[2]}〜${r[3]}回）を上回る`));
            else out.push(flag('good', `同年代の標準範囲内（${r[2]}〜${r[3]}回）`));
          } else out.push(flag('info', '基準値は60〜94歳が対象'));
        } else out.push(flag('info', '年齢と性別を入力すると、同年代の基準値と比べられる'));
        return out;
      },
      normsTable: {
        head: ['年齢', '女性', '男性'],
        rows: CS30_NORMS.F.map((r, i) => [`${r[0]}〜${r[1]}歳`, `${r[2]}〜${r[3]}回`, `${CS30_NORMS.M[i][2]}〜${CS30_NORMS.M[i][3]}回`]),
        caption: 'Rikli & Jones による標準範囲（25〜75パーセンタイル）',
      },
      refs: [
        { t: 'Jones CJ, Rikli RE, Beam WC. A 30-s chair-stand test as a measure of lower body strength in community-residing older adults. Res Q Exerc Sport. 1999', u: 'https://pubmed.ncbi.nlm.nih.gov/10380242/' },
        { t: 'Shirley Ryan AbilityLab: 30 Second Sit to Stand Test', u: 'https://www.sralab.org/rehabilitation-measures/30-second-sit-stand-test' },
      ],
    },
    // =====================================================
    {
      id: 'sts5',
      name: '5回立ち座りテスト',
      short: '5×STS',
      en: 'Five Times Sit to Stand Test',
      category: '下肢筋力',
      color: 'cyan',
      kind: 'timer',
      unit: '秒',
      lowerBetter: true,
      adopt: 'best',
      purpose: '下肢筋力、立ち座りの速さ、バランスの評価。転倒リスクやサルコペニアのスクリーニングに使う。',
      equipment: ['肘掛けのない椅子（座面高 約43cm、背もたれ付き）', '壁（椅子を固定する）', 'ストップウォッチ'],
      setup: [
        '背もたれに背中をつけて座る',
        '両腕は胸の前で組む',
        '足底を床につける（足の位置は毎回同じにする）',
      ],
      instruction: '「腕を胸の前で組んだまま、できるだけ速く5回、立って座ってを繰り返してください。毎回しっかり立ち上がり、しっかり座ってください。」',
      procedure: [
        '検者がやって見せ、1回練習してもらう',
        '「はい」の合図で計測を始める',
        '5回目に立ち上がった後、座ってお尻が座面についた時点で止める',
        '回数は声に出して数える（数えるだけで、励ましの声かけはしない）',
      ],
      end: ['5回目の着座で終了', '腕を使った、または完全に立ち上がれない場合は「実施不可」として記録する'],
      trials: '練習後に1〜2回（2回行う場合は速い方を採用するのが一般的）',
      safety: ['椅子を壁につけて固定し、検者は横で見守る', '座面の高さと腕の位置で時間が変わるので、再評価のときも同じ条件にする'],
      camera: '椅子の真横から2〜3m離し、腰の高さに置く。',
      interpret(v, p) {
        const out = [];
        if (v == null) return out;
        if (v > 15) out.push(flag('bad', '15秒を超える: 転倒を繰り返すリスクが高い（Buatois 2010、地域在住高齢者）'));
        else if (v >= 12) out.push(flag('warn', '12秒以上: 転倒リスクの精査をすすめる（地域在住高齢者）'));
        else out.push(flag('good', '12秒未満'));
        if (v >= 12) out.push(flag('warn', '12秒以上はサルコペニアの身体機能低下の基準にも該当（AWGS 2019）'));
        if (p && p.age) {
          const r = findRow(STS5_NORMS, p.age);
          if (r) out.push(flag('info', `同年代の平均: ${r[2]}秒（Bohannon 2006）`));
        }
        return out;
      },
      normsTable: { head: ['年齢', '平均'], rows: STS5_NORMS.map(r => [`${r[0]}〜${r[1]}歳`, `${r[2]}秒`]), caption: 'Bohannon 2006（メタ分析）' },
      refs: [
        { t: 'Buatois S, et al. Five times sit to stand test is a predictor of recurrent falls in healthy community-living subjects aged 65 and older. Phys Ther. 2010', u: 'https://www.sralab.org/rehabilitation-measures/five-times-sit-stand-test' },
        { t: 'Bohannon RW. Reference values for the five-repetition sit-to-stand test: a descriptive meta-analysis. Percept Mot Skills. 2006', u: 'https://edisciplinas.usp.br/pluginfile.php/7965291/mod_resource/content/1/bohannon2006.pdf' },
        { t: 'Shirley Ryan AbilityLab: 5x STS 実施手順', u: 'https://www.sralab.org/sites/default/files/2017-06/5x-STS.pdf' },
      ],
    },
    // =====================================================
    {
      id: 'tug',
      name: 'Timed Up and Go テスト',
      short: 'TUG',
      en: 'Timed Up and Go',
      category: '移動・バランス',
      color: 'magenta',
      kind: 'timer',
      unit: '秒',
      lowerBetter: true,
      modes: [{ id: 'max', label: '最大速度' }], // 院内標準: 最大速度で固定
      defaultMode: 'max',
      adopt: 'best',
      purpose: '立ち上がり、歩行、方向転換、着座を含めた、基本的な移動能力と動的バランスの評価。',
      equipment: ['肘掛け付きの椅子（座面高 約46cm）', '3m先の目印（コーンなど）', 'ストップウォッチ', 'メジャー'],
      setup: [
        '椅子の背もたれに背中をつけて座る（肘掛けに手を置いてよい）',
        '普段使っている靴と歩行補助具を使う（使った補助具を記録する）',
        '椅子の前脚から3mの位置に目印を置く',
      ],
      instruction: '「合図をしたら立ち上がり、できるだけ速く、でも安全に歩いて目印を回り、戻って椅子に座ってください。走らないでください。」',
      procedure: [
        '検者がやって見せ、1回練習してもらう',
        '「はい（スタート）」の合図で計測を始める',
        '3m先の目印を回る（回る方向は自由）',
        '椅子に戻り、背中が背もたれについた時点で止める',
      ],
      end: ['着座して背もたれに背中がついた時点で終了'],
      trials: '【院内標準】最大速度で行う（国内の運動器不安定症の評価と同じ条件）。練習1回の後に2回測り、良い方を採用。※原法（Podsiadlo 1991）は快適速度なので、文献の値と比べるときは条件の違いに注意する',
      safety: ['検者は対象者の斜め後ろについて歩き、転倒に備える', '補助具は必ず記録する。補助具が変わると結果を比べられない'],
      camera: '3mの歩行路全体が映るように、真横から5〜6m離して置く。',
      interpret(v, p, mode) {
        const out = [];
        if (v == null) return out;
        if (mode === 'max') {
          if (v >= 11) out.push(flag('bad', '11秒以上: 運動器不安定症の機能評価の基準に該当（日本整形外科学会ほか）'));
          else out.push(flag('good', '11秒未満（運動器不安定症の基準）'));
        }
        if (v > 13.5) out.push(flag('bad', '13.5秒を超える: 転倒リスクが高い（Shumway-Cook 2000、地域在住高齢者）'));
        else out.push(flag('good', '13.5秒以下（Shumway-Cook 2000 のカットオフ）'));
        if (v > 30) out.push(flag('bad', '30秒を超える: 移動に介助が必要なレベル（Podsiadlo 1991）'));
        if (p && p.age) {
          const r = findRow(TUG_NORMS, p.age);
          if (r) out.push(flag('info', `同年代の平均: ${r[2]}秒（Bohannon 2006）`));
        }
        out.push(flag('info', '転倒リスクのカットオフは対象集団で異なる（脳卒中の高齢者 >14秒、転倒外来の高齢者 >15秒など）'));
        return out;
      },
      normsTable: { head: ['年齢', '平均'], rows: TUG_NORMS.map(r => [`${r[0]}〜${r[1]}歳`, `${r[2]}秒`]), caption: 'Bohannon 2006（メタ分析）' },
      refs: [
        { t: 'Podsiadlo D, Richardson S. The timed "Up & Go": a test of basic functional mobility for frail elderly persons. J Am Geriatr Soc. 1991', u: 'https://pubmed.ncbi.nlm.nih.gov/1991946/' },
        { t: 'Shumway-Cook A, et al. Predicting the probability for falls in community-dwelling older adults using the Timed Up & Go Test. Phys Ther. 2000', u: 'https://www.sralab.org/rehabilitation-measures/timed-and-go' },
        { t: 'Shirley Ryan AbilityLab: TUG 実施手順', u: 'https://www.sralab.org/sites/default/files/2017-06/Timed%20Up%20and%20Go%20Test%20Instructions.pdf' },
      ],
    },
    // =====================================================
    {
      id: 'walk5',
      name: '5m歩行テスト',
      short: '5m歩行',
      en: '5-Meter Walk Test',
      category: '歩行',
      color: 'green',
      kind: 'timer',
      unit: '秒',
      lowerBetter: true,
      distance: 5,
      walk: true,
      modes: [{ id: 'comf', label: '通常歩行' }, { id: 'max', label: '最大歩行' }],
      defaultMode: 'comf',
      adopt: 'best',
      purpose: '通常歩行速度と最大歩行速度の評価。介護予防の事業で標準的に使われている。',
      equipment: ['11mの直線の歩行路（測定区間5m＋前後の予備路3mずつ）', 'テープ（開始線・終了線・予備路の端）', 'ストップウォッチ'],
      setup: [
        '測定区間5mの前後に、予備路を3mずつ取る（最低でも1m）',
        '予備路の端から歩き始め、反対側の予備路の端まで歩き切ってもらう',
        '普段使っている靴と歩行補助具を使う（記録する）',
      ],
      instruction: '通常歩行:「いつも歩いているように歩いてください。」\n最大歩行:「できるだけ速く歩いてください。（走らないでください）」',
      procedure: [
        '予備路の端に立ち、合図で歩き始める',
        '足が開始線を越えた時点で計測を始める',
        '足が終了線を越えた時点で止める',
        '止まらずに予備路の端まで歩き切ってもらう',
        '歩数を数えると、歩幅とケイデンスも計算できる',
      ],
      end: ['足が終了線を越えた時点で計測を終了'],
      trials: '通常と最大をそれぞれ2回ずつ（介護予防マニュアルでは良い方を採用）',
      safety: ['検者は斜め後ろで見守る', '教示の文言を統一する（文言によって速度が変わる）'],
      camera: WALK_CAMERA,
      interpret(v, p, mode) {
        if (v == null) return [];
        return interpretGait(5 / v, p, mode);
      },
      normsTable: {
        head: ['年齢', '男性 (m/s)', '女性 (m/s)'],
        rows: GAIT_NORMS.M.map((r, i) => [`${r[0]}〜${r[1]}歳`, r[2], GAIT_NORMS.F[i][2]]),
        caption: '快適歩行速度の平均（Bohannon & Andrews 2011、メタ分析）',
      },
      refs: [
        { t: '厚生労働省 介護予防マニュアル（改訂版）運動器の機能向上 資料', u: 'https://www.mhlw.go.jp/topics/2009/05/dl/tp0501-siryou3-5.pdf' },
        { t: '青森市 体力測定マニュアル（5m歩行・予備路3m）', u: 'https://www.city.aomori.aomori.jp/_res/projects/default_project/_page_/001/002/813/r7tairyokusokutei.pdf' },
        { t: '東京都 運動器の機能向上マニュアル', u: 'https://www.fukushi.metro.tokyo.lg.jp/documents/d/fukushi/kinoukoujou_manyuaru' },
      ],
    },
    // =====================================================
    {
      id: 'walk10',
      name: '10m歩行テスト',
      short: '10m歩行',
      en: '10-Meter Walk Test',
      category: '歩行',
      color: 'green',
      kind: 'timer',
      unit: '秒',
      lowerBetter: true,
      distance: 10,
      walk: true,
      modes: [{ id: 'comf', label: '快適歩行' }, { id: 'max', label: '最大歩行' }],
      defaultMode: 'comf',
      adopt: 'mean',
      purpose: '歩行速度の評価。神経疾患や整形疾患で国際的に最も広く使われている（米国神経理学療法学会のコアセット）。',
      equipment: ['14〜16mの直線の歩行路（測定区間10m＋前後の加速路・減速路2〜3mずつ）', 'テープ', 'ストップウォッチ'],
      setup: [
        '測定区間10mの前後に、加速路と減速路を2〜3mずつ取る',
        '歩行路の端から歩き始め、反対側の端まで歩き切ってもらう',
        '補助具と装具の有無、介助量を記録する',
      ],
      instruction: '快適歩行:「いつもの楽な速さで、反対側の線まで歩いてください。」\n最大歩行:「安全な範囲で、できるだけ速く反対側の線まで歩いてください。」',
      procedure: [
        '歩行路の端に立ち、合図で歩き始める',
        '最初の足が開始線（2m地点）を越えた時点で計測を始める',
        '最初の足が終了線（12m地点）を越えた時点で止める',
        '止まらずに歩行路の端まで歩いてもらう',
        '歩数を数えると、歩幅とケイデンスも計算できる',
      ],
      end: ['足が終了線を越えた時点で計測を終了'],
      trials: '快適と最大をそれぞれ2〜3回行い、平均を採用する。プロトコルの違いで結果が変わるので、毎回同じ方法で行う',
      safety: ['検者は斜め後ろで見守る', '歩行補助具や介助量が変わった場合は必ず記録する'],
      camera: WALK_CAMERA,
      interpret(v, p, mode) {
        if (v == null) return [];
        return interpretGait(10 / v, p, mode);
      },
      normsTable: {
        head: ['年齢', '男性 (m/s)', '女性 (m/s)'],
        rows: GAIT_NORMS.M.map((r, i) => [`${r[0]}〜${r[1]}歳`, r[2], GAIT_NORMS.F[i][2]]),
        caption: '快適歩行速度の平均（Bohannon & Andrews 2011、メタ分析）',
      },
      refs: [
        { t: 'ANPT Core Outcome Measures: 10 Meter Walk Test', u: 'https://www.neuropt.org/docs/default-source/cpgs/core-outcome-measures/core-measure-10-meter-walk-test-(10mwt)_final.pdf' },
        { t: 'Shirley Ryan AbilityLab: 10 Meter Walk Test', u: 'https://www.sralab.org/rehabilitation-measures/10-meter-walk-test' },
        { t: 'Perera S, et al. Meaningful change and responsiveness in common physical performance measures in older adults. J Am Geriatr Soc. 2006', u: 'https://pubmed.ncbi.nlm.nih.gov/16696738/' },
      ],
    },
    // =====================================================
    {
      id: 'sixmwt',
      name: '6分間歩行テスト',
      short: '6MWT',
      en: 'Six-Minute Walk Test',
      category: '持久力',
      color: 'yellow',
      kind: 'sixmwt',
      unit: 'm',
      purpose: '全身持久力と、日常生活に近いレベルの運動耐容能の評価（ATS ガイドライン 2002）。',
      equipment: ['平らでまっすぐな、人通りの少ない30mの廊下（3mごとに印をつける）', '折り返し用のコーン2個', 'スタートライン', 'ストップウォッチ（このアプリ）', '周回カウンター（このアプリ）', '椅子（休憩用、歩行路の近くに置く）', 'パルスオキシメーター', '血圧計', '修正Borgスケール', '緊急時の対応（酸素、AED、連絡手段）'],
      setup: [
        'ウォーミングアップは行わない',
        '開始前に、スタート地点近くの椅子で10分以上座って休む',
        '安静時の心拍数、SpO2、血圧、Borgスケール（呼吸困難、疲労）を記録する',
        '普段の靴と歩行補助具を使う。酸素を使う場合は流量と運び方を記録する',
      ],
      instruction: '「これから6分間、できるだけ長い距離を歩いていただきます。この廊下を、コーンを回りながら往復してください。6分は長いので、しっかり頑張る必要があります。息が切れたり疲れたりしたら、ペースを落としたり、立ち止まって休んだりしてかまいません。壁に寄りかかって休むこともできますが、歩けるようになったらすぐにまた歩き始めてください。コーンのところではためらわずに素早く回ってください。走ったりジョギングしたりはしないでください。準備はよろしいですか？」',
      procedure: [
        'スタートラインに立ってもらい、「はい、スタート」で計測を始める',
        '検者は一緒に歩かない（スタートライン付近にいる）',
        '1周（往復）ごとに周回ボタンを押す',
        '1分ごとに、決められた声かけだけを行う（下記。アプリが音声で読み上げることもできる）',
        '途中で止まってもタイマーは止めない。再び歩けるようになったら「歩けるようになったら、また歩き始めてください」と声をかける',
        '6分になったら「止まってください」と声をかけ、その場所に印をつける',
        '最後の周回の端数の距離を測り、終了後の心拍数、SpO2、血圧、Borgスケールを記録する',
      ],
      encouragement: [
        { at: 60, text: 'うまく歩けていますよ。残りはあと5分です。' },
        { at: 120, text: 'その調子を続けてください。残りはあと4分です。' },
        { at: 180, text: 'うまく歩けていますよ。半分が終わりました。' },
        { at: 240, text: 'その調子を続けてください。残りはあと2分です。' },
        { at: 300, text: 'うまく歩けていますよ。残りはあと1分です。' },
        { at: 345, text: 'もうすぐ「止まってください」と言います。そう言ったら、その場で止まってください。' },
        { at: 360, text: '止まってください。' },
      ],
      end: ['6分経過で終了', '中止基準に当てはまる場合は中止し、中止した時間、距離、理由を記録する'],
      trials: '1回（練習の効果があるので、試験的に2回行う場合は間に1時間以上空け、良い方を採用する）',
      safety: [
        '絶対的禁忌: 1か月以内の不安定狭心症や心筋梗塞',
        '相対的禁忌: 安静時の心拍数が120拍/分を超える、収縮期血圧が180mmHgを超える、拡張期血圧が100mmHgを超える',
        '中止基準: 胸痛、耐えられない呼吸困難、下肢のけいれん、ふらつき、冷や汗、顔面蒼白',
        'SpO2 が80%未満になったら中止を考える（ERS/ATS 2014）。可能ならSpO2を連続でモニターする',
      ],
      camera: '動画解析の対象外（長い距離を歩くため）。',
      interpret(v, p, ctx) {
        const out = [];
        if (v == null) return out;
        const pred = ctx && ctx.pred;
        if (pred) {
          const pct = Math.round((v / pred.pred) * 100);
          out.push(flag(v < pred.lln ? 'bad' : 'good', `予測値 ${Math.round(pred.pred)} m に対して ${pct}%（正常下限 ${Math.round(pred.lln)} m）Enright & Sherrill 1998`));
        } else out.push(flag('info', '年齢、性別、身長、体重を入力すると予測値を計算できる（Enright & Sherrill の式、40〜80歳の健常成人）'));
        out.push(flag('info', '臨床的に意味のある変化（MCID）: 約30m（慢性呼吸器疾患、ERS/ATS 2014）'));
        return out;
      },
      refs: [
        { t: 'ATS Statement: Guidelines for the Six-Minute Walk Test. Am J Respir Crit Care Med. 2002;166:111-117', u: 'https://pubmed.ncbi.nlm.nih.gov/12091180/' },
        { t: 'Holland AE, et al. An official ERS/ATS technical standard: field walking tests in chronic respiratory disease. Eur Respir J. 2014', u: 'https://publications.ersnet.org/lookup/doi/10.1183/09031936.00150314' },
        { t: 'Enright PL, Sherrill DL. Reference equations for the six-minute walk in healthy adults. Am J Respir Crit Care Med. 1998', u: 'https://pubmed.ncbi.nlm.nih.gov/9817683/' },
      ],
    },
    // =====================================================
    {
      id: 'sls',
      name: '片脚立位テスト（開眼）',
      short: '片脚立位',
      en: 'Single Leg Stance (Eyes Open)',
      category: 'バランス',
      color: 'magenta',
      kind: 'sls',
      unit: '秒',
      purpose: '静的バランスの評価。運動器不安定症の診断基準や、介護予防の評価に使われる。',
      equipment: ['ストップウォッチ（このアプリ）', '目の高さの目印（1〜2m前方）', '安全のために近くに壁か手すりがあること'],
      setup: [
        '靴を脱ぎ、両手を腰に当てる',
        '目を開けたまま、前方の目印を見る',
        '支持脚をどちらにするか決める（左右両方を測る）',
      ],
      instruction: '「両手を腰に当て、前の目印を見てください。合図をしたら、片方の足を床から5cmくらい上げて、できるだけ長く立っていてください。」',
      procedure: [
        '片足が床から離れた時点で計測を始める',
        '次のいずれかが起きた時点で止める',
        '上限の60秒に達したら止める（院内標準）',
        '左右それぞれ2回ずつ測り、良い方を採用する',
      ],
      end: ['上げた足が床につく、または支持脚につく', '支持脚の位置がずれる（ホッピングする）', '腰に当てた手が離れる', '体の一部が壁などに触れる'],
      trials: '【院内標準】上限60秒。左右それぞれ2回測り、良い方を採用（介護予防マニュアルと同じ方法）',
      safety: ['検者は対象者のすぐ横で、いつでも支えられる位置に立つ', '目印の位置と教示は毎回同じにする'],
      camera: '正面から3m離し、全身が映るように置く。将来、体幹の動揺と骨盤の傾きの解析に使う予定。',
      interpret(v) {
        const out = [];
        if (v == null) return out;
        if (v < 5) out.push(flag('bad', '5秒未満: けがにつながる転倒のリスクが高い（Vellas 1997）'));
        if (v < 15) out.push(flag('bad', '15秒未満: 運動器不安定症の機能評価の基準に該当'));
        else out.push(flag('good', '15秒以上（運動器不安定症の基準を満たさない）'));
        return out;
      },
      refs: [
        { t: '東京都 運動器の機能向上マニュアル（片脚立位、60秒以内、2回測定）', u: 'https://www.fukushi.metro.tokyo.lg.jp/documents/d/fukushi/kinoukoujou_manyuaru' },
        { t: '熊本市 体力測定マニュアル（新体力テスト準拠、最長120秒）', u: 'https://www.city.kumamoto.jp/kiji00316675/5_16675_334714_up_ZX5AU1CC.pdf' },
        { t: '厚生労働省 e-ヘルスネット 片足立ちテスト', u: 'https://kennet.mhlw.go.jp/information/information/dictionary/exercise/ys-062.html' },
        { t: 'Vellas BJ, et al. One-leg balance is an important predictor of injurious falls in older persons. J Am Geriatr Soc. 1997', u: 'https://pubmed.ncbi.nlm.nih.gov/9180669/' },
      ],
    },
    // =====================================================
    {
      id: 'fbs',
      name: 'FBS（Berg Balance Scale）',
      short: 'FBS',
      en: 'Functional Balance Scale / Berg Balance Scale',
      category: 'バランス',
      color: 'magenta',
      kind: 'fbs',
      unit: '点',
      purpose: '14項目の動作で、静的バランスと動的バランスを総合的に評価する（各0〜4点、満点56点）。',
      equipment: ['肘掛け付きの椅子と肘掛けのない椅子（または治療台）', 'ストップウォッチ（このアプリ）', '定規かメジャー（前方リーチ用）', '踏み台（高さ約20cm）', '床に置く物（スリッパなど）', '約4.5mの空間'],
      setup: ['項目の順番通りに実施する', '各項目で、指示を出してから動作を見て採点する', '対象者が実際にできたことを採点する'],
      instruction: '各項目の「指示」を、示された通りに伝える。必要であれば一度やって見せる。',
      procedure: [
        '各項目は 0〜4点 で採点する',
        '基準のうち、当てはまる最も低い点数をつける',
        '時間や距離の条件がある項目は、ストップウォッチやメジャーで確認する',
        '多くの項目で、1回の試技で採点する。2回以上行う項目は、最も良い結果で採点する',
        '項目2で4点なら、項目3も満点（4点）とする',
      ],
      end: ['14項目すべてを採点して終了（所要時間は15〜20分）'],
      trials: '各項目1回（項目ごとの指示に従う）',
      safety: ['検者はいつでも支えられる位置で見守る', '転倒の危険がある項目（閉眼、片脚立位、360°回転など）は特に注意する'],
      camera: '項目によって、正面か側方から全身が映るように置く。',
      interpret(v) {
        const out = [];
        if (v == null) return out;
        if (v <= 20) out.push(flag('bad', '0〜20点: 転倒リスクが高い（車椅子レベル）'));
        else if (v <= 40) out.push(flag('warn', '21〜40点: 転倒リスクは中等度（介助や補助具を使って歩くレベル）'));
        else out.push(flag('good', '41〜56点: 転倒リスクは低い（自立レベル）'));
        if (v < 45) out.push(flag('warn', '45点未満: 転倒リスクあり。安全に一人で歩けるかどうか、補助具が必要かどうかの目安（Berg 1992）'));
        out.push(flag('info', '最小可検変化量（MDC）は対象者によって異なる（高齢者で約4〜7点、施設入所者で約8点）'));
        return out;
      },
      // 各項目は Berg Balance Scale の内容を日本語で要約したもの
      items: [
        { n: 1, title: '椅子からの立ち上がり', instr: '「手を使わずに立ち上がってください。」', timer: 0,
          c: ['中等度から最大の介助が必要', '立ち上がりか姿勢の安定に、軽い介助が必要', '何度か試みれば、手を使って立ち上がれる', '手を使えば一人で立ち上がれる', '手を使わずに立ち上がり、一人で安定できる'] },
        { n: 2, title: '立位保持（支えなし）', instr: '「何にもつかまらずに2分間立っていてください。」', timer: 120,
          c: ['支えなしでは30秒立っていられない', '何度か試みれば、支えなしで30秒立っていられる', '支えなしで30秒立っていられる', '見守りがあれば2分立っていられる', '2分間安全に立っていられる'] },
        { n: 3, title: '座位保持（背もたれなし、足を床につける）', instr: '「腕を組んで2分間座っていてください。」', timer: 120,
          c: ['支えなしでは10秒座っていられない', '10秒座っていられる', '30秒座っていられる', '見守りがあれば2分座っていられる', '2分間安全に座っていられる'] },
        { n: 4, title: '着座', instr: '「座ってください。」', timer: 0,
          c: ['座るのに介助が必要', '一人で座れるが、腰を下ろす動きをコントロールできない', '下腿の後ろを椅子に当てて、腰を下ろす動きをコントロールする', '手を使って、腰を下ろす動きをコントロールする', 'ほとんど手を使わずに安全に座れる'] },
        { n: 5, title: '移乗', instr: '「肘掛けのある椅子と肘掛けのない椅子（またはベッド）の間を移ってください。」', timer: 0,
          c: ['安全のために2人の介助か見守りが必要', '1人の介助が必要', '声かけか見守りが必要', '手を使う必要があるが、安全に移れる', 'ほとんど手を使わずに安全に移れる'] },
        { n: 6, title: '閉眼立位', instr: '「目を閉じて、10秒間じっと立っていてください。」', timer: 10,
          c: ['倒れないように介助が必要', '3秒間目を閉じていられないが、安定して立っていられる', '3秒間立っていられる', '見守りがあれば10秒立っていられる', '10秒間安全に立っていられる'] },
        { n: 7, title: '閉脚立位', instr: '「足をそろえて、何にもつかまらずに立っていてください。」', timer: 60,
          c: ['足をそろえるのに介助が必要で、15秒保てない', '足をそろえるのに介助が必要だが、15秒保てる', '一人で足をそろえられるが、30秒保てない', '一人で足をそろえ、見守りがあれば1分立っていられる', '一人で足をそろえ、1分間安全に立っていられる'] },
        { n: 8, title: '立位で上肢を前方に伸ばす', instr: '「腕を90°まで上げ、指を伸ばして、できるだけ前に手を伸ばしてください。」（指先の移動距離を測る。体をひねらないよう両手で行う）', timer: 0,
          c: ['手を伸ばそうとするとバランスを崩す、または外からの支えが必要', '前に伸ばせるが見守りが必要', '5cm以上、安全に伸ばせる', '12.5cm以上、安全に伸ばせる', '25cm以上、自信を持って伸ばせる'] },
        { n: 9, title: '床から物を拾う', instr: '「足の前にあるスリッパを拾ってください。」', timer: 0,
          c: ['試みることができない、または倒れないように介助が必要', '拾えず、試みる間も見守りが必要', '拾えないが、スリッパから2〜5cmまで手が届き、一人でバランスを保てる', '拾えるが見守りが必要', '安全に、楽に拾える'] },
        { n: 10, title: '左右の肩越しに後ろを振り返る', instr: '「左の肩越しに真後ろを見てください。次に右の肩越しに見てください。」（検者が真後ろに物を示すとよい）', timer: 0,
          c: ['倒れないように介助が必要', '振り返るときに見守りが必要', '横を向くことしかできないが、バランスは保てる', '片側だけ後ろを見られる（反対側は体重移動が少ない）', '左右とも後ろを見られ、体重移動もよい'] },
        { n: 11, title: '360°回転', instr: '「その場で1回転してください。止まってから、反対方向にもう1回転してください。」', timer: 0,
          c: ['回転中に介助が必要', 'すぐそばでの見守りか、声かけが必要', '安全に回れるが、ゆっくり', '片方向だけ4秒以内に安全に回れる', '左右とも4秒以内に安全に回れる'] },
        { n: 12, title: '台への足の交互のせ', instr: '「台の上に、左右の足を交互にのせてください。それぞれの足が4回ずつ台にのるまで続けてください。」', timer: 0, stopwatch: true,
          c: ['倒れないように介助が必要、または試みることができない', '軽い介助があれば2回より多くできる', '見守りがあれば、補助なしで4回できる', '一人で立ったまま、8回を20秒より長くかけてできる', '一人で安全に立ったまま、8回を20秒以内にできる'] },
        { n: 13, title: 'タンデム立位（片足を前に）', instr: '「片方の足を、もう片方の足のすぐ前に置いてください（一直線に）。難しければ、前の足のかかとが後ろの足のつま先より前に出るように置いてください。」（やって見せる）', timer: 30,
          c: ['足を踏み出す間、または立っている間にバランスを崩す', '踏み出すのに介助が必要だが、15秒保てる', '一人で小さく踏み出し、30秒保てる', '一人で片足を前に置き、30秒保てる', '一人で足を一直線（タンデム）に置き、30秒保てる'] },
        { n: 14, title: '片脚立位', instr: '「何にもつかまらずに、できるだけ長く片足で立っていてください。」', timer: 0, stopwatch: true,
          c: ['試みることができない、または倒れないように介助が必要', '足を上げようとするが3秒保てない（一人で立ってはいられる）', '一人で足を上げ、3秒以上保てる', '一人で足を上げ、5〜10秒保てる', '一人で足を上げ、10秒より長く保てる'] },
      ],
      refs: [
        { t: 'Berg K, et al. Measuring balance in the elderly: validation of an instrument. Can J Public Health. 1992', u: 'https://www.sralab.org/rehabilitation-measures/berg-balance-scale' },
        { t: 'Berg Balance Scale（評価用紙、Brandeis大学による公開版）', u: 'https://www.brandeis.edu/roybal/docs/Berg-Balance-Scale_Website.pdf' },
        { t: 'Shirley Ryan AbilityLab: Berg Balance Scale（カットオフ、MDC）', u: 'https://www.sralab.org/rehabilitation-measures/berg-balance-scale' },
      ],
    },
    // =====================================================
    {
      id: 'shoulder',
      name: '肩関節挙上（関節可動域）',
      short: '肩挙上',
      en: 'Shoulder Elevation ROM (Camera / Goniometer)',
      category: '関節可動域',
      color: 'cyan',
      kind: 'rom',
      unit: '°',
      motions: [
        { id: 'flex', label: '屈曲（前方挙上）', ref: 180, view: '真横', cam: '測定する側の真横から2〜3m離して、肩の高さに置く。顔の向き（前）がわかるように全身か上半身を映す。' },
        { id: 'abd', label: '外転（側方挙上）', ref: 180, view: '正面か背面', cam: '正面（または背面）から2〜3m離して、肩の高さに置く。両肩と骨盤が映るようにする。' },
        { id: 'ext', label: '伸展（後方挙上）', ref: 50, view: '真横', cam: '測定する側の真横から2〜3m離して、肩の高さに置く。' },
      ],
      purpose: '肩関節の挙上可動域（屈曲、外転、伸展）を、角度計か端末のカメラ（AI姿勢推定）で測る。日本整形外科学会・日本リハビリテーション医学会の「関節可動域表示ならびに測定法」に沿った基本軸と移動軸で計算する。',
      equipment: ['タブレット/スマホ＋三脚（カメラで測る場合。端末は床に対して垂直に立てる）', '角度計（ゴニオメーター）', '椅子（座位で測る場合は背もたれのないもの）', 'できれば無地の背景。肩と肘の位置がわかる服装（袖の短い服など）'],
      setup: [
        '立位または座位。体幹が動かないように固定する（脊柱の前後屈や側屈が起きないようにする）',
        '屈曲: 前腕は中間位',
        '外転: 体幹の側屈が起きないように注意し、90°以上では前腕を回外するのが原則',
        '伸展: 体幹が前に倒れないように注意する',
        'カメラで測る場合は、運動する面に対してカメラを直角に置く（屈曲と伸展は真横、外転は正面か背面）',
      ],
      instruction: '自動運動:「肘を伸ばしたまま、腕を（前から／横から／後ろへ）できるだけ高く上げてください。体は反らしたり傾けたりしないでください。一番高いところで2〜3秒止めてください。」\n他動運動:「力を抜いて楽にしていてください。痛みが出たら教えてください。」（検者が愛護的に動かす）',
      procedure: [
        '角度計: 軸を肩峰に当てる。基本軸は肩峰を通る床への垂直線、移動軸は上腕骨',
        'カメラ: アプリが同じ基本軸（画面の鉛直線）と移動軸（肩から肘の線）で角度を計算する',
        'カメラで測る手順: カメラを起動し、「計測開始」を押してから運動してもらい、最大挙上位で2〜3秒保持したら「停止」。その間の最大角度が記録される',
        '測定値は5°刻みで記録する（アプリは実測値と5°刻みの記録値を両方表示する）',
        '原則は他動運動の値で表記する。自動運動の値を使う場合は、そのことを明記する（アプリでは自動か他動かを選んで記録する）',
        '痛みがあれば、痛みの強さ（NRS）と、痛みが出る角度（有痛弧）も記録する',
      ],
      end: ['最大挙上位に達した時点', '痛みが強くなった時点（無理に動かさない）'],
      trials: '各運動を左右それぞれ1〜2回。カメラで測る場合は、同じ条件で2回測って最大値を採用するとよい',
      safety: [
        '術後の場合は、主治医が指示した可動域の範囲内で行う',
        '他動運動は愛護的に行い、痛みや防御的な筋収縮が出たらそこで止める',
        'カメラの値は参考値。肩が服や髪で隠れる、カメラが斜めになっている、体幹の代償がある、のいずれかがあると誤差が大きくなる',
        'カメラによる肩の可動域計測の研究はまだ少なく、規模も小さい。特に最終域（真上付近）では誤差が出やすいので、重要な判断には角度計の値を使う',
      ],
      camera: '屈曲と伸展は真横から、外転は正面か背面から。いずれも2〜3m離し、肩の高さで、端末を床に対して垂直に立てる（画面に端末の傾きが表示される）。',
      interpret(v, p, ctx) {
        const out = [];
        if (v == null || !ctx || !ctx.motion) return out;
        const mo = this.motions.find(m => m.id === ctx.motion);
        const pct = Math.round(v / mo.ref * 100);
        out.push({ level: v >= mo.ref - 10 ? 'good' : v >= mo.ref * 0.75 ? 'warn' : 'bad', text: `参考可動域（${mo.ref}°）の ${pct}%` });
        out.push({ level: 'info', text: '参考可動域は「正常値」ではなく目安。年齢や個人差を考え、健側と比べて判断する' });
        return out;
      },
      refs: [
        { t: '日本整形外科学会・日本リハビリテーション医学会・日本足の外科学会「関節可動域表示ならびに測定法」（2022年4月改訂）', u: 'https://www.jarm.or.jp/member/document/kadou/03.pdf' },
        { t: 'Measurement of Shoulder Abduction Angle with Posture Estimation Artificial Intelligence Model. Sensors. 2023（MediaPipeとゴニオメーターの比較）', u: 'https://www.ncbi.nlm.nih.gov/pmc/articles/PMC10416158/' },
        { t: 'Reliability and validity of MediaPipe for shoulder ROM measurement（ゴニオメーターとの比較、LIRMM）', u: 'https://hal-lirmm.ccsd.cnrs.fr/lirmm-04055464/document' },
        { t: 'Track-UL: MediaPipe-based upper limb ROM assessment in stroke. JMIR Rehabil Assist Technol. 2026', u: 'https://rehab.jmir.org/2026/1/e87128/PDF' },
        { t: 'Google MediaPipe Pose Landmarker（33点の姿勢推定、ブラウザで動作）', u: 'https://ai.google.dev/edge/mediapipe/solutions/vision/pose_landmarker/web_js' },
      ],
    },
    // =====================================================
    {
      id: 'gait',
      name: '歩行分析（動画・矢状面）',
      short: '歩行分析',
      en: 'Video Gait Analysis (Sagittal Plane)',
      category: '歩行・動画解析',
      color: 'green',
      kind: 'gait',
      unit: '',
      purpose: '真横から撮った歩行動画をAIで解析し、股関節・膝関節・足関節の角度の変化（歩行周期の波形）と、ケイデンス、立脚期の割合などを出す。介入前と介入後を保存して比べられる。',
      equipment: ['タブレット/スマホ＋三脚', '4〜6mの直線の歩行路（加速と減速の分も含める）', 'できれば無地の背景', '下肢の関節の位置がわかる服装（ズボンの裾をまくる、体にフィットした服）'],
      setup: [
        '端末は歩行路の真横に置く。歩行路の中央から3〜4m離し、腰の高さで、床に対して垂直に立てる',
        '画面の中で2歩行周期以上（4〜5歩）映るように距離を調整する',
        '撮影する側（カメラに近い側）の脚が一番正確。反対側も測りたい場合は、逆向きに歩いた動画を別に撮る',
        '普段の靴と歩行補助具を使う（記録する）',
      ],
      instruction: '「いつも通りの速さで、向こうの印まで歩いてください。」（歩き始めと止まる直前は解析に使わないので、画面の外から歩き始めて、画面の外まで歩き切ってもらう）',
      procedure: [
        '「介入前」か「介入後」を選ぶ（介入の内容もメモできる）',
        'アプリでカメラを起動して録画するか、端末のカメラで撮った動画を読み込む（5〜10秒くらいの動画がよい）',
        '「解析する」を押す。動画を1コマずつ解析する（10秒の動画で1分くらいかかる）',
        '踵とつま先の位置から、初期接地（IC）と足尖離地（TO）を自動で見つけ、歩行周期ごとに角度を0〜100%にそろえて平均する（Zeni ら 2008 の方法）',
        '結果を保存し、「介入前後の比較」タブで波形と数値を比べる',
      ],
      end: ['動画の最後まで解析したら終了'],
      trials: '各条件で1〜2本。歩行周期が2つ以上検出されると、平均と標準偏差が出せる',
      safety: [
        '検者は転倒に備えて見守る（撮影は三脚に任せる）',
        '角度は単眼カメラによる推定値（参考値）。研究では、股関節と膝関節の矢状面の角度は比較的よく一致するが、足関節は誤差が大きいと報告されている',
        'カメラから遠い側の脚は隠れやすく、精度が下がる',
        '同じ患者を比べるときは、カメラの位置・距離・高さ・服装をそろえる',
      ],
      camera: '歩行路の真横、中央から3〜4m、腰の高さ。端末は床に対して垂直に立て、ズームは使わない。',
      interpret() { return []; },
      refs: [
        { t: 'Zeni JA, Richards JG, Higginson JS. Two simple methods for determining gait events during treadmill and overground walking using kinematic data. Gait Posture. 2008', u: 'https://pubmed.ncbi.nlm.nih.gov/17723303/' },
        { t: 'Assessing the Validity and Reliability of a Markerless Motion Capture System for Sagittal-Plane Gait Range of Motion（SPLYZA Motion）', u: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC12823285/' },
        { t: 'Smartphone-Based Markerless Motion Capture for Lower-Limb Biomechanical Assessment: A Scoping Review', u: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC13807752' },
        { t: 'Perry J, Burnfield JM. Gait Analysis: Normal and Pathological Function（関節角度の一般的な目安）', u: 'https://www.slackbooks.com/gait-analysis-normal-and-pathological-function-second-edition/' },
      ],
    },
    // ---------------- 認知機能 ----------------
    {
      id: 'hdsr',
      name: '改訂長谷川式簡易知能評価スケール（HDS-R）',
      short: 'HDS-R',
      en: "Hasegawa's Dementia Scale-Revised",
      category: '認知機能',
      color: 'violet',
      kind: 'cog',
      unit: '点',
      max: 30,
      purpose: '9つの質問で、記憶を中心に認知機能の低下を大まかにふるい分ける検査（30点満点）。動作は使わず、口頭で答えてもらう。20点以下で認知症の疑いとされる。',
      equipment: ['静かで集中できる部屋', '相互に関係のない5つの物品（時計、鍵、ペン、硬貨、スプーンなど）と、それを隠す布', 'この端末（採点と、野菜の名前の10秒待ちの計時）'],
      setup: ['対象者と向かい合って座る', '眼鏡や補聴器を普段どおり着けてもらう', '検査の前に、緊張をほぐす会話をする', '「もの忘れの検査」とは言わず、「いくつか質問をします」などと伝える'],
      instruction: '各質問を、画面に示した言い方で、ゆっくりはっきり伝える。ヒントは決められたもの以外は出さない。',
      procedure: [
        '質問1から9まで、この順番で行う（質問4の3つの言葉は、質問7で思い出してもらうので、間に他の質問をはさむ）',
        '質問4では、2つの系列（桜・猫・電車／梅・犬・自動車）のどちらか1つを使う。前回と別の系列を使うと、学習の影響を減らせる',
        '質問5と6は、最初の答えが間違っていたらそこで打ち切る（アプリが2問目を自動で0点にする）',
        '質問7は、自分で思い出せたら各2点。出なければ、ヒント（植物・動物・乗り物）を出して正解なら1点',
        '質問9は、答えた野菜の数を数える。途中で詰まって約10秒待っても出なければ打ち切る（アプリで10秒を計れる）',
        '所要時間は約10分',
      ],
      end: ['9問すべてを採点したら終了', '途中で拒否や強い疲れがあれば中止し、その旨をメモに残す'],
      trials: '1回（同じ人に短い間隔で繰り返すと、学習の影響が出る）',
      safety: ['できないことを責めず、自尊心に配慮する（「難しい質問もあります」と前置きする）', '難聴・視力障害・失語・うつ・せん妄・意識障害があると、点数が低く出る。その場合はメモに残す', 'この検査だけで認知症と診断はしない。診断は医師が行う'],
      camera: '',
      series: [['桜', '猫', '電車'], ['梅', '犬', '自動車']],
      items: [
        { n: 1, title: '年齢', instr: '「お歳はいくつですか？」', note: '2年までの誤差は正解',
          parts: [{ l: '年齢', o: [[1, '正解'], [0, '不正解']] }] },
        { n: 2, title: '日時の見当識', instr: '「今日は何年の何月何日ですか？　何曜日ですか？」', note: '年・月・日・曜日が正解で、それぞれ1点',
          parts: [{ l: '年', o: [[1, '正'], [0, '誤']] }, { l: '月', o: [[1, '正'], [0, '誤']] }, { l: '日', o: [[1, '正'], [0, '誤']] }, { l: '曜日', o: [[1, '正'], [0, '誤']] }] },
        { n: 3, title: '場所の見当識', instr: '「私たちが今いるところはどこですか？」', note: '自分から答えられれば2点。5秒おいて「家ですか？　病院ですか？　施設ですか？」と聞き、正しく選べれば1点',
          parts: [{ l: '場所', o: [[2, '自発的に正解'], [1, '選択肢で正解'], [0, '不正解']] }] },
        { n: 4, title: '3つの言葉の記銘', instr: '「これから言う3つの言葉を言ってみてください。あとでまた聞きますので、よく覚えておいてください。」', note: '使う系列を選ぶ。言えた言葉それぞれ1点。言えなかった言葉は、正しく言えるまで繰り返して覚えてもらう（3回まで）',
          seriesPick: true, parts: [{ w: 0, o: [[1, '正'], [0, '誤']] }, { w: 1, o: [[1, '正'], [0, '誤']] }, { w: 2, o: [[1, '正'], [0, '誤']] }] },
        { n: 5, title: '計算（100から7を引く）', instr: '「100から7を順番に引いてください。」（「100引く7は？」「それからまた7を引くと？」と聞く）', note: '最初の答えが不正解なら打ち切る',
          stopIfFirstFail: true, parts: [{ l: '93', o: [[1, '正'], [0, '誤']] }, { l: '86', o: [[1, '正'], [0, '誤']] }] },
        { n: 6, title: '数字の逆唱', instr: '「私がこれから言う数字を、逆から言ってください。」（6-8-2、3-5-2-9 を1秒に1つの速さで言う）', note: '3桁の逆唱に失敗したら打ち切る',
          stopIfFirstFail: true, parts: [{ l: '2-8-6', o: [[1, '正'], [0, '誤']] }, { l: '9-2-5-3', o: [[1, '正'], [0, '誤']] }] },
        { n: 7, title: '3つの言葉の遅延再生', instr: '「先ほど覚えてもらった言葉を、もう一度言ってみてください。」', note: '自分から答えられれば各2点。出なければヒントを出し、正解なら1点（ヒント: a 植物、b 動物、c 乗り物）',
          parts: [{ w: 0, hint: '植物', o: [[2, '自発'], [1, 'ヒントで'], [0, '誤']] }, { w: 1, hint: '動物', o: [[2, '自発'], [1, 'ヒントで'], [0, '誤']] }, { w: 2, hint: '乗り物', o: [[2, '自発'], [1, 'ヒントで'], [0, '誤']] }] },
        { n: 8, title: '5つの物品の記銘', instr: '「これから5つの品物を見せます。それを隠しますので、何があったか言ってください。」', note: '1つずつ名前を言いながら机に並べ、布で隠してから聞く。言えた数が点数（0〜5点）',
          parts: [{ l: '言えた数', o: [[5, '5'], [4, '4'], [3, '3'], [2, '2'], [1, '1'], [0, '0']] }] },
        { n: 9, title: '言葉の流暢性（野菜の名前）', instr: '「知っている野菜の名前を、できるだけ多く言ってください。」', note: '同じ野菜は数えない。約10秒待っても出なければ打ち切る。0〜5個=0点、6個=1点、7個=2点、8個=3点、9個=4点、10個以上=5点',
          veg: true },
      ],
      interpret(v) {
        const out = [];
        if (v == null) return out;
        if (v <= 20) out.push(flag('bad', '20点以下: 認知症の疑いあり（カットオフ 20/21、加藤ほか 1991）。医師による精査につなげる'));
        else out.push(flag('good', '21点以上: 認知症の疑いは低い範囲（ただし軽度の低下は否定できない）'));
        out.push(flag('info', 'HDS-Rは重症度を判定する検査ではない。点数の変化は、同じ条件で行った前回と比べる'));
        return out;
      },
      subNotes(m) {
        // 遅延再生（質問7）は、早期のアルツハイマー型認知症で失点しやすい
        const r = m.sc[6]; if (!r) return [];
        const s = [0, 1, 2].reduce((a, i) => a + (r[i] ?? 0), 0);
        return [0, 1, 2].every(i => r[i] != null) && s <= 3 ? [flag('warn', `遅延再生（質問7）が ${s}/6点。記憶の低下を示すことがあるので、ほかの所見と合わせて見る`)] : [];
      },
      normsTable: {
        head: ['臨床診断（原著）', '平均点 ± 標準偏差'],
        rows: [['非認知症', '24.3 ± 3.9'], ['軽度', '19.1 ± 5.0'], ['中等度', '15.4 ± 3.7'], ['やや高度', '10.7 ± 5.4'], ['非常に高度', '4.0 ± 2.6']],
        caption: '加藤ほか（1991）の重症度別の平均点。重なりが大きいため、点数だけで重症度を分類しないことが原著でも勧められている。',
      },
      refs: [
        { t: '加藤伸司, 下垣光, 小野寺敦志, ほか. 改訂長谷川式簡易知能評価スケール（HDS-R）の作成. 老年精神医学雑誌. 1991;2(11):1339-1347.', u: 'https://cir.nii.ac.jp/all?q=%E6%94%B9%E8%A8%82%E9%95%B7%E8%B0%B7%E5%B7%9D%E5%BC%8F%E7%B0%A1%E6%98%93%E7%9F%A5%E8%83%BD%E8%A9%95%E4%BE%A1%E3%82%B9%E3%82%B1%E3%83%BC%E3%83%AB%20%E4%BD%9C%E6%88%90' },
        { t: '加藤伸司, 長谷川和夫. 改訂長谷川式簡易知能評価スケール（HDS-R）. 大塚俊男, 本間昭（監修）高齢者のための知的機能検査の手引き. ワールドプランニング, 1991.' },
      ],
    },
    {
      id: 'mmsej',
      name: '精神状態短時間検査 日本版（MMSE-J）',
      short: 'MMSE-J',
      en: 'Mini-Mental State Examination-Japanese',
      category: '認知機能',
      color: 'violet',
      kind: 'cog',
      unit: '点',
      max: 30,
      purpose: '見当識・記憶・注意・言語・図形の模写など11の領域で、認知機能を総合的にふるい分ける検査（30点満点）。23点以下で認知症の疑いとされる。',
      copyrightNote: 'MMSE-J は著作権のある検査です。問題文と採点基準は、正規の検査用紙とマニュアル（日本文化科学社）に従ってください。このアプリには問題文を載せず、領域ごとの得点を入力して集計します。',
      equipment: ['正規の MMSE-J 検査用紙とマニュアル', '鉛筆と白い紙（書字と図形の模写に使う）', '呼称用の物品（用紙の指定どおり）', '静かで集中できる部屋'],
      setup: ['対象者と向かい合って座る', '眼鏡や補聴器を普段どおり着けてもらう', '利き手と教育年数を確認しておく（得点は教育歴の影響を受ける）'],
      instruction: '教示は検査用紙に書かれた文言どおりに読む。決められた以外のヒントや言い換えはしない。',
      procedure: [
        '検査用紙の順番どおりに11の領域を行い、領域ごとの得点をこの画面に入力する',
        '「注意と計算」は、連続して引き算をする課題と、逆から言う課題のどちらを行ったかを選ぶ（MMSE-Jでは2つの版がある。前回と同じ版で比べる）',
        '採点の細かい基準（どこまでを正解とするか）は、マニュアルに従う',
        '所要時間は約10〜15分',
      ],
      end: ['11の領域をすべて入力したら終了', '途中で拒否や強い疲れがあれば中止し、その旨をメモに残す'],
      trials: '1回（同じ人に短い間隔で繰り返すと、学習の影響が出る）',
      safety: ['できないことを責めず、自尊心に配慮する', '難聴・視力障害・失語・麻痺（書字や模写に影響）・うつ・せん妄があると、点数が低く出る。その場合はメモに残す', 'この検査だけで認知症と診断はしない。診断は医師が行う'],
      camera: '',
      items: [
        { n: 1, title: '時間の見当識', note: '年・季節・曜日・月・日などを答える', parts: [{ l: '得点', o: [5, 4, 3, 2, 1, 0].map(s => [s, String(s)]) }] },
        { n: 2, title: '場所の見当識', note: '今いる場所（都道府県・市町村・施設・階など）を答える', parts: [{ l: '得点', o: [5, 4, 3, 2, 1, 0].map(s => [s, String(s)]) }] },
        { n: 3, title: '記銘', note: '3つの言葉を聞いて、すぐに言う', parts: [{ l: '得点', o: [3, 2, 1, 0].map(s => [s, String(s)]) }] },
        { n: 4, title: '注意と計算', note: '連続した引き算、または逆から言う課題（どちらを行ったかを選ぶ）', verPick: true, parts: [{ l: '得点', o: [5, 4, 3, 2, 1, 0].map(s => [s, String(s)]) }] },
        { n: 5, title: '再生', note: '記銘で覚えた3つの言葉を思い出す', parts: [{ l: '得点', o: [3, 2, 1, 0].map(s => [s, String(s)]) }] },
        { n: 6, title: '呼称', note: '2つの物品の名前を言う', parts: [{ l: '得点', o: [2, 1, 0].map(s => [s, String(s)]) }] },
        { n: 7, title: '復唱', note: '文を聞いて、そのとおりに繰り返す', parts: [{ l: '得点', o: [1, 0].map(s => [s, String(s)]) }] },
        { n: 8, title: '理解（3段階の口頭命令）', note: '3つの動作の指示を聞いて、順に行う', parts: [{ l: '得点', o: [3, 2, 1, 0].map(s => [s, String(s)]) }] },
        { n: 9, title: '読字', note: '書かれた指示を読んで、そのとおりにする', parts: [{ l: '得点', o: [1, 0].map(s => [s, String(s)]) }] },
        { n: 10, title: '書字', note: '自分で文を1つ書く', parts: [{ l: '得点', o: [1, 0].map(s => [s, String(s)]) }] },
        { n: 11, title: '描画（図形の模写）', note: '見本の図形を書き写す', parts: [{ l: '得点', o: [1, 0].map(s => [s, String(s)]) }] },
      ],
      versions: [{ id: 'serial', label: '連続した引き算' }, { id: 'reverse', label: '逆から言う' }],
      interpret(v) {
        const out = [];
        if (v == null) return out;
        if (v <= 23) out.push(flag('bad', '23点以下: 認知症の疑いあり（カットオフ 23/24、杉下ほか 2016）。医師による精査につなげる'));
        else if (v <= 27) out.push(flag('warn', '24〜27点: カットオフより上だが、軽度認知障害（MCI）は否定できない。もの忘れの訴えがあれば、ほかの検査（MoCA-J など）も考える'));
        else out.push(flag('good', '28点以上: 明らかな低下は見られない範囲'));
        out.push(flag('info', '教育年数が短いと低く、長いと高く出やすい。点数は教育歴と合わせて解釈する'));
        return out;
      },
      subNotes(m) {
        const r = m.sc[4]; // 再生
        return r && r[0] != null && r[0] <= 1 ? [flag('warn', `再生が ${r[0]}/3点。記憶の低下を示すことがあるので、ほかの所見と合わせて見る`)] : [];
      },
      normsTable: {
        head: ['重症度の目安（MMSE）', '点数'],
        rows: [['軽度', '21〜26点'], ['中等度', '10〜20点'], ['高度', '10点未満']],
        caption: 'NICE（英国国立医療技術評価機構）TA217 で用いられた MMSE の重症度の目安。原版の MMSE の区分で、日本版で検証された基準ではない。参考として使う。',
      },
      refs: [
        { t: '杉下守弘, 逸見功, 竹内具子. 精神状態短時間検査-日本版（MMSE-J）の妥当性と信頼性について：A preliminary report の再検討. 認知神経科学. 2016;18(3+4):168-183.', u: 'https://www.jstage.jst.go.jp/article/ninchishinkeikagaku/18/3+4/18_168/_article/-char/ja/' },
        { t: 'Folstein MF, Folstein SE, McHugh PR. "Mini-mental state": a practical method for grading the cognitive state of patients for the clinician. J Psychiatr Res. 1975;12(3):189-198.', u: 'https://doi.org/10.1016/0022-3956(75)90026-6' },
        { t: '杉下守弘（日本版作成）. MMSE-J 精神状態短時間検査 改訂日本版. 日本文化科学社, 2019.（正規の検査用紙・マニュアル）' },
        { t: 'NICE. Donepezil, galantamine, rivastigmine and memantine for the treatment of Alzheimer\'s disease (TA217), 2011.', u: 'https://www.nice.org.uk/guidance/ta217' },
      ],
    },
  ];

  // 6MWT 予測式（Enright & Sherrill 1998）
  window.predict6MWD = function (p) {
    if (!p || !p.age || !p.sex || !p.height || !p.weight) return null;
    if (p.sex === 'M') {
      const pred = 7.57 * p.height - 5.02 * p.age - 1.76 * p.weight - 309;
      return { pred, lln: pred - 153 };
    }
    const pred = 2.11 * p.height - 2.29 * p.weight - 5.78 * p.age + 667;
    return { pred, lln: pred - 139 };
  };
})();

/* 判定の目安（「基準値・解釈」タブに表示） */
window.TEST_CRITERIA = {
  cs30: [
    '同年代の標準範囲（25〜75パーセンタイル）を下回ると、下肢筋力の低下と転倒リスクを考える（Rikli & Jones、CDC STEADI）',
    '腕を使った場合は標準の方法ではないので、参考値として扱う',
  ],
  sts5: [
    '12秒以上: 転倒リスクの精査をすすめる。サルコペニアの身体機能低下の基準にも該当（AWGS 2019）',
    '15秒を超える: 転倒を繰り返すリスクが高い（Buatois 2010）',
    '座面の高さと腕の位置で時間が変わるので、毎回同じ条件で測る',
  ],
  tug: [
    '11秒以上: 運動器不安定症の機能評価の基準（院内標準は最大速度なので、そのまま当てはめられる）',
    '13.5秒を超える: 地域在住高齢者の転倒リスク（Shumway-Cook 2000）',
    '30秒を超える: 移動に介助が必要（Podsiadlo 1991）',
    '院内標準は最大速度。補助具を必ず記録する',
  ],
  walk5: [
    '歩行速度（m/s）＝ 5m ÷ 所要時間',
    '1.0 m/s 未満: サルコペニアの基準に該当（AWGS 2019）',
    '0.4 m/s 未満は屋内歩行、0.4〜0.8 m/s は限定的な屋外歩行、0.8 m/s 以上は屋外歩行のレベル（Perry 1995）',
    '臨床的に意味のある変化（MCID）: 0.10 m/s',
  ],
  walk10: [
    '歩行速度（m/s）＝ 10m ÷ 所要時間',
    '0.4 m/s 未満は屋内歩行、0.4〜0.8 m/s は限定的な屋外歩行、0.8 m/s 以上は屋外歩行のレベル（Perry 1995、脳卒中者）',
    '1.0 m/s 未満: サルコペニアの基準に該当（AWGS 2019）',
    'MCID: 0.10 m/s、小さな変化: 0.05 m/s（Perera 2006）',
  ],
  sixmwt: [
    '予測値（Enright & Sherrill 1998）',
    '男性: 7.57×身長(cm) − 5.02×年齢 − 1.76×体重(kg) − 309 m（正常下限は −153 m）',
    '女性: 2.11×身長(cm) − 2.29×体重(kg) − 5.78×年齢 + 667 m（正常下限は −139 m）',
    'MCID: 約30m（慢性呼吸器疾患、ERS/ATS 2014）',
    '30m未満のコースでは距離が短くなる傾向がある',
  ],
  sls: [
    '15秒未満: 運動器不安定症の機能評価の基準',
    '5秒未満: けがにつながる転倒のリスクが高い（Vellas 1997）',
    '院内標準は上限60秒（120秒の方法で測った他施設のデータとは、上限が違うことに注意）',
  ],
  fbs: [
    '41〜56点: 転倒リスクは低い（自立）',
    '21〜40点: 転倒リスクは中等度（介助や補助具を使って歩く）',
    '0〜20点: 転倒リスクが高い（車椅子レベル）',
    '45点未満: 転倒リスクあり（Berg 1992）。集団によっては40点や47点をカットオフとする報告もある',
    '最小可検変化量（MDC）: 高齢者で約4〜7点、施設入所者で約8点',
  ],
  shoulder: [
    '参考可動域: 屈曲（前方挙上） 0〜180°、外転（側方挙上） 0〜180°、伸展（後方挙上） 0〜50°（日整会・リハ医学会）',
    '基本軸: 肩峰を通る床への垂直線。移動軸: 上腕骨',
    '参考可動域は正常値ではない。左右差と経時変化で判断する',
    'カメラの値: 「体幹」の値が±10°を超えるときは代償動作の可能性がある（屈曲では体幹の後傾、外転では反対側への側屈で、角度が大きく見える）',
    '「体幹に対する角度」は、上腕と体幹の線のなす角度（代償を除いた肩甲上腕関節と肩甲胸郭関節の動きの目安）',
  ],
  gait: [
    '角度の符号: 股関節と膝関節は屈曲が＋、足関節は背屈が＋（−は伸展・底屈）',
    '一般的な目安（健常成人）: 膝は初期接地で約5°、遊脚期の最大屈曲が約60°。股関節は最大屈曲が約30°、最大伸展が約−10°。足関節は立脚期の最大背屈が約10°',
    '立脚期は歩行周期の約60%が目安。左右差が大きいときは、痛みや筋力低下、荷重の回避を考える',
    '値はカメラによる推定値。同じ条件（カメラ位置、服装、補助具）で撮った介入前と介入後を比べる使い方が、最も信頼できる',
  ],
  hdsr: [
    '20点以下で認知症の疑い（カットオフ 20/21、加藤ほか 1991）',
    '重症度の判定には使わない。同じ条件で行った前回と比べて、変化を見る',
    '難聴・失語・うつ・せん妄・教育歴の影響を受ける。検査時の状態をメモに残す',
  ],
  mmsej: [
    '23点以下で認知症の疑い（カットオフ 23/24、杉下ほか 2016）',
    '24〜27点でも軽度認知障害（MCI）は否定できない',
    '「注意と計算」は、前回と同じ版（連続した引き算／逆から言う）で比べる',
    '教育年数・難聴・失語・麻痺（書字や模写）・うつの影響を受ける。検査時の状態をメモに残す',
  ],
};
