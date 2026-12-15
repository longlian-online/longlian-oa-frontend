const UMAMI_SCRIPT_SRC = "https://umami.longlian.online/script.js";
const WEBSITE_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DOMAIN_ITEM = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)*$/i;

function normalizeUmamiDomains(domains: string | undefined): string | null {
  const raw = domains?.trim() ?? "";
  if (raw === "") return null;
  const items = raw
    .split(",")
    .map((item) => item.trim().toLowerCase())
    .filter((item) => item !== "");
  if (items.length === 0) return null;
  for (const item of items) {
    if (!DOMAIN_ITEM.test(item)) {
      throw new Error("VITE_UMAMI_DOMAINS 包含非法域名");
    }
  }
  return items.join(",");
}

export function umamiTrackingScript(
  websiteId: string | undefined,
  domains?: string,
): string | null {
  const id = websiteId?.trim() ?? "";
  if (id === "") return null;
  if (!WEBSITE_ID.test(id)) {
    throw new Error("VITE_UMAMI_WEBSITE_ID 不是合法的站点标识");
  }
  const normalizedDomains = normalizeUmamiDomains(domains);
  const domainsAttr = normalizedDomains ? ` data-domains="${normalizedDomains}"` : "";
  return `<script defer src="${UMAMI_SCRIPT_SRC}" data-website-id="${id}" data-exclude-search="true"${domainsAttr}></script>`;
}

export function injectUmamiScript(
  html: string,
  websiteId: string | undefined,
  domains?: string,
): string {
  const tag = umamiTrackingScript(websiteId, domains);
  if (tag === null) return html;
  const at = html.indexOf("</head>");
  if (at < 0) throw new Error("index.html 缺少 </head>，无法注入 Umami");
  const lineStart = html.lastIndexOf("\n", at);
  const prefix = lineStart < 0 ? "" : html.slice(0, lineStart + 1);
  return `${prefix}    ${tag}\n  </head>${html.slice(at + "</head>".length)}`;
}
