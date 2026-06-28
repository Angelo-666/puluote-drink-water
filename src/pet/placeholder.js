// 矢量占位宠物（白色长耳小家伙）：仅当 assets/pet 没放素材时兜底。
// 真实素材到位后由主进程扫描覆盖。eye 类用于眨眼动画。
(function () {
  window.PET_SVG = `
  <svg viewBox="0 0 200 200" class="svg-pet" xmlns="http://www.w3.org/2000/svg">
    <defs><radialGradient id="bodyG" cx="42%" cy="34%" r="74%">
      <stop offset="0%" stop-color="#ffffff"/><stop offset="100%" stop-color="#eef3f7"/></radialGradient></defs>
    <ellipse cx="100" cy="184" rx="44" ry="8" fill="rgba(0,0,0,.18)"/>
    <!-- 长耳朵 -->
    <ellipse cx="62" cy="96" rx="15" ry="40" fill="url(#bodyG)" stroke="#dde6ec" stroke-width="2" transform="rotate(-14 62 96)"/>
    <ellipse cx="138" cy="96" rx="15" ry="40" fill="url(#bodyG)" stroke="#dde6ec" stroke-width="2" transform="rotate(14 138 96)"/>
    <!-- 身体 -->
    <ellipse cx="100" cy="118" rx="52" ry="56" fill="url(#bodyG)" stroke="#dde6ec" stroke-width="2"/>
    <ellipse cx="84" cy="120" rx="20" ry="28" fill="#ffffff" opacity=".6"/>
    <!-- 腮红 -->
    <circle cx="74" cy="126" r="7" fill="#ffb3b3" opacity=".55"/><circle cx="126" cy="126" r="7" fill="#ffb3b3" opacity=".55"/>
    <!-- 眼睛 -->
    <circle class="eye" cx="86" cy="110" r="7" fill="#3a3a3a"/><circle class="eye" cx="114" cy="110" r="7" fill="#3a3a3a"/>
    <circle cx="88" cy="107" r="2.4" fill="#fff"/><circle cx="116" cy="107" r="2.4" fill="#fff"/>
    <!-- 小舌头 -->
    <ellipse cx="100" cy="128" rx="6" ry="5" fill="#f7869e"/>
    <!-- 项圈 -->
    <rect x="84" y="150" width="32" height="9" rx="4" fill="#e0a23a"/>
  </svg>`;
})();
