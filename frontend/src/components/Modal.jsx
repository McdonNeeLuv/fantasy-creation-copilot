import { useEffect, useRef } from "react";
import { motion } from "framer-motion";
import { backdropMotion, getOrigin, originMotion } from "./dialogMotion";

export default function Modal({ title, subtitle, onClose, children, wide }) {
  // 在弹窗挂载时锁定触发点（即刚刚点击的那个按钮的位置）
  const motionProps = useRef(originMotion(getOrigin())).current;

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <motion.div className="modal-backdrop" onClick={onClose} {...backdropMotion}>
      <motion.div
        className={"modal" + (wide ? " wide" : "")}
        onClick={(e) => e.stopPropagation()}
        {...motionProps}
      >
        <h2>{title}</h2>
        {subtitle && <div className="modal-sub">{subtitle}</div>}
        {children}
      </motion.div>
    </motion.div>
  );
}
