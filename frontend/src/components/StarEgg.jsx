import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useAnimationControls } from "framer-motion";
import Modal from "./Modal";

const EASE = [0.4, 0, 0.2, 1];
const INLINE = 26; // 常驻 / 起始视觉尺寸
const BOX = 60; // SVG 实际渲染尺寸（大尺寸，只做「缩小」不放大 → 不模糊）
const START_SCALE = INLINE / BOX; // 起始缩放（看起来 = 26px）
const REST_MARGIN = 78; // 静止中心距页面底部的距离

// 四角星形（fill=currentColor，跟随文字色，缩放不模糊）
function StarShape({ size }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      style={{ display: "block" }}
      aria-hidden="true"
    >
      <path d="M12 0 C12.8 7.5, 16.5 11.2, 24 12 C16.5 12.8, 12.8 16.5, 12 24 C11.2 16.5, 7.5 12.8, 0 12 C7.5 11.2, 11.2 7.5, 12 0 Z" />
    </svg>
  );
}

// 烟花火花：360° 随机角度 + 随机距离
const SPARKS = Array.from({ length: 26 }, () => {
  const a = Math.random() * Math.PI * 2;
  const r = 90 + Math.random() * 140;
  return { x: Math.cos(a) * r, y: Math.sin(a) * r, d: Math.random() * 0.25, s: 0.7 + Math.random() * 0.7 };
});

export default function StarEgg() {
  // top | dropping | resting | preExplode | exploding | modal | returning
  const [phase, setPhase] = useState("top");
  const [count, setCount] = useState(0);
  const [bottomClicks, setBottomClicks] = useState(0);
  const [base, setBase] = useState(null); // 原位星标中心（cx/cy）
  const [vp, setVp] = useState({ w: window.innerWidth, h: window.innerHeight });
  const inlineRef = useRef(null);
  const controls = useAnimationControls();

  useEffect(() => {
    const onResize = () => setVp({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  function wobble() {
    controls.start({ rotate: [0, -14, 11, -8, 5, 0], transition: { duration: 0.55, ease: EASE } });
  }

  function handleTopClick() {
    if (phase !== "top") return;
    const c = count + 1;
    setCount(c);
    if (c >= 8) startDrop();
    else if (c >= 3) wobble();
  }

  function startDrop() {
    const r = inlineRef.current.getBoundingClientRect();
    setBase({ cx: r.left + r.width / 2, cy: r.top + r.height / 2 });
    setBottomClicks(0);
    setPhase("dropping");
  }

  function handleBottomClick() {
    if (phase !== "resting") return;
    const b = bottomClicks + 1;
    setBottomClicks(b);
    if (b >= 2) {
      setPhase("preExplode");
      setTimeout(() => {
        setPhase("exploding");
        setTimeout(() => setPhase("modal"), 620);
      }, 1000);
    }
  }

  const closeModal = () => setPhase("returning");

  // 自适应目标（随视口实时重算）：中心水平居中、垂直贴底
  let restX = 0,
    restY = 0,
    cx = 0,
    cy = 0;
  if (base) {
    restX = vp.w / 2;
    restY = vp.h - REST_MARGIN;
    cx = restX - base.cx; // 让「大盒子」中心移动到目标中心（与盒子尺寸无关）
    cy = restY - base.cy;
  }

  // 缩放全程 ≤ 1（只缩小不放大），保证清晰；起始看起来 26px，落地/静止最大（=BOX）
  let anim = null;
  let trans = { duration: 0 };
  let onComplete;
  if (base) {
    if (phase === "dropping") {
      anim = {
        x: [0, cx * 0.55, cx * 0.82, cx],
        scale: [START_SCALE, 1, 1, 1, 1, 1, 1, 1], // 下落中逐渐变大到最大
        y: [0, cy, cy - 150, cy, cy - 70, cy, cy - 28, cy],
        rotate: 0,
        opacity: 1,
      };
      trans = {
        x: { duration: 1.4, ease: "easeOut" },
        scale: { duration: 1.4, times: [0, 0.3, 0.44, 0.57, 0.7, 0.82, 0.92, 1], ease: "easeIn" },
        y: {
          duration: 1.4,
          times: [0, 0.3, 0.44, 0.57, 0.7, 0.82, 0.92, 1],
          ease: ["easeIn", "easeOut", "easeIn", "easeOut", "easeIn", "easeOut", "easeIn"],
        },
      };
      onComplete = () => setPhase("resting");
    } else if (phase === "resting") {
      anim = { x: cx, y: cy, scale: 1, rotate: 0, opacity: 1 };
      trans = { duration: 0.3, ease: EASE };
    } else if (phase === "preExplode") {
      anim = { x: cx, y: cy, scale: 1, rotate: [0, -15, 12, -10, 8, -6, 4, 0] };
      trans = { rotate: { duration: 1.0, ease: EASE } };
    } else if (phase === "exploding") {
      anim = { x: cx, y: cy, scale: [1, 1.7, 0], opacity: [1, 1, 0] };
      trans = { duration: 0.5, ease: "easeOut", times: [0, 0.35, 1] };
    } else if (phase === "modal") {
      anim = { x: cx, y: cy, scale: 0, opacity: 0 };
    } else if (phase === "returning") {
      anim = { x: 0, y: 0, scale: START_SCALE, rotate: 0, opacity: 1 };
      trans = { type: "spring", stiffness: 130, damping: 15 };
      onComplete = () => {
        setPhase("top");
        setCount(0);
        setBottomClicks(0);
      };
    }
  }

  const overlayVisible = phase !== "top" && base;

  return (
    <>
      <motion.span
        ref={inlineRef}
        className="logo"
        style={{ display: "inline-flex", cursor: "pointer", visibility: phase === "top" ? "visible" : "hidden" }}
        animate={controls}
        onClick={handleTopClick}
        title="✦"
      >
        <StarShape size={INLINE} />
      </motion.span>

      {overlayVisible &&
        createPortal(
          <div className="egg-layer">
            <motion.div
              className="egg-star"
              // 用大盒子居中锚定在原位中心，缩放围绕中心 → 位置与尺寸解耦
              style={{
                left: base.cx - BOX / 2,
                top: base.cy - BOX / 2,
                pointerEvents: phase === "resting" ? "auto" : "none",
              }}
              animate={anim}
              transition={trans}
              onAnimationComplete={() => onComplete && onComplete()}
              onClick={phase === "resting" ? handleBottomClick : undefined}
            >
              <StarShape size={BOX} />
            </motion.div>

            {phase === "exploding" && (
              <div className="egg-burst" style={{ left: restX, top: restY }}>
                <motion.div
                  className="egg-halo"
                  initial={{ scale: 0, opacity: 0.85 }}
                  animate={{ scale: 7, opacity: 0 }}
                  transition={{ duration: 0.6, ease: "easeOut" }}
                />
                <motion.div
                  className="egg-flash"
                  initial={{ scale: 0.3, opacity: 0.9 }}
                  animate={{ scale: 3.5, opacity: 0 }}
                  transition={{ duration: 0.35, ease: "easeOut" }}
                />
                {SPARKS.map((p, i) => (
                  <motion.span
                    key={i}
                    className="egg-spark"
                    initial={{ x: 0, y: 0, scale: 1, opacity: 1 }}
                    animate={{ x: p.x, y: p.y, scale: 0.2, opacity: 0 }}
                    transition={{ duration: 0.6 + p.d, ease: "easeOut" }}
                    style={{ fontSize: `${13 * p.s}px` }}
                  >
                    ✦
                  </motion.span>
                ))}
              </div>
            )}
          </div>,
          document.body
        )}

      {createPortal(
        <AnimatePresence>
          {phase === "modal" && (
            <Modal key="egg-credits" title="关于 · 繁思创作助手" onClose={closeModal}>
              <div className="egg-credits">
                <div className="egg-row">
                  <span>制作人</span>
                  <span>Leander</span>
                </div>
                <div className="egg-row">
                  <span>应用设计</span>
                  <span>得闲吃麦麦</span>
                </div>
                <div className="egg-row">
                  <span>联系邮箱</span>
                  <a href="mailto:215318701@qq.com">215318701@qq.com</a>
                </div>
                <div className="egg-thanks">
                  <p>如果有意见或建议请联系</p>
                  <p>感谢您的支持</p>
                  <p>繁思助力您的每一个奇思妙想</p>
                </div>
              </div>
              <div className="modal-actions">
                <button className="primary" onClick={closeModal}>
                  关闭
                </button>
              </div>
            </Modal>
          )}
        </AnimatePresence>,
        document.body
      )}
    </>
  );
}
