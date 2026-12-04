import { useState } from "react";
import { ArrowRight, LockKeyhole, Mail, UserRound } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import AuthLayout from "./AuthLayout";
import { clearAuthError, register } from "./authSlice";

export default function RegisterPage() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { error, status } = useSelector((state) => state.auth);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [formError, setFormError] = useState("");

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError("");
    dispatch(clearAuthError());

    if (password.length < 8) {
      setFormError("Choose a password with at least 8 characters.");
      return;
    }

    try {
      await dispatch(register({ name, email, password })).unwrap();
      navigate("/", { replace: true });
    } catch {
      setFormError("Please review the form and try again.");
    }
  }

  return (
    <AuthLayout
      eyebrow="Get started"
      title="Create your agent account"
      description="Set up your secure workspace in just a moment."
    >
      <form className="space-y-4" onSubmit={handleSubmit}>
        <label className="block">
          <span className="mb-1.5 block text-sm font-semibold">Full name</span>
          <span className="relative block">
            <UserRound className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
            <input
              autoComplete="name"
              className="form-input pl-11"
              type="text"
              minLength={2}
              maxLength={60}
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Your name"
              required
            />
          </span>
        </label>

        <label className="block">
          <span className="mb-1.5 block text-sm font-semibold">Work email</span>
          <span className="relative block">
            <Mail className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
            <input
              autoComplete="email"
              className="form-input pl-11"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@company.com"
              required
            />
          </span>
        </label>

        <label className="block">
          <span className="mb-1.5 block text-sm font-semibold">Password</span>
          <span className="relative block">
            <LockKeyhole className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
            <input
              autoComplete="new-password"
              className="form-input pl-11"
              type="password"
              minLength={8}
              maxLength={72}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="At least 8 characters"
              required
            />
          </span>
          <span className="mt-1.5 block text-xs text-muted">Use at least 8 characters.</span>
        </label>

        {(formError || error) && (
          <p role="alert" className="rounded-xl bg-red-50 px-3.5 py-3 text-sm text-red-700">
            {error || formError}
          </p>
        )}

        <button className="primary-button w-full" type="submit" disabled={status === "loading"}>
          {status === "loading" ? "Creating account…" : "Create account"}
          <ArrowRight size={17} />
        </button>
      </form>

      <p className="mt-6 text-center text-sm text-muted">
        Already have an account?{" "}
        <Link className="font-semibold text-brand hover:text-blue-700" to="/login">
          Sign in
        </Link>
      </p>
    </AuthLayout>
  );
}
