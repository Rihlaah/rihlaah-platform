// Flight-route lookup data. The hardcoded airport, airline, city, and
// hotel option lists that used to live in this file have been replaced by
// database-backed reference data (see src/hooks/queries/useReferenceData.ts).

// Popular flight routes database with date-based routing
export const flightRoutes = [
  // Saudia routes - Amsterdam to Saudi Arabia (Heenvluchten)
  {
    flight_number: 'SV215',
    airline: 'Saudia',
    departure_airport: 'Amsterdam - Amsterdam Airport Schiphol',
    arrival_airport: 'Jeddah - King Abdulaziz International Airport',
    departure_time: '06:00 (CET)',
    arrival_time: '15:55 (AST)',
    flight_type: 'direct',
    direction: 'heen',
  },
  {
    flight_number: 'SV216',
    airline: 'Saudia',
    departure_airport: 'Amsterdam - Amsterdam Airport Schiphol',
    arrival_airport: 'Jeddah - King Abdulaziz International Airport',
    departure_time: '15:55 (CET)',
    arrival_time: '01:45 (AST)',
    flight_type: 'direct',
    direction: 'heen',
  },
  {
    flight_number: 'SV217',
    airline: 'Saudia',
    departure_airport: 'Amsterdam - Amsterdam Airport Schiphol',
    arrival_airport: 'Medina - Prince Mohammad Bin Abdulaziz Airport',
    departure_time: '14:30',
    flight_type: 'direct',
    direction: 'heen',
  },

  // Saudia routes - Saudi Arabia to Amsterdam (Terugvluchten)
  {
    flight_number: 'SV219',
    airline: 'Saudia',
    departure_airport: 'Medina - Prince Mohammad Bin Abdulaziz Airport',
    arrival_airport: 'Amsterdam - Amsterdam Airport Schiphol',
    departure_time: '03:30',
    flight_type: 'direct',
    direction: 'terug',
  },
  {
    flight_number: 'SV221',
    airline: 'Saudia',
    departure_airport: 'Jeddah - King Abdulaziz International Airport',
    arrival_airport: 'Amsterdam - Amsterdam Airport Schiphol',
    departure_time: '01:45',
    flight_type: 'direct',
    direction: 'terug',
  },

  // KLM routes - Amsterdam to Saudi Arabia (Heenvluchten)
  {
    flight_number: 'KL421',
    airline: 'KLM Royal Dutch Airlines',
    departure_airport: 'Amsterdam - Amsterdam Airport Schiphol',
    arrival_airport: 'Jeddah - King Abdulaziz International Airport',
    departure_time: '10:15',
    flight_type: 'direct',
    direction: 'heen',
  },
  {
    flight_number: 'KL423',
    airline: 'KLM Royal Dutch Airlines',
    departure_airport: 'Amsterdam - Amsterdam Airport Schiphol',
    arrival_airport: 'Medina - Prince Mohammad Bin Abdulaziz Airport',
    departure_time: '16:45',
    flight_type: 'direct',
    direction: 'heen',
  },

  // KLM routes - Saudi Arabia to Amsterdam (Terugvluchten)
  {
    flight_number: 'KL425',
    airline: 'KLM Royal Dutch Airlines',
    departure_airport: 'Jeddah - King Abdulaziz International Airport',
    arrival_airport: 'Amsterdam - Amsterdam Airport Schiphol',
    departure_time: '18:20',
    flight_type: 'direct',
    direction: 'terug',
  },
  {
    flight_number: 'KL427',
    airline: 'KLM Royal Dutch Airlines',
    departure_airport: 'Medina - Prince Mohammad Bin Abdulaziz Airport',
    arrival_airport: 'Amsterdam - Amsterdam Airport Schiphol',
    departure_time: '20:30',
    flight_type: 'direct',
    direction: 'terug',
  },

  // Turkish Airlines routes - Amsterdam to Istanbul (Heenvluchten)
  {
    flight_number: 'TK1951',
    airline: 'Turkish Airlines',
    departure_airport: 'Amsterdam - Amsterdam Airport Schiphol',
    arrival_airport: 'Istanbul - Istanbul Airport',
    departure_time: '08:30',
    flight_type: 'direct',
    direction: 'heen',
  },
  {
    flight_number: 'TK95',
    airline: 'Turkish Airlines',
    departure_airport: 'Amsterdam - Amsterdam Airport Schiphol',
    arrival_airport: 'Istanbul - Istanbul Airport',
    departure_time: '11:45',
    flight_type: 'direct',
    direction: 'heen',
  },
  {
    flight_number: 'TK1953',
    airline: 'Turkish Airlines',
    departure_airport: 'Istanbul - Istanbul Airport',
    arrival_airport: 'Jeddah - King Abdulaziz International Airport',
    departure_time: '22:15',
    flight_type: 'direct',
    direction: 'heen',
  },
  {
    flight_number: 'TK1955',
    airline: 'Turkish Airlines',
    departure_airport: 'Istanbul - Istanbul Airport',
    arrival_airport: 'Medina - Prince Mohammad Bin Abdulaziz Airport',
    departure_time: '23:30',
    flight_type: 'direct',
    direction: 'heen',
  },

  // Turkish Airlines routes - Istanbul to Amsterdam (Terugvluchten)
  {
    flight_number: 'TK1952',
    airline: 'Turkish Airlines',
    departure_airport: 'Istanbul - Istanbul Airport',
    arrival_airport: 'Amsterdam - Amsterdam Airport Schiphol',
    departure_time: '16:45',
    flight_type: 'direct',
    direction: 'terug',
  },
  {
    flight_number: 'TK96',
    airline: 'Turkish Airlines',
    departure_airport: 'Istanbul - Istanbul Airport',
    arrival_airport: 'Amsterdam - Amsterdam Airport Schiphol',
    departure_time: '19:20',
    flight_type: 'direct',
    direction: 'terug',
  },
  {
    flight_number: 'TK1954',
    airline: 'Turkish Airlines',
    departure_airport: 'Jeddah - King Abdulaziz International Airport',
    arrival_airport: 'Istanbul - Istanbul Airport',
    departure_time: '02:30',
    flight_type: 'direct',
    direction: 'terug',
  },
  {
    flight_number: 'TK1956',
    airline: 'Turkish Airlines',
    departure_airport: 'Medina - Prince Mohammad Bin Abdulaziz Airport',
    arrival_airport: 'Istanbul - Istanbul Airport',
    departure_time: '04:15',
    flight_type: 'direct',
    direction: 'terug',
  },

  // Transavia routes - Amsterdam to Alicante (Heenvluchten)
  {
    flight_number: 'HV6141',
    airline: 'Transavia',
    departure_airport: 'Amsterdam - Amsterdam Airport Schiphol',
    arrival_airport: 'Alicante - Alicante Airport',
    departure_time: '09:20 (CET)',
    arrival_time: '12:00 (CET)',
    flight_type: 'direct',
    direction: 'heen',
  },

  // Emirates routes - Amsterdam to Dubai (Heenvluchten)
  {
    flight_number: 'EK147',
    airline: 'Emirates',
    departure_airport: 'Amsterdam - Amsterdam Airport Schiphol',
    arrival_airport: 'Dubai - Dubai International Airport',
    departure_time: '15:20',
    flight_type: 'direct',
    direction: 'heen',
  },
  {
    flight_number: 'EK149',
    airline: 'Emirates',
    departure_airport: 'Dubai - Dubai International Airport',
    arrival_airport: 'Jeddah - King Abdulaziz International Airport',
    departure_time: '12:45',
    flight_type: 'direct',
    direction: 'heen',
  },

  // Emirates routes - Dubai to Amsterdam (Terugvluchten)
  {
    flight_number: 'EK148',
    airline: 'Emirates',
    departure_airport: 'Dubai - Dubai International Airport',
    arrival_airport: 'Amsterdam - Amsterdam Airport Schiphol',
    departure_time: '08:10',
    flight_type: 'direct',
    direction: 'terug',
  },
  {
    flight_number: 'EK150',
    airline: 'Emirates',
    departure_airport: 'Jeddah - King Abdulaziz International Airport',
    arrival_airport: 'Dubai - Dubai International Airport',
    departure_time: '19:30',
    flight_type: 'direct',
    direction: 'terug',
  },

  // Qatar Airways routes - Amsterdam to Doha (Heenvluchten)
  {
    flight_number: 'QR274',
    airline: 'Qatar Airways',
    departure_airport: 'Amsterdam - Amsterdam Airport Schiphol',
    arrival_airport: 'Doha - Hamad International Airport',
    departure_time: '13:50',
    flight_type: 'direct',
    direction: 'heen',
  },
  {
    flight_number: 'QR276',
    airline: 'Qatar Airways',
    departure_airport: 'Doha - Hamad International Airport',
    arrival_airport: 'Jeddah - King Abdulaziz International Airport',
    departure_time: '07:15',
    flight_type: 'direct',
    direction: 'heen',
  },

  // Qatar Airways routes - Doha to Amsterdam (Terugvluchten)
  {
    flight_number: 'QR275',
    airline: 'Qatar Airways',
    departure_airport: 'Doha - Hamad International Airport',
    arrival_airport: 'Amsterdam - Amsterdam Airport Schiphol',
    departure_time: '01:25',
    flight_type: 'direct',
    direction: 'terug',
  },
  {
    flight_number: 'QR277',
    airline: 'Qatar Airways',
    departure_airport: 'Jeddah - King Abdulaziz International Airport',
    arrival_airport: 'Doha - Hamad International Airport',
    departure_time: '14:40',
    flight_type: 'direct',
    direction: 'terug',
  },

  // Brussels routes - Brussels to Saudi Arabia (Heenvluchten)
  {
    flight_number: 'SV213',
    airline: 'Saudia',
    departure_airport: 'Brussels - Brussels Airport',
    arrival_airport: 'Jeddah - King Abdulaziz International Airport',
    departure_time: '11:30',
    flight_type: 'direct',
    direction: 'heen',
  },

  // Brussels routes - Saudi Arabia to Brussels (Terugvluchten)
  {
    flight_number: 'SV214',
    airline: 'Saudia',
    departure_airport: 'Jeddah - King Abdulaziz International Airport',
    arrival_airport: 'Brussels - Brussels Airport',
    departure_time: '23:15',
    flight_type: 'direct',
    direction: 'terug',
  },

  // Düsseldorf routes - Düsseldorf to Saudi Arabia (Heenvluchten)
  {
    flight_number: 'SV211',
    airline: 'Saudia',
    departure_airport: 'Düsseldorf - Düsseldorf Airport',
    arrival_airport: 'Jeddah - King Abdulaziz International Airport',
    departure_time: '09:45',
    flight_type: 'direct',
    direction: 'heen',
  },

  // Düsseldorf routes - Saudi Arabia to Düsseldorf (Terugvluchten)
  {
    flight_number: 'SV212',
    airline: 'Saudia',
    departure_airport: 'Jeddah - King Abdulaziz International Airport',
    arrival_airport: 'Düsseldorf - Düsseldorf Airport',
    departure_time: '21:30',
    flight_type: 'direct',
    direction: 'terug',
  },

  // Vueling routes - Amsterdam to Barcelona (Heenvluchten)
  {
    flight_number: 'VF4',
    airline: 'Vueling',
    departure_airport: 'Amsterdam - Amsterdam Airport Schiphol',
    arrival_airport: 'Barcelona - Barcelona Airport',
    departure_time: '07:15',
    flight_type: 'direct',
    direction: 'heen',
  },
  {
    flight_number: 'VF6',
    airline: 'Vueling',
    departure_airport: 'Amsterdam - Amsterdam Airport Schiphol',
    arrival_airport: 'Barcelona - Barcelona Airport',
    departure_time: '13:30',
    flight_type: 'direct',
    direction: 'heen',
  },
  {
    flight_number: 'VF8',
    airline: 'Vueling',
    departure_airport: 'Amsterdam - Amsterdam Airport Schiphol',
    arrival_airport: 'Barcelona - Barcelona Airport',
    departure_time: '18:45',
    flight_type: 'direct',
    direction: 'heen',
  },

  // Vueling routes - Barcelona to Amsterdam (Terugvluchten)
  {
    flight_number: 'VF5',
    airline: 'Vueling',
    departure_airport: 'Barcelona - Barcelona Airport',
    arrival_airport: 'Amsterdam - Amsterdam Airport Schiphol',
    departure_time: '10:20',
    flight_type: 'direct',
    direction: 'terug',
  },
  {
    flight_number: 'VF7',
    airline: 'Vueling',
    departure_airport: 'Barcelona - Barcelona Airport',
    arrival_airport: 'Amsterdam - Amsterdam Airport Schiphol',
    departure_time: '16:35',
    flight_type: 'direct',
    direction: 'terug',
  },
  {
    flight_number: 'VF9',
    airline: 'Vueling',
    departure_airport: 'Barcelona - Barcelona Airport',
    arrival_airport: 'Amsterdam - Amsterdam Airport Schiphol',
    departure_time: '22:00',
    flight_type: 'direct',
    direction: 'terug',
  },

  // Additional Saudia routes
  {
    flight_number: 'SV201',
    airline: 'Saudia',
    departure_airport: 'Amsterdam - Amsterdam Airport Schiphol',
    arrival_airport: 'Jeddah - King Abdulaziz International Airport',
    departure_time: '12:00',
    flight_type: 'direct',
    direction: 'heen',
  },
  {
    flight_number: 'SV203',
    airline: 'Saudia',
    departure_airport: 'Amsterdam - Amsterdam Airport Schiphol',
    arrival_airport: 'Medina - Prince Mohammad Bin Abdulaziz Airport',
    departure_time: '18:30',
    flight_type: 'direct',
    direction: 'heen',
  },
  {
    flight_number: 'SV205',
    airline: 'Saudia',
    departure_airport: 'Jeddah - King Abdulaziz International Airport',
    arrival_airport: 'Amsterdam - Amsterdam Airport Schiphol',
    departure_time: '14:15',
    flight_type: 'direct',
    direction: 'terug',
  },
  {
    flight_number: 'SV207',
    airline: 'Saudia',
    departure_airport: 'Medina - Prince Mohammad Bin Abdulaziz Airport',
    arrival_airport: 'Amsterdam - Amsterdam Airport Schiphol',
    departure_time: '20:45',
    flight_type: 'direct',
    direction: 'terug',
  },

  // Additional KLM routes
  {
    flight_number: 'KL401',
    airline: 'KLM Royal Dutch Airlines',
    departure_airport: 'Amsterdam - Amsterdam Airport Schiphol',
    arrival_airport: 'Jeddah - King Abdulaziz International Airport',
    departure_time: '14:00',
    flight_type: 'direct',
    direction: 'heen',
  },
  {
    flight_number: 'KL403',
    airline: 'KLM Royal Dutch Airlines',
    departure_airport: 'Amsterdam - Amsterdam Airport Schiphol',
    arrival_airport: 'Medina - Prince Mohammad Bin Abdulaziz Airport',
    departure_time: '20:15',
    flight_type: 'direct',
    direction: 'heen',
  },
  {
    flight_number: 'KL405',
    airline: 'KLM Royal Dutch Airlines',
    departure_airport: 'Jeddah - King Abdulaziz International Airport',
    arrival_airport: 'Amsterdam - Amsterdam Airport Schiphol',
    departure_time: '16:30',
    flight_type: 'direct',
    direction: 'terug',
  },
  {
    flight_number: 'KL407',
    airline: 'KLM Royal Dutch Airlines',
    departure_airport: 'Medina - Prince Mohammad Bin Abdulaziz Airport',
    arrival_airport: 'Amsterdam - Amsterdam Airport Schiphol',
    departure_time: '22:45',
    flight_type: 'direct',
    direction: 'terug',
  },
  {
    flight_number: 'SV215',
    airline: 'Saudia',
    departure_airport: 'Jeddah - King Abdulaziz International Airport',
    arrival_airport: 'Amsterdam - Amsterdam Airport Schiphol',
    departure_time: '08:30',
    arrival_time: '13:35',
    flight_type: 'direct',
    direction: 'terug',
  },
];

// Helper function to get flight details by flight number and direction
export const getFlightByNumber = (flightNumber: string, direction: 'heen' | 'terug' = 'heen') => {
  return (
    flightRoutes.find(
      (flight) =>
        flight.flight_number.toLowerCase() === flightNumber.toLowerCase() &&
        flight.direction === direction,
    ) || null
  );
};

const SEARCH_RESULT_LIMIT = 10;

// Helper function to search flights by partial flight number and direction
export const searchFlightsByNumber = (
  partialNumber: string,
  direction: 'heen' | 'terug' = 'heen',
) => {
  if (!partialNumber || partialNumber.length < 2) {
    return [];
  }

  return flightRoutes
    .filter(
      (flight) =>
        flight.flight_number.toLowerCase().includes(partialNumber.toLowerCase()) &&
        flight.direction === direction,
    )
    .slice(0, SEARCH_RESULT_LIMIT);
};

// Helper function to get all flights by number (both directions)
export const getAllFlightsByNumber = (flightNumber: string) => {
  return flightRoutes.filter(
    (flight) => flight.flight_number.toLowerCase() === flightNumber.toLowerCase(),
  );
};
