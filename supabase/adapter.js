/* =========================================================================
   도트룸 DotRoom — Supabase 연동 어댑터 (prototype)
   -------------------------------------------------------------------------
   index.html 은 이 파일을 먼저 불러오고, 아래 둘 중 하나로 동작합니다.
     · CONFIG.url / CONFIG.anonKey 가 비어 있으면  → 로컬 모드(localStorage)
     · 값이 채워져 있으면                          → Supabase REST 동기화 모드
   웹과 (향후) React Native 앱이 같은 테이블을 함께 쓰도록 만든 골격입니다.
   스키마는 같은 폴더의 schema.sql 을 실행해 만듭니다.

   주의(프로토타입 범위)
     · 인증 없이 anon 키 + site_key 로 한 사람의 홈피를 공유하는 단순 구조입니다.
       여러 사람이 각자 홈피를 쓰려면 Supabase Anonymous Sign-in 또는 Auth 를 켜고
       schema.sql 의 RLS 예시(owner_id = auth.uid()) 로 바꾸세요.
     · 사진은 우선 photos.src 에 data URL 로 저장합니다. 용량이 커지면
       Supabase Storage 버킷으로 옮기는 것을 권합니다(README 참고).
   ========================================================================= */
(function (global) {
  'use strict';

  var CONFIG = {
    url: '',            // 예: 'https://abcdefghijk.supabase.co'
    anonKey: '',        // Supabase Dashboard > Settings > API > anon public
    siteKey: 'public-demo', // 한 홈피를 식별하는 키 (profiles.site_key)
    tables: {
      profiles: 'profiles',
      guests: 'guestbook',
      diary: 'diary',
      photos: 'photos',
      items: 'miniroom_items'
    },
    timeoutMs: 8000,

    /* ---------------------------------------------------------------------
       결제·후원 링크 자리 (아직 전부 비어 있음 = 결제 기능 꺼짐)
       사업자 등록 + 앱 결제(스토어 인앱결제)·후원 링크가 준비되면 아래 값을
       채우고, 상점의 스페셜 카드에서 이 값이 있을 때만 링크를 엽니다.
       비어 있는 동안에는 어떤 결제 요청도 만들지 않습니다.
       --------------------------------------------------------------------- */
    support: {
      operatorName: '',   // 상호 (예: '도트룸')
      businessNo: '',     // 사업자등록번호
      mailOrderNo: '',    // 통신판매업 신고번호
      supportUrl: '',     // 후원/결제 페이지 주소
      packLabel: '스페셜 2000s 레전드 팩',
      packPrice: '',      // 실제 판매를 시작할 때만 채웁니다
      notice: '사업자 등록·앱 결제 연동 전이라 결제 기능은 꺼져 있습니다.'
    }
  };

  function isConfigured() {
    return !!(CONFIG.url && CONFIG.anonKey && /^https?:\/\//.test(CONFIG.url));
  }

  function baseUrl() { return String(CONFIG.url).replace(/\/+$/, ''); }
  function num(v, d) { var n = Number(v); return isFinite(n) ? n : d; }

  /* ---------- state <-> row 변환 ---------- */
  function stateFromRows(profile, guests, diary, photos, items) {
    var p = profile || {};
    return {
      v: 2,
      profile: {
        nick: p.nickname || '도트유현',
        handle: p.handle || 'dotroom_yuhyeon',
        status: p.status_msg || '',
        mood: p.mood || 'happy',
        skin: p.skin || 'orange',
        avatar: p.avatar || {}
      },
      room: {
        wall: p.room_wall || 'cream',
        items: (items || []).map(function (it) {
          return { id: it.id, type: it.item_type, x: num(it.x, 50), y: num(it.y, 90) };
        })
      },
      diary: (diary || []).map(function (d) {
        return { id: d.id, title: d.title, body: d.body, mood: d.mood, isPrivate: !!d.is_private, createdAt: d.created_at };
      }),
      photos: (photos || []).map(function (ph) {
        return { id: ph.id, caption: ph.caption, src: ph.src, createdAt: ph.created_at };
      }),
      guests: (guests || []).map(function (g) {
        return { id: g.id, nick: g.nick, text: g.content, mood: g.mood, kind: g.kind || 'guest', createdAt: g.created_at };
      }),
      visits: { total: num(p.visit_total, 0), today: num(p.visit_today, 0), date: p.visit_date || '' },
      shop: {
        acorns: num(p.acorns, 0),
        owned: Array.isArray(p.shop_owned) ? p.shop_owned : [],
        lastAttend: p.last_attend || '',
        earnDate: p.earn_date || '',
        earnToday: num(p.earn_today, 0)
      },
      music: { volume: num(p.music_volume, 55), track: num(p.music_track, 0) }
    };
  }

  /* ---------- 로컬(오프라인) 백엔드 ---------- */
  function localBackend(opts) {
    var key = ((opts && opts.namespace) || 'dotroom') + ':adapter:local';
    return {
      mode: 'local',
      ready: function () { return Promise.resolve({ ok: true, mode: 'local' }); },
      load: function () {
        try {
          var raw = global.localStorage ? global.localStorage.getItem(key) : null;
          if (!raw) return Promise.resolve({ ok: true, mode: 'local', state: null });
          return Promise.resolve({ ok: true, mode: 'local', state: JSON.parse(raw) });
        } catch (e) {
          return Promise.resolve({ ok: false, mode: 'local', error: 'corrupt' });
        }
      },
      save: function (state) {
        try {
          global.localStorage.setItem(key, JSON.stringify(state));
          return Promise.resolve({ ok: true, mode: 'local' });
        } catch (e) {
          return Promise.resolve({
            ok: false, mode: 'local',
            error: e && e.name === 'QuotaExceededError' ? 'quota' : 'write_failed'
          });
        }
      }
    };
  }

  /* ---------- Supabase REST 백엔드 ---------- */
  function supabaseBackend(opts) {
    var site = (opts && opts.siteKey) || CONFIG.siteKey;
    var T = CONFIG.tables;

    function headers(extra) {
      var h = {
        'apikey': CONFIG.anonKey,
        'Authorization': 'Bearer ' + CONFIG.anonKey,
        'Content-Type': 'application/json'
      };
      if (extra) { for (var k in extra) if (Object.prototype.hasOwnProperty.call(extra, k)) h[k] = extra[k]; }
      return h;
    }

    function request(path, init) {
      var ctrl = typeof AbortController === 'function' ? new AbortController() : null;
      var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, CONFIG.timeoutMs) : 0;
      init = init || {};
      init.headers = headers(init.headers);
      if (ctrl) init.signal = ctrl.signal;
      return fetch(baseUrl() + '/rest/v1/' + path, init).then(function (res) {
        if (timer) clearTimeout(timer);
        if (!res.ok) {
          return res.text().then(function (txt) {
            var msg = 'http_' + res.status;
            try { var j = JSON.parse(txt); if (j && (j.message || j.hint)) msg = j.message || j.hint; } catch (e) {}
            throw new Error(msg);
          });
        }
        if (res.status === 204) return null;
        return res.text().then(function (t) { return t ? JSON.parse(t) : null; });
      }).catch(function (err) {
        if (timer) clearTimeout(timer);
        throw err;
      });
    }

    function getRows(table, filter) {
      return request(table + '?select=*&' + filter).then(function (rows) { return rows || []; });
    }

    function upsert(table, rows, onConflict) {
      if (!rows.length) return Promise.resolve(null);
      var qs = 'on_conflict=' + encodeURIComponent(onConflict || 'id');
      return request(table + '?' + qs, {
        method: 'POST',
        headers: { 'Prefer': 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify(rows)
      });
    }

    function removeMissing(table, keepIds) {
      var q = table + '?site_key=eq.' + encodeURIComponent(site);
      if (keepIds.length) {
        var list = keepIds.map(function (id) { return '"' + String(id).replace(/"/g, '') + '"'; }).join(',');
        q += '&id=not.in.(' + encodeURIComponent(list) + ')';
      }
      return request(q, { method: 'DELETE' });
    }

    function ready() {
      return request('profiles?select=site_key&site_key=eq.' + encodeURIComponent(site) + '&limit=1')
        .then(function () { return { ok: true, mode: 'supabase' }; })
        .catch(function (e) { return { ok: false, mode: 'supabase', error: String(e.message || e) }; });
    }

    function load() {
      return Promise.all([
        getRows(T.profiles, 'site_key=eq.' + encodeURIComponent(site) + '&limit=1'),
        getRows(T.guests, 'site_key=eq.' + encodeURIComponent(site) + '&order=created_at.desc&limit=200'),
        getRows(T.diary, 'site_key=eq.' + encodeURIComponent(site) + '&order=created_at.desc&limit=300'),
        getRows(T.photos, 'site_key=eq.' + encodeURIComponent(site) + '&order=created_at.desc&limit=24'),
        getRows(T.items, 'site_key=eq.' + encodeURIComponent(site) + '&order=y.asc&limit=24')
      ]).then(function (res) {
        var profile = (res[0] || [])[0] || null;
        if (!profile) return { ok: true, mode: 'supabase', state: null };
        return { ok: true, mode: 'supabase', state: stateFromRows(profile, res[1], res[2], res[3], res[4]) };
      }).catch(function (e) {
        return { ok: false, mode: 'supabase', error: String(e.message || e) };
      });
    }

    function save(state) {
      var now = new Date().toISOString();
      var profileRow = {
        site_key: site,
        nickname: state.profile.nick,
        handle: state.profile.handle,
        status_msg: state.profile.status,
        mood: state.profile.mood,
        skin: state.profile.skin,
        avatar: state.profile.avatar,
        room_wall: state.room.wall,
        visit_total: state.visits.total,
        visit_today: state.visits.today,
        visit_date: state.visits.date,
        music_volume: state.music.volume,
        music_track: state.music.track,
        acorns: state.shop ? state.shop.acorns : 0,
        shop_owned: (state.shop && state.shop.owned) || [],
        last_attend: (state.shop && state.shop.lastAttend) || null,
        earn_date: (state.shop && state.shop.earnDate) || null,
        earn_today: (state.shop && state.shop.earnToday) || 0,
        updated_at: now
      };
      var guestRows = state.guests.map(function (g) {
        return { id: g.id, site_key: site, nick: g.nick, content: g.text, mood: g.mood, kind: g.kind, created_at: g.createdAt };
      });
      var diaryRows = state.diary.map(function (d) {
        return { id: d.id, site_key: site, title: d.title, body: d.body, mood: d.mood, is_private: !!d.isPrivate, created_at: d.createdAt };
      });
      var photoRows = state.photos.map(function (p) {
        return { id: p.id, site_key: site, caption: p.caption, src: p.src, created_at: p.createdAt };
      });
      var itemRows = state.room.items.map(function (it) {
        return { id: it.id, site_key: site, item_type: it.type, x: it.x, y: it.y };
      });

      function ids(rows) { return rows.map(function (r) { return r.id; }); }

      return Promise.all([
        upsert(T.profiles, [profileRow], 'site_key'),
        removeMissing(T.guests, ids(guestRows)),
        removeMissing(T.diary, ids(diaryRows)),
        removeMissing(T.photos, ids(photoRows)),
        removeMissing(T.items, ids(itemRows))
      ]).then(function () {
        return Promise.all([
          upsert(T.guests, guestRows),
          upsert(T.diary, diaryRows),
          upsert(T.photos, photoRows),
          upsert(T.items, itemRows)
        ]);
      }).then(function () {
        return { ok: true, mode: 'supabase' };
      }).catch(function (e) {
        return { ok: false, mode: 'supabase', error: String(e.message || e) };
      });
    }

    return { mode: 'supabase', ready: ready, load: load, save: save };
  }

  /* ---------- 공개 API ---------- */
  global.DotRoomAdapter = {
    CONFIG: CONFIG,
    isConfigured: isConfigured,
    /* 결제·후원 링크가 실제로 채워졌는지 (비어 있으면 상점은 안내 카드만 보여 줍니다) */
    isSupportReady: function () {
      var s = CONFIG.support || {};
      return !!(s.supportUrl && s.businessNo && s.packPrice);
    },
    supportInfo: function () { return CONFIG.support || {}; },
    create: function (opts) {
      return isConfigured() ? supabaseBackend(opts) : localBackend(opts);
    },
    createLocal: function (opts) { return localBackend(opts); },
    createSupabase: function (opts) { return supabaseBackend(opts); }
  };
})(typeof window !== 'undefined' ? window : this);
