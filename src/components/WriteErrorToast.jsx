import { useEffect, useState } from "react";
import { useTheme } from "../hooks/useTheme";
import { writeErrorMessage } from "../lib/writeError";

// Shows a short message whenever a write the user started fails (see reportsFailure in supabase.js).
export default function WriteErrorToast() {
  const { T } = useTheme();
  const [message, setMessage] = useState(null);

  useEffect(() => {
    let timer;
    const show = (event) => {
      clearTimeout(timer);
      setMessage(writeErrorMessage(event.detail));
      timer = setTimeout(() => setMessage(null), 5000);
    };
    window.addEventListener("fb-write-error", show);
    return () => { clearTimeout(timer); window.removeEventListener("fb-write-error", show); };
  }, []);

  if (!message) return null;
  return (
    <div role="alert" style={{
      position: "fixed", top: "calc(env(safe-area-inset-top, 0px) + 12px)", left: "50%", transform: "translateX(-50%)",
      zIndex: 10000, maxWidth: "min(90vw, 420px)", background: T.card, color: T.danger,
      border: `1px solid ${T.danger}`, borderRadius: 12, padding: "10px 16px", fontSize: 13, fontWeight: 600,
    }}>
      {message}
    </div>
  );
}
