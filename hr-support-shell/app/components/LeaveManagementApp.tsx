"use client";

import { Suspense } from "react";
import dynamic from "next/dynamic";

const REMOTE_URL = process.env.NEXT_PUBLIC_LEAVE_MANAGEMENT_URL;

if (!REMOTE_URL) {
    throw new Error("NEXT_PUBLIC_LEAVE_MANAGEMENT_URL is not set");
}

// ssr:false ensures this never runs in Node.js (which rejects http:// imports).
// new Function bypasses webpack's static analysis so it won't try to bundle the URL.
const RemoteApp = dynamic(
    async () => {
        const [React, ReactDOM, JsxRuntime] = await Promise.all([
            import("react"),
            import("react-dom"),
            import("react/jsx-runtime"),
        ]);

        const reactVersion = (React as any).version as string;

        const load = new Function("url", "return import(url)") as (
            url: string
        ) => Promise<{
            get: (module: string) => Promise<() => any>;
            init: (scope: Record<string, Record<string, unknown>>) => void;
        }>;

        const container = await load(REMOTE_URL);

        container.init({
            react: { [reactVersion]: { get: () => Promise.resolve(() => React), loaded: true, from: "host" } },
            "react-dom": { [reactVersion]: { get: () => Promise.resolve(() => ReactDOM), loaded: true, from: "host" } },
            "react/jsx-runtime": { [reactVersion]: { get: () => Promise.resolve(() => JsxRuntime), loaded: true, from: "host" } },
        });

        const factory = await container.get("./App");
        const mod = factory();
        return { default: mod.default ?? mod };
    },
    { ssr: false }
);

export default function LeaveManagementApp() {
    return (
        <Suspense fallback={<div>Loading Leave Management...</div>}>
            <RemoteApp />
        </Suspense>
    );
}
