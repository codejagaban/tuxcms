import { useCallback, useState } from 'react';
import { toast } from '@/components/shadcn/toast';
import { apiErrorMessage, inboxAPI } from '../../lib/api';

// The sidebar listens for this and fetches its counts again.
export const INBOX_CHANGED = 'tux:inbox-changed';

const changed = () => window.dispatchEvent(new Event(INBOX_CHANGED));

/**
 * What the signed-in person has read in an inbox. A message is read once they
 * click it in the list: the one the reading pane shows on its own when the
 * screen opens stays unread, so new messages are not passed over unseen.
 * "Mark all read" reads the rest. `setItems` is the screen's own list,
 * updated in place.
 */
export function useInboxReads(box, items, setItems) {
  const [marking, setMarking] = useState(false);

  const markRead = useCallback((id) => {
    if (!items.find((item) => item.id === id)?.unread) return;
    setItems((current) => current.map((item) => (item.id === id ? { ...item, unread: false } : item)));
    inboxAPI.read(box, id).then(changed).catch(() => {
      // Left unread on the server; the next load shows it so again.
    });
  }, [box, items, setItems]);

  const markAllRead = async () => {
    setMarking(true);
    try {
      await inboxAPI.seen(box);
      setItems((items) => items.map((item) => ({ ...item, unread: false })));
      changed();
    } catch (error) {
      toast.add({ type: 'error', title: apiErrorMessage(error, 'Could not mark them read') });
    } finally {
      setMarking(false);
    }
  };

  return { markRead, markAllRead, marking };
}
