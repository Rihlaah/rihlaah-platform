// The drawn examples a photo slot shows before a photo is chosen.

import type { NusukPhotoKind } from '@/lib/hajj-photo/nusuk-photo-rules';

function PasfotoExample() {
  return (
    <svg viewBox="0 0 120 160" aria-hidden="true">
      <rect width="120" height="160" fill="#f4f5f9" />
      <path d="M14 160c0-34 20-46 46-46s46 12 46 46z" fill="#6d76a0" />
      <path d="M48 92h24v26c-6 8-18 8-24 0z" fill="#d9b48f" />
      <ellipse cx="60" cy="70" rx="25" ry="32" fill="#e3c19e" />
      <path
        d="M34 70c-4-34 14-44 27-44s29 10 25 44c-3-18-10-24-26-24s-23 6-26 24z"
        fill="#2f3557"
      />
    </svg>
  );
}

function PassportExample() {
  return (
    <svg viewBox="0 0 168 120" aria-hidden="true">
      <rect width="168" height="120" rx="5" fill="#f2e2bc" />
      <rect x="10" y="20" width="42" height="54" fill="#f4f5f9" />
      <path d="M14 74c0-15 7-20 17-20s17 5 17 20z" fill="#6d76a0" />
      <ellipse cx="31" cy="42" rx="9" ry="12" fill="#e3c19e" />
      <path
        d="M62 24h46M62 34h70M62 48h38M62 58h60M62 72h44"
        stroke="#765c27"
        strokeWidth="3"
        opacity=".55"
      />
      <text x="10" y="12" fontSize="7" fill="#55421c" fontFamily="monospace">
        {'PASPOORT'}
      </text>
      <text x="10" y="95" fontSize="7.2" textLength="148" fill="#171b2e" fontFamily="monospace">
        {'P<NLDVOORBEELD<<FATIMA<<<<<<<<<<'}
      </text>
      <text x="10" y="108" fontSize="7.2" textLength="148" fill="#171b2e" fontFamily="monospace">
        {'XX00000000NLD0000000F0000000<<<0'}
      </text>
    </svg>
  );
}

export function PhotoExample({ kind }: { kind: NusukPhotoKind }) {
  return kind === 'pasfoto' ? <PasfotoExample /> : <PassportExample />;
}
