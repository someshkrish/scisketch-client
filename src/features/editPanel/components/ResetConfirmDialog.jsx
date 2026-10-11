import { ConfirmDialog } from "@/components/ui";
import { useI18n } from "@/features/i18n";

/**
 * Confirmation shown before an edit panel's "Reset all styles" runs.
 * `message` is the panel's own resetConfirm string; onConfirm runs the reset.
 */
export default function ResetConfirmDialog({ visible, message, onConfirm, onCancel }) {
  const { t } = useI18n();
  return (
    <ConfirmDialog
      visible={visible}
      variant="warning"
      title={t('editPanel.resetDialog.title')}
      message={message}
      onBackdropClick={onCancel}
      actions={[
        { label: t('common.cancel'), variant: 'secondary', onClick: onCancel },
        { label: t('editPanel.resetDialog.confirm'), variant: 'danger', onClick: onConfirm },
      ]}
    />
  );
}
