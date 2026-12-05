import type { ReactElement } from "react";
import { Outlet } from "react-router";

export default function SettingsLayout(): ReactElement {
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-5">
      <Outlet />
    </div>
  );
}
