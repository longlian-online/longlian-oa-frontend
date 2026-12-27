import { expect, test } from "vite-plus/test";

import { externalEntryPath, loginResumePath, parseExternalEntry } from "@/lib/externalEntry";

const task = "type=TASK_READY&orgId=8&projectId=11&itemId=22&taskInstanceId=202";

test("task ready opens the item with that task selected", (): void => {
  const entry = parseExternalEntry(task);
  expect(entry).toEqual({
    type: "TASK_READY",
    orgId: "8",
    projectId: "11",
    itemId: "22",
    taskInstanceId: "202",
  });
  expect(entry && externalEntryPath(entry)).toBe(
    "/dashboard/planning/11/items/22?taskInstanceId=202",
  );
});

test("task assignment opens the assigned task", (): void => {
  const entry = parseExternalEntry(
    "type=TASK_ASSIGNED&orgId=8&projectId=11&itemId=22&taskInstanceId=202",
  );
  expect(entry && externalEntryPath(entry)).toBe(
    "/dashboard/planning/11/items/22?taskInstanceId=202",
  );
});

test("task rejection opens the rejected task", (): void => {
  const entry = parseExternalEntry(
    "type=TASK_REJECTED&orgId=8&projectId=11&itemId=22&taskInstanceId=202",
  );
  expect(entry).toMatchObject({ type: "TASK_REJECTED", taskInstanceId: "202" });
  expect(entry && externalEntryPath(entry)).toBe(
    "/dashboard/planning/11/items/22?taskInstanceId=202",
  );
});

test("item completed opens the item without selecting a task", (): void => {
  const entry = parseExternalEntry("type=ITEM_COMPLETED&orgId=8&projectId=11&itemId=22");
  expect(entry && externalEntryPath(entry)).toBe("/dashboard/planning/11/items/22");
});

test("review notifications open the administrator lists", (): void => {
  const join = parseExternalEntry("type=JOIN_APPLICATION&orgId=8&applicationId=77");
  expect(join && externalEntryPath(join)).toBe("/dashboard/org-admin/applications");
  const deletion = parseExternalEntry("type=DELETION_REQUEST&orgId=8&requestId=56");
  expect(deletion && externalEntryPath(deletion)).toBe("/dashboard/org-admin/deletion-requests");
  expect(loginResumePath("/go?type=JOIN_APPLICATION&orgId=8&applicationId=77")).toBe(
    "/go?type=JOIN_APPLICATION&orgId=8&applicationId=77",
  );
});

test.each([
  "",
  "type=TASK_READY&orgId=8&projectId=11&itemId=22",
  "type=TASK_REJECTED&orgId=8&projectId=11&itemId=22",
  "type=OTHER&orgId=8&projectId=11&itemId=22",
  "type=TASK_READY&orgId=0&projectId=11&itemId=22&taskInstanceId=202",
  "type=TASK_READY&orgId=8&projectId=11a&itemId=22&taskInstanceId=202",
  "type=ITEM_COMPLETED&orgId=8&projectId=11",
  "type=JOIN_APPLICATION&orgId=8",
  "type=DELETION_REQUEST&orgId=8&requestId=0",
])("rejects %j", (search): void => {
  expect(parseExternalEntry(search)).toBeNull();
});

test("email links keep the inbox id without requiring it", (): void => {
  const entry = parseExternalEntry(`${task}&notificationId=9`);
  expect(entry).toMatchObject({ notificationId: "9" });
  expect(loginResumePath(`/go?${task}&notificationId=9`)).toBe(`/go?${task}&notificationId=9`);
  expect(parseExternalEntry(`${task}&notificationId=0`)).toEqual(parseExternalEntry(task));
});

test("login resumes only a valid go link", (): void => {
  expect(loginResumePath(`/go?${task}`)).toBe(`/go?${task}`);
  expect(loginResumePath("/dashboard/planning/11/items/22?taskInstanceId=202")).toBeNull();
  expect(loginResumePath("//evil.example/go?type=TASK_READY")).toBeNull();
  expect(loginResumePath("/go?type=TASK_READY&orgId=8")).toBeNull();
  expect(loginResumePath(null)).toBeNull();
});

test("generic target parameter works for any dashboard path without type-specific branches", (): void => {
  const entry = parseExternalEntry(
    "orgId=8&notificationId=9&target=%2Fdashboard%2Fplanning%2F42%3Ftab%3Ditems",
  );
  expect(entry).toEqual({
    type: "TARGET",
    orgId: "8",
    notificationId: "9",
    target: "/dashboard/planning/42?tab=items",
  });
  expect(entry && externalEntryPath(entry)).toBe("/dashboard/planning/42?tab=items");
  expect(loginResumePath("/go?orgId=8&notificationId=9&target=%2Fdashboard%2Fplanning%2F42")).toBe(
    "/go?orgId=8&notificationId=9&target=%2Fdashboard%2Fplanning%2F42",
  );
});

test("group email target links parse kind and sourceId when notificationId is absent", (): void => {
  const entry = parseExternalEntry(
    "orgId=8&kind=DELETION_REQUEST&sourceId=56&target=%2Fdashboard%2Forg-admin%2Fdeletion-requests",
  );
  expect(entry).toEqual({
    type: "TARGET",
    orgId: "8",
    source: { kind: "DELETION_REQUEST", sourceId: "56" },
    target: "/dashboard/org-admin/deletion-requests",
  });
  expect(
    loginResumePath(
      "/go?orgId=8&kind=DELETION_REQUEST&sourceId=56&target=%2Fdashboard%2Forg-admin%2Fdeletion-requests",
    ),
  ).toBe(
    "/go?orgId=8&kind=DELETION_REQUEST&sourceId=56&target=%2Fdashboard%2Forg-admin%2Fdeletion-requests",
  );
});

test("target links prefer personal notificationId and ignore malformed source markers without blocking navigation", (): void => {
  expect(
    parseExternalEntry(
      "orgId=8&notificationId=9&kind=DELETION_REQUEST&sourceId=56&target=%2Fdashboard%2Forg-admin%2Fdeletion-requests",
    ),
  ).toEqual({
    type: "TARGET",
    orgId: "8",
    notificationId: "9",
    target: "/dashboard/org-admin/deletion-requests",
  });

  for (const invalidSource of [
    "kind=deletion_request&sourceId=56",
    "kind=DELETION-REQUEST&sourceId=56",
    "kind=DELETION_REQUEST&sourceId=0",
    "kind=DELETION_REQUEST",
    "sourceId=56",
  ]) {
    expect(
      parseExternalEntry(`orgId=8&${invalidSource}&target=%2Fdashboard%2Forg-admin%2Fapplications`),
    ).toEqual({
      type: "TARGET",
      orgId: "8",
      target: "/dashboard/org-admin/applications",
    });
  }
});

test.each([
  "orgId=8&target=%2Flogin",
  "orgId=8&target=https%3A%2F%2Fevil.example%2Fdashboard%2F1",
  "orgId=8&target=%2Fdashboard%2F..%2F..%2Flogin",
  "orgId=8&target=%2Fdashboard%2F%5Cevil",
  "orgId=8&target=",
])("rejects unsafe or empty target %j", (search): void => {
  expect(parseExternalEntry(search)).toBeNull();
});
