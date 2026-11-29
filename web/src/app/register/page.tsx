"use client";

import Link from "next/link";
import { ArrowLeft, Check, Circle, Eye, EyeOff } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { getPasswordRuleChecks, isExpectedAuthError, validatePasswordStrength } from "@/lib/utils";

export default function RegisterPage() {
    const { signInWithGoogle, registerWithEmail, user, role, loading: authLoading } = useAuth();
    const router = useRouter();
    const [name, setName] = useState("");
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [passwordFocused, setPasswordFocused] = useState(false);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [showPassword, setShowPassword] = useState(false);

    const [verificationSent, setVerificationSent] = useState(false);

    const passwordChecks = getPasswordRuleChecks(password);
    const metRulesCount = passwordChecks.filter((c) => c.met).length;
    const strengthPercent = (metRulesCount / passwordChecks.length) * 100;
    const strengthMeta =
        metRulesCount <= 1
            ? { label: "Weak", barClass: "bg-red-500", textClass: "text-red-500" }
            : metRulesCount <= 3
            ? { label: "Fair", barClass: "bg-amber-500", textClass: "text-amber-500" }
            : metRulesCount === 4
            ? { label: "Good", barClass: "bg-blue-500", textClass: "text-blue-500" }
            : { label: "Strong", barClass: "bg-emerald-500", textClass: "text-emerald-500" };

    // Redirect if logged in (and verified if email auth)
    useEffect(() => {
        if (user && role) {
            // If they just registered with email and haven't verified, don't redirect yet
            if (user.providerData.some(p => p.providerId === 'password') && !user.emailVerified) {
                return;
            }

            if (role === 'admin') {
                router.push('/admin');
            } else {
                router.push('/resources');
            }
        }
    }, [user, role, router]);

    const handleGoogleRegister = async () => {
        setError(null);
        try {
            await signInWithGoogle();
        } catch (error: unknown) {
            if (!isExpectedAuthError(error)) {
                console.warn("Registration failed:", error);
            }
            const code = (error as { code?: string })?.code;
            if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") {
                setError("Sign up popup was closed before completion.");
            } else if (code === "auth/user-disabled") {
                setError("Your account has been suspended. Please contact support.");
            } else {
                setError("Google Sign Up failed. Please try again.");
            }
        }
    };

    const handleEmailRegister = async (e: React.FormEvent) => {
        e.preventDefault();
        const cleanName = name.trim();
        const cleanEmail = email.trim();
        setError(null);

        if (!cleanName) {
            setError("Please enter your full name.");
            return;
        }
        if (!cleanEmail) {
            setError("Please enter your email address.");
            return;
        }

        // Password Validation
        const passwordError = validatePasswordStrength(password);
        if (passwordError) {
            setError(passwordError);
            return;
        }

        setLoading(true);
        try {
            await registerWithEmail(cleanName, cleanEmail, password);
            setVerificationSent(true);
        } catch (err: unknown) {
            if (!isExpectedAuthError(err)) {
                console.warn("Registration error:", err);
            }
            const code = (err as { code?: string })?.code;
            if (code === "auth/weak-password") {
                setError("Password does not meet security requirements.");
            } else if (code === "auth/invalid-email") {
                setError("Please enter a valid email address.");
            } else if (code === "auth/too-many-requests") {
                setError("Too many attempts. Please try again later.");
            } else {
                setError("Unable to complete registration. Please check your details or try signing in.");
            }
        } finally {
            setLoading(false);
        }
    };

    return (
        <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-background p-4">
            {/* Background Elements */}
            <div className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_bottom,_var(--tw-gradient-stops))] from-zinc-100 via-background to-background dark:from-zinc-900/20"></div>
            <div className="absolute top-1/2 left-1/2 -z-10 h-[500px] w-[500px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-purple-500/5 blur-[100px]"></div>

            {authLoading || (user && role) ? (
                <div className="flex flex-col items-center gap-4">
                    <div className="h-8 w-8 animate-spin rounded-full border-4 border-zinc-200 border-t-foreground dark:border-zinc-800" />
                    <p className="text-sm text-muted-foreground animate-pulse">Setting up your account...</p>
                </div>
            ) : (
                <div className="glass w-full max-w-md rounded-2xl p-8 shadow-2xl">
                <div className="mb-6">
                    <Link href="/" className="inline-flex items-center text-sm text-muted-foreground hover:text-foreground">
                        <ArrowLeft className="mr-2 h-4 w-4" />
                        Back to Home
                    </Link>
                </div>

                <div className="mb-8 text-center">
                    <h1 className="text-2xl font-bold tracking-tight text-foreground">
                        {verificationSent ? "Check your email" : "Create Account"}
                    </h1>
                    <p className="text-sm text-muted-foreground">
                        {verificationSent ? "We've sent a verification link to your email address." : "Join the exclusive academic circle"}
                    </p>
                </div>

                {verificationSent ? (
                    <div className="text-center">
                        <div className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-full bg-green-500/20 text-green-500">
                            <svg className="h-8 w-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 19v-8.93a2 2 0 01.89-1.664l7-4.666a2 2 0 012.22 0l7 4.666A2 2 0 0121 10.07V19M3 19a2 2 0 002 2h14a2 2 0 002-2M3 19l6.75-4.5M21 19l-6.75-4.5M3 10l6.75 4.5M21 10l-6.75 4.5m0 0l-1.14.76a2 2 0 01-2.22 0l-1.14-.76" />
                            </svg>
                        </div>
                        <p className="mb-6 text-sm text-foreground">
                            Please click the link in the email to verify your account so you can log in. You may need to check your spam folder.
                        </p>
                        <button
                            onClick={() => window.location.reload()}
                            className="w-full rounded-lg bg-foreground py-2.5 text-center text-sm font-medium text-background transition-transform hover:scale-[1.02] active:scale-[0.98]"
                        >
                            I have verified my email
                        </button>
                    </div>
                ) : (
                    <form className="space-y-4" onSubmit={handleEmailRegister}>
                        <div>
                            <label htmlFor="name" className="mb-2 block text-sm font-medium text-foreground">
                                Full Name
                            </label>
                            <input
                                type="text"
                                id="name"
                                placeholder="Enter Your Name"
                                className="w-full rounded-lg border border-input bg-background/50 px-4 py-2 text-foreground placeholder:text-muted-foreground focus:border-purple-500 focus:outline-none focus:ring-2 focus:ring-purple-500/20"
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                            />
                        </div>
                        <div>
                            <label htmlFor="email" className="mb-2 block text-sm font-medium text-foreground">
                                Email
                            </label>
                            <input
                                type="email"
                                id="email"
                                placeholder="name@example.com"
                                className="w-full rounded-lg border border-input bg-background/50 px-4 py-2 text-foreground placeholder:text-muted-foreground focus:border-purple-500 focus:outline-none focus:ring-2 focus:ring-purple-500/20"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                            />
                        </div>
                        <div>
                            <label htmlFor="password" className="mb-2 block text-sm font-medium text-foreground">
                                Password
                            </label>
                            <div className="relative">
                            <input
                                type={showPassword ? "text" : "password"}
                                id="password"
                                placeholder="••••••••"
                                className="w-full rounded-lg border border-input bg-background/50 px-4 py-2 pr-10 text-foreground placeholder:text-muted-foreground focus:border-purple-500 focus:outline-none focus:ring-2 focus:ring-purple-500/20"
                                value={password}
                                onFocus={() => setPasswordFocused(true)}
                                onChange={(e) => setPassword(e.target.value)}
                            />
                            <button
                                type="button"
                                aria-label={showPassword ? "Hide password" : "Show password"}
                                aria-pressed={showPassword}
                                onClick={() => setShowPassword(!showPassword)}
                                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                            >
                                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                            </button>
                            </div>

                            {(passwordFocused || password.length > 0) && (
                                <div className="mt-3 space-y-2 rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-3 dark:border-zinc-800 dark:bg-zinc-900/50">
                                    <div className="flex items-center justify-between text-xs">
                                        <span className="text-muted-foreground font-medium">Password strength</span>
                                        <span className={`font-semibold ${strengthMeta.textClass}`}>
                                            {strengthMeta.label}
                                        </span>
                                    </div>
                                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
                                        <div
                                            className={`h-full transition-all duration-300 ${strengthMeta.barClass}`}
                                            style={{ width: `${strengthPercent}%` }}
                                        />
                                    </div>
                                    <ul className="grid grid-cols-1 gap-1 pt-1">
                                        {passwordChecks.map((rule) => (
                                            <li
                                                key={rule.id}
                                                className={`flex items-center gap-1.5 text-[11px] transition-colors ${
                                                    rule.met
                                                        ? "text-emerald-600 dark:text-emerald-400"
                                                        : "text-muted-foreground"
                                                }`}
                                            >
                                                {rule.met ? (
                                                    <Check className="h-3 w-3 shrink-0" />
                                                ) : (
                                                    <Circle className="h-3 w-3 shrink-0 opacity-60" />
                                                )}
                                                <span>{rule.label}</span>
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                            )}
                        </div>

                        {error && <p className="text-sm text-red-500">{error}</p>}

                        <button
                            type="submit"
                            className="w-full rounded-lg bg-foreground py-2.5 text-center text-sm font-medium text-background transition-transform hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50"
                            disabled={loading}
                        >
                            {loading ? "Creating Account..." : "Create Account"}
                        </button>
                    </form>
                )}

                <div className="my-6 flex items-center">
                    <div className="h-px flex-1 bg-border/50"></div>
                    <span className="px-4 text-xs text-muted-foreground">OR</span>
                    <div className="h-px flex-1 bg-border/50"></div>
                </div>

                <button
                    onClick={handleGoogleRegister}
                    className="flex w-full items-center justify-center gap-2 rounded-lg border border-input bg-background/50 py-2.5 text-sm font-medium text-foreground transition-colors hover:bg-secondary"
                >
                    <svg className="h-5 w-5" viewBox="0 0 24 24">
                        <path
                            d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                            fill="#4285F4"
                        />
                        <path
                            d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                            fill="#34A853"
                        />
                        <path
                            d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                            fill="#FBBC05"
                        />
                        <path
                            d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                            fill="#EA4335"
                        />
                    </svg>
                    Sign up with Google
                </button>

                <p className="mt-8 text-center text-sm text-muted-foreground">
                    Already have an account?{" "}
                    <Link href="/login" className="font-medium text-foreground hover:underline">
                        Sign in
                    </Link>
                </p>
                </div>
            )}
        </main >
    );
}
