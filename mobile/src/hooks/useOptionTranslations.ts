import { useCallback, useEffect, useRef, useState } from 'react';

/** Each phrase stays open as long as every other translation the learner opens. */
export const OPTION_TRANSLATION_MS = 3000;

export type OptionTranslations = { visible: (optionId: string) => boolean; show: (optionId: string) => void };

/** Spanish of single answer phrases: each opens from its own icon, for its own three seconds, never on mount. */
export function useOptionTranslations(cardKey: string): OptionTranslations {
  const [open, setOpen] = useState<{ cardKey: string; ids: string[] }>({ cardKey, ids: [] });
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const show = useCallback((optionId: string) => {
    clearTimeout(timers.current[optionId]);
    setOpen(current => ({ cardKey,
      ids: [...(current.cardKey === cardKey ? current.ids : []).filter(id => id !== optionId), optionId] }));
    timers.current[optionId] = setTimeout(() => {
      delete timers.current[optionId];
      setOpen(current => ({ ...current, ids: current.ids.filter(id => id !== optionId) }));
    }, OPTION_TRANSLATION_MS);
  }, [cardKey]);
  useEffect(() => {
    setOpen(current => current.ids.length ? { cardKey, ids: [] } : current);
    return () => {
      Object.values(timers.current).forEach(clearTimeout);
      timers.current = {};
    };
  }, [cardKey]);
  const visible = useCallback((optionId: string) => open.cardKey === cardKey && open.ids.includes(optionId), [cardKey, open]);
  return { visible, show };
}
