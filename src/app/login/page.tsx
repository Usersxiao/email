"use client";

import { useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";

function LoginForm() {
  const [apiKey, setApiKey] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const router = useRouter();
  const searchParams = useSearchParams();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");

    try {
      const formData = new FormData();
      formData.append("api_key", apiKey);

      const res = await fetch("/api/auth/login", {
        method: "POST",
        body: formData,
      });

      if (res.ok) {
        const redirect = searchParams.get("redirect") || "/";
        router.push(redirect);
        router.refresh();
      } else {
        setError("Invalid API Key");
      }
    } catch {
      setError("Login failed. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit}>
      <input
        type="password"
        value={apiKey}
        onChange={(e) => setApiKey(e.target.value)}
        placeholder="API Key"
        className="w-full px-4 py-2 border border-border rounded-md bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-primary mb-4"
        required
        autoFocus
      />
      {error && (
        <p className="text-destructive text-sm mb-4">{error}</p>
      )}
      <button
        type="submit"
        disabled={loading}
        className="w-full py-2 bg-primary text-primary-foreground rounded-md hover:opacity-90 disabled:opacity-50 font-medium"
      >
        {loading ? "Logging in..." : "Login"}
      </button>
    </form>
  );
}

export default function LoginPage() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-background">
      <div className="w-full max-w-sm p-8 bg-muted rounded-lg border border-border">
        <h1 className="text-2xl font-bold text-center mb-6">
          📬 Email Receiver
        </h1>
        <p className="text-sm text-muted-foreground text-center mb-6">
          Enter your API Key to access the dashboard
        </p>
        <Suspense fallback={<p className="text-center text-sm text-muted-foreground">Loading...</p>}>
          <LoginForm />
        </Suspense>
      </div>
    </div>
  );
}
