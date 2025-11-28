/**
 * Template utility functions for resolving dynamic text placeholders
 */

/**
 * Helper function to format dates to Dutch locale format (e.g., "13 november 2025")
 */
function formatDateDutch(date: string | Date | undefined | null): string {
  if (!date) return ''
  
  try {
    const dateObj = typeof date === 'string' ? new Date(date) : date
    if (isNaN(dateObj.getTime())) {
      return ''
    }
    return dateObj.toLocaleDateString('nl-NL', {
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    })
  } catch (error) {
    console.error('Error formatting date:', error)
    return ''
  }
}

/**
 * Resolves template placeholders in a string with actual trip data
 * 
 * Supported placeholders:
 * - {{reisnaam}} -> trip.reisnaam
 * - {{startdatum}} -> formatted start date (e.g., "13 november 2025")
 * - {{einddatum}} -> formatted end date (e.g., "23 november 2025")
 * - {{dagen}} -> trip.aantal_dagen
 * - {{nachten}} -> trip.aantal_dagen - 1 (minimum 0)
 * - {{vlucht_heen}} -> airline of first flight with flight_type === 'heen' or 'heenreis' (case-insensitive)
 * - {{vlucht_terug}} -> airline of first flight with flight_type === 'terug' or 'terugreis' (case-insensitive)
 * - {{hotel_mekka}} -> hotel_name of first accommodation where city contains 'Mekka' or 'Makkah' (case insensitive)
 * - {{hotel_medina}} -> hotel_name of first accommodation where city contains 'Madinah' or 'Medina' (case insensitive)
 * - {{nachten_mekka}} -> total nights in Mekka/Makkah (sum of all accommodations in that city)
 * - {{nachten_medina}} -> total nights in Medina/Madinah (sum of all accommodations in that city)
 * - {{prijs_extra_paspoort}} -> formatted price of extra with "paspoort" in name (e.g., "€ 150,00")
 * 
 * @param template - The template string containing placeholders
 * @param trip - Trip data object (any type for flexibility)
 * @param accommodations - Array of accommodation data (optional)
 * @param flights - Array of flight data (optional)
 * @param extras - Array of extra config items (optional)
 * @returns The resolved string with placeholders replaced
 */
export function resolveTripTemplate(
  template: string,
  trip: any,
  accommodations: any[] = [],
  flights: any[] = [],
  extras: any[] = []
): string {
  if (!template || typeof template !== 'string') {
    return ''
  }

  let resolved = template

  // Helper function to safely get a value or return empty string
  const getValue = (value: any, fallback: string = ''): string => {
    if (value === null || value === undefined) return fallback
    return String(value)
  }

  // Helper function to find flight by type (supports multiple possible values for backward compatibility)
  const findFlightByType = (possibleTypes: string[]): any => {
    if (!Array.isArray(flights) || flights.length === 0) return null
    if (!Array.isArray(possibleTypes) || possibleTypes.length === 0) return null
    
    return flights.find((flight: any) => {
      if (!flight || !flight.flight_type) return false
      const flightType = String(flight.flight_type).toLowerCase().trim()
      return possibleTypes.some(type => flightType === type.toLowerCase().trim())
    }) || null
  }

  // Helper function to find accommodation by city (case insensitive, contains match)
  const findAccommodationByCity = (cityNames: string[]): any => {
    if (!Array.isArray(accommodations) || accommodations.length === 0) return null
    
    return accommodations.find((acc: any) => {
      if (!acc || !acc.city) return false
      const city = String(acc.city).toLowerCase().trim()
      return cityNames.some(name => city.includes(name.toLowerCase().trim()))
    }) || null
  }

  // Helper function to calculate nights between two dates (strict UTC midnight logic)
  const calculateNights = (checkInDate: string | Date | undefined, checkOutDate: string | Date | undefined): number => {
    if (!checkInDate || !checkOutDate) return 0

    try {
      // Parse dates
      const checkIn = typeof checkInDate === 'string' ? new Date(checkInDate) : checkInDate
      const checkOut = typeof checkOutDate === 'string' ? new Date(checkOutDate) : checkOutDate

      // Check if dates are valid
      if (isNaN(checkIn.getTime()) || isNaN(checkOut.getTime())) {
        return 0
      }

      // Set both dates to UTC midnight to avoid timezone issues
      const checkInUTC = new Date(Date.UTC(
        checkIn.getFullYear(),
        checkIn.getMonth(),
        checkIn.getDate(),
        0, 0, 0, 0
      ))

      const checkOutUTC = new Date(Date.UTC(
        checkOut.getFullYear(),
        checkOut.getMonth(),
        checkOut.getDate(),
        0, 0, 0, 0
      ))

      // Calculate difference in milliseconds
      const diffMs = checkOutUTC.getTime() - checkInUTC.getTime()

      // Calculate nights: check_out_date - check_in_date (no +1, as check-out day is not a night)
      const nights = Math.max(0, Math.round(diffMs / (1000 * 60 * 60 * 24)))

      return nights
    } catch (error) {
      console.error('Error calculating nights:', error)
      return 0
    }
  }

  // Helper function to calculate total nights for accommodations in a specific city
  const calculateNightsByCity = (cityNames: string[]): number => {
    if (!Array.isArray(accommodations) || accommodations.length === 0) return 0

    const cityAccommodations = accommodations.filter((acc: any) => {
      if (!acc || !acc.city) return false
      const city = String(acc.city).toLowerCase().trim()
      return cityNames.some(name => city.includes(name.toLowerCase().trim()))
    })

    if (cityAccommodations.length === 0) return 0

    // Sum nights from all accommodations in this city
    const totalNights = cityAccommodations.reduce((sum: number, acc: any) => {
      const nights = calculateNights(acc.check_in_date, acc.check_out_date)
      return sum + nights
    }, 0)

    return totalNights
  }

  // Replace {{reisnaam}}
  const reisnaam = getValue(trip?.reisnaam)
  resolved = resolved.replace(/\{\{reisnaam\}\}/g, reisnaam)

  // Replace {{startdatum}}
  const startdatum = formatDateDutch(trip?.startdatum)
  resolved = resolved.replace(/\{\{startdatum\}\}/g, startdatum)

  // Replace {{einddatum}}
  const einddatum = formatDateDutch(trip?.einddatum)
  resolved = resolved.replace(/\{\{einddatum\}\}/g, einddatum)

  // Calculate days and nights from start and end dates (strict date logic)
  const calculateDaysAndNights = (startDate: string | Date | undefined, endDate: string | Date | undefined): { dagen: string, nachten: string } => {
    if (!startDate || !endDate) {
      return { dagen: '', nachten: '' }
    }

    try {
      // Parse dates
      const start = typeof startDate === 'string' ? new Date(startDate) : startDate
      const end = typeof endDate === 'string' ? new Date(endDate) : endDate

      // Check if dates are valid
      if (isNaN(start.getTime()) || isNaN(end.getTime())) {
        return { dagen: '', nachten: '' }
      }

      // Set both dates to UTC midnight to avoid timezone issues
      // Extract year, month, day and create new Date at UTC midnight
      const startUTC = new Date(Date.UTC(
        start.getFullYear(),
        start.getMonth(),
        start.getDate(),
        0, 0, 0, 0
      ))

      const endUTC = new Date(Date.UTC(
        end.getFullYear(),
        end.getMonth(),
        end.getDate(),
        0, 0, 0, 0
      ))

      // Calculate difference in milliseconds
      const diffMs = endUTC.getTime() - startUTC.getTime()

      // Calculate days: Math.round(diff / (1000 * 60 * 60 * 24)) + 1
      const dagen = Math.round(diffMs / (1000 * 60 * 60 * 24)) + 1

      // Calculate nights: dagen - 1 (minimum 0)
      const nachten = Math.max(0, dagen - 1)

      return {
        dagen: String(dagen),
        nachten: String(nachten)
      }
    } catch (error) {
      console.error('Error calculating days and nights:', error)
      return { dagen: '', nachten: '' }
    }
  }

  // Replace {{dagen}} and {{nachten}}
  const { dagen, nachten } = calculateDaysAndNights(trip?.startdatum, trip?.einddatum)
  resolved = resolved.replace(/\{\{dagen\}\}/g, dagen)
  resolved = resolved.replace(/\{\{nachten\}\}/g, nachten)

  // Replace {{vlucht_heen}}
  // Search for 'heen' first (database format), fallback to 'heenreis' for backward compatibility
  const heenvlucht = findFlightByType(['heen', 'heenreis'])
  const vluchtHeen = heenvlucht?.airline ? getValue(heenvlucht.airline) : ''
  resolved = resolved.replace(/\{\{vlucht_heen\}\}/g, vluchtHeen)

  // Replace {{vlucht_terug}}
  // Search for 'terug' first (database format), fallback to 'terugreis' for backward compatibility
  const terugvlucht = findFlightByType(['terug', 'terugreis'])
  const vluchtTerug = terugvlucht?.airline ? getValue(terugvlucht.airline) : ''
  resolved = resolved.replace(/\{\{vlucht_terug\}\}/g, vluchtTerug)

  // Replace {{hotel_mekka}}
  const mekkaAccommodation = findAccommodationByCity(['mekka', 'makkah'])
  const hotelMekka = mekkaAccommodation?.hotel_name ? getValue(mekkaAccommodation.hotel_name) : ''
  resolved = resolved.replace(/\{\{hotel_mekka\}\}/g, hotelMekka)

  // Replace {{hotel_medina}}
  const medinaAccommodation = findAccommodationByCity(['madinah', 'medina'])
  const hotelMedina = medinaAccommodation?.hotel_name ? getValue(medinaAccommodation.hotel_name) : ''
  resolved = resolved.replace(/\{\{hotel_medina\}\}/g, hotelMedina)

  // Replace {{nachten_mekka}}
  const nachtenMekka = calculateNightsByCity(['mekka', 'makkah'])
  resolved = resolved.replace(/\{\{nachten_mekka\}\}/g, String(nachtenMekka))

  // Replace {{nachten_medina}}
  const nachtenMedina = calculateNightsByCity(['madinah', 'medina'])
  resolved = resolved.replace(/\{\{nachten_medina\}\}/g, String(nachtenMedina))

  // Helper function to format price to Dutch currency format
  const formatPrice = (price: number | string | undefined | null): string => {
    if (price === null || price === undefined) return '€ 0,00'
    
    try {
      const numPrice = typeof price === 'string' ? parseFloat(price) : price
      if (isNaN(numPrice)) return '€ 0,00'
      
      return new Intl.NumberFormat('nl-NL', {
        style: 'currency',
        currency: 'EUR'
      }).format(numPrice)
    } catch (error) {
      console.error('Error formatting price:', error)
      return '€ 0,00'
    }
  }

  // Helper function to find extra by name (case-insensitive, contains match)
  const findExtraByName = (searchTerm: string): any => {
    if (!Array.isArray(extras) || extras.length === 0) {
      console.log('findExtraByName: No extras array or empty array', { extras, extrasType: typeof extras, extrasIsArray: Array.isArray(extras) })
      return null
    }
    
    const searchTermLower = searchTerm.toLowerCase().trim()
    console.log('findExtraByName: Searching for', searchTermLower, 'in', extras.length, 'extras')
    console.log('findExtraByName: Extras structure:', extras.map((e: any, idx: number) => ({
      index: idx,
      type: typeof e,
      keys: e ? Object.keys(e) : [],
      name: e?.name,
      nameType: typeof e?.name,
      unit_price: e?.unit_price,
      unit_priceType: typeof e?.unit_price
    })))
    
    const found = extras.find((extra: any) => {
      if (!extra) {
        console.log('findExtraByName: Extra is null/undefined')
        return false
      }
      
      // Try multiple possible name fields
      const name = extra.name || extra.Name || extra.naam || ''
      if (!name) {
        console.log('findExtraByName: Extra has no name property', { extra, availableKeys: Object.keys(extra) })
        return false
      }
      
      const nameLower = String(name).toLowerCase().trim()
      const matches = nameLower.includes(searchTermLower)
      
      if (matches) {
        console.log('findExtraByName: Found match!', { 
          name, 
          nameLower,
          searchTerm: searchTermLower, 
          extra,
          unit_price: extra.unit_price,
          unit_priceType: typeof extra.unit_price
        })
      }
      
      return matches
    })
    
    if (!found) {
      console.log('findExtraByName: No match found. Available extras:', extras.map((e: any) => ({ 
        name: e?.name || e?.Name || e?.naam || 'NO_NAME',
        unit_price: e?.unit_price || e?.price || e?.prijs || 'NO_PRICE',
        allKeys: e ? Object.keys(e) : []
      })))
    }
    
    return found || null
  }

  // Replace {{prijs_extra_paspoort}}
  const paspoortExtra = findExtraByName('paspoort')
  console.log('paspoortExtra found:', paspoortExtra)
  
  // Try multiple possible price fields (price_per_person is used in frontend, unit_price in backend)
  const price = paspoortExtra?.price_per_person ?? paspoortExtra?.unit_price ?? paspoortExtra?.price ?? paspoortExtra?.prijs ?? null
  console.log('Price value:', price, 'Type:', typeof price, 'All price fields:', {
    price_per_person: paspoortExtra?.price_per_person,
    unit_price: paspoortExtra?.unit_price,
    price: paspoortExtra?.price,
    prijs: paspoortExtra?.prijs
  })
  
  const prijsPaspoort = price !== undefined && price !== null
    ? formatPrice(price)
    : '€ 0,00'
  console.log('prijsPaspoort formatted:', prijsPaspoort)
  resolved = resolved.replace(/\{\{prijs_extra_paspoort\}\}/g, prijsPaspoort)

  return resolved
}

