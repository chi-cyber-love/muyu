// 排行榜：本機排行榜（存在瀏覽器）＋ 全球排行榜（在 Claude 線上版、登入後才有）
'use strict';
const Rank = (() => {
  const KEY = 'adv5_rank', MAX = 10;
  const clean = s => String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 12);
  // 把任何來源的資料整理成安全的紀錄（全球榜的資料來自其他玩家，不能直接相信）
  const norm = r => ({
    name: clean(r && r.name) || '勇者',
    score: Math.max(0, Math.min(99999999, Math.floor(Number(r && r.score) || 0))),
    diff: r && r.diff === 'hard' ? 'hard' : 'normal',
    reach: Math.max(1, Math.min(9, Math.floor(Number(r && r.reach) || 1))),
    start: Math.max(1, Math.min(9, Math.floor(Number(r && r.start) || 1))),
    cleared: !!(r && r.cleared),
    at: Number(r && r.at) || 0,
  });

  let local = [];
  try { const v = JSON.parse(localStorage.getItem(KEY) || '[]'); if (Array.isArray(v)) local = v.map(norm); } catch (e) {}
  const saveLocal = () => { try { localStorage.setItem(KEY, JSON.stringify(local)); } catch (e) {} };

  function addLocal(entry) {
    const e = norm(entry);
    local.push(e);
    local.sort((a, b) => b.score - a.score || a.at - b.at);
    local = local.slice(0, MAX);
    saveLocal();
    return local.indexOf(e) + 1;          // 0 = 沒有進入前 10 名
  }
  const qualifies = score => score > 0 && (local.length < MAX || score > local[local.length - 1].score);

  // ── 全球排行榜：每位玩家一筆（自己的最佳紀錄），存在 scores/<玩家 id>
  let db = null, uid = null, usr = null, ready = null;
  function initOnline() {
    if (ready) return ready;
    ready = (async () => {
      try {
        if (!window.claude || typeof window.claude.use !== 'function') return false;
        const [d, u] = await Promise.all([window.claude.use('db'), window.claude.use('user')]);
        if (!d || !u) return false;
        const id = await u.id();
        if (!id) return false;
        db = d; uid = id; usr = u;
        return true;
      } catch (e) { return false; }
    })();
    return ready;
  }
  const timeout = (p, ms = 10000) => {
    let tm;
    return Promise.race([p, new Promise((_, rej) => { tm = setTimeout(() => rej(new Error('timeout')), ms); })]).finally(() => clearTimeout(tm));
  };

  // 回傳 'saved'（已更新）、'kept'（保留原本更高的紀錄）、'noperm'（只能看不能寫）、'error'、'off'（沒有全球榜）
  async function submitOnline(entry) {
    if (!(await initOnline())) return 'off';
    const e = norm(entry);
    try {
      if ((await usr.can('data.write')) === false) return 'noperm';
      const ref = db.doc('scores/' + uid);
      const snap = await timeout(ref.get());
      if (snap.exists) {
        if (norm(snap.data()).score >= e.score) return 'kept';
      } else if (snap.metadata && snap.metadata.fromCache) {
        return 'error';                     // 讀不到伺服器上的資料時，不要冒險覆蓋
      }
      await timeout(ref.set(e));
      return 'saved';
    } catch (err) { return 'error'; }
  }

  // 回傳 null（沒有全球榜）或紀錄陣列；讀取失敗會丟出錯誤
  async function fetchOnline() {
    if (!(await initOnline())) return null;
    const snap = await timeout(db.collection('scores').orderBy('score', 'desc').limit(20).get());
    return snap.docs.map(d => Object.assign(norm(d.data()), { me: d.id === uid }));
  }

  return { clean, addLocal, qualifies, local: () => local.slice(), initOnline, submitOnline, fetchOnline };
})();
