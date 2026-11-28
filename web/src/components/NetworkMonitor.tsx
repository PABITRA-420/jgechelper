"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { WifiOff, Wifi } from "lucide-react";

function subscribeOnlineStatus(callback: () => void) {
    window.addEventListener("online", callback);
    window.addEventListener("offline", callback);
    return () => {
        window.removeEventListener("online", callback);
        window.removeEventListener("offline", callback);
    };
}

export default function NetworkMonitor() {
    const isOnline = useSyncExternalStore(
        subscribeOnlineStatus,
        () => navigator.onLine,
        () => true
    );
    const [showBackOnline, setShowBackOnline] = useState(false);

    useEffect(() => {
        const handleOnline = () => {
            setShowBackOnline(true);
            setTimeout(() => setShowBackOnline(false), 3000);
        };
        const handleOffline = () => {
            setShowBackOnline(false);
        };

        window.addEventListener("online", handleOnline);
        window.addEventListener("offline", handleOffline);
        return () => {
            window.removeEventListener("online", handleOnline);
            window.removeEventListener("offline", handleOffline);
        };
    }, []);

    return (
        <>
            {/* Non-blocking Offline Banner */}
            <div
                role="status"
                aria-live="polite"
                className={`fixed top-0 left-0 right-0 z-[10000] flex justify-center transition-transform duration-300 ease-in-out pointer-events-none ${
                    !isOnline ? "translate-y-0" : "-translate-y-full"
                }`}
            >
                <div className="bg-red-600 text-white px-5 py-2 rounded-b-xl shadow-lg flex items-center gap-2 text-sm font-medium pointer-events-auto">
                    <WifiOff className="w-4 h-4 shrink-0" />
                    <span>You appear offline. Some live updates may pause until reconnected.</span>
                </div>
            </div>

            {/* Back Online Toast */}
            <div
                role="status"
                aria-live="polite"
                className={`fixed top-0 left-0 right-0 z-[10000] flex justify-center transition-transform duration-500 ease-in-out pointer-events-none ${
                    showBackOnline && isOnline ? "translate-y-0" : "-translate-y-full"
                }`}
            >
                <div className="bg-emerald-500 text-white px-6 py-2 rounded-b-xl shadow-lg flex items-center gap-2 font-medium pointer-events-auto">
                    <Wifi className="w-4 h-4" />
                    Back Online
                </div>
            </div>
        </>
    );
}
