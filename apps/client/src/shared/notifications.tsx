import { AlertCircle, CheckCircle2, X } from "lucide-react";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { Button } from "./ui";

type Notify = (message: string, tone?: "success" | "error") => void;
const Context = createContext<Notify>(() => {});

export function Notifications({ children }: { children: ReactNode }) {
  const [notice, setNotice] = useState<{ message: string; tone: "success" | "error" }>();
  useEffect(() => {
    if (!notice) return;
    const timeout = window.setTimeout(() => setNotice(undefined), 6500);
    return () => window.clearTimeout(timeout);
  }, [notice]);
  return (
    <Context.Provider value={(message, tone = "success") => setNotice({ message, tone })}>
      {children}
      <div className="toast-region" aria-live="polite">
        {notice && (
          <div className={`toast toast-${notice.tone}`}>
            {notice.tone === "success" ? (
              <CheckCircle2 size={21} aria-hidden />
            ) : (
              <AlertCircle size={21} aria-hidden />
            )}
            <span>{notice.message}</span>
            <Button
              variant="quiet"
              aria-label="Dismiss notification"
              onClick={() => setNotice(undefined)}
            >
              <X size={18} aria-hidden />
            </Button>
          </div>
        )}
      </div>
    </Context.Provider>
  );
}
export const useNotify = () => useContext(Context);
