import { useEffect, useState } from 'react';

/** Loads one cycle of finance data (0 = the open one) and reloads it on demand. */
export function useFinanceData(services) {
  const [cycle, setCycle] = useState(0);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    services.fetchFinance(cycle || undefined, controller.signal)
      .then(result => { if (!controller.signal.aborted) { setData(result); setError(''); } })
      .catch(failure => { if (!controller.signal.aborted) setError(failure.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [cycle, revision, services]);

  const reload = () => { setLoading(true); setRevision(value => value + 1); };
  const showCycle = number => { setLoading(true); setCycle(number); };
  return { data, error, loading, revision, reload, showCycle };
}
