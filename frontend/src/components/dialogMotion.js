// 记录最近一次指针按下的位置，用于让弹窗「从触发按钮的位置长出来」。
let lastPointer = null;

if (typeof window !== "undefined" && !window.__ncsPointerInit) {
  window.__ncsPointerInit = true;
  // 用捕获阶段，保证在 React 的点击处理之前就记录到坐标
  window.addEventListener(
    "pointerdown",
    (e) => {
      lastPointer = { x: e.clientX, y: e.clientY };
    },
    true
  );
}

export function getOrigin() {
  if (lastPointer) return lastPointer;
  return { x: window.innerWidth / 2, y: window.innerHeight / 2 };
}

const EASE = [0.4, 0, 0.2, 1];

// 根据触发点（屏幕坐标）生成弹窗的 initial/animate/exit：
// 弹窗从触发点位置、极小 scale(0.2) 处「长出」，用 spring 弹性动画放大到中心，
// 带一点自然回弹，近似 macOS 点击 Dock 图标展开窗口的观感。关闭时反向退回。
// 打开与关闭完全对称：两端都用同一套 spring（scale/x/y）+ 同样时长的 opacity tween。
const DIALOG_SPRING = { type: "spring", stiffness: 240, damping: 28, mass: 0.9 };
const DIALOG_OPACITY = { duration: 0.22, ease: EASE };

export function originMotion(origin) {
  const o = origin || getOrigin();
  const dx = o.x - window.innerWidth / 2;
  const dy = o.y - window.innerHeight / 2;
  const collapsed = { opacity: 0, scale: 0.2, x: dx, y: dy };
  const symmetric = { ...DIALOG_SPRING, opacity: DIALOG_OPACITY };
  return {
    initial: collapsed,
    animate: { opacity: 1, scale: 1, x: 0, y: 0, transition: symmetric },
    // 关闭用与打开相同的 spring 配置，视觉速度感一致
    exit: { ...collapsed, transition: symmetric },
  };
}

// 遮罩层：淡入淡出用同样时长，和弹窗本体同步进出
export const backdropMotion = {
  initial: { opacity: 0 },
  animate: { opacity: 1, transition: DIALOG_OPACITY },
  exit: { opacity: 0, transition: DIALOG_OPACITY },
};
