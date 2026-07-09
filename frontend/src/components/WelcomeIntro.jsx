import { useEffect, useState } from "react";
import { motion } from "framer-motion";

const EASE = [0.4, 0, 0.2, 1];
const CURTAIN_EASE = [0.65, 0, 0.35, 1];

// 点缀的星星（淡紫/主题紫色系），位置与大小随意分布（整体放大）
const STARS = [
  { top: "13%", left: "16%", size: 28, delay: 0 },
  { top: "20%", left: "80%", size: 22, delay: 0.9 },
  { top: "66%", left: "11%", size: 26, delay: 1.5 },
  { top: "74%", left: "86%", size: 32, delay: 0.4 },
  { top: "40%", left: "7%", size: 18, delay: 1.2 },
  { top: "54%", left: "91%", size: 24, delay: 0.7 },
  { top: "84%", left: "44%", size: 20, delay: 1.9 },
  { top: "30%", left: "50%", size: 16, delay: 2.3 },
];

export default function WelcomeIntro({ onDone }) {
  const [fontReady, setFontReady] = useState(false);
  const [exiting, setExiting] = useState(false);

  // 等花体英文 + 手写中文都加载完成再显示，避免字体闪烁
  useEffect(() => {
    let alive = true;
    const finish = () => alive && setFontReady(true);
    if (document.fonts && document.fonts.load) {
      Promise.race([
        Promise.all([
          document.fonts.load("48px 'Great Vibes'"),
          document.fonts.load("60px 'Ma Shan Zheng'", "繁思创作助手"),
        ]).then(() => document.fonts.ready),
        new Promise((res) => setTimeout(res, 1800)),
      ]).then(finish);
    } else {
      setTimeout(finish, 300);
    }
    return () => {
      alive = false;
    };
  }, []);

  function enter() {
    if (exiting) return;
    setExiting(true);
    setTimeout(onDone, 820);
  }

  const fade = (delay) => ({
    initial: { opacity: 0, y: 12 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: 0.6, ease: EASE, delay },
  });

  return (
    <div className="intro-root">
      {/* 剧场幕布：左右两半 */}
      <motion.div
        className="intro-half left"
        initial={{ x: 0 }}
        animate={{ x: exiting ? "-100%" : 0 }}
        transition={{ duration: 0.78, ease: CURTAIN_EASE }}
      />
      <motion.div
        className="intro-half right"
        initial={{ x: 0 }}
        animate={{ x: exiting ? "100%" : 0 }}
        transition={{ duration: 0.78, ease: CURTAIN_EASE }}
      />

      <motion.div
        className="intro-content"
        animate={{ opacity: exiting ? 0 : 1 }}
        transition={{ duration: exiting ? 0.3 : 0, ease: EASE }}
      >
        {/* 闪烁星星点缀 */}
        {STARS.map((s, i) => (
          <span
            key={i}
            className="intro-star"
            style={{
              top: s.top,
              left: s.left,
              fontSize: s.size,
              animationDelay: `${s.delay}s`,
            }}
          >
            ✦
          </span>
        ))}

        {fontReady && (
          <>
            <motion.div className="intro-en" {...fade(0.2)}>
              Fantasy Creation Copilot
            </motion.div>
            <motion.div className="intro-zh" {...fade(1.0)}>
              繁思创作助手
            </motion.div>
            <motion.div className="intro-tag" {...fade(1.9)}>
              <span className="tag-rule" />
              <span className="tag-text">助力你的每一个奇妙构想</span>
              <span className="tag-rule" />
            </motion.div>
            {/* 外层负责入场淡入，内层按钮只管悬浮缩放，保证移入/移出对称平滑 */}
            <motion.div {...fade(2.6)}>
              <motion.button
                className="intro-btn primary"
                onClick={enter}
                whileHover={{ scale: 1.06 }}
                whileTap={{ scale: 0.97 }}
                transition={{ duration: 0.18, ease: EASE }}
              >
                进入助手
              </motion.button>
            </motion.div>
          </>
        )}
      </motion.div>
    </div>
  );
}
