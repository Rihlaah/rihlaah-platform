import { SECONDARY_BUTTON } from '@/lib/utils/hajj-guide-styles';

interface AlreadyRegisteredButtonProps {
  organizationName: string;
  onAlreadyRegistered: () => void;
}

// Card #683: for a visitor who registered before (another device, or before this page): step 1
// becomes done on this device without a registration number and the guide moves on.
export default function AlreadyRegisteredButton({
  organizationName,
  onAlreadyRegistered,
}: AlreadyRegisteredButtonProps) {
  return (
    <div>
      <button type="button" onClick={onAlreadyRegistered} className={SECONDARY_BUTTON}>
        Ik heb mij al aangemeld bij {organizationName}
      </button>
    </div>
  );
}
