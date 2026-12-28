// Demo Travel checkout template: the error sentence under a field, with an icon so it never relies on colour alone.
// Not related to the Celebrity Holidays Hadj `CelebrityHolidaysHadj*` files under templates/.

import { Icon } from './DemoTravelsIcons';

export function FieldMessage({ id, message }: { id: string; message?: string | null }) {
  if (!message) {
    return null;
  }
  return (
    <p className="field__message" id={id}>
      <Icon name="alert" />
      <span>{message}</span>
    </p>
  );
}
