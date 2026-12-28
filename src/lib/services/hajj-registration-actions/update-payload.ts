import type { RegistrationEdit } from './edit-schema';

// Card #770: the payload of `rpc_update_hajj_registration`. A key that is left out keeps the stored
// value and a null clears it; companions that are left out of the list are removed. Document paths
// are never sent: documents are changed on their own.

type Person = RegistrationEdit['persons'][number];

function personPayload(person: Person) {
  return {
    first_name: person.firstName,
    last_name: person.lastName,
    gender: person.gender,
    passport_number: person.passportNumber,
    date_of_birth: person.dateOfBirth,
    nationality: person.nationality,
    passport_expiry_date: person.passportExpiryDate,
    email: person.email,
    phone: person.phone,
    nusuk_account_email: person.nusukAccountEmail,
    room_type: person.roomType,
  };
}

function companionPayload(person: Person) {
  return {
    ...(person.id ? { id: person.id } : {}),
    person_type: person.personType,
    relationship: person.relationship || null,
    ...personPayload(person),
  };
}

function addressPayload({ address }: RegistrationEdit) {
  return {
    street: address.street,
    house_number: address.houseNumber,
    postal_code: address.postalCode,
    city: address.city,
    // The column has a default and no "no value".
    ...(address.countryCode ? { country_code: address.countryCode } : {}),
  };
}

export function toUpdatePayload(edit: RegistrationEdit) {
  const [main, ...companions] = edit.persons;
  return {
    package_id: edit.packageId,
    reported_person_count: edit.reportedPersonCount,
    room_type: edit.roomType,
    nusuk_reference: edit.nusukReference,
    contact: {
      first_name: edit.contact.firstName,
      last_name: edit.contact.lastName,
      email: edit.contact.email,
      phone: edit.contact.phone,
    },
    address: addressPayload(edit),
    emergency: edit.emergency,
    main_applicant: personPayload(main),
    companions: companions.map(companionPayload),
  };
}
