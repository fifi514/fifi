/* =========================================================
 * ki冷饭库 · 动漫舞蹈放映页 · 前端逻辑
 * ========================================================= */
(function () {
  'use strict';

  var video = document.getElementById('dance');
  var soundBtn = document.getElementById('sound-btn');

  if (!video || !soundBtn) return;

  // 静音状态下显示“开声音”，非静音显示“关声音”
  function syncIcon() {
    if (video.muted) {
      soundBtn.classList.remove('on');
      soundBtn.setAttribute('aria-label', '开启声音');
    } else {
      soundBtn.classList.add('on');
      soundBtn.setAttribute('aria-label', '关闭声音');
    }
  }

  // 点击画面或按钮切换静音（浏览器要求用户交互后才能有声播放）
  function toggleSound() {
    video.muted = !video.muted;
    syncIcon();
    if (!video.muted) {
      var p = video.play();
      if (p && typeof p.catch === 'function') p.catch(function () {});
    }
  }

  soundBtn.addEventListener('click', toggleSound);
  video.addEventListener('click', toggleSound);

  // 自动播放兜底：若被浏览器拦截，首次任意交互后恢复播放
  video.addEventListener('play', syncIcon);
  video.addEventListener('volumechange', syncIcon);

  function tryAutoplay() {
    var p = video.play();
    if (p && typeof p.catch === 'function') {
      p.catch(function () {
        var resume = function () {
          video.play().catch(function () {});
          window.removeEventListener('pointerdown', resume);
          window.removeEventListener('keydown', resume);
        };
        window.addEventListener('pointerdown', resume, { once: true });
        window.addEventListener('keydown', resume, { once: true });
      });
    }
  }

  if (document.readyState === 'complete' || document.readyState === 'interactive') {
    tryAutoplay();
  } else {
    window.addEventListener('DOMContentLoaded', tryAutoplay);
  }
  syncIcon();
})();
