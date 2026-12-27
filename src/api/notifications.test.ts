import { expect, test, vi } from "vite-plus/test";

import { markNotificationReadBySource } from "@/api/notifications";

test("markNotificationReadBySource sends PUT /app/notifications/read-by-source with JSON body", async (): Promise<void> => {
  const store = new Map<string, string>([
    ["token", "tok-1"],
    ["currentOrgId", "8"],
  ]);
  vi.stubGlobal("localStorage", {
    getItem: (key: string): string | null => store.get(key) ?? null,
    setItem: (key: string, value: string): void => {
      store.set(key, value);
    },
    removeItem: (key: string): boolean => store.delete(key),
  });

  const fetchMock = vi.fn<typeof fetch>(
    async (): Promise<Response> =>
      new Response(JSON.stringify({ code: 0, msg: "ok", data: { readAt: "2026-12-27 23:30:00" } })),
  );
  vi.stubGlobal("fetch", fetchMock);

  const result = await markNotificationReadBySource({
    kind: "DELETION_REQUEST",
    sourceId: "56",
  });

  expect(result).toEqual({ readAt: "2026-12-27 23:30:00" });
  expect(fetchMock).toHaveBeenCalledTimes(1);
  const [url, init] = fetchMock.mock.calls[0]!;
  expect(typeof url === "string" ? url : "").toMatch(/\/app\/notifications\/read-by-source$/);
  expect(init?.method).toBe("PUT");
  expect(init?.body).toBe(JSON.stringify({ kind: "DELETION_REQUEST", sourceId: "56" }));
  expect(new Headers(init?.headers).get("X-Org-Id")).toBe("8");
});
