import { orgAdminRequest } from "@/api/request";

import type { OrganizationPageResult } from "@/types/organizationAdmin";
import type {
  OrgWebhookCreateDTO,
  OrgWebhookDeliveryListDTO,
  OrgWebhookDeliveryVO,
  OrgWebhookEndpointVO,
  OrgWebhookSecretVO,
  OrgWebhookTestResultVO,
  OrgWebhookUpdateDTO,
} from "@/types/orgWebhook";

export async function listOrgWebhooks(): Promise<OrgWebhookEndpointVO[]> {
  return orgAdminRequest("/orgadmin/webhooks");
}

export async function createOrgWebhook(dto: OrgWebhookCreateDTO): Promise<OrgWebhookSecretVO> {
  return orgAdminRequest("/orgadmin/webhooks", {
    method: "POST",
    body: JSON.stringify(dto),
  });
}

export async function updateOrgWebhook(
  endpointId: string,
  dto: OrgWebhookUpdateDTO,
): Promise<void> {
  await orgAdminRequest(`/orgadmin/webhooks/${endpointId}`, {
    method: "PUT",
    body: JSON.stringify(dto),
  });
}

export async function rotateOrgWebhookSecret(endpointId: string): Promise<OrgWebhookSecretVO> {
  return orgAdminRequest(`/orgadmin/webhooks/${endpointId}/rotate-secret`, {
    method: "POST",
  });
}

export async function deleteOrgWebhook(endpointId: string): Promise<void> {
  await orgAdminRequest(`/orgadmin/webhooks/${endpointId}`, {
    method: "DELETE",
  });
}

export async function testOrgWebhook(endpointId: string): Promise<OrgWebhookTestResultVO> {
  return orgAdminRequest(`/orgadmin/webhooks/${endpointId}/test`, {
    method: "POST",
  });
}

export async function listOrgWebhookDeliveries(
  endpointId: string,
  params: OrgWebhookDeliveryListDTO = {},
): Promise<OrganizationPageResult<OrgWebhookDeliveryVO>> {
  const query = new URLSearchParams();
  if (params.status) query.set("status", params.status);
  if (params.eventType) query.set("eventType", params.eventType);
  query.set("pageNum", String(params.pageNum ?? 1));
  query.set("pageSize", String(params.pageSize ?? 20));
  return orgAdminRequest(`/orgadmin/webhooks/${endpointId}/deliveries?${query.toString()}`);
}

export async function replayOrgWebhookDelivery(deliveryId: string): Promise<void> {
  await orgAdminRequest(`/orgadmin/webhooks/deliveries/${deliveryId}/replay`, {
    method: "POST",
  });
}
