import { useEffect, useMemo, useState } from "react";
import { ArrowRight, Check, Eye, EyeOff, KeyRound, Mail, RefreshCw, ShieldAlert, ShieldCheck } from "lucide-react";
import { BuyerShell } from "./BuyerShell";
import { clearBuyerUser, getBuyerUser, logPlatformEvent, sendGmailOtp, setBuyerUser, upsertPlatformUser, verifyGmailOtp, withBase, type SessionUser } from "../kite/data";

function getPasswordChecks(pw: string) {
  return [
    { label: "12+ characters", ok: pw.length >= 12 },
    { label: "Mixed case", ok: /[a-z]/.test(pw) && /[A-Z]/.test(pw) },
    { label: "Number (0–9)", ok: /\d/.test(pw) },
    { label: "Symbol (!@#$…)", ok: /[^A-Za-z0-9]/.test(pw) },
  ];
}

export default function BuyerLoginPage() {
  const [existingUser, setExistingUser] = useState<SessionUser | null>(null);
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [stayLoggedIn, setStayLoggedIn] = useState(false);
  const [acceptPolicy, setAcceptPolicy] = useState(true);

  const [otpStep, setOtpStep] = useState(false);
  const [otpInput, setOtpInput] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    setExistingUser(getBuyerUser());
  }, []);

  const checks = useMemo(() => getPasswordChecks(password), [password]);
  const passedCount = checks.filter((c) => c.ok).length;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!email.trim() || !password.trim()) return;

    if (mode === "signup") {
      if (passedCount < 3) {
        setError("Password must meet at least 3 of 4 security rules.");
        return;
      }
      if (password !== confirmPassword) {
        setError("Passwords do not match.");
        return;
      }
      if (!acceptPolicy) {
        setError("Accept Buyer Protection & Privacy terms to continue.");
        return;
      }
      const nextUser: SessionUser = { email: email.trim(), tier: "Basic", role: "buyer", stayLoggedIn };
      setBuyerUser(nextUser);
      upsertPlatformUser({ email: nextUser.email, role: "buyer", tier: nextUser.tier });
      logPlatformEvent({
        actorRole: "buyer",
        actorName: nextUser.email.split("@")[0],
        action: "BUYER_SIGNUP",
        targetId: nextUser.email,
        summary: `Registered Client/Buyer account (${nextUser.tier} tier)`,
      });
      setExistingUser(nextUser);
      window.location.href = withBase("/client/dashboard");
      return;
    }

    // Sign in: issue real Gmail secret OTP via backend
    setIsLoading(true);
    try {
      await sendGmailOtp(email.trim(), "buyer");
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
      setError("Enter the 6-digit secret OTP sent to your Gmail.");
      return;
    }
    setIsLoading(true);
    try {
      await verifyGmailOtp(email.trim(), cleaned);
      const nextUser: SessionUser = { email: email.trim(), tier: "Basic", role: "buyer", stayLoggedIn };
      setBuyerUser(nextUser);
      upsertPlatformUser({ email: nextUser.email, role: "buyer", tier: nextUser.tier });
      logPlatformEvent({
        actorRole: "buyer",
        actorName: nextUser.email.split("@")[0],
        action: "BUYER_LOGIN",
        targetId: nextUser.email,
        summary: `Client/Buyer signed in via Gmail OTP`,
      });
      setExistingUser(nextUser);
      window.location.href = withBase("/client/dashboard");
    } catch (err: any) {
      setError(err?.message || "OTP verification failed. Check your Gmail and try again.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <BuyerShell>
      <section className="mx-auto max-w-[1440px] px-4 py-10 sm:px-8 lg:px-12 lg:py-16">
        <div className="grid gap-8 lg:grid-cols-[1.05fr_0.95fr] lg:items-start">
          {/* Left Editorial Spec Column */}
          <div>
            <span className="bp-badge">Client / Buyer Access</span>
            <h1 className="bp-display mt-5 text-[clamp(42px,6vw,84px)]">
              BUYER
              <br />
              SIGN IN.
            </h1>
            <p className="mt-4 max-w-md text-base text-(--bp-sec)">
              Fund service milestones in USD, EUR, GBP, or INR. Release payouts only when deliverables match your spec.
            </p>

            <div className="bp-dashed-t mt-8 grid sm:grid-cols-2">
              <div className="bp-dashed-b sm:bp-dashed-r py-4 pr-4">
                <p className="bp-label">Custody Model</p>
                <p className="mt-1 text-lg font-semibold">Stripe Connect Hold</p>
              </div>
              <div className="bp-dashed-b py-4 sm:pl-5">
                <p className="bp-label">Session Auth</p>
                <p className="mt-1 text-lg font-semibold">Gmail OTP + Trusted Device</p>
              </div>
              <div className="bp-dashed-b sm:bp-dashed-r py-4 pr-4">
                <p className="bp-label">Dispute Coverage</p>
                <p className="mt-1 text-lg font-semibold">Evidence + Chargeback Guard</p>
              </div>
              <div className="bp-dashed-b py-4 sm:pl-5">
                <p className="bp-label">Looking to sell services?</p>
                <a href={withBase("/login")} className="mt-1 inline-flex items-center gap-1 text-base font-semibold underline underline-offset-4">
                  Go to Escrow / Seller Login <ArrowRight className="h-4 w-4" />
                </a>
              </div>
            </div>
          </div>

          {/* Right Auth Card */}
          <div className="bp-card p-6 sm:p-8">
            {existingUser && !submitted ? (
              <div className="bp-panel-cobalt p-6 text-center">
                <span className="bp-badge">
                  <ShieldCheck className="h-3.5 w-3.5" /> Trusted Device Active
                </span>
                <h2 className="bp-display mt-4 text-3xl">WELCOME BACK</h2>
                <p className="mt-2 text-sm text-white/80">
                  Signed in as <span className="text-white underline">{existingUser.email}</span>.
                </p>
                <div className="mt-6 flex flex-col gap-3">
                  <a href={withBase("/client/dashboard")} className="bp-btn no-underline">
                    Open Buyer Dashboard <ArrowRight className="h-4 w-4" />
                  </a>
                  <a href={withBase("/client/marketplace")} className="bp-btn-outline no-underline">
                    Browse Buyer Marketplace
                  </a>
                  <button
                    type="button"
                    onClick={() => {
                      clearBuyerUser();
                      setExistingUser(null);
                      setOtpStep(false);
                    }}
                    className="mt-1 text-xs font-semibold text-white/80 underline"
                  >
                    Log out / Switch client account
                  </button>
                </div>
              </div>
            ) : submitted ? (
              <div className="bp-panel-cobalt p-6 text-center">
                <span className="bp-badge">Client Verified</span>
                <h2 className="bp-display mt-4 text-3xl">YOU’RE IN</h2>
                <p className="mt-2 text-sm text-white/80">
                  Client session active for <span className="text-white underline">{email}</span>.{" "}
                  {stayLoggedIn ? "Trusted device saved for future visits." : "Active for this browser session."}
                </p>
                <div className="mt-6 flex flex-col gap-3">
                  <a href={withBase("/client/dashboard")} className="bp-btn no-underline">
                    Go to Buyer Dashboard <ArrowRight className="h-4 w-4" />
                  </a>
                  <a href={withBase("/client/marketplace")} className="bp-btn-outline no-underline">
                    Browse Buyer Marketplace
                  </a>
                </div>
              </div>
            ) : (
              <>
                <div className="flex gap-2 rounded-full border-2 border-(--bp-ink) bg-(--bp-bg) p-1">
                  <button
                    type="button"
                    onClick={() => {
                      setMode("signin");
                      setOtpStep(false);
                      setError(null);
                    }}
                    className={`flex-1 rounded-full py-2.5 text-sm font-bold transition-colors ${
                      mode === "signin" ? "bg-(--bp-yellow) text-(--bp-ink)" : ""
                    }`}
                  >
                    Client Log In
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMode("signup");
                      setOtpStep(false);
                      setError(null);
                    }}
                    className={`flex-1 rounded-full py-2.5 text-sm font-bold transition-colors ${
                      mode === "signup" ? "bg-(--bp-yellow) text-(--bp-ink)" : ""
                    }`}
                  >
                    Create Client Account
                  </button>
                </div>

                {otpStep ? (
                  <form onSubmit={handleVerifyOtp} className="mt-6 flex flex-col gap-4">
                    {error && (
                      <div role="alert" className="flex items-start gap-2 rounded-xl bg-(--bp-ink) p-3 text-sm font-semibold text-(--bp-lime)">
                        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                        <span>{error}</span>
                      </div>
                    )}
                    <div className="rounded-xl bg-(--bp-icon) p-4">
                      <p className="flex items-center gap-2 text-sm font-semibold">
                        <Mail className="h-4 w-4" /> Gmail OTP Verification
                      </p>
                      <p className="mt-1 text-xs text-(--bp-sec)">
                        Check your Gmail inbox at <span className="font-semibold text-(--bp-ink) underline">{email}</span> and enter the 6-digit secret code.
                      </p>
                    </div>
                    <div>
                      <label htmlFor="bp-otp" className="bp-label flex items-center gap-1.5">
                        <KeyRound className="h-3.5 w-3.5" /> 6-Digit Secret OTP
                      </label>
                      <input
                        id="bp-otp"
                        type="text"
                        inputMode="numeric"
                        required
                        maxLength={6}
                        value={otpInput}
                        onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, ""))}
                        placeholder="000000"
                        className="bp-field mt-1.5 text-center font-mono text-xl font-bold tracking-[0.35em]"
                      />
                    </div>
                    <button type="submit" disabled={isLoading} className="bp-btn w-full disabled:opacity-50">
                      {isLoading ? "Verifying OTP..." : "Verify & Enter Client Portal"}
                    </button>
                    <div className="flex items-center justify-between text-xs font-semibold text-(--bp-sec)">
                      <button
                        type="button"
                        onClick={async () => {
                          setError(null);
                          setIsLoading(true);
                          try {
                            await sendGmailOtp(email.trim(), "buyer");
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
                      <button type="button" onClick={() => setOtpStep(false)} className="underline">
                        Change email
                      </button>
                    </div>
                  </form>
                ) : (
                  <form onSubmit={handleSubmit} className="mt-6 flex flex-col gap-4">
                    {error && (
                      <div role="alert" className="flex items-start gap-2 rounded-xl bg-(--bp-ink) p-3 text-sm font-semibold text-(--bp-lime)">
                        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                        <span>{error}</span>
                      </div>
                    )}

                    <div>
                      <label htmlFor="bp-email" className="bp-label block">
                        Client Gmail / Work Email
                      </label>
                      <input
                        id="bp-email"
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="buyer@company.com"
                        className="bp-field mt-1.5"
                      />
                    </div>

                    <div>
                      <label htmlFor="bp-pw" className="bp-label block">
                        Password
                      </label>
                      <div className="relative mt-1.5">
                        <input
                          id="bp-pw"
                          type={showPassword ? "text" : "password"}
                          required
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder={mode === "signup" ? "Min 12 chars, mixed case, symbol" : "••••••••••••"}
                          className="bp-field pr-12"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((s) => !s)}
                          aria-label={showPassword ? "Hide password" : "Show password"}
                          className="absolute top-1/2 right-3 -translate-y-1/2 p-1.5 text-(--bp-sec)"
                        >
                          {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                        </button>
                      </div>

                      {mode === "signup" && (
                        <div className="mt-2.5 grid grid-cols-2 gap-1.5 rounded-xl bg-(--bp-bg) p-3 text-xs font-medium">
                          {checks.map((c) => (
                            <span key={c.label} className={`flex items-center gap-1.5 ${c.ok ? "text-(--bp-ink)" : "text-(--bp-sec) opacity-60"}`}>
                              <Check className="h-3.5 w-3.5" /> {c.label}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    {mode === "signup" && (
                      <>
                        <div>
                          <label htmlFor="bp-confirm" className="bp-label block">
                            Confirm Password
                          </label>
                          <input
                            id="bp-confirm"
                            type={showPassword ? "text" : "password"}
                            required
                            value={confirmPassword}
                            onChange={(e) => setConfirmPassword(e.target.value)}
                            placeholder="Re-enter password"
                            className="bp-field mt-1.5"
                          />
                        </div>

                        <label className="flex cursor-pointer items-start gap-2.5 text-xs text-(--bp-sec)">
                          <input
                            type="checkbox"
                            checked={acceptPolicy}
                            onChange={(e) => setAcceptPolicy(e.target.checked)}
                            className="mt-0.5 h-4 w-4 accent-(--bp-ink)"
                          />
                          <span>
                            I agree to Escrow Pigeon’s Buyer Protection, GDPR/CCPA, and Stripe Connect custody terms.
                          </span>
                        </label>
                      </>
                    )}

                    <label className="flex cursor-pointer items-center gap-2.5 rounded-xl bg-(--bp-bg) px-3.5 py-2.5 text-xs font-semibold">
                      <input
                        type="checkbox"
                        checked={stayLoggedIn}
                        onChange={(e) => setStayLoggedIn(e.target.checked)}
                        className="h-4 w-4 accent-(--bp-ink)"
                      />
                      <span>Stay logged in on this device</span>
                    </label>

                    <button type="submit" disabled={isLoading} className="bp-btn mt-1 w-full disabled:opacity-50">
                      {mode === "signin" ? (isLoading ? "Sending Gmail OTP..." : "Send Gmail Secret OTP") : "Create Client Account"}
                    </button>
                  </form>
                )}
              </>
            )}
          </div>
        </div>
      </section>
    </BuyerShell>
  );
}
