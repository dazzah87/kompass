/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

declare const __APP_VERSION__: string;
/** Git-Stand beim Bauen (null ohne git, z. B. Docker) */
declare const __APP_GIT__: { commit: string | null; date: string | null };
