'use client';

import { CheckCircleIcon } from './CelebrityHolidaysHadjUi';

// The reference checkout's dashed "Controleer je gegevens en bevestig je
// boeking" block under the form (card #227): a 2px dashed outline at 48%
// dark, 36 / 70 / 26 / 26 padding, the circled check 30px from the copy.
// It is a statement, not a checkbox -- the reference has none either.
export default function CelebrityHolidaysHadjConfirmBlock({
  companyName,
  error,
}: {
  companyName: string;
  error?: string;
}) {
  return (
    <div
      className="flex items-start gap-[30px] rounded-[10px] border-2 border-dashed bg-white pt-9 pr-[70px] pb-[26px] pl-[26px]"
      style={{ borderColor: 'rgba(35, 31, 32, 0.48)' }}
    >
      <CheckCircleIcon className="mt-[2px] h-9 w-9" />
      <div>
        <h3 className="mt-2 mb-[10px] text-[20px] leading-[22px] font-bold tracking-[-0.36px] text-black">
          Controleer je gegevens en bevestig je boeking
        </h3>
        <p className="text-[22px] leading-[27px] tracking-[-0.36px] text-black">
          Ik ga akkoord met de algemene voorwaarden en het privacybeleid van {companyName}.
        </p>
        {error && <p className="mt-2 text-[16px] text-red-600">{error}</p>}
      </div>
    </div>
  );
}
