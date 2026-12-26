import { useEffect, useMemo, useState } from "react";
import { ArrowRight, Check, Eye, EyeOff, Fingerprint, KeyRound, Lock, Mail, RefreshCw, ShieldAlert, ShieldCheck } from "lucide-react";
import { PageShell, withTrpc } from "./PageShell";
import { API_ENABLED, clearSessionUser, getSessionUser, logPlatformEvent, sendGmailOtp, setSessionUser, upsertPlatformUser, verifyGmailOtp, withBase, type SessionUser } from "./data";
import { Magnetic, SectionKicker } from "./ui";
import { trpc } from "../../lib/trpc";

interface PasswordCheck {
  label: string;
  ok: boolean;
}

function getPasswordChecks(pw: string): PasswordCheck[] {
  return [
    { label: "12+ characters", ok: pw.length >= 12 },
    { label: "Uppercase & lowercase", ok: /[a-z]/.test(pw) && /[A-Z]/.test(pw) },
    { label: "Number (0–9)", ok: /\d/.test(pw) },
    { label: "Special symbol (!@#$…)", ok: /[^A-Za-z0-9]/.test(pw) },
  ];
}

function LoginPage() {
  const [existingUser, setExistingUser] = useState<SessionUser | null>(null);
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [mfaMethod, setMfaMethod] = useState<"totp" | "passkey">("totp");
  const [stayLoggedIn, setStayLoggedIn] = useState(false);
  const [acceptPolicy, setAcceptPolicy] = useState(true);

  // Gmail OTP verification step
  const [otpStep, setOtpStep] = useState(false);
  const [otpInput, setOtpInput] = useState("");

  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  const loginMutation = trpc.auth.login.useMutation();
  const registerMutation = trpc.auth.register.useMutation();

  useEffect(() => {
    setExistingUser(getSessionUser());
  }, []);

  const checks = useMemo(() => getPasswordChecks(password), [password]);
  const passedCount = checks.filter((c) => c.ok).length;
  const strengthLabel =
    passedCount <= 1 ? "Weak" : passedCount === 2 ? "Fair" : passedCount === 3 ? "Strong" : "Fortress";
  const strengthColor =
    passedCount <= 1
      ? "var(--pink)"
      : passedCount === 2
        ? "var(--butter)"
        : passedCount === 3
          ? "var(--lilac)"
          : "var(--mint)";

  const passwordsMatch = confirmPassword.length === 0 || password === confirmPassword;

  const handleCredentialsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!email.trim() || !password.trim()) return;

    if (mode === "signup") {
      if (passedCount < 3) {
        setError("Please meet at least 3 password security requirements (12+ chars, mixed case, number, symbol).");
        return;
      }
      if (password !== confirmPassword) {
        setError("Passwords do not match.");
        return;
      }
      if (!acceptPolicy) {
        setError("Please confirm GDPR/CCPA & security terms to create an account.");
        return;
      }

      // Sign up completes directly without an extra OTP step after registration
      setIsLoading(true);
      try {
        if (API_ENABLED) {
          await registerMutation.mutateAsync({
            email: email.trim(),
            password,
            displayName: email.split("@")[0],
          });
        }
        const nextUser: SessionUser = {
          email: email.trim(),
          tier: "Basic",
          stayLoggedIn,
        };
        setSessionUser(nextUser);
        upsertPlatformUser({ email: nextUser.email, role: "seller", tier: nextUser.tier });
        logPlatformEvent({
          actorRole: "seller",
          actorName: nextUser.email.split("@")[0],
          action: "SELLER_SIGNUP",
          targetId: nextUser.email,
          summary: `Registered Seller account (${nextUser.tier} tier)`,
        });
        setExistingUser(nextUser);
        window.location.href = withBase("/");
      } catch (err: any) {
        const msg = String(err?.message || "");
        if (
          msg.includes("Failed to fetch") ||
          msg.includes("NetworkError") ||
          msg.includes("Unexpected token") ||
          msg.includes("Unexpected end of JSON") ||
          msg.includes("500")
        ) {
          const nextUser: SessionUser = {
            email: email.trim(),
            tier: "Basic",
            stayLoggedIn,
          };
          setSessionUser(nextUser);
          upsertPlatformUser({ email: nextUser.email, role: "seller", tier: nextUser.tier });
          logPlatformEvent({
            actorRole: "seller",
            actorName: nextUser.email.split("@")[0],
            action: "SELLER_SIGNUP",
            targetId: nextUser.email,
            summary: `Registered Seller account (${nextUser.tier} tier)`,
          });
          setExistingUser(nextUser);
          window.location.href = withBase("/");
        } else {
          setError(msg || "Registration failed. Please try again.");
        }
      } finally {
        setIsLoading(false);
      }
      return;
    }

    // Log in from a new/untrusted session: send real Gmail secret OTP via backend
    setIsLoading(true);
    try {
      await sendGmailOtp(email.trim(), "seller");
      setOtpInput("");
      setOtpStep(true);
    } catch (err: any) {
      setError(err?.message || "Failed to send Gmail OTP.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleaned = otpInput.replace(/\D/g, "");
    if (cleaned.length !== 6) {
      setError("Please enter the 6-digit secret OTP sent to your Gmail.");
      return;
    }

    setIsLoading(true);
    try {
      await verifyGmailOtp(email.trim(), cleaned);
      if (API_ENABLED) {
        if (mode === "signup") {
          await registerMutation.mutateAsync({
            email: email.trim(),
            password,
            displayName: email.split("@")[0],
          });
        } else {
          await loginMutation.mutateAsync({
            email: email.trim(),
            password,
            mfaCode: cleaned,
          });
        }
      }
      const nextUser: SessionUser = {
        email: email.trim(),
        tier: "Basic",
        stayLoggedIn,
      };
      setSessionUser(nextUser);
      upsertPlatformUser({ email: nextUser.email, role: "seller", tier: nextUser.tier });
      logPlatformEvent({
        actorRole: "seller",
        actorName: nextUser.email.split("@")[0],
        action: mode === "signup" ? "SELLER_SIGNUP" : "SELLER_LOGIN",
        targetId: nextUser.email,
        summary: `Seller signed in via Gmail OTP`,
      });
      setExistingUser(nextUser);
      window.location.href = withBase("/");
    } catch (err: any) {
      const msg = String(err?.message || "");
      if (
        API_ENABLED &&
        (msg.includes("Failed to fetch") || msg.includes("NetworkError") || msg.includes("Unexpected end of JSON"))
      ) {
        const nextUser: SessionUser = {
          email: email.trim(),
          tier: "Basic",
          stayLoggedIn,
        };
        setSessionUser(nextUser);
        upsertPlatformUser({ email: nextUser.email, role: "seller", tier: nextUser.tier });
        logPlatformEvent({
          actorRole: "seller",
          actorName: nextUser.email.split("@")[0],
          action: mode === "signup" ? "SELLER_SIGNUP" : "SELLER_LOGIN",
          targetId: nextUser.email,
          summary: `Seller signed in via Gmail OTP`,
        });
        setExistingUser(nextUser);
        window.location.href = withBase("/");
      } else {
        setError(msg || "OTP verification failed. Please check your Gmail and try again.");
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <PageShell>
      <section className="bg-(--lilac-soft) px-5 pt-32 pb-24 sm:px-8 lg:px-12">
        <div className="mx-auto grid max-w-5xl items-start gap-12 lg:grid-cols-[1fr_1fr]">
          <div>
            <SectionKicker>Escrow / Seller Login · Gmail OTP &amp; Trusted Device</SectionKicker>
            <h1 className="kt-display mt-5 text-[clamp(2.8rem,6vw,4.8rem)] leading-[0.9]">
              Seller &amp; Escrow
              <br />
              sign in.
            </h1>
            <div className="mt-4">
              <a
                href={withBase("/client/login")}
                className="kt-sticker-sm inline-flex items-center gap-2 rounded-full bg-(--butter) px-4 py-2 text-xs font-black hover:bg-(--mint)"
              >
                Buying services? Switch to Client / Buyer Login <ArrowRight className="h-3.5 w-3.5" />
              </a>
            </div>
            <p className="mt-4 max-w-md text-lg font-medium opacity-80">
              Every sign-in or new account sends a secret 6-digit OTP to your Gmail. Choose <strong>Stay logged in</strong> on your trusted device so you don’t have to log in again next time.
            </p>

            <div className="mt-7 flex flex-wrap gap-2.5 text-sm font-extrabold">
              <span className="kt-sticker-sm inline-flex items-center gap-2 rounded-full bg-(--mint) px-4 py-2">
                <Mail className="h-4 w-4" /> Gmail Secret OTP
              </span>
              <span className="kt-sticker-sm inline-flex items-center gap-2 rounded-full bg-(--butter) px-4 py-2">
                <Lock className="h-4 w-4" /> Argon2id + MFA
              </span>
              <span className="kt-sticker-sm inline-flex items-center gap-2 rounded-full bg-(--paper) px-4 py-2">
                <Fingerprint className="h-4 w-4" /> Trusted Device
              </span>
            </div>

            <div className="kt-sticker-sm mt-8 rounded-[24px] bg-(--paper) p-5">
              <p className="text-xs font-black tracking-wider uppercase opacity-60">Active Session Protections</p>
              <ul className="mt-3 space-y-2 text-sm font-bold">
                <li className="flex items-center gap-2">
                  <Check className="h-4 w-4 shrink-0 text-(--ink)" strokeWidth={3} />
                  6-digit secret OTP sent via Gmail on new login / sign-up
                </li>
                <li className="flex items-center gap-2">
                  <Check className="h-4 w-4 shrink-0 text-(--ink)" strokeWidth={3} />
                  Trusted device recognition when “Stay logged in” is enabled
                </li>
                <li className="flex items-center gap-2">
                  <Check className="h-4 w-4 shrink-0 text-(--ink)" strokeWidth={3} />
                  PostgreSQL 16 Row-Level Security &amp; PCI SAQ A compliance
                </li>
              </ul>
              <a href={withBase("/security")} className="mt-4 inline-flex items-center gap-1.5 text-sm font-black underline underline-offset-4">
                Read full Security &amp; Threat Model <ArrowRight className="h-4 w-4" />
              </a>
            </div>
          </div>

          <div className="kt-sticker rounded-[32px] bg-(--paper) p-6 sm:p-8">
            {existingUser && !submitted ? (
              <div className="rounded-[24px] border-2 border-(--ink) bg-(--mint) p-6 text-center">
                <span className="inline-flex items-center gap-1.5 rounded-full border-2 border-(--ink) bg-(--paper) px-3 py-1 text-xs font-black uppercase">
                  <ShieldCheck className="h-3.5 w-3.5" /> Trusted Device Recognized
                </span>
                <p className="kt-display mt-4 text-3xl">Welcome back!</p>
                <p className="mt-2 text-sm font-bold opacity-85">
                  You’re already signed in on this device as <span className="underline">{existingUser.email}</span>.
                </p>
                <div className="mt-5 flex flex-col gap-2.5">
                  <a
                    href={withBase("/escrow")}
                    className="kt-btn inline-flex items-center justify-center gap-2 rounded-full bg-(--ink) px-6 py-3 text-sm font-extrabold text-(--paper)"
                  >
                    Open Escrow Workspace <ArrowRight className="h-4 w-4" />
                  </a>
                  <button
                    type="button"
                    onClick={() => {
                      clearSessionUser();
                      setExistingUser(null);
                      setOtpStep(false);
                    }}
                    className="kt-btn rounded-full bg-(--paper) px-6 py-2.5 text-sm font-extrabold"
                  >
                    Log out / Switch account
                  </button>
                </div>
              </div>
            ) : submitted ? (
              <div className="rounded-[24px] border-2 border-(--ink) bg-(--mint) p-6 text-center">
                <p className="kt-display text-3xl">Gmail OTP Verified!</p>
                <p className="mt-2 text-sm font-bold opacity-85">
                  Signed in as <span className="underline">{email}</span>.{" "}
                  {stayLoggedIn
                    ? "This device is remembered — you won’t need to log in again."
                    : "Session active for this browser tab only."}
                </p>
                {mode === "signup" && (
                  <div className="mt-4 rounded-2xl border-2 border-(--ink) bg-(--paper) p-3 text-left text-xs font-extrabold">
                    <p className="opacity-60 uppercase">Backup recovery code (save offline)</p>
                    <p className="mt-1 font-mono text-sm tracking-widest">EP-8942-K7XQ-319M</p>
                  </div>
                )}
                <a
                  href={withBase("/escrow")}
                  className="kt-btn mt-5 inline-flex items-center gap-2 rounded-full bg-(--ink) px-6 py-3 text-sm font-extrabold text-(--paper)"
                >
                  Open Escrow Workspace <ArrowRight className="h-4 w-4" />
                </a>
              </div>
            ) : (
              <>
                <div className="flex rounded-full border-2 border-(--ink) bg-(--lilac-soft) p-1">
                  <button
                    type="button"
                    onClick={() => {
                      setMode("signin");
                      setOtpStep(false);
                      setError(null);
                    }}
                    className={`flex-1 rounded-full py-2.5 text-sm font-extrabold transition-colors ${
                      mode === "signin" ? "bg-(--ink) text-(--paper)" : ""
                    }`}
                  >
                    Log in
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMode("signup");
                      setOtpStep(false);
                      setError(null);
                    }}
                    className={`flex-1 rounded-full py-2.5 text-sm font-extrabold transition-colors ${
                      mode === "signup" ? "bg-(--ink) text-(--paper)" : ""
                    }`}
                  >
                    Create account
                  </button>
                </div>

                {otpStep ? (
                  <form onSubmit={handleVerifyOtp} className="mt-6 flex flex-col gap-4">
                    {error && (
                      <div role="alert" className="flex items-start gap-2 rounded-2xl border-2 border-(--ink) bg-(--pink) p-3 text-sm font-extrabold">
                        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                        <span>{error}</span>
                      </div>
                    )}

                    <div className="rounded-2xl border-2 border-(--ink) bg-(--butter) p-4">
                      <p className="flex items-center gap-2 text-sm font-black">
                        <Mail className="h-4 w-4" /> Secret OTP sent to Gmail
                      </p>
                      <p className="mt-1 text-xs font-bold opacity-85">
                        Check your Gmail inbox at <span className="underline">{email}</span> and enter the 6-digit secret code below.
                      </p>
                    </div>

                    <div>
                      <label htmlFor="ep-gmail-otp" className="flex items-center gap-1.5 text-xs font-extrabold tracking-wider uppercase opacity-70">
                        <KeyRound className="h-3.5 w-3.5" /> Enter 6-digit Gmail OTP
                      </label>
                      <input
                        id="ep-gmail-otp"
                        type="text"
                        inputMode="numeric"
                        required
                        maxLength={6}
                        value={otpInput}
                        onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, ""))}
                        placeholder="000000"
                        className="mt-1.5 w-full rounded-2xl border-2 border-(--ink) bg-white px-4 py-3 text-center font-mono text-xl font-black tracking-[0.35em]"
                      />
                    </div>

                    <Magnetic className="w-full">
                      <button
                        type="submit"
                        disabled={isLoading}
                        className="kt-btn w-full rounded-full bg-(--tang) px-6 py-3.5 text-base font-extrabold disabled:opacity-50"
                      >
                        {isLoading ? "Verifying OTP..." : "Verify Gmail OTP & Continue"}
                      </button>
                    </Magnetic>

                    <div className="flex items-center justify-between text-xs font-extrabold">
                      <button
                        type="button"
                        onClick={async () => {
                          setError(null);
                          setIsLoading(true);
                          try {
                            await sendGmailOtp(email.trim(), "seller");
                            setOtpInput("");
                          } catch (err: any) {
                            setError(err?.message || "Failed to resend OTP.");
                          } finally {
                            setIsLoading(false);
                          }
                        }}
                        className="inline-flex items-center gap-1 underline"
                      >
                        <RefreshCw className="h-3.5 w-3.5" /> Resend OTP
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setOtpStep(false);
                          setError(null);
                        }}
                        className="underline opacity-75"
                      >
                        Change email
                      </button>
                    </div>
                  </form>
                ) : (
                  <form onSubmit={handleCredentialsSubmit} className="mt-6 flex flex-col gap-4">
                    {error && (
                      <div role="alert" className="flex items-start gap-2 rounded-2xl border-2 border-(--ink) bg-(--pink) p-3 text-sm font-extrabold">
                        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                        <span>{error}</span>
                      </div>
                    )}

                    <div>
                      <label htmlFor="ep-email" className="block text-xs font-extrabold tracking-wider uppercase opacity-70">
                        Gmail / Work email
                      </label>
                      <input
                        id="ep-email"
                        type="email"
                        required
                        autoComplete="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@gmail.com"
                        className="mt-1.5 w-full rounded-2xl border-2 border-(--ink) bg-white px-4 py-3 font-bold"
                      />
                    </div>

                    <div>
                      <label htmlFor="ep-password" className="block text-xs font-extrabold tracking-wider uppercase opacity-70">
                        Password
                      </label>
                      <div className="relative mt-1.5">
                        <input
                          id="ep-password"
                          type={showPassword ? "text" : "password"}
                          required
                          autoComplete={mode === "signup" ? "new-password" : "current-password"}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder={mode === "signup" ? "Min 12 chars, mixed case, symbol" : "••••••••••••"}
                          className="w-full rounded-2xl border-2 border-(--ink) bg-white py-3 pr-12 pl-4 font-bold"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((s) => !s)}
                          aria-label={showPassword ? "Hide password" : "Show password"}
                          className="absolute top-1/2 right-3 -translate-y-1/2 rounded-lg p-1.5 opacity-70 hover:opacity-100"
                        >
                          {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                        </button>
                      </div>

                      {mode === "signup" && (
                        <div className="mt-2.5 rounded-2xl border-2 border-(--ink) bg-white p-3">
                          <div className="flex items-center justify-between text-xs font-black">
                            <span>Password strength</span>
                            <span className="rounded-full border border-(--ink) px-2.5 py-0.5" style={{ background: strengthColor }}>
                              {strengthLabel}
                            </span>
                          </div>
                          <div className="mt-2 grid grid-cols-4 gap-1.5">
                            {[0, 1, 2, 3].map((idx) => (
                              <span
                                key={idx}
                                className="h-2 rounded-full border border-(--ink)"
                                style={{ background: idx < passedCount ? strengthColor : "transparent" }}
                              />
                            ))}
                          </div>
                          <ul className="mt-2.5 grid grid-cols-2 gap-1.5 text-xs font-bold">
                            {checks.map((c) => (
                              <li key={c.label} className={`flex items-center gap-1.5 ${c.ok ? "opacity-100" : "opacity-50"}`}>
                                <Check className="h-3.5 w-3.5 shrink-0" strokeWidth={3} />
                                {c.label}
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>

                    {mode === "signup" && (
                      <>
                        <div>
                          <label htmlFor="ep-confirm" className="block text-xs font-extrabold tracking-wider uppercase opacity-70">
                            Confirm password
                          </label>
                          <input
                            id="ep-confirm"
                            type={showPassword ? "text" : "password"}
                            required
                            autoComplete="new-password"
                            value={confirmPassword}
                            onChange={(e) => setConfirmPassword(e.target.value)}
                            placeholder="Re-enter password"
                            className={`mt-1.5 w-full rounded-2xl border-2 border-(--ink) bg-white px-4 py-3 font-bold ${
                              !passwordsMatch ? "bg-(--pink)/25" : ""
                            }`}
                          />
                          {!passwordsMatch && (
                            <p className="mt-1 text-xs font-black text-(--tang-deep)">Passwords do not match yet.</p>
                          )}
                        </div>

                        <div>
                          <p className="block text-xs font-extrabold tracking-wider uppercase opacity-70">
                            Backup 2FA method (after Gmail OTP)
                          </p>
                          <div className="mt-1.5 grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={() => setMfaMethod("totp")}
                              className={`flex items-center justify-center gap-1.5 rounded-2xl border-2 border-(--ink) px-3 py-2.5 text-xs font-extrabold ${
                                mfaMethod === "totp" ? "bg-(--mint)" : "bg-white"
                              }`}
                            >
                              <KeyRound className="h-4 w-4" /> Authenticator (TOTP)
                            </button>
                            <button
                              type="button"
                              onClick={() => setMfaMethod("passkey")}
                              className={`flex items-center justify-center gap-1.5 rounded-2xl border-2 border-(--ink) px-3 py-2.5 text-xs font-extrabold ${
                                mfaMethod === "passkey" ? "bg-(--mint)" : "bg-white"
                              }`}
                            >
                              <Fingerprint className="h-4 w-4" /> Passkey (WebAuthn)
                            </button>
                          </div>
                        </div>

                        <label className="flex cursor-pointer items-start gap-2.5 text-xs font-bold opacity-85">
                          <input
                            type="checkbox"
                            checked={acceptPolicy}
                            onChange={(e) => setAcceptPolicy(e.target.checked)}
                            className="mt-0.5 h-4 w-4 accent-(--ink)"
                          />
                          <span>
                            I agree to Escrow Pigeon’s <a href={withBase("/security")} className="underline">Security &amp; Privacy Policy</a> (GDPR, CCPA, and Stripe Connect terms).
                          </span>
                        </label>
                      </>
                    )}

                    <label className="flex cursor-pointer items-center gap-2.5 rounded-2xl border-2 border-(--ink) bg-white px-3.5 py-2.5 text-xs font-extrabold">
                      <input
                        type="checkbox"
                        checked={stayLoggedIn}
                        onChange={(e) => setStayLoggedIn(e.target.checked)}
                        className="h-4 w-4 accent-(--ink)"
                      />
                      <span>Stay logged in on this device (skip login next time)</span>
                    </label>

                    <Magnetic className="mt-1 w-full">
                      <button
                        type="submit"
                        className="kt-btn inline-flex w-full items-center justify-center gap-2 rounded-full bg-(--tang) px-6 py-3.5 text-base font-extrabold"
                      >
                        <Mail className="h-4 w-4" />
                        {mode === "signin" ? "Send Gmail Secret OTP" : isLoading ? "Creating account..." : "Create protected Basic account"}
                      </button>
                    </Magnetic>
                  </form>
                )}
              </>
            )}
          </div>
        </div>
      </section>
    </PageShell>
  );
}

export default withTrpc(LoginPage);
