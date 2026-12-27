import { expect, test, type Page, type Route } from "@playwright/test";

const isLiveBackend = process.env.E2E_LIVE_BACKEND === "1";

const ADMIN_API_PATTERN =
  /^\/admin\/(?:admins|organizations|scheduled-tasks|storage-stats|product-releases|captcha)\//;

function isBackendApiPath(pathname: string): boolean {
  return (
    pathname.startsWith("/app/") ||
    pathname.startsWith("/common/") ||
    pathname.startsWith("/orgadmin/") ||
    pathname === "/admin/session" ||
    ADMIN_API_PATTERN.test(pathname)
  );
}

interface RecordedApiCall {
  method: string;
  pathname: string;
  search: string;
  authorization: string | undefined;
  orgId: string | undefined;
}

interface ContractState {
  claimedInstanceIds: Set<string>;
  failNextClaimMessage: string | null;
  calls: RecordedApiCall[];
}

function jsonEnvelope(data: unknown, code = 0, msg = "ok"): string {
  return JSON.stringify({ code, msg, data });
}

async function fulfillJson(route: Route, data: unknown, code = 0, msg = "ok"): Promise<void> {
  await route.fulfill({
    status: 200,
    contentType: "application/json; charset=utf-8",
    body: jsonEnvelope(data, code, msg),
  });
}

async function installContractRoutes(page: Page): Promise<ContractState> {
  const state: ContractState = {
    claimedInstanceIds: new Set<string>(),
    failNextClaimMessage: null,
    calls: [],
  };

  await page.route(
    (url) => url.pathname === "/version.json" || isBackendApiPath(url.pathname),
    async (route) => {
      const req = route.request();
      if (req.resourceType() === "document") {
        await route.continue();
        return;
      }

      const url = new URL(req.url());
      if (url.pathname === "/version.json") {
        await route.continue();
        return;
      }

      const headers = req.headers();
      state.calls.push({
        method: req.method(),
        pathname: url.pathname,
        search: url.search,
        authorization: headers["authorization"],
        orgId: headers["x-org-id"],
      });

      if (url.pathname === "/common/captcha/config" || url.pathname === "/admin/captcha/config") {
        await fulfillJson(route, { enabled: false });
        return;
      }

      if (url.pathname === "/app/session/pwd" && req.method() === "POST") {
        const body = JSON.parse(req.postData() || "{}") as {
          username?: string;
          password?: string;
        };
        if (body.username === "e2e_member" && body.password === "123456") {
          await fulfillJson(route, {
            userId: "10001",
            defaultOrgId: "20001",
            token: "e2e-user-jwt-token",
            role: "ORG_USER",
          });
          return;
        }
        await fulfillJson(route, null, 3, "账号或密码错误");
        return;
      }

      if (url.pathname === "/app/user/") {
        await fulfillJson(route, {
          id: "10001",
          username: "e2e_member",
          nickname: "测试组员",
          email: "member@example.com",
          defaultOrgId: "20001",
        });
        return;
      }

      if (url.pathname === "/app/user/organizations") {
        await fulfillJson(route, [
          {
            id: "20001",
            name: "白箱测试汉化组",
            role: "ORG_USER",
            permissions: [],
            siteNavigationEnabled: false,
          },
        ]);
        return;
      }

      if (url.pathname === "/app/product-releases/current") {
        await fulfillJson(route, { olderCount: 0, release: null });
        return;
      }

      if (url.pathname === "/app/notifications/status") {
        await fulfillJson(route, { unreadCount: 0, latestId: null });
        return;
      }

      if (url.pathname === "/app/notifications") {
        await fulfillJson(route, {
          unreadCount: 0,
          list: [],
          nextCursor: null,
        });
        return;
      }

      if (url.pathname === "/app/projects/types") {
        await fulfillJson(route, [
          { id: "301", name: "漫画" },
          { id: "302", name: "小说" },
        ]);
        return;
      }

      if (url.pathname === "/app/preset-tags" || url.pathname === "/app/preset-fields") {
        await fulfillJson(route, []);
        return;
      }

      if (url.pathname === "/app/projects") {
        await fulfillJson(route, {
          total: 1,
          list: [
            {
              id: "5001",
              title: "白箱黄金链路企划",
              typeName: "漫画",
              status: 1,
              itemCount: 1,
              completedItemCount: 0,
              memberCount: 2,
              joinedWorkshop: true,
              createdAt: "2026-12-01 10:00:00",
            },
          ],
        });
        return;
      }

      if (url.pathname === "/app/workshop/list") {
        await fulfillJson(route, {
          total: 1,
          list: [
            {
              id: "5001",
              title: "白箱黄金链路企划",
              typeName: "漫画",
              status: 1,
              itemCount: 1,
              completedItemCount: 0,
              pendingTaskCount: state.claimedInstanceIds.has("9001") ? 0 : 1,
              isCreator: false,
              createdAt: "2026-12-01 10:00:00",
            },
          ],
        });
        return;
      }

      if (url.pathname === "/app/task/instance/mine") {
        const bucket = url.searchParams.get("bucket");
        const hasClaimed = bucket === "SUBMITTABLE" && state.claimedInstanceIds.has("9001");
        await fulfillJson(route, {
          total: hasClaimed ? 1 : 0,
          list: hasClaimed
            ? [
                {
                  instanceId: "9001",
                  projectId: "5001",
                  projectName: "白箱黄金链路企划",
                  itemId: "7001",
                  itemTitle: "第 1 话",
                  nodeName: "初翻",
                  stageIndex: 1,
                  stageTotal: 2,
                  isRejected: false,
                  claimedAt: "2026-12-27 12:00:00",
                },
              ]
            : [],
        });
        return;
      }

      if (url.pathname === "/app/task/instance/plaza/task-types") {
        await fulfillJson(route, [
          { id: "401", name: "翻译" },
          { id: "402", name: "校对" },
        ]);
        return;
      }

      if (url.pathname === "/app/task/instance/plaza") {
        const unclaimed = !state.claimedInstanceIds.has("9001");
        await fulfillJson(route, {
          total: unclaimed ? 1 : 0,
          list: unclaimed
            ? [
                {
                  projectId: "5001",
                  title: "白箱黄金链路企划",
                  typeName: "漫画",
                  coverUrl: null,
                  pendingCount: 1,
                  itemCount: 1,
                  tasks: [
                    {
                      instanceId: "9001",
                      itemId: "7001",
                      itemTitle: "第 1 话",
                      nodeName: "初翻",
                      baseTaskIcon: "Languages",
                      isCurrentStage: true,
                      stageIndex: 1,
                      stageTotal: 2,
                      parallelTotal: 1,
                      filledSlots: 0,
                      pendingSlots: 1,
                      createdAt: "2026-12-20 12:00:00",
                    },
                  ],
                },
              ]
            : [],
        });
        return;
      }

      if (url.pathname === "/app/task/instance/9001/claim" && req.method() === "POST") {
        if (state.failNextClaimMessage) {
          const message = state.failNextClaimMessage;
          state.failNextClaimMessage = null;
          await fulfillJson(route, null, 3, message);
          return;
        }
        state.claimedInstanceIds.add("9001");
        await fulfillJson(route, { autoJoinedProject: false });
        return;
      }

      if (url.pathname === "/admin/session" && req.method() === "POST") {
        const body = JSON.parse(req.postData() || "{}") as {
          username?: string;
          password?: string;
        };
        if (body.username === "root" && body.password === "123456") {
          await fulfillJson(route, {
            adminId: "1",
            username: "root",
            role: "ROOT",
            token: "e2e-admin-jwt-token",
          });
          return;
        }
        await fulfillJson(route, null, 3, "密码错误");
        return;
      }

      if (url.pathname === "/admin/admins/") {
        await fulfillJson(route, {
          total: 1,
          list: [
            {
              id: "1",
              username: "root",
              role: "ROOT",
              createdAt: "2026-01-01 00:00:00",
            },
          ],
        });
        return;
      }

      await route.fulfill({
        status: 501,
        contentType: "application/json; charset=utf-8",
        body: JSON.stringify({
          code: 501,
          msg: `契约 E2E 未声明接口桩: ${req.method()} ${url.pathname}`,
        }),
      });
    },
  );

  return state;
}

async function expectNoHorizontalOverflow(page: Page): Promise<void> {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

async function dismissProductReleaseDialogIfPresent(page: Page): Promise<void> {
  const ackButton = page.getByRole("button", { name: "知道了", exact: true });
  if (await ackButton.isVisible({ timeout: 1_500 }).catch(() => false)) {
    await ackButton.click();
  }
}

test("未认证访问受保护路由自动重定向至登录页", async ({ page }) => {
  if (!isLiveBackend) {
    await installContractRoutes(page);
  }

  await page.goto("/dashboard/workshop");
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole("heading", { name: "欢迎回来" })).toBeVisible();

  await page.goto("/dashboard/task-plaza");
  await expect(page).toHaveURL(/\/login$/);
});

test("用户端登录失败提示、登录进工坊、跨页筛选与任务接取闭环（PC 1440×900）", async ({ page }) => {
  const username = process.env.E2E_USER_USERNAME || (isLiveBackend ? "user" : "e2e_member");
  const password = process.env.E2E_USER_PASSWORD || "123456";
  const contractState = isLiveBackend ? null : await installContractRoutes(page);

  await page.goto("/login");
  await expect(page.getByRole("heading", { name: "欢迎回来" })).toBeVisible();
  await expectNoHorizontalOverflow(page);

  // 1. 失败路径：错误密码必须返回并展示可见错误提示，等待按钮恢复可点后再继续
  const loginButton = page.getByRole("button", { name: "登录", exact: true });
  await page.getByLabel("用户名").fill(username);
  await page.locator("#password").fill("wrong_pass");
  await loginButton.click();
  await expect(page.getByText("账号或密码错误")).toBeVisible();
  await expect(loginButton).toBeEnabled();
  await expect(page).toHaveURL(/\/login$/);

  // 2. 正向登录：进入工坊并校验 PC 布局
  await page.locator("#password").fill(password);
  await loginButton.click();
  await expect(page).toHaveURL(/\/dashboard\/workshop$/);
  if (isLiveBackend) {
    await dismissProductReleaseDialogIfPresent(page);
  }
  await expect(page.getByRole("heading", { name: "工坊", exact: true })).toBeVisible();
  await expectNoHorizontalOverflow(page);

  if (contractState) {
    await expect(page.getByText("白箱黄金链路企划")).toBeVisible();

    // 3. 切入广场 → 任务大厅，校验筛选 URL 同步、接取冲突失败提示与接取成功流转
    await page.getByRole("link", { name: "广场" }).click();
    await expect(page).toHaveURL(/\/dashboard\/planning$/);
    await page.getByRole("link", { name: "任务大厅" }).click();
    await expect(page).toHaveURL(/\/dashboard\/task-plaza$/);
    await expect(page.getByRole("heading", { name: "任务大厅" })).toBeVisible();
    await expectNoHorizontalOverflow(page);

    await page.getByRole("button", { name: "当前阶段", exact: true }).click();
    await expect(page).toHaveURL(/stageScope=CURRENT/);

    // 模拟并发抢单失败：必须展示失败提示且保留筛选条件与任务卡片
    contractState.failNextClaimMessage = "该任务已被其他成员接取";
    await page.getByRole("button", { name: "接取" }).click();
    await expect(page.getByText("该任务已被其他成员接取")).toBeVisible();
    await expect(page).toHaveURL(/stageScope=CURRENT/);

    // 再次接取成功：展示成功提示并刷新为空态
    await page.getByRole("button", { name: "接取" }).click();
    await expect(page.getByText("接取成功，可在任务详情中提交")).toBeVisible();
    await expect(page.getByText("当前没有待接取任务")).toBeVisible();

    // 4. 统一校验全流程（工坊 + 企划 + 任务大厅 + 接取）所有组织域请求头契约与端别边界
    const orgScopedCalls = contractState.calls.filter(
      (call) =>
        call.pathname.startsWith("/app/workshop/") ||
        call.pathname.startsWith("/app/projects") ||
        call.pathname.startsWith("/app/task/"),
    );
    expect(orgScopedCalls.length).toBeGreaterThanOrEqual(4);
    for (const call of orgScopedCalls) {
      expect(call.authorization).toBe("Bearer e2e-user-jwt-token");
      expect(call.orgId).toBe("20001");
    }
    expect(
      contractState.calls.some(
        (call) => call.pathname.startsWith("/admin/") || call.pathname.startsWith("/orgadmin/"),
      ),
    ).toBe(false);
  }
});

test("已登录用户端会话不能越权进入管理端，且管理端请求严格隔离组织头", async ({ page }) => {
  const userAccount = process.env.E2E_USER_USERNAME || (isLiveBackend ? "user" : "e2e_member");
  const userPass = process.env.E2E_USER_PASSWORD || "123456";
  const adminUser = process.env.E2E_ADMIN_USERNAME || "root";
  const adminPass = process.env.E2E_ADMIN_PASSWORD || "123456";
  const contractState = isLiveBackend ? null : await installContractRoutes(page);

  // 1. 先建立活跃的用户端会话（localStorage 中同时存在用户 token 与默认组织 orgId）
  await page.goto("/login");
  await page.getByLabel("用户名").fill(userAccount);
  await page.locator("#password").fill(userPass);
  await page.getByRole("button", { name: "登录", exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard\/workshop$/);

  // 2. 携带用户端会话访问 /admin 与直达 /admin/login：必须被管理端守卫拦截，不得复用用户 token
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/admin\/login$/);
  await expect(page.getByRole("heading", { name: "管理员登录" })).toBeVisible();

  // 3. 管理端失败路径：错误密码必须提示失败且停留在 /admin/login
  const adminLoginButton = page.getByRole("button", { name: "登录管理端", exact: true });
  await page.getByLabel("管理员账号").fill(adminUser);
  await page.locator("#admin-password").fill("wrong_admin_pass");
  await adminLoginButton.click();
  await expect(page.getByText("密码错误")).toBeVisible();
  await expect(adminLoginButton).toBeEnabled();
  await expect(page).toHaveURL(/\/admin\/login$/);

  // 4. 管理端正向登录与硬刷新：验证 SPA 文档请求不被 API 路由劫持，且 /admin/* 请求不泄漏用户端 X-Org-Id
  await page.locator("#admin-password").fill(adminPass);
  await adminLoginButton.click();
  await expect(page).toHaveURL(/\/admin\/admins$/);
  await page.reload();
  await expect(page).toHaveURL(/\/admin\/admins$/);
  await expect(page.getByText(adminUser).first()).toBeVisible();
  await expectNoHorizontalOverflow(page);

  if (contractState) {
    const adminListCalls = contractState.calls.filter((call) => call.pathname === "/admin/admins/");
    expect(adminListCalls.length).toBeGreaterThan(0);
    for (const call of adminListCalls) {
      expect(call.authorization).toBe("Bearer e2e-admin-jwt-token");
      expect(call.orgId).toBeUndefined();
    }
  }
});
