import { createContext, useCallback, useContext, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";

const ToastContext = createContext(() => {});

/** 在任意组件里：const toast = useToast(); toast("出错啦") 或 toast(msg, "success") */
export function useToast() {
  return useContext(ToastContext);
}

const DURATION = 2000; // 显示 2 秒后自动淡出

export function ToastProvider({ children }) {
  const [items, setItems] = useState([]);
  const idRef = useRef(0);

  const dismiss = useCallback((id) => {
    setItems((list) => list.filter((t) => t.id !== id));
  }, []);

  const toast = useCallback(
    (message, type = "error") => {
      const msg = typeof message === "string" ? message.trim() : "";
      if (!msg) return; // 空消息（例如 onError("") 清空调用）忽略
      const id = ++idRef.current;
      setItems((list) => [...list, { id, message: msg, type }]);
      setTimeout(() => dismiss(id), DURATION);
    },
    [dismiss]
  );

  return (
    <ToastContext.Provider value={toast}>
      {children}
      {createPortal(
        <div className="toast-layer">
          <AnimatePresence>
            {items.map((t) => (
              <motion.div
                key={t.id}
                className={"toast toast-" + t.type}
                initial={{ opacity: 0, y: -16, scale: 0.92 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -8, scale: 0.96 }}
                transition={{ duration: 0.28, ease: [0.4, 0, 0.2, 1] }}
                onClick={() => dismiss(t.id)}
              >
                {t.message}
              </motion.div>
            ))}
          </AnimatePresence>
        </div>,
        document.body
      )}
    </ToastContext.Provider>
  );
}
