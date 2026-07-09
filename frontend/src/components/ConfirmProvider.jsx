import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { backdropMotion, getOrigin, originMotion } from "./dialogMotion";

const ConfirmContext = createContext(() => Promise.resolve(false));

/** 在任意组件里：const confirm = useConfirm(); await confirm({ message }) */
export function useConfirm() {
  return useContext(ConfirmContext);
}

export function ConfirmProvider({ children }) {
  const [state, setState] = useState(null);

  const confirm = useCallback(
    (opts) =>
      new Promise((resolve) => {
        setState({
          title: "确认操作",
          message: "",
          confirmText: "删除",
          danger: true,
          ...opts,
          origin: getOrigin(), // 记录触发按钮位置
          resolve,
        });
      }),
    []
  );

  const close = useCallback(
    (result) => {
      setState((s) => {
        s?.resolve(result);
        return null;
      });
    },
    []
  );

  useEffect(() => {
    if (!state) return;
    const onKey = (e) => {
      if (e.key === "Escape") close(false);
      if (e.key === "Enter") close(true);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [state, close]);

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      <AnimatePresence>
        {state && (
          <motion.div
            className="modal-backdrop"
            onClick={() => close(false)}
            {...backdropMotion}
          >
            <motion.div
              className="modal confirm-modal"
              onClick={(e) => e.stopPropagation()}
              {...originMotion(state.origin)}
            >
              <h2>{state.title}</h2>
              <p className="confirm-message">{state.message}</p>
              <div className="modal-actions">
                <button onClick={() => close(false)}>取消</button>
                <button
                  className={state.danger ? "danger-solid" : "primary"}
                  onClick={() => close(true)}
                  autoFocus
                >
                  {state.confirmText}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </ConfirmContext.Provider>
  );
}
