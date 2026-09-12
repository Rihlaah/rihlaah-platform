// Cities list for accommodations
export const cities = [
  { value: 'Mekka', label: 'Mekka' },
  { value: 'Medina', label: 'Medina' },
  { value: 'Jeddah', label: 'Jeddah' },
];

// Hotels list organized by city
export const hotelsByCity = {
  Mekka: [
    {
      value: 'The Address Hotel Jabal Omar',
      label: 'The Address Hotel Jabal Omar',
    },
    { value: 'Fairmont Makkah Clock Royal Tower', label: 'Fairmont Makkah Clock Royal Tower' },
    { value: 'Swissotel Makkah', label: 'Swissotel Makkah' },
    { value: 'Raffles Makkah Palace', label: 'Raffles Makkah Palace' },
    { value: 'Conrad Makkah', label: 'Conrad Makkah' },
    { value: 'Hilton Makkah Convention Hotel', label: 'Hilton Makkah Convention Hotel' },
    { value: 'Makkah Towers by Millennium', label: 'Makkah Towers by Millennium' },
    { value: 'Pullman Zamzam Makkah', label: 'Pullman Zamzam Makkah' },
    { value: 'Hyatt Regency Makkah', label: 'Hyatt Regency Makkah' },
    { value: 'Marriott Makkah', label: 'Marriott Makkah' },
    {
      value: 'InterContinental Dar Al Tawhid Makkah',
      label: 'InterContinental Dar Al Tawhid Makkah',
    },
    { value: 'Makkah Hotel', label: 'Makkah Hotel' },
    { value: 'Makkah Millennium Hotel', label: 'Makkah Millennium Hotel' },
    { value: 'Al Kiswah Towers Hotel', label: 'Al Kiswah Towers Hotel' },
    { value: 'Al Safwah Royale Orchid', label: 'Al Safwah Royale Orchid' },
    {
      value: 'DoubleTree by Hilton Jabal Omar Makkah',
      label: 'DoubleTree by Hilton Jabal Omar Makkah',
    },
    { value: 'Makkah Hilton Tower', label: 'Makkah Hilton Tower' },
    { value: 'Makkah Marriott', label: 'Makkah Marriott' },
    { value: 'Makkah Sheraton', label: 'Makkah Sheraton' },
    { value: 'Makkah Holiday Inn', label: 'Makkah Holiday Inn' },
  ],
  Medina: [
    { value: 'Jayden Madinah', label: 'Jayden Madinah' },
    { value: 'Anwar Al Madinah Movenpick', label: 'Anwar Al Madinah Movenpick' },
    { value: 'Dar Al Hijra InterContinental', label: 'Dar Al Hijra InterContinental' },
    { value: 'Crowne Plaza Madinah', label: 'Crowne Plaza Madinah' },
    { value: 'Al Madinah Hilton', label: 'Al Madinah Hilton' },
    { value: 'Al Madinah Marriott', label: 'Al Madinah Marriott' },
    { value: 'Al Madinah Hyatt Regency', label: 'Al Madinah Hyatt Regency' },
    { value: 'Al Madinah InterContinental', label: 'Al Madinah InterContinental' },
    { value: 'Al Madinah Sheraton', label: 'Al Madinah Sheraton' },
    { value: 'Al Madinah Holiday Inn', label: 'Al Madinah Holiday Inn' },
    { value: 'Al Madinah Radisson Blu', label: 'Al Madinah Radisson Blu' },
    { value: 'Al Madinah Novotel', label: 'Al Madinah Novotel' },
    { value: 'Al Madinah Pullman', label: 'Al Madinah Pullman' },
    { value: 'Al Madinah Swissotel', label: 'Al Madinah Swissotel' },
    { value: 'Al Madinah Fairmont', label: 'Al Madinah Fairmont' },
    { value: 'Al Madinah Conrad', label: 'Al Madinah Conrad' },
    { value: 'Al Madinah Ritz Carlton', label: 'Al Madinah Ritz Carlton' },
    { value: 'Al Madinah Four Seasons', label: 'Al Madinah Four Seasons' },
    { value: 'Al Madinah Shangri-La', label: 'Al Madinah Shangri-La' },
    { value: 'Al Madinah Kempinski', label: 'Al Madinah Kempinski' },
    { value: 'Al Madinah Sofitel', label: 'Al Madinah Sofitel' },
  ],
  Jeddah: [
    { value: 'Jeddah Hilton', label: 'Jeddah Hilton' },
    { value: 'Jeddah Marriott', label: 'Jeddah Marriott' },
    { value: 'Jeddah Hyatt Regency', label: 'Jeddah Hyatt Regency' },
    { value: 'Jeddah InterContinental', label: 'Jeddah InterContinental' },
    { value: 'Jeddah Sheraton', label: 'Jeddah Sheraton' },
    { value: 'Jeddah Holiday Inn', label: 'Jeddah Holiday Inn' },
    { value: 'Jeddah Radisson Blu', label: 'Jeddah Radisson Blu' },
    { value: 'Jeddah Novotel', label: 'Jeddah Novotel' },
    { value: 'Jeddah Pullman', label: 'Jeddah Pullman' },
    { value: 'Jeddah Swissotel', label: 'Jeddah Swissotel' },
    { value: 'Jeddah Fairmont', label: 'Jeddah Fairmont' },
    { value: 'Jeddah Conrad', label: 'Jeddah Conrad' },
    { value: 'Jeddah Ritz Carlton', label: 'Jeddah Ritz Carlton' },
    { value: 'Jeddah Four Seasons', label: 'Jeddah Four Seasons' },
    { value: 'Jeddah Shangri-La', label: 'Jeddah Shangri-La' },
    { value: 'Jeddah Kempinski', label: 'Jeddah Kempinski' },
    { value: 'Jeddah Sofitel', label: 'Jeddah Sofitel' },
    { value: 'Jeddah Movenpick', label: 'Jeddah Movenpick' },
    { value: 'Jeddah Crowne Plaza', label: 'Jeddah Crowne Plaza' },
    { value: 'Jeddah Park Inn', label: 'Jeddah Park Inn' },
  ],
};

// Helper function to get hotels for a specific city
export const getHotelsForCity = (city: string) => {
  return hotelsByCity[city as keyof typeof hotelsByCity] || [];
};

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
