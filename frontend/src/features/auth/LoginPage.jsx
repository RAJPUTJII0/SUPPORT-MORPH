import { useState } from "react";
import { ArrowRight, LockKeyhole, Mail } from "lucide-react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import AuthLayout from "./AuthLayout";
import { clearAuthError, login } from "./authSlice";

export default function LoginPage() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const { error, status } = useSelector((state) => state.auth);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [formError, setFormError] = useState("");

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError("");
    dispatch(clearAuthError());

    try {
      await dispatch(login({ email, password })).unwrap();
      navigate(location.state?.from?.pathname || "/", { replace: true });
    } catch {
      setFormError("Check your details and try again.");
    }
  }

  return (
    <AuthLayout
      eyebrow="Welcome back"
      title="Sign in to your workspace"
      description="Pick up where your team left off and get ready to help."
    >
      <form className="space-y-4" onSubmit={handleSubmit}>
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
              autoComplete="current-password"
              className="form-input pl-11"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Enter your password"
              required
            />
          </span>
        </label>

        {(formError || error) && (
          <p role="alert" className="rounded-xl bg-red-50 px-3.5 py-3 text-sm text-red-700">
            {error || formError}
          </p>
        )}

        <button className="primary-button w-full" type="submit" disabled={status === "loading"}>
          {status === "loading" ? "Signing in…" : "Sign in"}
          <ArrowRight size={17} />
        </button>
      </form>

      <p className="mt-6 text-center text-sm text-muted">
        New to SupportMorph?{" "}
        <Link className="font-semibold text-brand hover:text-blue-700" to="/register">
          Create an account
        </Link>
      </p>
    </AuthLayout>
  );
}
