import { createContext, useContext } from 'react';

export const ConfirmContext = createContext(null);

/**
 * Asks the person to confirm in the dashboard's own dialog, in place of the
 * browser's. Resolves true when they confirm and false when they cancel:
 *
 *   if (!(await confirm({ title: 'Remove Ada?', message: '…', confirmLabel: 'Remove', danger: true }))) return;
 */
export const useConfirm = () => {
  const confirm = useContext(ConfirmContext);
  if (!confirm) throw new Error('useConfirm must be used within ConfirmProvider');
  return confirm;
};
