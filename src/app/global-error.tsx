"use client";

import { useRouter } from "next/navigation";
import logger from "@/utils/loggerBrowser";
import { useEffect, useState } from "react";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const router = useRouter();
  const [countdown, setCountdown] = useState(10);

  useEffect(() => {
    // Optionally log the error to an error reporting service
    logger.error(
      {
        error: error.message,
        digest: error.digest,
      },
      "Global application error",
    );
  }, [error]);

  useEffect(() => {
    const interval = setInterval(() => {
      setCountdown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);

    const timer = setTimeout(() => {
      try {
        reset();
      } catch {
        // ignore
      }
      router.push(`/`);
    }, 10000);

    return () => {
      clearInterval(interval);
      clearTimeout(timer);
    };
  }, [reset, router]);

  const handleRetry = () => {
    try {
      reset();
    } catch {
      // ignore
    }
    router.push(`/`);
  };

  return (
    <html>
      <body>
        <main className="flex h-full flex-col items-center justify-center">
          <h3 className="text-center text-2xl">Something went wrong (global error)!</h3>
          <h4 className="text-center text-xl">{error?.message || "generic error"}</h4>
          <p className="mt-3 text-sm text-gray-400">
            Automatic retry in {countdown}s...
          </p>
          <button
            className="mt-4 rounded-md bg-blue-500 px-4 py-2 text-xl text-white transition-colors hover:bg-blue-400 uppercase h-20 w-40 cursor-pointer"
            onClick={handleRetry}
          >
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
