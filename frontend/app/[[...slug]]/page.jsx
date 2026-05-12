"use client";

/**
 * Catch-all client page. Next.js (the shell app's host) renders this single
 * route; inside it react-router-dom drives the in-app navigation across the
 * 4 micro-frontends, exactly as it did before. This is the "Next.js Shell"
 * referenced in the architecture: a thin host that lazy-loads remote MFEs.
 */
import dynamic from "next/dynamic";

const App = dynamic(() => import("../../src/App"), { ssr: false });

export default function CatchAll() {
  return <App />;
}
