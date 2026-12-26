import { useRef, useState } from 'react';

/**
 * Runs `action` once at a time: a call while it is still running does nothing. The ref blocks a
 * second click that comes before the next render, `isRunning` disables the button after it.
 */
export function useSingleRun(action: () => Promise<void>) {
  const runningRef = useRef(false);
  const [isRunning, setIsRunning] = useState(false);

  const run = async () => {
    if (runningRef.current) {
      return;
    }
    runningRef.current = true;
    setIsRunning(true);
    try {
      await action();
    } finally {
      runningRef.current = false;
      setIsRunning(false);
    }
  };

  return { run, isRunning };
}
