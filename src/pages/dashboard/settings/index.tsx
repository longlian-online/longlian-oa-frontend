import type { ReactElement } from "react";
import { Navigate } from "react-router";

export default function SettingsIndexRedirect(): ReactElement {
  return <Navigate to="/dashboard/settings/account" replace />;
}
