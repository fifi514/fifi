/* =========================================================
 * 像素甜心状态屋 · 前端逻辑 + Canvas 像素渲染引擎
 * ========================================================= */
'use strict';

const SCENES = {
  home:       { name: '家', en: 'HOME', wall: '#2a1a4a', wall2: '#221440', floor: '#171030', line: '#ff3df0', glow: 'rgba(255,61,240,0.25)' },
  gym:        { name: '健身房', en: 'GYM', wall: '#0f2a3a', wall2: '#0b2030', floor: '#081826', line: '#4ade80', glow: 'rgba(74,222,128,0.22)' },
  dance:      { name: '舞蹈教室', en: 'DANCE', wall: '#321044', wall2: '#270c36', floor: '#1a0a28', line: '#e879f9', glow: 'rgba(232,121,249,0.25)' },
  restaurant: { name: '餐厅', en: 'CAFE', wall: '#3d2113', wall2: '#311a0e', floor: '#241208', line: '#ffb38a', glow: 'rgba(255,179,138,0.22)' },
  office:     { name: '办公室', en: 'OFFICE', wall: '#10213f', wall2: '#0c1932', floor: '#081226', line: '#25f4ee', glow: 'rgba(37,244,238,0.22)' },
};

const canvas = document.getElementById('stage');
const ctx = canvas.getContext('2d');
ctx.imageSmoothingEnabled = false;
const W = 320, H = 240, GROUND = 184;
const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- 全局状态 ----------
let state = { mood: 75, energy: 60, work: 40, scene: 'home', updatedAt: null };
let messages = [];
let isOwner = false;
let ownerToken = localStorage.getItem('ps_owner_token') || '';
let dragging = false;
let saveTimer = null;

const $ = (id) => document.getElementById(id);

// =========================================================
// API 封装
// =========================================================
async function api(path, options = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (ownerToken) headers['x-owner-token'] = ownerToken;
  const res = await fetch(path, { ...options, headers: { ...headers, ...(options.headers || {}) } });
  if (!res.ok) {
    let msg = '请求失败';
    try { msg = (await res.json()).error || msg; } catch { /* ignore */ }
    throw new Error(msg);
  }
  return res.json();
}

// =========================================================
// 时钟
// =========================================================
const WEEK = ['日', '一', '二', '三', '四', '五', '六'];
function tickClock() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  $('clock-date').textContent = `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日 星期${WEEK[d.getDay()]}`;
  $('clock-time').textContent = `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  $('clock-period').textContent = periodOf(d.getHours()).label;
}
setInterval(tickClock, 1000);
tickClock();

function periodOf(h) {
  if (h >= 5 && h < 8)  return { key: 'dawn',    label: '清晨时段', top: '#ff9de2', bottom: '#7c3aed', tint: 'rgba(255,157,226,0.08)', stars: false };
  if (h >= 8 && h < 12) return { key: 'morning', label: '上午时段', top: '#7dd3fc', bottom: '#bae6fd', tint: 'rgba(125,211,252,0.05)', stars: false };
  if (h >= 12 && h < 17)return { key: 'noon',    label: '午后时段', top: '#38bdf8', bottom: '#a5f3fc', tint: 'rgba(125,211,252,0.04)', stars: false };
  if (h >= 17 && h < 19)return { key: 'dusk',    label: '黄昏时段', top: '#fb923c', bottom: '#f472b6', tint: 'rgba(251,146,60,0.12)', stars: false };
  if (h >= 19 && h < 22)return { key: 'evening', label: '夜晚时段', top: '#312e81', bottom: '#7c3aed', tint: 'rgba(49,46,129,0.22)', stars: true };
  return { key: 'night', label: '深夜时段', top: '#0b1030', bottom: '#1e1b4b', tint: 'rgba(5,8,30,0.38)', stars: true };
}

// =========================================================
// Canvas 像素工具
// =========================================================
function R(x, y, w, h, c) {
  ctx.fillStyle = c;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}
function rand(seed) { const x = Math.sin(seed * 99.13) * 43758.5453; return x - Math.floor(x); }

// =========================================================
// 场景绘制
// =========================================================
function drawScene(sceneId, t, hour) {
  const s = SCENES[sceneId];
  const p = periodOf(hour);

  // 墙面上下两档
  R(0, 0, W, GROUND, s.wall);
  R(0, GROUND - 14, W, 14, s.wall2);
  // 霓虹踢脚线
  R(0, GROUND - 2, W, 2, s.line);

  // 地板
  R(0, GROUND, W, H - GROUND, s.floor);
  ctx.globalAlpha = 0.35;
  for (let i = 0; i < 6; i++) R(0, GROUND + 6 + i * 10, W, 1, s.line);
  // 透视竖线
  for (let i = -4; i <= 4; i++) {
    const bx = 160 + i * 46;
    ctx.globalAlpha = 0.18;
    ctx.strokeStyle = s.line;
    ctx.beginPath(); ctx.moveTo(160, GROUND); ctx.lineTo(bx, H); ctx.stroke();
  }
  ctx.globalAlpha = 1;

  drawWindow(18, 26, 64, 52, p);
  drawSceneProps(sceneId, s, t);
  drawParticles(s, t);

  // 昼夜氛围罩
  ctx.globalAlpha = 1;
  ctx.fillStyle = p.tint;
  ctx.fillRect(0, 0, W, H);
}

function drawWindow(x, y, w, h, p) {
  R(x - 3, y - 3, w + 6, h + 6, '#1a1030');
  R(x, y, w, h, p.top);
  R(x, y + h / 2, w, h / 2, p.bottom);
  // 星星 / 日月
  if (p.stars) {
    R(x + 10, y + 8, 2, 2, '#fff'); R(x + 40, y + 14, 2, 2, '#fff');
    R(x + 26, y + 6, 2, 2, '#ffe66d'); R(x + 50, y + 30, 2, 2, '#fff');
    // 月亮
    R(x + 42, y + 8, 10, 10, '#fef3c7'); R(x + 46, y + 6, 8, 8, p.top);
  } else {
    R(x + 40, y + 10, 12, 12, '#ffe66d');
    R(x + 43, y + 8, 8, 8, '#ffe66d');
    R(x + 46, y + 12, 6, 6, '#fff3b0');
  }
  // 窗框十字
  R(x + w / 2 - 1, y, 2, h, '#1a1030');
  R(x, y + h / 2 - 1, w, 2, '#1a1030');
}

function drawSceneProps(id, s, t) {
  const L = s.line;
  switch (id) {
    case 'home': {
      // 海报
      R(220, 24, 46, 34, '#3b1d6e'); R(224, 28, 38, 26, '#ff3df0');
      R(228, 32, 14, 14, '#ffe66d'); R(246, 32, 12, 8, '#25f4ee'); R(246, 43, 12, 7, '#fff');
      // 落地灯
      R(96, 96, 4, 70, '#4c3a78'); R(86, 88, 24, 10, '#ffe66d'); R(84, 162, 28, 4, '#4c3a78');
      // 沙发
      R(226, 130, 78, 40, '#6d3fd1'); R(222, 124, 14, 46, '#8b5cf6'); R(294, 124, 14, 46, '#8b5cf6');
      R(226, 158, 78, 12, '#5b21b6'); R(236, 136, 20, 16, '#ff3df0'); R(270, 136, 20, 16, '#25f4ee');
      // 地毯
      R(110, 196, 100, 8, '#ff3df0'); R(118, 204, 84, 4, 'rgba(255,61,240,0.5)');
      // 植物
      R(38, 150, 16, 18, '#b45309'); R(34, 138, 8, 14, '#4ade80'); R(46, 134, 8, 18, '#22c55e'); R(40, 128, 6, 12, '#86efac');
      break;
    }
    case 'gym': {
      // 镜子
      R(210, 22, 80, 70, '#0c2d3d'); R(214, 26, 72, 62, '#155e75');
      R(220, 30, 24, 40, 'rgba(255,255,255,0.18)');
      // 跑步机
      R(224, 120, 66, 8, '#334155'); R(224, 128, 66, 14, '#1e293b');
      R(276, 96, 6, 26, '#475569'); R(270, 92, 18, 6, L);
      // 哑铃架
      R(20, 120, 70, 6, '#475569'); R(24, 126, 6, 30, '#475569'); R(80, 126, 6, 30, '#475569');
      for (let i = 0; i < 3; i++) { const dx = 30 + i * 22; R(dx, 110, 14, 8, '#94a3b8'); R(dx - 3, 112, 4, 4, '#64748b'); R(dx + 13, 112, 4, 4, '#64748b'); }
      // 瑜伽垫
      R(96, 200, 70, 6, '#4ade80'); R(96, 206, 70, 2, '#166534');
      // 水壶
      R(176, 140, 10, 16, '#25f4ee'); R(178, 136, 6, 5, '#0e7490');
      break;
    }
    case 'dance': {
      // 整面镜墙
      R(190, 18, 110, 90, '#4a1d6e'); R(194, 22, 102, 82, '#7e22ce');
      R(198, 26, 30, 50, 'rgba(255,255,255,0.2)'); R(246, 26, 2, 78, '#4a1d6e');
      // 把杆
      R(196, 120, 100, 4, '#e879f9'); R(202, 124, 4, 26, '#a21caf'); R(286, 124, 4, 26, '#a21caf');
      // 音箱
      R(18, 110, 30, 46, '#1f2937'); R(22, 116, 22, 14, '#374151'); R(24, 136, 18, 14, '#374151');
      R(28, 120, 10, 6, L); R(29, 140, 8, 6, L);
      // 迪斯科球
      const glow = 0.6 + Math.sin(t / 300) * 0.4;
      ctx.globalAlpha = glow; R(150, 20, 16, 16, '#e0f2fe'); ctx.globalAlpha = 1;
      R(153, 17, 10, 4, '#bae6fd'); R(156, 14, 4, 4, '#94a3b8');
      R(152, 24, 3, 3, '#ff3df0'); R(160, 28, 3, 3, '#25f4ee'); R(156, 32, 2, 2, '#ffe66d');
      break;
    }
    case 'restaurant': {
      // 菜单板
      R(224, 22, 60, 40, '#3f2d1e'); R(228, 27, 52, 4, '#ffb38a');
      R(228, 36, 34, 3, '#fde68a'); R(228, 44, 42, 3, '#fde68a'); R(228, 52, 26, 3, '#fde68a');
      // 吊灯
      R(252, 0, 2, 26, '#78350f'); R(238, 26, 30, 12, '#ffe66d'); R(242, 38, 22, 4, '#f59e0b');
      // 餐桌
      R(214, 132, 76, 8, '#b45309'); R(220, 140, 6, 34, '#7c2d12'); R(278, 140, 6, 34, '#7c2d12');
      R(236, 122, 24, 8, '#f8fafc'); R(242, 118, 12, 6, '#f472b6'); // 盘子+甜点
      R(266, 118, 8, 12, '#25f4ee'); R(268, 115, 4, 4, '#0e7490');  // 饮料
      // 椅子
      R(200, 128, 10, 40, '#7c2d12'); R(296, 128, 10, 40, '#7c2d12');
      // 盆栽
      R(30, 152, 18, 16, '#b45309'); R(28, 140, 22, 12, '#4ade80');
      break;
    }
    case 'office': {
      // 书架
      R(214, 24, 78, 66, '#1e293b');
      for (let r = 0; r < 2; r++) for (let i = 0; i < 5; i++) {
        R(220 + i * 14, 32 + r * 30, 10, 22, ['#ff3df0', '#25f4ee', '#ffe66d', '#4ade80', '#8b5cf6'][i]);
      }
      R(218, 56, 70, 3, '#475569');
      // 办公桌
      R(204, 130, 92, 8, '#334155'); R(210, 138, 6, 32, '#1e293b'); R(284, 138, 6, 32, '#1e293b');
      // 显示器（发光）
      const blink = Math.sin(t / 500) > -0.7;
      R(232, 96, 38, 28, '#0f172a'); R(235, 99, 32, 22, blink ? '#25f4ee' : '#0e7490');
      R(238, 103, 14, 3, '#0f172a'); R(238, 109, 22, 3, '#0f172a'); R(238, 115, 10, 3, '#0f172a');
      R(247, 124, 8, 6, '#475569'); R(240, 128, 22, 3, '#475569');
      // 办公椅
      R(206, 118, 12, 26, '#475569'); R(202, 142, 20, 6, '#334155');
      // 挂钟
      R(96, 30, 22, 22, '#f8fafc'); R(106, 34, 2, 10, '#1e293b'); R(107, 40, 7, 2, '#1e293b');
      break;
    }
  }
}

// 漂浮的像素尘埃
function drawParticles(s, t) {
  for (let i = 0; i < 12; i++) {
    const x = (rand(i) * W + t / 60) % W;
    const y = 40 + rand(i + 99) * 120 + Math.sin(t / 700 + i) * 6;
    ctx.globalAlpha = 0.25 + rand(i + 7) * 0.35;
    R(x, y, 2, 2, s.line);
  }
  ctx.globalAlpha = 1;
}

// =========================================================
// 人物绘制：摇滚甜心 · 嘻哈小女孩
// =========================================================
function drawCharacter(st, t, hour) {
  const lowEnergy = st.energy < 34;
  const highMood = st.mood >= 66;
  const lowMood = st.mood < 34;
  const highWork = st.work >= 66;
  const lowWork = st.work < 34;
  const bob = REDUCED ? 0 : Math.round(Math.sin(t / 320) * (lowEnergy ? 0.6 : 1.6));
  const slouch = lowEnergy ? 3 : 0;

  // 影子
  R(136, 196, 48, 4, 'rgba(0,0,0,0.4)');
  R(142, 200, 36, 3, 'rgba(0,0,0,0.28)');

  ctx.save();
  ctx.translate(0, bob + slouch);

  // ---- 鞋 ----
  R(138, 188, 16, 9, '#f5f0ff'); R(138, 195, 16, 3, '#ff3df0'); R(136, 190, 4, 6, '#e2d9f7');
  R(166, 188, 16, 9, '#f5f0ff'); R(166, 195, 16, 3, '#ff3df0'); R(180, 190, 4, 6, '#e2d9f7');
  // ---- 条纹袜 ----
  R(142, 175, 10, 13, '#fff'); R(142, 179, 10, 2, '#ff3df0'); R(142, 184, 10, 2, '#ff3df0');
  R(168, 175, 10, 13, '#fff'); R(168, 179, 10, 2, '#ff3df0'); R(168, 184, 10, 2, '#ff3df0');
  // ---- 短裤 + 链条 ----
  R(138, 162, 44, 14, '#241d4d'); R(140, 166, 18, 10, '#2f2760'); R(162, 166, 18, 10, '#2f2760');
  R(146, 174, 28, 2, '#ffd23f'); R(170, 172, 4, 4, '#ffd23f');

  // ---- 卫衣袖子 ----
  R(119, 122, 14, 38, '#25f4ee'); R(119, 154, 14, 7, '#ff3df0');
  R(187, 122, 14, 38, '#25f4ee'); R(187, 154, 14, 7, '#ff3df0');
  // ---- 卫衣主体 ----
  R(130, 116, 60, 50, '#8b5cf6');
  R(130, 116, 60, 6, '#a78bfa');
  R(142, 144, 36, 16, '#6d3fd1');           // 袋鼠兜
  R(130, 161, 60, 5, '#25f4ee');            // 下摆
  R(150, 118, 2, 14, '#ff3df0');            // 抽绳
  R(168, 118, 2, 14, '#ff3df0');
  R(151, 131, 3, 3, '#ffe66d'); R(167, 131, 3, 3, '#ffe66d');
  // ---- 手 ----
  R(121, 161, 10, 9, '#ffd9c0'); R(189, 161, 10, 9, '#ffd9c0');

  // ---- 脖子 ----
  R(152, 108, 16, 10, '#f0b898');

  // ---- 双马尾 ----
  R(121, 68, 13, 32, '#7c3aed'); R(121, 94, 13, 9, '#ec4899'); R(119, 72, 4, 20, '#5b21b6');
  R(186, 68, 13, 32, '#7c3aed'); R(186, 94, 13, 9, '#ec4899'); R(197, 72, 4, 20, '#5b21b6');
  // ---- 脸（圆角方块）----
  R(136, 64, 48, 48, '#ffd9c0');
  R(138, 62, 44, 4, '#ffd9c0'); R(134, 66, 4, 42, '#ffd9c0'); R(182, 66, 4, 42, '#ffd9c0'); R(138, 110, 44, 4, '#ffd9c0');
  // 耳朵 + 星星耳坠
  R(132, 84, 5, 10, '#ffd9c0'); R(183, 84, 5, 10, '#ffd9c0');
  R(131, 95, 5, 5, '#ffe66d'); R(133, 93, 2, 2, '#fff7cc');
  // ---- 刘海 ----
  R(134, 58, 52, 12, '#7c3aed');
  R(136, 64, 11, 9, '#7c3aed'); R(150, 62, 12, 11, '#7c3aed'); R(165, 64, 11, 9, '#7c3aed');
  R(140, 64, 3, 3, '#ec4899'); R(155, 63, 3, 3, '#ec4899'); R(169, 65, 3, 3, '#ec4899');

  // ---- 反戴棒球帽 ----
  R(133, 50, 54, 11, '#ff3df0');
  R(133, 57, 54, 3, '#25f4ee');            // 帽檐带
  R(157, 46, 6, 5, '#d129c8');             // 顶扣
  R(184, 53, 13, 7, '#d129c8');            // 朝后的帽檐
  R(146, 52, 5, 5, '#ffe66d'); R(148, 50, 2, 2, '#fff7cc'); // 帽上星星

  // ---- 眼睛 ----
  if (lowEnergy) {
    // 半睁眼
    R(141, 82, 9, 7, '#fff'); R(170, 82, 9, 7, '#fff');
    R(143, 85, 5, 4, '#3b1d6e'); R(172, 85, 5, 4, '#3b1d6e');
    R(141, 80, 9, 2, '#3b1d6e'); R(170, 80, 9, 2, '#3b1d6e');
    // 汗滴
    R(187, 74, 4, 7, '#7dd3fc'); R(188, 72, 2, 2, '#bae6fd');
  } else if (highMood) {
    // 弯弯笑眼 ∪
    R(141, 83, 2, 2, '#3b1d6e'); R(148, 83, 2, 2, '#3b1d6e'); R(141, 85, 9, 2, '#3b1d6e');
    R(170, 83, 2, 2, '#3b1d6e'); R(177, 83, 2, 2, '#3b1d6e'); R(170, 85, 9, 2, '#3b1d6e');
  } else {
    // 圆眼
    R(141, 81, 9, 10, '#fff'); R(170, 81, 9, 10, '#fff');
    R(143, 83, 6, 7, '#3b1d6e'); R(172, 83, 6, 7, '#3b1d6e');
    R(144, 83, 2, 2, '#fff'); R(173, 83, 2, 2, '#fff');
    if (lowMood) {
      R(140, 77, 8, 2, '#3b1d6e'); R(146, 79, 3, 2, '#3b1d6e');
      R(172, 77, 8, 2, '#3b1d6e'); R(171, 79, 3, 2, '#3b1d6e');
      R(149, 92, 2, 6, '#7dd3fc'); R(148, 97, 3, 2, '#7dd3fc'); // 眼泪
    }
  }

  // ---- 腮红 ----
  R(139, 93, 7, 3, '#ff9bb3'); R(174, 93, 7, 3, '#ff9bb3');

  // ---- 嘴 ----
  if (lowMood && !lowEnergy) {
    R(152, 103, 16, 2, '#7a2233'); R(154, 105, 12, 2, '#7a2233');
  } else if (highMood) {
    R(151, 99, 18, 6, '#7a2233'); R(153, 102, 14, 4, '#ff6b8b'); R(156, 99, 8, 2, '#fff');
  } else {
    R(153, 101, 14, 3, '#7a2233');
  }

  // ---- 工作相关配件 ----
  if (highWork) {
    // 工牌挂绳
    R(152, 110, 2, 22, '#4ade80'); R(166, 110, 2, 22, '#4ade80');
    R(149, 130, 22, 13, '#fef3c7'); R(152, 133, 16, 4, '#25f4ee'); R(155, 138, 10, 3, '#f59e0b');
    // 手里的咖啡
    R(190, 154, 11, 13, '#fff'); R(190, 158, 11, 4, '#ff3df0'); R(190, 151, 11, 3, '#e2d9f7');
    if (!REDUCED) {
      const steam = Math.sin(t / 260) * 2;
      R(193 + steam, 144, 2, 4, '#cbd5e1'); R(197 - steam, 146, 2, 3, '#cbd5e1');
    }
  } else if (lowWork) {
    // 脖子上挂耳机
    R(143, 110, 34, 4, '#ff3df0');
    R(137, 112, 8, 11, '#d129c8'); R(175, 112, 8, 11, '#d129c8');
    R(139, 115, 4, 5, '#25f4ee'); R(177, 115, 4, 5, '#25f4ee');
  }

  ctx.restore();

  // ---- 环绕状态图标 ----
  if (!REDUCED) {
    if (highMood) {
      for (let i = 0; i < 3; i++) {
        const cy = (150 - ((t / 18 + i * 60) % 120));
        const cx = 108 + i * 52 + Math.sin(t / 400 + i) * 5;
        drawHeart(cx, cy, i % 2 ? '#ff3df0' : '#ff6b8b');
      }
    }
    if (lowEnergy) {
      for (let i = 0; i < 2; i++) {
        const cy = (120 - ((t / 22 + i * 50) % 90));
        drawZ(200 + i * 14, cy, 0.55 + i * 0.3);
      }
    }
    if (highWork) {
      const bx = 112 + Math.sin(t / 240) * 6;
      drawBolt(bx, 60 + Math.cos(t / 300) * 4, '#ffe66d');
    }
    if (st.energy >= 66) {
      const sp = Math.sin(t / 200) > 0;
      if (sp) { drawSparkle(124, 184, '#4ade80'); drawSparkle(198, 180, '#4ade80'); }
    }
    if (state.scene === 'dance') {
      drawNote(96, 70 + Math.sin(t / 300) * 8, '#e879f9');
      drawNote(224, 90 + Math.cos(t / 340) * 8, '#25f4ee');
    }
  }

  // 深夜提示：头顶月亮小图标
  if (hour >= 23 || hour < 6) drawMoon(152, 30);
}

function drawHeart(x, y, c) {
  R(x + 1, y, 4, 2, c); R(x + 7, y, 4, 2, c);
  R(x, y + 2, 12, 3, c); R(x + 2, y + 5, 8, 2, c);
  R(x + 4, y + 7, 4, 2, c); R(x + 5, y + 9, 2, 2, c);
}
function drawZ(x, y, scale) {
  ctx.globalAlpha = Math.max(0.2, 1 - (y < 60 ? 0.6 : 0));
  R(x, y, 9 * scale, 2, '#bae6fd'); R(x + 5 * scale, y + 3 * scale, 4 * scale, 2, '#bae6fd');
  R(x + 2 * scale, y + 5 * scale, 5 * scale, 2, '#bae6fd'); R(x, y + 8 * scale, 9 * scale, 2, '#bae6fd');
  ctx.globalAlpha = 1;
}
function drawBolt(x, y, c) {
  R(x + 3, y, 4, 5, c); R(x, y + 5, 7, 3, c); R(x + 2, y + 8, 4, 5, c);
}
function drawSparkle(x, y, c) {
  R(x + 2, y, 2, 6, c); R(x, y + 2, 6, 2, c); R(x + 2, y + 2, 2, 2, '#fff');
}
function drawNote(x, y, c) {
  R(x, y + 4, 8, 3, c); R(x + 6, y, 2, 8, c); R(x, y + 7, 4, 4, c);
}
function drawMoon(x, y) {
  R(x + 2, y, 8, 10, '#fef3c7'); R(x + 5, y - 1, 7, 9, '#1e1b4b');
}

// =========================================================
// 状态文案
// =========================================================
function statusText(st, hour) {
  const sceneName = SCENES[st.scene].name;
  if (hour >= 23 || hour < 6) return '夜深了，甜心快进入休眠模式，明天继续闪闪发光～';
  if (st.energy < 25) return '电量告急！快要瘫成一块像素饼了，急需充电…';
  if (st.mood < 25) return '心情 LOW LOW，需要抱抱和甜甜的补给…';
  if (st.work >= 75) return '工作狂模式 ON，键盘都要敲出火星了！';
  if (st.mood >= 75 && st.energy >= 60) return '元气甜心登场！今天也是闪闪发光的一天';
  const sceneLines = {
    home: '窝在家里最舒服，做一条快乐的咸鱼～',
    gym: '挥洒汗水中，燃烧我的卡路里！',
    dance: '跟着节拍舞动，全场最甜就是我！',
    restaurant: '干饭不积极，思想有问题，补充能量中～',
    office: '努力搬砖中，早日实现像素自由！',
  };
  return sceneLines[st.scene] || `正在${sceneName}里发呆…`;
}

function levelText(st) {
  const avg = (st.mood + st.energy + st.work) / 3;
  if (avg >= 72) return '活力满格';
  if (avg >= 45) return '状态平稳';
  return '需要充能';
}

// =========================================================
// 渲染主循环
// =========================================================
function draw(t = 0) {
  const hour = new Date().getHours();
  ctx.clearRect(0, 0, W, H);
  drawScene(state.scene, t, hour);
  drawCharacter(state, t, hour);
}
let rafId = null;
function loop(t) {
  draw(t);
  rafId = requestAnimationFrame(loop);
}
function drawOnce() { if (REDUCED || rafId === null) draw(0); }
if (!REDUCED) { rafId = requestAnimationFrame(loop); } else { draw(0); }

// =========================================================
// 控制台交互
// =========================================================
const SLIDER_COLORS = { mood: '#ff3df0', energy: '#4ade80', work: '#25f4ee' };

function paintRange(el, color, v) {
  el.style.background = `linear-gradient(90deg, ${color} ${v}%, rgba(255,255,255,0.08) ${v}%)`;
}

function syncControls() {
  for (const key of ['mood', 'energy', 'work']) {
    const el = $(key);
    el.value = state[key];
    $(key + '-val').textContent = state[key];
    paintRange(el, SLIDER_COLORS[key], state[key]);
  }
  document.querySelectorAll('.scene-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.scene === state.scene);
  });
  $('scene-label').textContent = `${SCENES[state.scene].name} ${SCENES[state.scene].en}`;
  $('meta-scene').textContent = SCENES[state.scene].name;
  $('meta-level').textContent = levelText(state);
  $('meta-updated').textContent = state.updatedAt ? formatTime(state.updatedAt) : '--';
  $('status-bubble').textContent = statusText(state, new Date().getHours());
  drawOnce();
}

for (const key of ['mood', 'energy', 'work']) {
  const el = $(key);
  el.addEventListener('pointerdown', () => { dragging = true; });
  window.addEventListener('pointerup', () => { dragging = false; });
  el.addEventListener('input', () => {
    const v = Number(el.value);
    state[key] = v;
    $(key + '-val').textContent = v;
    paintRange(el, SLIDER_COLORS[key], v);
    $('status-bubble').textContent = statusText(state, new Date().getHours());
    $('meta-level').textContent = levelText(state);
    drawOnce();
    if (!isOwner) return;
    $('save-state').textContent = '保存中…';
    clearTimeout(saveTimer);
    saveTimer = setTimeout(pushState, 350);
  });
}

document.querySelectorAll('.scene-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    if (!isOwner) return;
    state.scene = btn.dataset.scene;
    syncControls();
    pushState();
  });
});

async function pushState() {
  try {
    const body = {
      mood: state.mood, energy: state.energy, work: state.work, scene: state.scene,
    };
    const saved = await api('/api/state', { method: 'PUT', body: JSON.stringify(body) });
    state.updatedAt = saved.updatedAt;
    $('meta-updated').textContent = formatTime(saved.updatedAt);
    $('save-state').textContent = '已保存';
    setTimeout(() => { $('save-state').textContent = ''; }, 1600);
  } catch (err) {
    $('save-state').textContent = '保存失败';
    toast(err.message);
  }
}

// =========================================================
// 主人 / 访客模式
// =========================================================
function applyMode() {
  $('mode-badge').textContent = isOwner ? '主人模式' : '访客只读';
  $('mode-badge').className = 'mode-badge ' + (isOwner ? 'owner' : 'visitor');
  $('unlock-btn').classList.toggle('hidden', isOwner);
  $('lock-btn').classList.toggle('hidden', !isOwner);
  $('readonly-mask').classList.toggle('hidden', isOwner);
  $('scene-hint').textContent = isOwner ? '点击切换甜心所处的环境' : '访客模式下场景为只读，主人解锁后可切换';
  for (const key of ['mood', 'energy', 'work']) $(key).disabled = !isOwner;
  document.querySelectorAll('.scene-btn').forEach((b) => { b.disabled = !isOwner; });
  renderNotes();
}

$('unlock-btn').addEventListener('click', () => {
  $('modal').classList.remove('hidden');
  $('token-input').value = '';
  $('modal-error').classList.add('hidden');
  setTimeout(() => $('token-input').focus(), 50);
});
$('modal-cancel').addEventListener('click', closeModal);
$('modal').addEventListener('click', (e) => { if (e.target === $('modal')) closeModal(); });
function closeModal() { $('modal').classList.add('hidden'); }

$('modal-ok').addEventListener('click', tryUnlock);
$('token-input').addEventListener('keydown', (e) => { if (e.key === 'Enter') tryUnlock(); });

async function tryUnlock() {
  const token = $('token-input').value.trim();
  if (!token) return;
  try {
    const res = await fetch('/api/auth', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token }),
    });
    if (res.ok) {
      ownerToken = token;
      localStorage.setItem('ps_owner_token', token);
      isOwner = true;
      closeModal();
      applyMode();
      toast('解锁成功，主人好呀');
    } else {
      $('modal-error').classList.remove('hidden');
    }
  } catch {
    toast('网络异常，请重试');
  }
}

$('lock-btn').addEventListener('click', () => {
  ownerToken = '';
  isOwner = false;
  localStorage.removeItem('ps_owner_token');
  applyMode();
  toast('已切换为访客只读模式');
});

// URL 里带 #token=xxx 时自动解锁
if (location.hash.includes('token=')) {
  const tk = (location.hash.match(/token=([a-f0-9]+)/) || [])[1];
  if (tk) {
    $('token-input').value = tk;
    tryUnlock();
  }
}

// =========================================================
// 便条留言墙
// =========================================================
function escapeHtml(s) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function formatTime(iso) {
  const d = new Date(iso);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getMonth() + 1}/${d.getDate()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function renderNotes() {
  const grid = $('notes-grid');
  $('notes-empty').classList.toggle('hidden', messages.length > 0);
  grid.innerHTML = messages.map((m, idx) => {
    const replies = m.replies.map((r) => `
      <div class="reply">
        <div class="reply-head">甜心主人 · ${formatTime(r.createdAt)}</div>
        <div>${escapeHtml(r.text)}</div>
      </div>`).join('');
    const ownerTools = isOwner ? `
      <div class="note-actions">
        <button type="button" data-action="reply" data-id="${m.id}">回复</button>
        <button type="button" data-action="delete" data-id="${m.id}">删除</button>
      </div>` : '';
    return `
      <article class="note c${idx % 5}">
        <div class="note-head">
          <span class="note-name">${escapeHtml(m.name)}</span>
          <span class="note-time">${formatTime(m.createdAt)}</span>
        </div>
        <div class="note-text">${escapeHtml(m.text).replace(/\n/g, '<br>')}</div>
        ${replies}
        ${ownerTools}
      </article>`;
  }).join('');
}

$('note-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const name = $('note-name').value.trim();
  const text = $('note-text').value.trim();
  if (!text) return toast('便条内容不能为空');
  try {
    const msg = await api('/api/messages', { method: 'POST', body: JSON.stringify({ name, text }) });
    messages.push(msg);
    if (name) localStorage.setItem('ps_nickname', name);
    $('note-text').value = '';
    renderNotes();
    toast('便条已贴上墙');
  } catch (err) {
    toast(err.message);
  }
});

// 事件委托：回复 / 删除
$('notes-grid').addEventListener('click', async (e) => {
  const btn = e.target.closest('button[data-action]');
  if (!btn || !isOwner) return;
  const id = btn.dataset.id;
  if (btn.dataset.action === 'delete') {
    if (!confirm('确定撕掉这张便条吗？')) return;
    await api('/api/messages/' + id, { method: 'DELETE' });
    messages = messages.filter((m) => m.id !== id);
    renderNotes();
    toast('便条已删除');
  }
  if (btn.dataset.action === 'reply') {
    const article = btn.closest('.note');
    if (article.querySelector('.reply-form')) return;
    const form = document.createElement('div');
    form.className = 'reply-form';
    form.innerHTML = '<textarea rows="2" maxlength="300" placeholder="主人回复…"></textarea><button type="button">发送</button>';
    article.appendChild(form);
    const ta = form.querySelector('textarea');
    ta.focus();
    form.querySelector('button').addEventListener('click', async () => {
      const text = ta.value.trim();
      if (!text) return toast('回复内容不能为空');
      try {
        const reply = await api(`/api/messages/${id}/replies`, { method: 'POST', body: JSON.stringify({ text }) });
        const msg = messages.find((m) => m.id === id);
        msg.replies.push(reply);
        renderNotes();
        toast('回复成功');
      } catch (err) { toast(err.message); }
    });
  }
});

async function loadMessages() {
  try {
    const data = await api('/api/messages');
    // 数据没有变化时不重绘，避免冲掉正在输入的回复框
    if (JSON.stringify(data) === JSON.stringify(messages)) return;
    // 正在便条墙内输入（回复框）时也跳过本轮重绘
    if ($('notes-grid').contains(document.activeElement)) return;
    messages = data;
    renderNotes();
  } catch { /* 轮询失败静默 */ }
}

// =========================================================
// 初始化 + 轮询
// =========================================================
async function init() {
  const savedName = localStorage.getItem('ps_nickname');
  if (savedName) $('note-name').value = savedName;

  // 校验本地令牌
  if (ownerToken) {
    try {
      const res = await fetch('/api/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: ownerToken }),
      });
      isOwner = res.ok;
      if (!isOwner) localStorage.removeItem('ps_owner_token');
    } catch { /* ignore */ }
  }
  applyMode();

  try {
    state = await api('/api/state');
  } catch {
    toast('状态加载失败，请刷新重试');
  }
  syncControls();
  await loadMessages();

  // 访客/其他标签页实时同步
  setInterval(async () => {
    try {
      const latest = await api('/api/state');
      if (!dragging && JSON.stringify({ m: state.mood, e: state.energy, w: state.work, s: state.scene }) !==
        JSON.stringify({ m: latest.mood, e: latest.energy, w: latest.work, s: latest.scene })) {
        state = latest;
        syncControls();
      } else {
        state.updatedAt = latest.updatedAt;
        $('meta-updated').textContent = formatTime(latest.updatedAt);
      }
    } catch { /* ignore */ }
  }, 4000);
  setInterval(loadMessages, 5000);
}

// ---------- Toast ----------
let toastTimer = null;
function toast(msg) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), 2200);
}

init();
