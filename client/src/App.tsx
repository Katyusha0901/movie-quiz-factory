import { useEffect, useState } from 'react';

const healthMessages = {
  checking: 'Checking backend connection…',
  online: 'Backend is online.',
  unavailable: 'Backend is unavailable. Refresh the page to try again.',
};

export function App() {
  const [health, setHealth] = useState<keyof typeof healthMessages>('checking');

  useEffect(() => {
    const controller = new AbortController();

    async function checkHealth() {
      try {
        const response = await fetch('/api/health', { signal: controller.signal });
        if (!response.ok) {
          throw new Error(`Health check returned HTTP ${response.status}`);
        }

        const data = await response.json();
        if (!controller.signal.aborted) {
          setHealth(data?.status === 'ok' ? 'online' : 'unavailable');
        }
      } catch {
        if (!controller.signal.aborted) {
          setHealth('unavailable');
        }
      }
    }

    void checkHealth();
    return () => controller.abort();
  }, []);

  return (
    <main>
      <h1>Movie quiz factory</h1>
      <p role="status">{healthMessages[health]}</p>
    </main>
  );
}
