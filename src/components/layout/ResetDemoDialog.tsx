import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { resetDemoData } from "@/data/mockDb";
import { clearDemoRole } from "@/session/DemoSession";

export function resetDemoAndReload() {
  resetDemoData();
  clearDemoRole();
  window.location.assign("/");
}

export function ResetDemoDialog({
  open,
  onOpenChange,
  title = "Réinitialiser la démo ?",
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title?: string;
}) {
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description="Toutes vos actions (inscriptions, progression, cours créés, modifications du profil) seront effacées et la démo repartira de zéro, en vue apprenant."
      confirmLabel="Réinitialiser"
      destructive
      onConfirm={resetDemoAndReload}
    />
  );
}
