import { useEffect, useRef, useState, type ReactElement } from "react";
import { useNavigate, useSearchParams } from "react-router";

import { switchOrganization } from "@/api/user";
import { trackEvent, type EmailNotificationLandResult } from "@/lib/analytics";
import {
  acknowledgeEmailNotification,
  acknowledgeEmailNotificationBySource,
} from "@/lib/emailNotificationRead";
import { AuthExpiredError } from "@/lib/authError";
import { externalEntryPath, parseExternalEntry } from "@/lib/externalEntry";
import { getCurrentOrgId, getToken, saveCurrentOrganization } from "@/lib/session";

export default function ExternalEntryPage(): ReactElement {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [error, setError] = useState("");
  const reportedSearchRef = useRef<string | null>(null);
  const search = params.toString();

  useEffect(() => {
    function reportOnce(result: EmailNotificationLandResult, switchedOrg: boolean): void {
      if (reportedSearchRef.current === search) return;
      reportedSearchRef.current = search;
      trackEvent("email_notification_land", { result, switched_org: switchedOrg });
    }

    const entry = parseExternalEntry(search);
    if (!entry) {
      reportOnce("invalid_link", false);
      setError("无法打开这个链接");
      return;
    }
    setError("");
    if (!getToken()) {
      reportOnce("need_login", false);
      void navigate(`/login?next=${encodeURIComponent(`/go?${search}`)}`, { replace: true });
      return;
    }
    let cancelled = false;
    void (async (): Promise<void> => {
      let switchedOrg = false;
      try {
        if (getCurrentOrgId() !== entry.orgId) {
          const organization = await switchOrganization({ orgId: entry.orgId });
          if (cancelled) return;
          saveCurrentOrganization(organization.id, organization.role);
          switchedOrg = true;
        }
        if (entry.notificationId) {
          try {
            await acknowledgeEmailNotification(entry.notificationId);
          } catch (error) {
            if (cancelled || error instanceof AuthExpiredError) return;
          }
        } else if (entry.type === "TARGET" && entry.source) {
          try {
            await acknowledgeEmailNotificationBySource(entry.source);
          } catch (error) {
            if (cancelled || error instanceof AuthExpiredError) return;
          }
        }
        if (!cancelled) {
          reportOnce("success", switchedOrg);
          void navigate(externalEntryPath(entry), { replace: true });
        }
      } catch {
        if (!cancelled) {
          reportOnce("switch_failed", false);
          setError("无法打开这个链接");
        }
      }
    })();
    return (): void => {
      cancelled = true;
    };
  }, [navigate, search]);

  return (
    <main className="flex min-h-dvh items-center justify-center px-6 text-sm text-muted-foreground">
      <p>{error || "正在打开…"}</p>
    </main>
  );
}
