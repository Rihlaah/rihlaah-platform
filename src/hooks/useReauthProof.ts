'use client';

import { useState } from 'react';

import type { ReauthProof } from '@/lib/services/auth/flows/reauth-proof';

export type ReauthProofMode = 'password' | 'code';

const CODE_LENGTH = 6;

/** Card #691: the own password, or a 2FA code for a user who has 2FA on. */
export function useReauthProof() {
  const [mode, setMode] = useState<ReauthProofMode>('password');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');

  const changeCode = (value: string) => setCode(value.replace(/\D/g, '').slice(0, CODE_LENGTH));
  const switchMode = (next: ReauthProofMode) => {
    setMode(next);
    setPassword('');
    setCode('');
  };
  const clear = () => {
    setPassword('');
    setCode('');
  };

  let proof: ReauthProof | null = null;
  if (mode === 'password' && password !== '') {
    proof = { password };
  } else if (mode === 'code' && code.length === CODE_LENGTH) {
    proof = { mfaCode: code };
  }

  return { mode, password, code, proof, setPassword, changeCode, switchMode, clear };
}

export type ReauthProofState = ReturnType<typeof useReauthProof>;
