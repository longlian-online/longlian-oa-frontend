import { Clock3 } from "lucide-react";

import DateTimeField from "@/components/DateTimeField";
import { DocFieldRow } from "@/components/DocForm";
import { DOC_TRIGGER_BUTTON_CLASS } from "@/lib/formStyles";

interface InviteExpiryFieldProps {
  value: string;
  disabled?: boolean;
  onChange: (value: string) => void;
}

function currentMinute(): string {
  const now = new Date();
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}

export default function InviteExpiryField({
  value,
  disabled = false,
  onChange,
}: InviteExpiryFieldProps): React.JSX.Element {
  return (
    <DocFieldRow label="到期时间" icon={<Clock3 className="size-3.5" />} align="start" compact>
      <DateTimeField
        mode="datetime"
        value={value}
        min={currentMinute()}
        disabled={disabled}
        className={DOC_TRIGGER_BUTTON_CLASS}
        onChange={onChange}
      />
      <span className="px-1.5 text-xs text-muted-foreground">邀请码在该时间后失效。</span>
    </DocFieldRow>
  );
}
