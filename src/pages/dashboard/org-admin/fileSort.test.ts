import { expect, test } from "vite-plus/test";

import {
  orgFileScope,
  orgFileSortOptions,
  readOrgFileSearchKeyword,
  readOrgFileSearchPage,
  readOrgFileSort,
  withOrgFileBrowseSort,
  withOrgFileSearch,
  withOrgFileSearchPage,
  withOrgFileSearchSort,
  withoutOrgFileSearch,
} from "./fileSort";

test("不同层级与搜索态的排序选项和默认值解析", () => {
  expect(orgFileScope({ view: "item" }, false)).toBe("types");
  expect(orgFileScope({ view: "item", typeId: "4" }, false)).toBe("projects");
  expect(orgFileScope({ view: "item", typeId: "4", projectId: "2" }, false)).toBe("items");
  expect(orgFileScope({ view: "task", typeId: "4", projectId: "2" }, false)).toBe("tasks");
  expect(orgFileScope({ view: "item", typeId: "4", projectId: "2", itemId: "10" }, false)).toBe(
    "files",
  );
  expect(orgFileScope({ view: "task", typeId: "4", projectId: "2", taskId: "5" }, false)).toBe(
    "files",
  );
  expect(orgFileScope({ view: "item", typeId: "4", projectId: "2", itemId: "10" }, true)).toBe(
    "search",
  );

  for (const scope of ["types", "projects", "items", "tasks", "search"] as const) {
    expect(orgFileSortOptions(scope).map((item) => item.label)).toEqual([
      "默认顺序",
      "名称 A-Z",
      "名称 Z-A",
      "最新创建",
      "最早创建",
    ]);
  }
  expect(orgFileSortOptions("files").map((item) => item.label)).toEqual([
    "默认顺序",
    "最近提交",
    "最早提交",
  ]);

  expect(readOrgFileSort(new URLSearchParams("sort=INVALID"), "projects").id).toBe("DEFAULT:ASC");
  expect(readOrgFileSort(new URLSearchParams("sort=RECENT_SUBMISSION:ASC"), "projects").id).toBe(
    "DEFAULT:ASC",
  );
  expect(readOrgFileSort(new URLSearchParams("sort=CREATED_AT:DESC"), "projects").id).toBe(
    "CREATED_AT:DESC",
  );
  expect(readOrgFileSort(new URLSearchParams("sort=CREATED_AT:ASC"), "types").id).toBe(
    "CREATED_AT:ASC",
  );
  expect(readOrgFileSort(new URLSearchParams("sort=NAME:DESC"), "projects").id).toBe("NAME:DESC");
  expect(readOrgFileSort(new URLSearchParams("sort=NAME:DESC"), "files").id).toBe("DEFAULT:ASC");
  expect(readOrgFileSort(new URLSearchParams("sort=RECENT_SUBMISSION:DESC"), "files").id).toBe(
    "RECENT_SUBMISSION:DESC",
  );
  expect(readOrgFileSort(new URLSearchParams("qSort=CREATED_AT:ASC"), "search").id).toBe(
    "CREATED_AT:ASC",
  );
  expect(readOrgFileSort(new URLSearchParams("qSort=NAME:DESC"), "search").id).toBe("NAME:DESC");
  expect(readOrgFileSort(new URLSearchParams("qSort=INVALID"), "search").id).toBe("DEFAULT:ASC");
});

test("目录排序与搜索参数原子更新且互不串扰", () => {
  const base = new URLSearchParams("typeId=4&page=2");
  const sortedDir = withOrgFileBrowseSort(base, "projects", "NAME:DESC");
  expect(sortedDir.toString()).toBe("typeId=4&sort=NAME%3ADESC");
  expect(withOrgFileBrowseSort(sortedDir, "projects", "DEFAULT:ASC").toString()).toBe("typeId=4");

  const searched = withOrgFileSearch(base, " 魔女 ");
  expect(readOrgFileSearchKeyword(searched)).toBe("魔女");
  expect(readOrgFileSearchPage(searched)).toBe(1);
  expect(searched.get("page")).toBe("2");

  const pagedSearch = withOrgFileSearchPage(searched, 3);
  expect(readOrgFileSearchPage(pagedSearch)).toBe(3);
  expect(pagedSearch.get("page")).toBe("2");

  const sortedSearch = withOrgFileSearchSort(pagedSearch, "NAME:DESC");
  expect(sortedSearch.get("qSort")).toBe("NAME:DESC");
  expect(sortedSearch.get("qPage")).toBeNull();
  expect(sortedSearch.get("sort")).toBeNull();
  expect(sortedSearch.get("page")).toBe("2");

  const exited = withoutOrgFileSearch(sortedSearch);
  expect(exited.toString()).toBe("typeId=4&page=2");
});
