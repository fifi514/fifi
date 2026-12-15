/* =========================================================
 * ki冷饭库 · 动漫视频书架
 *
 * 👉 以后新增视频，只需两步：
 *    1. 把生成好的 mp4 放进 public/ 目录（比如 public/xxx.mp4）
 *    2. 在下面 VIDEOS 数组里加一行：{ src: './xxx.mp4', title: '标题' }
 *    刷新页面就会自动出现在书架上。
 * ========================================================= */
(function () {
  'use strict';

  /* ====== VIDEOS: 在此数组新增视频 ====== */
  var VIDEOS = [
    { src: './anime_dance.mp4', title: '白墙舞室 · 黑衣独舞' }
    // 下一条加在这里，例如：
    // , { src: './anime_dance_2.mp4', title: '霓虹舞室 · 齐舞' }
  ];
  /* ====== VIDEOS 结束 ====== */

  var PALETTE = ['#ff4fd8', '#8b5cf6', '#38e1ff', '#34f5c5', '#ffc857', '#ff6b6b'];

  var shelvesEl = document.getElementById('shelves');
  var chipCount = document.getElementById('chip-count');
  var lightbox = document.getElementById('lightbox');
  var lbVideo = document.getElementById('lb-video');
  var lbTitle = document.getElementById('lb-title');
  var lbIndex = document.getElementById('lb-index');
  var lbSound = document.getElementById('lb-sound');
  var lbClose = document.getElementById('lb-close');
  var lbPrev = document.getElementById('lb-prev');
  var lbNext = document.getElementById('lb-next');

  var currentIndex = 0;
  var shelfSize = 4;

  function pad(n) { return n < 10 ? '0' + n : '' + n; }

  function getShelfSize() {
    var w = window.innerWidth;
    if (w >= 1100) return 5;
    if (w >= 820) return 4;
    if (w >= 560) return 3;
    return 2;
  }

  function chunk(arr, size) {
    var out = [];
    for (var i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
    return out;
  }

  function renderShelves() {
    if (!shelvesEl) return;
    shelvesEl.innerHTML = '';
    chipCount.textContent = '共 ' + VIDEOS.length + ' 卷';

    var rows = chunk(VIDEOS, shelfSize);
    var globalIndex = 0;

    rows.forEach(function (row) {
      var shelf = document.createElement('div');
      shelf.className = 'shelf';

      row.forEach(function (item) {
        var idx = globalIndex;
        var accent = item.accent || PALETTE[idx % PALETTE.length];

        var card = document.createElement('div');
        card.className = 'card';
        card.style.setProperty('--accent', accent);
        card.setAttribute('role', 'button');
        card.setAttribute('tabindex', '0');
        card.setAttribute('aria-label', '播放：' + item.title);
        card.dataset.index = idx;

        var video = document.createElement('video');
        video.src = item.src;
        video.muted = true;
        video.loop = true;
        video.playsInline = true;
        video.setAttribute('preload', 'metadata');
        video.setAttribute('aria-hidden', 'true');

        var bad = document.createElement('div');
        bad.className = 'card-bad';
        bad.textContent = item.title.slice(0, 4) || 'LOAD';
        bad.style.display = 'none';
        video.addEventListener('error', function () { bad.style.display = 'flex'; });

        var mask = document.createElement('div');
        mask.className = 'card-mask';
        var num = document.createElement('span');
        num.className = 'card-num';
        num.textContent = 'NO.' + pad(idx + 1);
        var title = document.createElement('span');
        title.className = 'card-title';
        title.textContent = item.title;
        mask.appendChild(num);
        mask.appendChild(title);

        var play = document.createElement('div');
        play.className = 'card-play';
        play.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M8 5v14l11-7z"/></svg>';

        card.appendChild(video);
        card.appendChild(bad);
        card.appendChild(mask);
        card.appendChild(play);

        // 悬停预览（静音），离开暂停，省流量
        card.addEventListener('mouseenter', function () {
          var p = video.play();
          if (p && typeof p.catch === 'function') p.catch(function () {});
        });
        card.addEventListener('mouseleave', function () { video.pause(); });
        card.addEventListener('focus', function () {
          var p = video.play();
          if (p && typeof p.catch === 'function') p.catch(function () {});
        });
        card.addEventListener('blur', function () { video.pause(); });

        card.addEventListener('click', function () { openLightbox(idx); });
        card.addEventListener('keydown', function (e) {
          if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openLightbox(idx); }
        });

        shelf.appendChild(card);
        globalIndex++;
      });

      var plank = document.createElement('div');
      plank.className = 'plank';
      plank.setAttribute('aria-hidden', 'true');
      shelf.appendChild(plank);

      shelvesEl.appendChild(shelf);
    });
  }

  /* ====== 放大播放器 ====== */
  function syncLightbox() {
    var item = VIDEOS[currentIndex];
    if (!item) return;
    lbVideo.src = item.src;
    lbTitle.textContent = item.title;
    lbIndex.textContent = pad(currentIndex + 1) + ' / ' + pad(VIDEOS.length);
    lbVideo.muted = true; // 浏览器自动播放策略：默认静音，用户可点声音
    syncSoundIcon();
    var p = lbVideo.play();
    if (p && typeof p.catch === 'function') p.catch(function () {});
  }

  function openLightbox(i) {
    if (VIDEOS.length === 0) return;
    currentIndex = (i + VIDEOS.length) % VIDEOS.length;
    lightbox.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
    syncLightbox();
  }

  function closeLightbox() {
    lightbox.classList.add('hidden');
    document.body.style.overflow = '';
    lbVideo.pause();
    lbVideo.removeAttribute('src');
    lbVideo.load();
  }

  function stepLightbox(dir) {
    openLightbox(currentIndex + dir);
  }

  function syncSoundIcon() {
    if (lbVideo.muted) { lbSound.classList.remove('on'); lbSound.setAttribute('aria-label', '开启声音'); }
    else { lbSound.classList.add('on'); lbSound.setAttribute('aria-label', '关闭声音'); }
  }

  lbClose.addEventListener('click', closeLightbox);
  lbPrev.addEventListener('click', function () { stepLightbox(-1); });
  lbNext.addEventListener('click', function () { stepLightbox(1); });
  lbSound.addEventListener('click', function () {
    lbVideo.muted = !lbVideo.muted;
    syncSoundIcon();
    if (!lbVideo.muted) { var p = lbVideo.play(); if (p && typeof p.catch === 'function') p.catch(function () {}); }
  });
  lbVideo.addEventListener('click', function () {
    if (lbVideo.paused) { var p = lbVideo.play(); if (p && typeof p.catch === 'function') p.catch(function () {}); }
    else lbVideo.pause();
  });
  lightbox.addEventListener('click', function (e) { if (e.target === lightbox) closeLightbox(); });
  document.addEventListener('keydown', function (e) {
    if (lightbox.classList.contains('hidden')) return;
    if (e.key === 'Escape') closeLightbox();
    else if (e.key === 'ArrowLeft') stepLightbox(-1);
    else if (e.key === 'ArrowRight') stepLightbox(1);
  });

  /* ====== 初始化 + 响应式重排 ====== */
  function init() {
    shelfSize = getShelfSize();
    renderShelves();
  }

  var resizeTimer;
  window.addEventListener('resize', function () {
    var newSize = getShelfSize();
    if (newSize !== shelfSize) {
      shelfSize = newSize;
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(renderShelves, 150);
    }
  });

  if (document.readyState === 'complete' || document.readyState === 'interactive') {
    init();
  } else {
    window.addEventListener('DOMContentLoaded', init);
  }
})();
