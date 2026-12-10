import { useEffect, useRef, useState } from 'react';
import { clearDrafts, readDraft, writeDraft } from '../utils/formDraft';

/** useState that keeps its value as a draft while it differs from the starting value. */
export function useDraftState(key, initial) {
  const start = useRef(null);
  if (start.current === null) start.current = JSON.stringify(initial);
  const [value, setValue] = useState(() => readDraft(key) ?? initial);
  useEffect(() => {
    if (JSON.stringify(value) === start.current) clearDrafts(key);
    else writeDraft(key, value);
  }, [key, value]);
  return [value, setValue];
}
