/// <reference types="vite/client" />

declare const __APP_VERSION__: string;
declare const __APP_BUILD_TIME__: string;
declare const __APP_ENV__: "prod" | "test" | "dev";

interface ImportMetaEnv {
  readonly VITE_API_BASE_URL?: string;
  readonly VITE_UMAMI_WEBSITE_ID?: string;
  readonly VITE_APP_ENV?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
