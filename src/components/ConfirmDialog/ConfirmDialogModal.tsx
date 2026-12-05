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
      <DialogContent showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>{request?.title}</DialogTitle>
          <DialogDescription>{request?.description}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={() => onResolve(false)}>
            {request?.cancelText}
          </Button>
          <Button
            variant={request?.variant === "destructive" ? "destructive" : "default"}
            onClick={() => onResolve(true)}
          >
            {request?.confirmText}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
