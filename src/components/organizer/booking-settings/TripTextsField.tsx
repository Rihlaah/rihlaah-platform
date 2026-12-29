'use client';

import {
  editableTextItems,
  findTextItemsProblem,
  labelsOfTextItems,
  resolveTripTextsWithSource,
  type TripTextItem,
} from '@/lib/booking-settings/trip-text-items';

import TripTextItemsEditor from './TripTextItemsEditor';

// Card #757: the labelled texts of a trip, or of the organisation's defaults. While editing it
// shows the rows of the edit config; otherwise the saved texts, with the organisation's defaults
// the trip does not override. The label input suggests the labels of both configs.

interface TripTextsFieldProps {
  isEditing: boolean;
  /** The dialog config being edited, or undefined when nothing is edited. */
  editConfig: unknown;
  /** The saved config that owns the texts: the trip's override, or the organisation's config. */
  savedConfig: unknown;
  /** The organisation's defaults, for a trip. */
  organizationConfig?: unknown;
  onItemsChange: (items: TripTextItem[]) => void;
}

export default function TripTextsField(props: TripTextsFieldProps) {
  const { isEditing, editConfig, savedConfig, organizationConfig, onItemsChange } = props;
  const items = editableTextItems(editConfig);
  return (
    <TripTextItemsEditor
      items={items}
      viewItems={resolveTripTextsWithSource(organizationConfig, savedConfig)}
      isEditing={isEditing}
      suggestions={labelsOfTextItems(organizationConfig, savedConfig)}
      problem={findTextItemsProblem(items)}
      onChange={onItemsChange}
    />
  );
}
