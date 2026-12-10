import { listOrgWebhookDeliveries, listOrgWebhooks } from "@/api/orgWebhook";
import type { ApiQueryOptions } from "@/lib/apiQuery";
import type { OrganizationPageResult } from "@/types/organizationAdmin";
import type {
  OrgWebhookDeliveryListDTO,
  OrgWebhookDeliveryVO,
  OrgWebhookEndpointVO,
} from "@/types/orgWebhook";

export const ORG_WEBHOOKS_QUERY_KEY = ["orgWebhooks"] as const;

export function orgWebhooksQuery(): ApiQueryOptions<OrgWebhookEndpointVO[]> {
  return {
    key: ORG_WEBHOOKS_QUERY_KEY,
    scope: "org",
    queryFn: listOrgWebhooks,
  };
}

export function orgWebhookDeliveriesQuery(
  endpointId: string,
  params: OrgWebhookDeliveryListDTO,
): ApiQueryOptions<OrganizationPageResult<OrgWebhookDeliveryVO>> {
  return {
    key: [
      "orgWebhookDeliveries",
      endpointId,
      params.status ?? "",
      params.eventType ?? "",
      params.pageNum ?? 1,
      params.pageSize ?? 10,
    ],
    scope: "org",
    queryFn: () => listOrgWebhookDeliveries(endpointId, params),
    keepPreviousData: true,
  };
}
