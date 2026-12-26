import { useState } from "react";
import { signInWithGitHub, signInWithGoogle, signInWithMagicLink } from "@api";

export default function SignIn() {
  const [email, setEmail] = useState("");
  const [state, setState] = useState("idle"); // idle | busy | sent
  const [error, setError] = useState("");
  const run = async (fn, next) => {
    setState("busy"); setError("");
    try { await fn(); setState(next); } catch { setState("idle"); setError("That sign-in didn't start. Check your connection and try again."); }
  };
  return (
    <main className="signin">
      <h1>Margin</h1>
      <p className="lede">Read your feeds, keep the good lines, and write small notes beside them.</p>
      {state === "sent" ? <p role="status">Check {email} for a sign-in link.</p> : <>
        <button type="button" className="secondary" disabled={state === "busy"} onClick={() => run(signInWithGoogle, "busy")}>Continue with Google</button>
        <button type="button" className="secondary" disabled={state === "busy"} onClick={() => run(signInWithGitHub, "busy")}>Continue with GitHub</button>
        <form onSubmit={e => { e.preventDefault(); run(() => signInWithMagicLink(email), "sent"); }}>
          <label className="field">Email<input type="email" required autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} /></label>
          <button type="submit" className="primary" disabled={state === "busy"}>Email me a sign-in link</button>
        </form>
      </>}
      {error && <p className="error" role="alert">{error}</p>}
      <p className="detail">Use the account you have in Feedbox. Your feeds and cards will be here.</p>
    </main>
  );
}
