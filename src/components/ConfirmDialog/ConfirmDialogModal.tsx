import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export interface ConfirmDialogModalData {
  title: string;
  description: string;
  confirmText: string;
  cancelText: string;
  variant: "default" | "destructive";
}

interface ConfirmDialogModalProps {
  request: ConfirmDialogModalData | null;
  onResolve: (confirmed: boolean) => void;
}

export default function ConfirmDialogModal({
  request,
  onResolve,
}: ConfirmDialogModalProps): React.JSX.Element {
  return (
    <Dialog open={!!request} onOpenChange={(open) => !open && onResolve(false)}>
      <DialogContent showCloseButton={false} className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="pr-0 text-base font-semibold tracking-tight wrap-anywhere">
            {request?.title}
          </DialogTitle>
          <DialogDescription className="text-[13px] leading-5 wrap-anywhere">
            {request?.description}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" className="rounded-full" onClick={() => onResolve(false)}>
            {request?.cancelText}
          </Button>
          <Button
            variant={request?.variant === "destructive" ? "destructive" : "default"}
            className="rounded-full"
            onClick={() => onResolve(true)}
          >
            {request?.confirmText}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
