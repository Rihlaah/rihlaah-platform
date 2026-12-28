import type {
  HajjPackage,
  HajjPackageFormValues,
} from '@/lib/services/hajj-packages/hajj-package-types';

// Card #765: what the package form starts with.

const NEW_PACKAGE_VALUES: HajjPackageFormValues = {
  name: '',
  nusukPackageName: '',
  category: '',
  roomTypes: [],
  tripId: '',
  sortOrder: '0',
};

export function packageFormValues(item: HajjPackage | undefined): HajjPackageFormValues {
  if (!item) {
    return NEW_PACKAGE_VALUES;
  }
  return {
    name: item.name,
    nusukPackageName: item.nusukPackageName ?? '',
    category: item.category ?? '',
    roomTypes: item.roomTypes,
    tripId: item.tripId ?? '',
    sortOrder: String(item.sortOrder),
  };
}
