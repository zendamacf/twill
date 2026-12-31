"use client";

import Link from "next/link";
import { useActionState } from "react";
import { logIn, signUp } from "./actions";
import { Logo } from "./logo";

export function AuthForm({ mode, showSignUp = true }: { mode: "login" | "signup"; showSignUp?: boolean }) {
  const isLogin = mode === "login";
  const [state, action, pending] = useActionState(isLogin ? logIn : signUp, {});

  return (
    <main className="auth denim">
      <Logo />
      <div className="auth-card">
        <h1>{isLogin ? "Log in to Twill" : "Create your Twill account"}</h1>
        <form action={action} className="fields">
          <label>
            Email
            <input name="email" type="email" defaultValue={state.email} autoComplete="email" required />
          </label>
          <label>
            Password {!isLogin && <small>10 characters or more</small>}
            <input
              name="password"
              type="password"
              autoComplete={isLogin ? "current-password" : "new-password"}
              minLength={isLogin ? undefined : 10}
              maxLength={200}
              required
            />
          </label>
          {state.error && (
            <p className="error" role="alert">
              {state.error}
            </p>
          )}
          <button type="submit" className="primary" disabled={pending}>
            {isLogin ? "Log in" : "Create account"}
          </button>
        </form>
        {isLogin ? (
          showSignUp && (
            <p>
              New here? <Link href="/signup">Create an account</Link>
            </p>
          )
        ) : (
          <p>
            Already have an account? <Link href="/login">Log in</Link>
          </p>
        )}
      </div>
    </main>
  );
}
