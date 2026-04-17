'use client';

import { useEffect, useState } from 'react';

import { CheckCircle, ChevronDown, ChevronUp, Info } from 'lucide-react';
import { toast } from 'sonner';

import { MEDICAL_CONDITIONS } from '@/lib/constants/medical-conditions';
import { NATIONALITIES } from '@/lib/constants/nationalities';
import SearchableSelect from '@/components/ui/SearchableSelect';

interface BookingPilgrim {
  id: string;
  first_name: string | null;
  last_name: string | null;
  email: string | null;
  type: string;
  birthdate: string | null;
  gender: string | null;
  phone: string | null;
  address: string | null;
  postal_code: string | null;
  city: string | null;
  country: string | null;
  person_type_label: string | null;
  preferred_roomtype: string | null;
  noodcontact_naam: string | null;
  noodcontact_mobiel: string | null;
  noodcontact_relatie: string | null;
  paspoort_document_url: string | null;
  nationaliteit: string | null;
  paspoortnummer: string | null;
  paspoort_vervaldatum: string | null;
  medische_aandoeningen: string | null; // JSON string (e.g., '["ADHD", "Diabetes"]')
  rolstoel: boolean | null;
}

interface Trip {
  id: string;
  reisnaam: string | null;
  startdatum: string | null;
  einddatum: string | null;
}

interface RoomSelection {
  room_type_count_id?: string;
  room_type?: string;
  room_type_label?: string;
  quantity?: number;
  [key: string]: unknown;
}

interface Booking {
  id: string;
  booking_number: string;
  total_amount: number;
  deposit_amount: number | null;
  payment_status: string;
  booking_status: string;
  organisation_id: string;
  room_selection: RoomSelection[] | null;
  trip: Trip | null;
  booking_pilgrims: BookingPilgrim[] | null;
}

interface Organisation {
  id: string;
  bedrijfsnaam: string;
  adres: string | null;
  postcode: string | null;
  plaats: string | null;
  telefoon: string | null;
  email: string | null;
}

interface Settings {
  primaryColor: string;
  buttonColor: string;
  backgroundColor: string;
  headerBackgroundColor: string;
  logoUrl: string | null;
  secondaryColor: string;
}

interface PilgrimFormData {
  gender: 'man' | 'vrouw' | '';
  firstName: string;
  lastName: string;
  birthdate: string;
  nationality: string;
  email: string;
  phone: string;
  address: string;
  postalCode: string;
  city: string;
  passportNumber: string;
  passportExpiry: string;
  passportFile: File | null;
  passportDocumentUrl: string | null; // URL of uploaded document (from draft or existing)
  diet: string;
  medicalCondition: string[];
  wheelchair: boolean;
  useMainBookerData: boolean;
  useMainBookerAddress: boolean;
  assignedRoom: string;
  emergencyContactName: string;
  emergencyContactPhone: string;
  emergencyContactRelation: string;
  useMainBookerEmergencyContact: boolean;
}

interface CompleteProfileFormProps {
  booking: Booking;
  token: string;
  settings: Settings;
  organisation: Organisation;
}

export default function CompleteProfileForm({
  booking,
  token,
  settings,
  organisation: _organisation,
}: CompleteProfileFormProps) {
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSavingDraft, setIsSavingDraft] = useState(false);
  const [expandedPilgrims, setExpandedPilgrims] = useState<Set<string>>(new Set());
  const [formData, setFormData] = useState<Record<string, PilgrimFormData>>({});
  const [showTooltip, setShowTooltip] = useState<string | null>(null);

  // Get main booker
  const mainBooker = booking.booking_pilgrims?.find((pilgrim) => pilgrim.type === 'main');
  const customerName = mainBooker
    ? `${mainBooker.first_name || ''} ${mainBooker.last_name || ''}`.trim() || 'Geachte klant'
    : 'Geachte klant';

  const tripName = booking.trip?.reisnaam || 'Reis';

  // Initialize form data for each pilgrim
  useEffect(() => {
    const initialData: Record<string, PilgrimFormData> = {};
    const _mainBooker = booking.booking_pilgrims?.find((pilgrim) => pilgrim.type === 'main');

    // Helper function to filter placeholder names
    const filterPlaceholderName = (name: string | null | undefined): string => {
      if (!name) {
        return '';
      }
      const trimmedName = name.trim();
      // Filter out placeholder values
      if (
        trimmedName === 'Mede-reiziger' ||
        trimmedName === '(nog invullen)' ||
        trimmedName === '(Nog invullen)'
      ) {
        return '';
      }
      return trimmedName;
    };

    // Helper function to parse medical conditions from JSON string
    const parseMedicalConditions = (medisch: string | null): string[] => {
      if (!medisch) {
        return [];
      }
      try {
        // Try to parse as JSON array string (e.g., '["ADHD", "Diabetes"]')
        const parsed = JSON.parse(medisch);
        if (Array.isArray(parsed)) {
          return parsed.filter((item): item is string => typeof item === 'string');
        }
        return [];
      } catch {
        // If parsing fails, return empty array
        return [];
      }
    };

    // Format date for date input (YYYY-MM-DD)
    const formatDateForInput = (dateString: string | null): string => {
      if (!dateString) {
        return '';
      }
      try {
        const date = new Date(dateString);
        if (isNaN(date.getTime())) {
          return '';
        }
        return date.toISOString().split('T')[0]; // Returns YYYY-MM-DD
      } catch {
        return '';
      }
    };

    booking.booking_pilgrims?.forEach((pilgrim, _index) => {
      const _isMainBooker = pilgrim.type === 'main';

      // For all pilgrims: use database values from booking_pilgrims, but filter placeholders
      initialData[pilgrim.id] = {
        gender: (pilgrim.gender as 'man' | 'vrouw') || '',
        firstName: filterPlaceholderName(pilgrim.first_name),
        lastName: filterPlaceholderName(pilgrim.last_name),
        birthdate: pilgrim.birthdate || '',
        nationality: pilgrim.nationaliteit || '',
        // Email: Use from booking_pilgrims for ALL pilgrims (not just main booker)
        email: pilgrim.email || '',
        // Phone: Use from booking_pilgrims for ALL pilgrims (not just main booker)
        phone: pilgrim.phone || '',
        // Address fields: Use from booking_pilgrims for ALL pilgrims (not just main booker)
        address: pilgrim.address || '',
        postalCode: pilgrim.postal_code || '',
        city: pilgrim.city || '',
        passportNumber: pilgrim.paspoortnummer || '',
        passportExpiry: formatDateForInput(pilgrim.paspoort_vervaldatum),
        passportFile: null,
        passportDocumentUrl: pilgrim.paspoort_document_url || null, // Load existing document URL if available
        diet: '',
        medicalCondition: parseMedicalConditions(pilgrim.medische_aandoeningen),
        wheelchair: pilgrim.rolstoel || false,
        // Checkboxes: Always default to false - user must explicitly choose to use main booker data
        // This ensures fields are visible by default (unless user checks the box)
        useMainBookerData: false,
        useMainBookerAddress: false,
        // Room assignment: Use preferred_roomtype from database if available
        assignedRoom: pilgrim.preferred_roomtype || '',
        emergencyContactName: pilgrim.noodcontact_naam || '',
        emergencyContactPhone: pilgrim.noodcontact_mobiel || '',
        emergencyContactRelation: pilgrim.noodcontact_relatie || '',
        // Emergency contact checkbox: Always default to false
        useMainBookerEmergencyContact: false,
      };
    });
    setFormData(initialData);
    // Expand first pilgrim by default (using sorted order)
    if (booking.booking_pilgrims && booking.booking_pilgrims.length > 0) {
      const typeOrder: Record<string, number> = {
        Volwassene: 1,
        Volwassenen: 1,
        Kind: 2,
        Kinderen: 2,
        Baby: 3,
        "Baby's": 3,
      };

      const sortedForExpansion = [...booking.booking_pilgrims].sort((pilgrimA, pilgrimB) => {
        // Main booker always first
        if (pilgrimA.type === 'main') {
          return -1;
        }
        if (pilgrimB.type === 'main') {
          return 1;
        }

        const labelA = pilgrimA.person_type_label || 'Volwassene';
        const labelB = pilgrimB.person_type_label || 'Volwassene';
        const orderA = typeOrder[labelA] || 1;
        const orderB = typeOrder[labelB] || 1;
        return orderA - orderB;
      });

      setExpandedPilgrims(new Set([sortedForExpansion[0].id]));
    }
  }, [booking]);

  const togglePilgrim = (pilgrimId: string) => {
    const newExpanded = new Set(expandedPilgrims);
    if (newExpanded.has(pilgrimId)) {
      newExpanded.delete(pilgrimId);
    } else {
      newExpanded.add(pilgrimId);
    }
    setExpandedPilgrims(newExpanded);
  };

  const updatePilgrimData = (
    pilgrimId: string,
    field: keyof PilgrimFormData,
    value: PilgrimFormData[keyof PilgrimFormData],
  ) => {
    setFormData((prev) => ({
      ...prev,
      [pilgrimId]: {
        ...prev[pilgrimId],
        [field]: value,
      },
    }));
  };

  // Globale gesorteerde lijst van pelgrims (voor weergave volgorde)
  const sortedPilgrims: BookingPilgrim[] = [...(booking.booking_pilgrims || [])].sort(
    (pilgrimA, pilgrimB) => {
      // 1. Hoofdboeker altijd eerst
      if (pilgrimA.type === 'main') {
        return -1;
      }
      if (pilgrimB.type === 'main') {
        return 1;
      }

      // 2. Sorteer op person_type_label (Volwassene > Kind > Baby)
      const typeOrder: Record<string, number> = {
        Volwassene: 1,
        Volwassenen: 1,
        Kind: 2,
        Kinderen: 2,
        Baby: 3,
        "Baby's": 3,
      };

      const labelA = pilgrimA.person_type_label || 'Volwassene';
      const labelB = pilgrimB.person_type_label || 'Volwassene';
      const orderA = typeOrder[labelA] || 1;
      const orderB = typeOrder[labelB] || 1;

      return orderA - orderB;
    },
  );

  // Get main booker ID for stable dependency
  const mainBookerId = sortedPilgrims.find((pilgrim) => pilgrim.type === 'main')?.id;

  // Extract specific emergency contact fields to use as stable dep values (prevents dep-array complexity warnings)
  const mainBookerEmergencyName = formData[mainBookerId ?? '']?.emergencyContactName;
  const mainBookerEmergencyPhone = formData[mainBookerId ?? '']?.emergencyContactPhone;
  const mainBookerEmergencyRelation = formData[mainBookerId ?? '']?.emergencyContactRelation;
  const pilgrImEmergencyCheckboxStates = JSON.stringify(
    sortedPilgrims.map((pilgrim) => formData[pilgrim.id]?.useMainBookerEmergencyContact),
  );

  // Real-time synchronization: Copy emergency contact data from main booker when checkbox is checked
  useEffect(() => {
    // 1. Haal de 'source' data op (Hoofdboeker)
    if (!mainBookerId) {
      return;
    }

    const sourceNaam = mainBookerEmergencyName || '';
    const sourceMobiel = mainBookerEmergencyPhone || '';
    const sourceRelatie = mainBookerEmergencyRelation || '';

    setFormData((prev) => {
      let hasChanges = false;
      const updated = { ...prev };

      const currentSortedPilgrims = JSON.parse(pilgrImEmergencyCheckboxStates) as boolean[];

      sortedPilgrims.forEach((pilgrim, index) => {
        // Skip hoofdboeker of als vinkje uit staat
        if (pilgrim.id === mainBookerId || !currentSortedPilgrims[index]) {
          return;
        }

        const pilgrimData = prev[pilgrim.id];
        if (!pilgrimData) {
          return;
        }

        // 2. CHECK: Is de data al exact hetzelfde?
        if (
          pilgrimData.emergencyContactName === sourceNaam &&
          pilgrimData.emergencyContactPhone === sourceMobiel &&
          pilgrimData.emergencyContactRelation === sourceRelatie
        ) {
          return; // Geen wijziging nodig
        }

        // 3. UPDATE: Er is een verschil, dus we moeten updaten
        hasChanges = true;
        updated[pilgrim.id] = {
          ...pilgrimData,
          emergencyContactName: sourceNaam,
          emergencyContactPhone: sourceMobiel,
          emergencyContactRelation: sourceRelatie,
        };
      });

      // 4. CRUCIAAL: Als er geen wijzigingen zijn, return 'prev' (breekt de loop)
      if (!hasChanges) {
        return prev;
      }

      return updated;
    });
  }, [
    mainBookerId,
    mainBookerEmergencyName,
    mainBookerEmergencyPhone,
    mainBookerEmergencyRelation,
    pilgrImEmergencyCheckboxStates,
    sortedPilgrims,
  ]);

  /**
   * Helper function to clean data: convert empty strings to null
   */
  const cleanValue = (
    value: string | string[] | boolean | File | null,
  ): string | string[] | boolean | File | null => {
    if (typeof value === 'string' && value.trim() === '') {
      return null;
    }
    if (Array.isArray(value)) {
      return value.length === 0 ? null : value;
    }
    return value;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    setIsSubmitting(true);

    try {
      // Step 1: Prepare data for submission
      const submissionData = { ...formData };

      // Get main booker data
      const mainBookerId = booking.booking_pilgrims?.find((pilgrim) => pilgrim.type === 'main')?.id;
      const mainBookerData = mainBookerId ? submissionData[mainBookerId] : null;

      // Copy address data from main booker to pilgrims with useMainBookerAddress === true
      if (mainBookerData) {
        Object.keys(submissionData).forEach((pilgrimId) => {
          const pilgrim = submissionData[pilgrimId];
          if (pilgrim.useMainBookerAddress && pilgrimId !== mainBookerId) {
            pilgrim.address = mainBookerData.address;
            pilgrim.postalCode = mainBookerData.postalCode;
            pilgrim.city = mainBookerData.city;
          }
          // Copy emergency contact data from main booker to pilgrims with useMainBookerEmergencyContact === true
          if (pilgrim.useMainBookerEmergencyContact && pilgrimId !== mainBookerId) {
            pilgrim.emergencyContactName = mainBookerData.emergencyContactName;
            pilgrim.emergencyContactPhone = mainBookerData.emergencyContactPhone;
            pilgrim.emergencyContactRelation = mainBookerData.emergencyContactRelation;
          }
        });
      }

      // Step 2: Transform and clean data for API
      const cleanedPilgrims = booking.booking_pilgrims?.map((bookingPilgrim) => {
        const pilgrimFormData = submissionData[bookingPilgrim.id];
        if (!pilgrimFormData) {
          throw new Error(`Form data not found for pilgrim ${bookingPilgrim.id}`);
        }

        // Clean all string fields (empty strings -> null)
        const cleaned = {
          booking_pilgrim_id: bookingPilgrim.id,
          first_name: cleanValue(pilgrimFormData.firstName) || null,
          last_name: cleanValue(pilgrimFormData.lastName) || null,
          birthdate: cleanValue(pilgrimFormData.birthdate) || null,
          gender: cleanValue(pilgrimFormData.gender) || null,
          nationaliteit: cleanValue(pilgrimFormData.nationality) || null,
          email: cleanValue(pilgrimFormData.email) || null,
          phone: cleanValue(pilgrimFormData.phone) || null,
          address: cleanValue(pilgrimFormData.address) || null,
          postal_code: cleanValue(pilgrimFormData.postalCode) || null,
          city: cleanValue(pilgrimFormData.city) || null,
          paspoortnummer: cleanValue(pilgrimFormData.passportNumber) || null,
          paspoort_vervaldatum: cleanValue(pilgrimFormData.passportExpiry) || null,
          visum_status: null, // Not in form yet, but API expects it
          medical_conditions: cleanValue(pilgrimFormData.medicalCondition) || null, // Array or null
          wheelchair_usage: pilgrimFormData.wheelchair || false,
          preferred_roomtype: cleanValue(pilgrimFormData.assignedRoom) || null,
          auth_user_id: null, // Will be set by backend
          noodcontact_naam: cleanValue(pilgrimFormData.emergencyContactName) || null,
          noodcontact_mobiel: cleanValue(pilgrimFormData.emergencyContactPhone) || null,
          noodcontact_relatie: cleanValue(pilgrimFormData.emergencyContactRelation) || null,
          voorkeursmethode_contact: null, // Not in form yet
        };

        return cleaned;
      });

      if (!cleanedPilgrims || cleanedPilgrims.length === 0) {
        throw new Error('No pilgrims data to submit');
      }

      // Step 3: API Call
      const response = await fetch('/api/booking/process-completion', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          token,
          pilgrims: cleanedPilgrims,
        }),
      });

      const responseData = await response.json();

      if (!response.ok) {
        // Handle error response
        const errorMessage =
          responseData.error ||
          responseData.message ||
          'Er is een fout opgetreden bij het opslaan van de gegevens';
        toast.error(errorMessage, {
          duration: 5000,
        });
        setIsSubmitting(false);
        return;
      }

      // Step 4: Success handling
      if (responseData.ok) {
        setIsSubmitted(true);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        throw new Error(responseData.error || 'Unknown error');
      }
    } catch (error: unknown) {
      const errorMessage =
        error instanceof Error
          ? error.message
          : 'Er is een onverwachte fout opgetreden. Probeer het opnieuw.';
      toast.error(errorMessage, {
        duration: 5000,
      });
      setIsSubmitting(false);
    }
  };

  const handleSaveDraft = async () => {
    setIsSavingDraft(true);

    try {
      // Step 1: Upload passport files first (if any new files selected)
      const uploadPromises: Promise<{ bookingPilgrimId: string; url: string }>[] = [];

      booking.booking_pilgrims?.forEach((bookingPilgrim) => {
        const pilgrimFormData = formData[bookingPilgrim.id];
        if (pilgrimFormData?.passportFile && !pilgrimFormData.passportDocumentUrl) {
          // New file selected, upload it
          const uploadPromise = (async () => {
            const formDataToSend = new FormData();
            formDataToSend.append('token', token);
            formDataToSend.append('booking_pilgrim_id', bookingPilgrim.id);
            formDataToSend.append('file', pilgrimFormData.passportFile!);

            const uploadResponse = await fetch('/api/booking/upload-draft', {
              method: 'POST',
              body: formDataToSend,
            });

            const uploadData = await uploadResponse.json();

            if (!uploadResponse.ok) {
              throw new Error(uploadData.error || 'Upload mislukt');
            }

            return {
              bookingPilgrimId: bookingPilgrim.id,
              url: uploadData.url,
            };
          })();

          uploadPromises.push(uploadPromise);
        }
      });

      // Wait for all uploads to complete
      const uploadResults = await Promise.all(uploadPromises);

      // Update formData with uploaded URLs
      uploadResults.forEach((result) => {
        setFormData((prev) => ({
          ...prev,
          [result.bookingPilgrimId]: {
            ...prev[result.bookingPilgrimId],
            passportDocumentUrl: result.url,
          },
        }));
      });

      // Step 2: Prepare data for draft save (same structure as handleSubmit, but no validation)
      const submissionData = { ...formData };

      // Update submissionData with uploaded URLs
      uploadResults.forEach((result) => {
        if (submissionData[result.bookingPilgrimId]) {
          submissionData[result.bookingPilgrimId].passportDocumentUrl = result.url;
        }
      });

      // Get main booker data
      const mainBookerId = booking.booking_pilgrims?.find((pilgrim) => pilgrim.type === 'main')?.id;
      const mainBookerData = mainBookerId ? submissionData[mainBookerId] : null;

      // Copy address data from main booker to pilgrims with useMainBookerAddress === true
      if (mainBookerData) {
        Object.keys(submissionData).forEach((pilgrimId) => {
          const pilgrim = submissionData[pilgrimId];
          if (pilgrim.useMainBookerAddress && pilgrimId !== mainBookerId) {
            pilgrim.address = mainBookerData.address;
            pilgrim.postalCode = mainBookerData.postalCode;
            pilgrim.city = mainBookerData.city;
          }
          // Copy emergency contact data from main booker to pilgrims with useMainBookerEmergencyContact === true
          if (pilgrim.useMainBookerEmergencyContact && pilgrimId !== mainBookerId) {
            pilgrim.emergencyContactName = mainBookerData.emergencyContactName;
            pilgrim.emergencyContactPhone = mainBookerData.emergencyContactPhone;
            pilgrim.emergencyContactRelation = mainBookerData.emergencyContactRelation;
          }
        });
      }

      // Step 3: Transform and clean data for API (partial data allowed)
      const cleanedPilgrims = booking.booking_pilgrims?.map((bookingPilgrim) => {
        const pilgrimFormData = submissionData[bookingPilgrim.id];
        if (!pilgrimFormData) {
          // Return minimal data if form data not found
          return {
            booking_pilgrim_id: bookingPilgrim.id,
          };
        }

        // Clean all string fields (empty strings -> null)
        const cleaned = {
          booking_pilgrim_id: bookingPilgrim.id,
          first_name: cleanValue(pilgrimFormData.firstName) || null,
          last_name: cleanValue(pilgrimFormData.lastName) || null,
          birthdate: cleanValue(pilgrimFormData.birthdate) || null,
          gender: cleanValue(pilgrimFormData.gender) || null,
          email: cleanValue(pilgrimFormData.email) || null,
          phone: cleanValue(pilgrimFormData.phone) || null,
          address: cleanValue(pilgrimFormData.address) || null,
          postal_code: cleanValue(pilgrimFormData.postalCode) || null,
          city: cleanValue(pilgrimFormData.city) || null,
          country: null, // Not in form yet
          nationaliteit: cleanValue(pilgrimFormData.nationality) || null,
          paspoortnummer: cleanValue(pilgrimFormData.passportNumber) || null,
          paspoort_vervaldatum: cleanValue(pilgrimFormData.passportExpiry) || null,
          medical_conditions:
            pilgrimFormData.medicalCondition &&
            Array.isArray(pilgrimFormData.medicalCondition) &&
            pilgrimFormData.medicalCondition.length > 0
              ? pilgrimFormData.medicalCondition
              : null,
          wheelchair_usage: pilgrimFormData.wheelchair || false,
          noodcontact_naam: cleanValue(pilgrimFormData.emergencyContactName) || null,
          noodcontact_mobiel: cleanValue(pilgrimFormData.emergencyContactPhone) || null,
          noodcontact_relatie: cleanValue(pilgrimFormData.emergencyContactRelation) || null,
          paspoort_afbeelding_url: pilgrimFormData.passportDocumentUrl || null, // Include document URL
        };

        return cleaned;
      });

      if (!cleanedPilgrims || cleanedPilgrims.length === 0) {
        throw new Error('No pilgrims data to save');
      }

      // Step 4: API Call to save draft
      const response = await fetch('/api/booking/save-draft', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          token,
          pilgrims: cleanedPilgrims,
        }),
      });

      const responseData = await response.json();

      if (!response.ok) {
        // Handle error response
        const errorMessage =
          responseData.error ||
          responseData.message ||
          'Er is een fout opgetreden bij het opslaan van de gegevens';
        toast.error(errorMessage, {
          duration: 5000,
        });
        setIsSavingDraft(false);
        return;
      }

      // Step 5: Success handling
      if (responseData.ok) {
        toast.success(
          'Gegevens tijdelijk opgeslagen. Je kunt later terugkomen via de link in je e-mail.',
          {
            duration: 5000,
          },
        );
      } else {
        throw new Error(responseData.error || 'Unknown error');
      }
    } catch (error: unknown) {
      const errorMessage =
        error instanceof Error
          ? error.message
          : 'Er is een onverwachte fout opgetreden. Probeer het opnieuw.';
      toast.error(errorMessage, {
        duration: 5000,
      });
    } finally {
      setIsSavingDraft(false);
    }
  };

  // Calculate total inventory per room type from booking
  const getRoomInventory = (): Record<string, number> => {
    if (!booking.room_selection || !Array.isArray(booking.room_selection)) {
      return {};
    }

    const inventory: Record<string, number> = {};
    booking.room_selection.forEach((room) => {
      const roomType = room.room_type_label || room.room_type || 'Kamer';
      const quantity = room.quantity || 1;
      inventory[roomType] = (inventory[roomType] || 0) + quantity;
    });
    return inventory;
  };

  const roomInventory = getRoomInventory();

  // Get available room options for a specific pilgrim (inventory check)
  const getAvailableRoomOptionsForPilgrim = (currentPilgrimId: string): string[] => {
    // Step 1: Get total inventory per room type
    const totalInventory = { ...roomInventory };

    if (Object.keys(totalInventory).length === 0) {
      return [];
    }

    // Step 2: Count how many of each type are selected by OTHER pilgrims (excluding babies)
    const selectedByOthers: Record<string, number> = {};

    // Get list of baby pilgrim IDs (they don't count as room selections)
    const babyPilgrimIds = new Set(
      (booking.booking_pilgrims || [])
        .filter((pilgrim) => (pilgrim.person_type_label || '').toLowerCase().includes('baby'))
        .map((pilgrim) => pilgrim.id),
    );

    Object.entries(formData).forEach(([pilgrimId, data]) => {
      // Skip current pilgrim and babies
      if (pilgrimId === currentPilgrimId || babyPilgrimIds.has(pilgrimId)) {
        return;
      }

      if (data.assignedRoom && data.assignedRoom !== '') {
        selectedByOthers[data.assignedRoom] = (selectedByOthers[data.assignedRoom] || 0) + 1;
      }
    });

    // Step 3: Get current pilgrim's selection (if any)
    const currentSelection = formData[currentPilgrimId]?.assignedRoom || '';

    // Step 4: Build list of available room types
    const availableOptions: string[] = [];

    Object.entries(totalInventory).forEach(([roomType, total]) => {
      const usedByOthers = selectedByOthers[roomType] || 0;
      const availableSpots = total - usedByOthers;

      // Show this room type if:
      // 1. There are available spots (availableSpots > 0), OR
      // 2. Current pilgrim already has this type selected (so they can keep it)
      if (availableSpots > 0 || currentSelection === roomType) {
        availableOptions.push(roomType);
      }
    });

    return availableOptions;
  };

  // Legacy: flat list of all room options (used for display purposes)
  const getAllRoomTypes = (): string[] => {
    return Object.keys(roomInventory);
  };

  const roomOptions = getAllRoomTypes();

  // Success View
  if (isSubmitted) {
    return (
      <div className="flex min-h-[500px] flex-col justify-center p-12 text-center">
        <div className="mb-6 flex justify-center">
          <CheckCircle className="h-24 w-24 text-green-500" />
        </div>
        <h1 className="mb-4 text-3xl font-bold text-gray-900">Djazaka Allahu khayran!</h1>
        <p className="text-lg leading-relaxed text-gray-600">
          Bedankt voor het invullen van uw gegevens. We hebben alle informatie ontvangen en zullen
          deze verwerken. U ontvangt binnenkort een bevestiging per e-mail.
        </p>
      </div>
    );
  }

  // Form View
  return (
    <div className="p-8">
      <form onSubmit={handleSubmit}>
        {/* Welcome Card */}
        <div className="mb-8 rounded-[32px] bg-white p-8 shadow-xl">
          <h1 className="mb-2 text-3xl font-bold text-gray-900">Welkom, {customerName}</h1>
          <p className="text-lg text-gray-600">
            Vul hieronder de gegevens in voor jouw reis naar{' '}
            <span className="font-semibold">{tripName}</span>.
          </p>
        </div>

        {/* Pilgrims List */}
        <div className="mb-8 space-y-8">
          {sortedPilgrims.map((pilgrim, index) => {
            const isExpanded = expandedPilgrims.has(pilgrim.id);
            const pilgrimData = formData[pilgrim.id] || ({} as PilgrimFormData);
            const isMain = pilgrim.type === 'main';

            // Determine person type: use person_type_label from database if available
            // Otherwise fall back to birthdate-based logic
            let pilgrimType: string;
            if (pilgrim.person_type_label && pilgrim.person_type_label.trim() !== '') {
              // Use the stored person_type_label from database (e.g., "Volwassenen", "Kinderen")
              // Convert plural to singular for display (e.g., "Volwassenen" -> "Volwassene", "Kinderen" -> "Kind")
              const label = pilgrim.person_type_label.trim();
              if (label === 'Volwassenen') {
                pilgrimType = 'Volwassene';
              } else if (label === 'Kinderen') {
                pilgrimType = 'Kind';
              } else if (label.endsWith('en')) {
                // Generic: remove "en" suffix (e.g., "Volwassenen" -> "Volwassene")
                pilgrimType = label.slice(0, -2);
              } else {
                // Use as-is if no conversion needed
                pilgrimType = label;
              }
            } else {
              // Fallback: Business rule - Pelgrim 1 (index 0) is always main booker and always "Volwassene"
              // For other pilgrims, determine type based on birthdate
              if (index === 0 || isMain) {
                // First pilgrim (main booker) is always "Volwassene"
                pilgrimType = 'Volwassene';
              } else {
                // For other pilgrims, determine based on birthdate
                if (pilgrim.birthdate) {
                  const age = new Date().getFullYear() - new Date(pilgrim.birthdate).getFullYear();
                  pilgrimType = age >= 18 ? 'Volwassene' : 'Kind';
                } else {
                  // If no birthdate, default to "Volwassene" (but this should be filled in)
                  pilgrimType = 'Volwassene';
                }
              }
            }

            return (
              <div key={pilgrim.id} className="overflow-hidden rounded-xl bg-white shadow-lg">
                {/* Accordion Header */}
                <button
                  type="button"
                  onClick={() => togglePilgrim(pilgrim.id)}
                  className="flex w-full items-center justify-between px-6 py-6 transition-colors hover:bg-gray-50"
                >
                  <div className="flex items-center gap-3">
                    <span className="text-lg font-semibold text-gray-900">
                      Pelgrim {index + 1} ({pilgrimType})
                    </span>
                    {isMain && (
                      <span className="rounded bg-amber-100 px-2 py-1 text-sm font-medium text-amber-800">
                        Hoofdboeker
                      </span>
                    )}
                  </div>
                  {isExpanded ? (
                    <ChevronUp className="h-5 w-5 text-gray-500" />
                  ) : (
                    <ChevronDown className="h-5 w-5 text-gray-500" />
                  )}
                </button>

                {/* Accordion Content */}
                {isExpanded && (
                  <div className="border-t border-gray-200 px-6 py-6">
                    <div className="space-y-6">
                      {/* Persoonsgegevens */}
                      <div>
                        <h3 className="mb-4 text-lg font-semibold text-gray-900">
                          Persoonsgegevens
                        </h3>
                        <div className="space-y-4">
                          {/* Geslacht */}
                          <div className="flex flex-col gap-2 lg:grid lg:grid-cols-[30%_60%] lg:items-start lg:gap-4">
                            <label className="text-base font-medium text-gray-700 lg:pt-3">
                              Geslacht *
                            </label>
                            <div className="flex gap-12 lg:pt-3">
                              <label className="flex items-center">
                                <input
                                  type="radio"
                                  name={`gender-${pilgrim.id}`}
                                  value="man"
                                  checked={pilgrimData.gender === 'man'}
                                  onChange={(e) =>
                                    updatePilgrimData(pilgrim.id, 'gender', e.target.value)
                                  }
                                  className="mr-2 h-4 w-4"
                                  style={{ accentColor: settings.buttonColor }}
                                  required
                                />
                                Man
                              </label>
                              <label className="flex items-center">
                                <input
                                  type="radio"
                                  name={`gender-${pilgrim.id}`}
                                  value="vrouw"
                                  checked={pilgrimData.gender === 'vrouw'}
                                  onChange={(e) =>
                                    updatePilgrimData(pilgrim.id, 'gender', e.target.value)
                                  }
                                  className="mr-2 h-4 w-4"
                                  style={{ accentColor: settings.buttonColor }}
                                  required
                                />
                                Vrouw
                              </label>
                            </div>
                          </div>

                          {/* Voornaam */}
                          <div className="flex flex-col gap-2 lg:grid lg:grid-cols-[30%_60%] lg:items-start lg:gap-4">
                            <label className="text-base font-medium text-gray-700 lg:pt-3">
                              Voornaam *
                            </label>
                            <input
                              type="text"
                              value={pilgrimData.firstName || ''}
                              onChange={(e) =>
                                updatePilgrimData(pilgrim.id, 'firstName', e.target.value)
                              }
                              className="w-full rounded-lg border px-4 py-2 focus:border-transparent focus:ring-2 focus:ring-amber-500"
                              style={{ borderColor: settings.buttonColor }}
                              required
                            />
                          </div>

                          {/* Achternaam */}
                          <div className="flex flex-col gap-2 lg:grid lg:grid-cols-[30%_60%] lg:items-start lg:gap-4">
                            <label className="text-base font-medium text-gray-700 lg:pt-3">
                              Achternaam *
                            </label>
                            <input
                              type="text"
                              value={pilgrimData.lastName || ''}
                              onChange={(e) =>
                                updatePilgrimData(pilgrim.id, 'lastName', e.target.value)
                              }
                              className="w-full rounded-lg border px-4 py-2 focus:border-transparent focus:ring-2 focus:ring-amber-500"
                              style={{ borderColor: settings.buttonColor }}
                              required
                            />
                          </div>

                          {/* Geboortedatum */}
                          <div className="flex flex-col gap-2 lg:grid lg:grid-cols-[30%_60%] lg:items-start lg:gap-4">
                            <label className="text-base font-medium text-gray-700 lg:pt-3">
                              Geboortedatum *
                            </label>
                            <div className="w-full">
                              {/* DESKTOP: Date Picker (Verborgen op mobiel) */}
                              <input
                                type="date"
                                // Toon alleen waarde als het geldig ISO formaat is (YYYY-MM-DD)
                                value={
                                  pilgrimData.birthdate &&
                                  /^\d{4}-\d{2}-\d{2}$/.test(pilgrimData.birthdate)
                                    ? pilgrimData.birthdate
                                    : ''
                                }
                                onChange={(e) =>
                                  updatePilgrimData(pilgrim.id, 'birthdate', e.target.value)
                                }
                                className="hidden w-full rounded-lg border px-4 py-2 focus:border-transparent focus:ring-2 focus:ring-amber-500 lg:block"
                                style={{ borderColor: settings.buttonColor }}
                                required
                              />

                              {/* MOBIEL: Tekst Input (Verborgen op desktop) */}
                              <input
                                type="text"
                                placeholder="dd-mm-jjjj"
                                maxLength={10}
                                inputMode="numeric"
                                // Logica voor weergave: ISO naar DD-MM-YYYY conversie
                                value={(() => {
                                  const val = pilgrimData.birthdate || '';
                                  // Als waarde YYYY-MM-DD is (vanuit DB of desktop), toon als DD-MM-YYYY
                                  if (/^\d{4}-\d{2}-\d{2}$/.test(val)) {
                                    const [year, month, day] = val.split('-');
                                    return `${day}-${month}-${year}`;
                                  }
                                  // Anders toon de ruwe tekst (tijdens typen op mobiel)
                                  return val;
                                })()}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  // Als gebruiker geldig DD-MM-YYYY typt, sla op als ISO YYYY-MM-DD
                                  if (/^\d{2}-\d{2}-\d{4}$/.test(val)) {
                                    const [day, month, year] = val.split('-');
                                    updatePilgrimData(
                                      pilgrim.id,
                                      'birthdate',
                                      `${year}-${month}-${day}`,
                                    );
                                  } else {
                                    // Anders sla ruwe input op zodat typen niet blokkeert
                                    updatePilgrimData(pilgrim.id, 'birthdate', val);
                                  }
                                }}
                                className="w-full rounded-lg border px-4 py-2 focus:border-transparent focus:ring-2 focus:ring-amber-500 lg:hidden"
                                style={{ borderColor: settings.buttonColor }}
                                required
                              />
                            </div>
                          </div>

                          {/* Nationaliteit */}
                          <div className="flex flex-col gap-2 lg:grid lg:grid-cols-[30%_60%] lg:items-start lg:gap-4">
                            <label className="text-base font-medium text-gray-700 lg:pt-3">
                              Nationaliteit *
                            </label>
                            <SearchableSelect
                              value={pilgrimData.nationality || ''}
                              onChange={(val) => updatePilgrimData(pilgrim.id, 'nationality', val)}
                              options={NATIONALITIES}
                              placeholder="Zoek nationaliteit..."
                              className="w-full rounded-lg border px-4 py-2 focus:border-transparent focus:ring-2 focus:ring-amber-500"
                              style={{ borderColor: settings.buttonColor }}
                              required
                            />
                          </div>
                        </div>
                      </div>

                      {/* Contactgegevens */}
                      <div>
                        <div className="mb-4 flex flex-col gap-2 lg:grid lg:grid-cols-[30%_60%] lg:items-center lg:gap-4">
                          <h3 className="text-lg font-semibold text-gray-900">Contactgegevens</h3>

                          {!isMain && (
                            <div className="relative flex items-center gap-2">
                              <label className="flex cursor-pointer items-center gap-2">
                                <input
                                  type="checkbox"
                                  checked={pilgrimData.useMainBookerData || false}
                                  onChange={(e) =>
                                    updatePilgrimData(
                                      pilgrim.id,
                                      'useMainBookerData',
                                      e.target.checked,
                                    )
                                  }
                                  className="h-4 w-4"
                                  style={{ accentColor: settings.buttonColor }}
                                />
                                <span className="text-base text-gray-700">
                                  Gebruik gegevens van hoofdboeker
                                </span>
                              </label>

                              {/* Info Icon with Tooltip */}
                              <div className="relative">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setShowTooltip(showTooltip === pilgrim.id ? null : pilgrim.id)
                                  }
                                  onMouseEnter={() => setShowTooltip(pilgrim.id)}
                                  onMouseLeave={() => setShowTooltip(null)}
                                  className="focus:outline-none"
                                  aria-label="Meer informatie"
                                >
                                  <Info className="h-4 w-4 cursor-help text-gray-400 transition-colors hover:text-gray-600" />
                                </button>
                                {showTooltip === pilgrim.id && (
                                  <div className="absolute bottom-full left-1/2 z-50 mb-2 w-64 -translate-x-1/2 md:w-80">
                                    <div className="rounded bg-black/90 p-3 text-base text-white shadow-lg">
                                      Iedere pelgrim krijgt een eigen app-login om tijdens de reis
                                      de juiste begeleiding te kunnen krijgen. In het geval van een
                                      kind of oudere zonder smartphone, vink dan deze optie aan,
                                      zodat de pelgrim aan het app-account van de hoofdboeker wordt
                                      gekoppeld.
                                    </div>
                                    {/* Tooltip arrow */}
                                    <div className="absolute top-full left-1/2 h-0 w-0 -translate-x-1/2 border-t-4 border-r-4 border-l-4 border-transparent border-t-black/90"></div>
                                  </div>
                                )}
                              </div>
                            </div>
                          )}
                        </div>

                        <div className="space-y-4">
                          {(!pilgrimData.useMainBookerData || isMain) && (
                            <>
                              {/* Email */}
                              <div className="flex flex-col gap-2 lg:grid lg:grid-cols-[30%_60%] lg:items-start lg:gap-4">
                                <label className="text-base font-medium text-gray-700 lg:pt-3">
                                  E-mailadres *
                                </label>
                                <input
                                  type="email"
                                  value={pilgrimData.email || ''}
                                  onChange={(e) =>
                                    updatePilgrimData(pilgrim.id, 'email', e.target.value)
                                  }
                                  className="w-full rounded-lg border px-4 py-2 focus:border-transparent focus:ring-2 focus:ring-amber-500"
                                  style={{ borderColor: settings.buttonColor }}
                                  required
                                />
                              </div>

                              {/* Mobiel */}
                              <div className="flex flex-col gap-2 lg:grid lg:grid-cols-[30%_60%] lg:items-start lg:gap-4">
                                <label className="text-base font-medium text-gray-700 lg:pt-3">
                                  Mobiel *
                                </label>
                                <input
                                  type="tel"
                                  value={pilgrimData.phone || ''}
                                  onChange={(e) =>
                                    updatePilgrimData(pilgrim.id, 'phone', e.target.value)
                                  }
                                  className="w-full rounded-lg border px-4 py-2 focus:border-transparent focus:ring-2 focus:ring-amber-500"
                                  style={{ borderColor: settings.buttonColor }}
                                  required
                                />
                              </div>
                            </>
                          )}
                        </div>
                      </div>

                      {/* Adresgegevens */}
                      <div>
                        <div className="mb-4 flex flex-col gap-2 lg:grid lg:grid-cols-[30%_60%] lg:items-center lg:gap-4">
                          <h3 className="text-lg font-semibold text-gray-900">Adresgegevens</h3>

                          {index > 0 && (
                            <div className="flex items-center gap-2">
                              <label className="flex cursor-pointer items-center gap-2">
                                <input
                                  type="checkbox"
                                  checked={pilgrimData.useMainBookerAddress || false}
                                  onChange={(e) =>
                                    updatePilgrimData(
                                      pilgrim.id,
                                      'useMainBookerAddress',
                                      e.target.checked,
                                    )
                                  }
                                  className="h-4 w-4"
                                  style={{ accentColor: settings.buttonColor }}
                                />
                                <span className="text-base text-gray-700">
                                  Gebruik dezelfde adresgegevens als de hoofdboeker
                                </span>
                              </label>
                            </div>
                          )}
                        </div>

                        <div className="space-y-4">
                          {pilgrimData.useMainBookerAddress && index > 0 ? (
                            <div className="text-base text-gray-500 italic">
                              Adres wordt overgenomen van hoofdboeker
                            </div>
                          ) : (
                            <>
                              {/* Adres */}
                              <div className="flex flex-col gap-2 lg:grid lg:grid-cols-[30%_60%] lg:items-start lg:gap-4">
                                <label className="text-base font-medium text-gray-700 lg:pt-3">
                                  Adres *
                                </label>
                                <input
                                  type="text"
                                  value={pilgrimData.address || ''}
                                  onChange={(e) =>
                                    updatePilgrimData(pilgrim.id, 'address', e.target.value)
                                  }
                                  className="w-full rounded-lg border px-4 py-2 focus:border-transparent focus:ring-2 focus:ring-amber-500"
                                  style={{ borderColor: settings.buttonColor }}
                                  required
                                />
                              </div>

                              {/* Postcode */}
                              <div className="flex flex-col gap-2 lg:grid lg:grid-cols-[30%_60%] lg:items-start lg:gap-4">
                                <label className="text-base font-medium text-gray-700 lg:pt-3">
                                  Postcode *
                                </label>
                                <input
                                  type="text"
                                  value={pilgrimData.postalCode || ''}
                                  onChange={(e) =>
                                    updatePilgrimData(pilgrim.id, 'postalCode', e.target.value)
                                  }
                                  className="w-full rounded-lg border px-4 py-2 focus:border-transparent focus:ring-2 focus:ring-amber-500"
                                  style={{ borderColor: settings.buttonColor }}
                                  required
                                />
                              </div>

                              {/* Woonplaats */}
                              <div className="flex flex-col gap-2 lg:grid lg:grid-cols-[30%_60%] lg:items-start lg:gap-4">
                                <label className="text-base font-medium text-gray-700 lg:pt-3">
                                  Woonplaats *
                                </label>
                                <input
                                  type="text"
                                  value={pilgrimData.city || ''}
                                  onChange={(e) =>
                                    updatePilgrimData(pilgrim.id, 'city', e.target.value)
                                  }
                                  className="w-full rounded-lg border px-4 py-2 focus:border-transparent focus:ring-2 focus:ring-amber-500"
                                  style={{ borderColor: settings.buttonColor }}
                                  required
                                />
                              </div>
                            </>
                          )}
                        </div>
                      </div>

                      {/* Noodcontact */}
                      <div>
                        <div className="mb-4 flex flex-col gap-2 lg:grid lg:grid-cols-[30%_60%] lg:items-center lg:gap-4">
                          <h3 className="text-lg font-semibold text-gray-900">Noodcontact</h3>

                          {index > 0 && (
                            <div className="flex items-center gap-2">
                              <label className="flex cursor-pointer items-center gap-2">
                                <input
                                  type="checkbox"
                                  checked={pilgrimData.useMainBookerEmergencyContact || false}
                                  onChange={(e) =>
                                    updatePilgrimData(
                                      pilgrim.id,
                                      'useMainBookerEmergencyContact',
                                      e.target.checked,
                                    )
                                  }
                                  className="h-4 w-4"
                                  style={{ accentColor: settings.buttonColor }}
                                />
                                <span className="text-base text-gray-700">
                                  Gebruik dezelfde gegevens van hoofdboeker
                                </span>
                              </label>
                            </div>
                          )}
                        </div>

                        <div className="space-y-4">
                          {pilgrimData.useMainBookerEmergencyContact && index > 0 ? (
                            <div className="text-base text-gray-500">
                              Noodcontact wordt overgenomen van hoofdboeker
                            </div>
                          ) : (
                            <>
                              {/* Naam */}
                              <div className="flex flex-col gap-2 lg:grid lg:grid-cols-[30%_60%] lg:items-start lg:gap-4">
                                <label className="text-base font-medium text-gray-700 lg:pt-3">
                                  Naam *
                                </label>
                                <input
                                  type="text"
                                  value={pilgrimData.emergencyContactName || ''}
                                  onChange={(e) =>
                                    updatePilgrimData(
                                      pilgrim.id,
                                      'emergencyContactName',
                                      e.target.value,
                                    )
                                  }
                                  className="w-full rounded-lg border px-4 py-2 focus:border-transparent focus:ring-2 focus:ring-amber-500"
                                  style={{ borderColor: settings.buttonColor }}
                                  required
                                />
                              </div>

                              {/* Relatie */}
                              <div className="flex flex-col gap-2 lg:grid lg:grid-cols-[30%_60%] lg:items-start lg:gap-4">
                                <label className="text-base font-medium text-gray-700 lg:pt-3">
                                  Relatie *
                                </label>
                                <select
                                  value={pilgrimData.emergencyContactRelation || ''}
                                  onChange={(e) =>
                                    updatePilgrimData(
                                      pilgrim.id,
                                      'emergencyContactRelation',
                                      e.target.value,
                                    )
                                  }
                                  className="w-full rounded-lg border px-4 py-2 focus:border-transparent focus:ring-2 focus:ring-amber-500"
                                  style={{ borderColor: settings.buttonColor }}
                                  required
                                >
                                  <option value="">Selecteer relatie</option>
                                  <option value="Familie">Familie</option>
                                  <option value="Vriend/Vriendin">Vriend/Vriendin</option>
                                  <option value="Anders">Anders</option>
                                </select>
                              </div>

                              {/* Mobiel */}
                              <div className="flex flex-col gap-2 lg:grid lg:grid-cols-[30%_60%] lg:items-start lg:gap-4">
                                <label className="text-base font-medium text-gray-700 lg:pt-3">
                                  Mobiel *
                                </label>
                                <input
                                  type="tel"
                                  value={pilgrimData.emergencyContactPhone || ''}
                                  onChange={(e) =>
                                    updatePilgrimData(
                                      pilgrim.id,
                                      'emergencyContactPhone',
                                      e.target.value,
                                    )
                                  }
                                  className="w-full rounded-lg border px-4 py-2 focus:border-transparent focus:ring-2 focus:ring-amber-500"
                                  style={{ borderColor: settings.buttonColor }}
                                  required
                                />
                              </div>
                            </>
                          )}
                        </div>
                      </div>

                      {/* Documenten */}
                      <div>
                        <h3 className="mb-4 text-lg font-semibold text-gray-900">Paspoort</h3>
                        <div className="space-y-4">
                          {/* Paspoortnummer */}
                          <div className="flex flex-col gap-2 lg:grid lg:grid-cols-[30%_60%] lg:items-start lg:gap-4">
                            <label className="text-base font-medium text-gray-700 lg:pt-3">
                              Paspoortnummer *
                            </label>
                            <input
                              type="text"
                              value={pilgrimData.passportNumber || ''}
                              onChange={(e) =>
                                updatePilgrimData(pilgrim.id, 'passportNumber', e.target.value)
                              }
                              className="w-full rounded-lg border px-4 py-2 focus:border-transparent focus:ring-2 focus:ring-amber-500"
                              style={{ borderColor: settings.buttonColor }}
                              required
                            />
                          </div>

                          {/* Vervaldatum */}
                          <div className="flex flex-col gap-2 lg:grid lg:grid-cols-[30%_60%] lg:items-start lg:gap-4">
                            <label className="text-base font-medium text-gray-700 lg:pt-3">
                              Vervaldatum *
                            </label>
                            <div className="w-full">
                              {/* DESKTOP: Date Picker (Verborgen op mobiel) */}
                              <input
                                type="date"
                                value={
                                  pilgrimData.passportExpiry &&
                                  /^\d{4}-\d{2}-\d{2}$/.test(pilgrimData.passportExpiry)
                                    ? pilgrimData.passportExpiry
                                    : ''
                                }
                                onChange={(e) =>
                                  updatePilgrimData(pilgrim.id, 'passportExpiry', e.target.value)
                                }
                                className="hidden w-full rounded-lg border px-4 py-2 focus:border-transparent focus:ring-2 focus:ring-amber-500 lg:block"
                                style={{ borderColor: settings.buttonColor }}
                                required
                              />

                              {/* MOBIEL: Tekst Input (Verborgen op desktop) */}
                              <input
                                type="text"
                                placeholder="dd-mm-jjjj"
                                maxLength={10}
                                inputMode="numeric"
                                // Logica voor weergave: ISO naar DD-MM-YYYY conversie
                                value={(() => {
                                  const val = pilgrimData.passportExpiry || '';
                                  // Als waarde YYYY-MM-DD is (vanuit DB of desktop), toon als DD-MM-YYYY
                                  if (/^\d{4}-\d{2}-\d{2}$/.test(val)) {
                                    const [year, month, day] = val.split('-');
                                    return `${day}-${month}-${year}`;
                                  }
                                  return val;
                                })()}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  // Als gebruiker geldig DD-MM-YYYY typt, sla op als ISO YYYY-MM-DD
                                  if (/^\d{2}-\d{2}-\d{4}$/.test(val)) {
                                    const [day, month, year] = val.split('-');
                                    updatePilgrimData(
                                      pilgrim.id,
                                      'passportExpiry',
                                      `${year}-${month}-${day}`,
                                    );
                                  } else {
                                    // Anders sla ruwe input op zodat typen niet blokkeert
                                    updatePilgrimData(pilgrim.id, 'passportExpiry', val);
                                  }
                                }}
                                className="w-full rounded-lg border px-4 py-2 focus:border-transparent focus:ring-2 focus:ring-amber-500 lg:hidden"
                                style={{ borderColor: settings.buttonColor }}
                                required
                              />
                            </div>
                          </div>

                          {/* Upload paspoort */}
                          <div className="flex flex-col gap-2 lg:grid lg:grid-cols-[30%_60%] lg:items-start lg:gap-4">
                            <label className="text-base font-medium text-gray-700 lg:pt-3">
                              Kopie paspoort *
                            </label>
                            <div className="relative">
                              <input
                                type="file"
                                accept="image/*,.pdf"
                                onChange={(e) =>
                                  updatePilgrimData(
                                    pilgrim.id,
                                    'passportFile',
                                    e.target.files?.[0] || null,
                                  )
                                }
                                className="hidden"
                                id={`passport-upload-${pilgrim.id}`}
                              />
                              <label
                                htmlFor={`passport-upload-${pilgrim.id}`}
                                className="flex w-full cursor-pointer items-center justify-center rounded-lg border-2 px-4 py-3 font-semibold transition-colors hover:opacity-90"
                                style={{
                                  borderColor: settings.buttonColor,
                                  color: settings.buttonColor,
                                  backgroundColor: 'transparent',
                                }}
                                onMouseEnter={(e) => {
                                  e.currentTarget.style.backgroundColor =
                                    settings.buttonColor + '15';
                                }}
                                onMouseLeave={(e) => {
                                  e.currentTarget.style.backgroundColor = 'transparent';
                                }}
                              >
                                {pilgrimData.passportFile ? (
                                  <span
                                    className="block max-w-[180px] truncate"
                                    title={pilgrimData.passportFile.name}
                                  >
                                    ✓ {pilgrimData.passportFile.name}
                                  </span>
                                ) : pilgrimData.passportDocumentUrl ? (
                                  '✓ Document geüpload'
                                ) : (
                                  'Bestand kiezen'
                                )}
                              </label>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Medisch */}
                      <div>
                        <h3 className="mb-4 text-lg font-semibold text-gray-900">
                          Medische en bijzondere behoeften
                        </h3>
                        <div className="space-y-4">
                          {/* Medische aandoeningen */}
                          <div className="flex flex-col gap-2 lg:grid lg:grid-cols-[30%_60%] lg:items-start lg:gap-4">
                            <label className="text-base font-medium text-gray-700 lg:pt-3">
                              Medische aandoeningen *
                            </label>
                            <SearchableSelect
                              value={pilgrimData.medicalCondition || []}
                              onChange={(val) =>
                                updatePilgrimData(pilgrim.id, 'medicalCondition', val)
                              }
                              options={MEDICAL_CONDITIONS}
                              placeholder="Zoek aandoening..."
                              className="w-full rounded-lg border px-4 py-2 focus:border-transparent focus:ring-2 focus:ring-amber-500"
                              style={{ borderColor: settings.buttonColor }}
                              openUpwards={true}
                              isMulti={true}
                            />
                          </div>

                          {/* Rolstoelgebruik */}
                          <div className="flex flex-col gap-2 lg:grid lg:grid-cols-[30%_60%] lg:items-start lg:gap-4">
                            <label className="text-base font-medium text-gray-700 lg:pt-3">
                              Rolstoelgebruik *
                            </label>
                            <div className="flex gap-12 lg:pt-3">
                              <label className="flex items-center">
                                <input
                                  type="radio"
                                  name={`wheelchair-${pilgrim.id}`}
                                  value="false"
                                  checked={!pilgrimData.wheelchair}
                                  onChange={() =>
                                    updatePilgrimData(pilgrim.id, 'wheelchair', false)
                                  }
                                  className="mr-2 h-4 w-4"
                                  style={{ accentColor: settings.buttonColor }}
                                />
                                Nee
                              </label>
                              <label className="flex items-center">
                                <input
                                  type="radio"
                                  name={`wheelchair-${pilgrim.id}`}
                                  value="true"
                                  checked={pilgrimData.wheelchair}
                                  onChange={() => updatePilgrimData(pilgrim.id, 'wheelchair', true)}
                                  className="mr-2 h-4 w-4"
                                  style={{ accentColor: settings.buttonColor }}
                                />
                                Ja
                              </label>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Room Assignment Section */}
        {roomOptions.length > 0 && (
          <div className="mb-6 rounded-xl bg-white p-6 shadow-lg">
            <h2 className="mb-6 text-2xl font-semibold text-gray-900">
              Wie slaapt in welke kamer?
            </h2>
            <div className="space-y-4">
              {(() => {
                // Sort pilgrims: main booker first, then others (same as above)
                // Use the same sorting logic as the pilgrims list above
                const typeOrder: Record<string, number> = {
                  Volwassene: 1,
                  Volwassenen: 1,
                  Kind: 2,
                  Kinderen: 2,
                  Baby: 3,
                  "Baby's": 3,
                };

                const sortedPilgrims = [...(booking.booking_pilgrims || [])].sort(
                  (pilgrimA, pilgrimB) => {
                    // 1. Main booker always first
                    if (pilgrimA.type === 'main') {
                      return -1;
                    }
                    if (pilgrimB.type === 'main') {
                      return 1;
                    }

                    // 2. Sort by person_type_label (Volwassene > Kind > Baby)
                    const labelA = pilgrimA.person_type_label || 'Volwassene';
                    const labelB = pilgrimB.person_type_label || 'Volwassene';
                    const orderA = typeOrder[labelA] || 1;
                    const orderB = typeOrder[labelB] || 1;

                    return orderA - orderB;
                  },
                );

                // Get main booker name (for baby room assignment text)
                const mainBookerPilgrim =
                  sortedPilgrims.find((pilgrim) => pilgrim.type === 'main') || sortedPilgrims[0];
                const mainBookerData = mainBookerPilgrim
                  ? formData[mainBookerPilgrim.id] || ({} as PilgrimFormData)
                  : ({} as PilgrimFormData);

                // Helper function to filter placeholder names
                const filterPlaceholderName = (name: string | null | undefined): string => {
                  if (!name) {
                    return '';
                  }
                  const trimmedName = name.trim();
                  if (
                    trimmedName === 'Mede-reiziger' ||
                    trimmedName === '(nog invullen)' ||
                    trimmedName === '(Nog invullen)'
                  ) {
                    return '';
                  }
                  return trimmedName;
                };

                // Get main booker name: live input > database (filtered) > fallback
                const mainBookerLiveFirstName = mainBookerData.firstName || '';
                const mainBookerLiveLastName = mainBookerData.lastName || '';
                const mainBookerLiveName =
                  `${mainBookerLiveFirstName} ${mainBookerLiveLastName}`.trim();

                let mainBookerName: string;
                if (mainBookerLiveName) {
                  mainBookerName = mainBookerLiveName;
                } else if (mainBookerPilgrim) {
                  const mainBookerDbFirstName = filterPlaceholderName(mainBookerPilgrim.first_name);
                  const mainBookerDbLastName = filterPlaceholderName(mainBookerPilgrim.last_name);
                  const mainBookerDbName =
                    `${mainBookerDbFirstName} ${mainBookerDbLastName}`.trim();
                  mainBookerName = mainBookerDbName || 'de hoofdboeker';
                } else {
                  mainBookerName = 'de hoofdboeker';
                }

                return sortedPilgrims.map((pilgrim, index) => {
                  const pilgrimData = formData[pilgrim.id] || ({} as PilgrimFormData);

                  // Real-time name: Use live form data first, then fallback to database values
                  const liveFirstName = pilgrimData.firstName || '';
                  const liveLastName = pilgrimData.lastName || '';
                  const liveName = `${liveFirstName} ${liveLastName}`.trim();

                  // Determine pilgrim name: live input > database (filtered) > fallback
                  let pilgrimName: string;
                  if (liveName) {
                    // Check 1: User has typed a name - use it
                    pilgrimName = liveName;
                  } else {
                    // Check 2: No live input, try database values (filtered)
                    const dbFirstName = filterPlaceholderName(pilgrim.first_name);
                    const dbLastName = filterPlaceholderName(pilgrim.last_name);
                    const dbName = `${dbFirstName} ${dbLastName}`.trim();

                    if (dbName) {
                      pilgrimName = dbName;
                    } else {
                      // Fallback: use index-based label (Pelgrim 1, Pelgrim 2, etc.)
                      // Index + 1 because index is 0-based, but we want 1-based numbering
                      pilgrimName = `Pelgrim ${index + 1}`;
                    }
                  }

                  // Check if this pilgrim is a baby
                  const personTypeLabel = pilgrim.person_type_label || '';
                  const isBaby = personTypeLabel.toLowerCase().includes('baby');

                  // Get available room options for THIS pilgrim (inventory check)
                  const availableRoomsForPilgrim = getAvailableRoomOptionsForPilgrim(pilgrim.id);

                  return (
                    <div
                      key={pilgrim.id}
                      className="flex flex-col gap-2 lg:grid lg:grid-cols-[30%_60%] lg:items-start lg:gap-4"
                    >
                      <label className="text-base font-medium text-gray-700 lg:pt-3">
                        {pilgrimName}:
                      </label>
                      {isBaby ? (
                        // Baby: Show fixed text instead of dropdown
                        <div className="w-full px-4 py-2 text-gray-600">
                          Zelfde kamer als {mainBookerName}
                        </div>
                      ) : (
                        // Not a baby: Show dropdown for room selection with inventory check
                        <select
                          value={pilgrimData.assignedRoom || ''}
                          onChange={(e) =>
                            updatePilgrimData(pilgrim.id, 'assignedRoom', e.target.value)
                          }
                          className="w-full rounded-lg border px-4 py-2 focus:border-transparent focus:ring-2 focus:ring-amber-500"
                          style={{ borderColor: settings.buttonColor }}
                          required
                        >
                          <option value="">Selecteer kamer...</option>
                          {availableRoomsForPilgrim.map((room, idx) => (
                            <option key={idx} value={room}>
                              {room}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                  );
                });
              })()}
            </div>
          </div>
        )}

        {/* Submit Buttons */}
        <div className="mt-8 flex flex-row justify-center gap-2 sm:gap-4">
          {/* Tijdelijk Opslaan Button */}
          <button
            type="button"
            onClick={handleSaveDraft}
            disabled={isSavingDraft || isSubmitting}
            className={`max-w-md flex-1 truncate rounded-lg px-2 py-3 text-xs font-bold transition-colors sm:w-auto sm:flex-none sm:px-6 sm:text-base lg:rounded-xl lg:text-lg ${
              isSavingDraft || isSubmitting ? 'cursor-not-allowed opacity-50' : 'hover:opacity-90'
            }`}
            style={{
              border: `2px solid ${settings.buttonColor}`,
              backgroundColor: 'transparent',
              color: settings.buttonColor,
            }}
          >
            {isSavingDraft ? (
              <span className="flex items-center justify-center gap-1">
                <svg
                  className="h-4 w-4 animate-spin"
                  xmlns="http://www.w3.org/2000/svg"
                  fill="none"
                  viewBox="0 0 24 24"
                  style={{ color: settings.buttonColor }}
                >
                  <circle
                    className="opacity-25"
                    cx="12"
                    cy="12"
                    r="10"
                    stroke="currentColor"
                    strokeWidth="4"
                  ></circle>
                  <path
                    className="opacity-75"
                    fill="currentColor"
                    d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                  ></path>
                </svg>
                Opslaan...
              </span>
            ) : (
              'Tussentijds opslaan'
            )}
          </button>

          {/* Gegevens Opslaan Button */}
          <button
            type="submit"
            disabled={isSubmitting || isSavingDraft}
            className={`max-w-md flex-1 truncate rounded-lg px-2 py-3 text-xs font-bold text-white transition-colors sm:w-auto sm:flex-none sm:px-6 sm:text-base lg:rounded-xl lg:text-lg ${
              isSubmitting || isSavingDraft
                ? 'cursor-not-allowed opacity-50'
                : 'hover:brightness-95'
            }`}
            style={{ backgroundColor: settings.buttonColor }}
          >
            {isSubmitting ? (
              <span className="flex items-center justify-center gap-1">
                <svg
                  className="h-4 w-4 animate-spin text-white"
                  xmlns="http://www.w3.org/2000/svg"
                  fill="none"
                  viewBox="0 0 24 24"
                >
                  <circle
                    className="opacity-25"
                    cx="12"
                    cy="12"
                    r="10"
                    stroke="currentColor"
                    strokeWidth="4"
                  ></circle>
                  <path
                    className="opacity-75"
                    fill="currentColor"
                    d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                  ></path>
                </svg>
                Opslaan...
              </span>
            ) : (
              'Gegevens opslaan'
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
