// Centralized list of airports used for both trip creation and editing
export const airports = [
  // Netherlands
  {
    value: 'Amsterdam - Amsterdam Airport Schiphol',
    label: 'Amsterdam - Amsterdam Airport Schiphol',
  },
  {
    value: 'Rotterdam - Rotterdam The Hague Airport',
    label: 'Rotterdam - Rotterdam The Hague Airport',
  },
  { value: 'Eindhoven - Eindhoven Airport', label: 'Eindhoven - Eindhoven Airport' },

  // Belgium
  { value: 'Brussels - Brussels Airport', label: 'Brussels - Brussels Airport' },
  {
    value: 'Charleroi - Brussels South Charleroi Airport',
    label: 'Charleroi - Brussels South Charleroi Airport',
  },

  // Germany
  { value: 'Düsseldorf - Düsseldorf Airport', label: 'Düsseldorf - Düsseldorf Airport' },
  { value: 'Frankfurt - Frankfurt Airport', label: 'Frankfurt - Frankfurt Airport' },
  { value: 'Cologne - Cologne Bonn Airport', label: 'Cologne - Cologne Bonn Airport' },
  { value: 'Munich - Munich Airport', label: 'Munich - Munich Airport' },
  { value: 'Hamburg - Hamburg Airport', label: 'Hamburg - Hamburg Airport' },
  { value: 'Berlin - Berlin Brandenburg Airport', label: 'Berlin - Berlin Brandenburg Airport' },

  // United Kingdom
  { value: 'London - London Heathrow Airport', label: 'London - London Heathrow Airport' },
  { value: 'London - London Gatwick Airport', label: 'London - London Gatwick Airport' },
  { value: 'London - London Stansted Airport', label: 'London - London Stansted Airport' },
  { value: 'Manchester - Manchester Airport', label: 'Manchester - Manchester Airport' },

  // France
  { value: 'Paris - Charles de Gaulle Airport', label: 'Paris - Charles de Gaulle Airport' },
  { value: 'Paris - Orly Airport', label: 'Paris - Orly Airport' },

  // Turkey
  { value: 'Istanbul - Istanbul Airport', label: 'Istanbul - Istanbul Airport' },
  { value: 'Istanbul - Sabiha Gökçen Airport', label: 'Istanbul - Sabiha Gökçen Airport' },
  { value: 'Ankara - Esenboğa Airport', label: 'Ankara - Esenboğa Airport' },

  // Saudi Arabia
  {
    value: 'Jeddah - King Abdulaziz International Airport',
    label: 'Jeddah - King Abdulaziz International Airport',
  },
  {
    value: 'Medina - Prince Mohammad Bin Abdulaziz Airport',
    label: 'Medina - Prince Mohammad Bin Abdulaziz Airport',
  },
  {
    value: 'Riyadh - King Khalid International Airport',
    label: 'Riyadh - King Khalid International Airport',
  },
  {
    value: 'Dammam - King Fahd International Airport',
    label: 'Dammam - King Fahd International Airport',
  },

  // Qatar
  { value: 'Doha - Hamad International Airport', label: 'Doha - Hamad International Airport' },

  // UAE
  { value: 'Dubai - Dubai International Airport', label: 'Dubai - Dubai International Airport' },
  {
    value: 'Abu Dhabi - Abu Dhabi International Airport',
    label: 'Abu Dhabi - Abu Dhabi International Airport',
  },
  {
    value: 'Sharjah - Sharjah International Airport',
    label: 'Sharjah - Sharjah International Airport',
  },

  // Kuwait
  {
    value: 'Kuwait City - Kuwait International Airport',
    label: 'Kuwait City - Kuwait International Airport',
  },

  // Bahrain
  {
    value: 'Manama - Bahrain International Airport',
    label: 'Manama - Bahrain International Airport',
  },

  // Oman
  {
    value: 'Muscat - Muscat International Airport',
    label: 'Muscat - Muscat International Airport',
  },

  // Egypt
  { value: 'Cairo - Cairo International Airport', label: 'Cairo - Cairo International Airport' },

  // Morocco
  {
    value: 'Casablanca - Mohammed V International Airport',
    label: 'Casablanca - Mohammed V International Airport',
  },

  // Jordan
  {
    value: 'Amman - Queen Alia International Airport',
    label: 'Amman - Queen Alia International Airport',
  },

  // Lebanon
  {
    value: 'Beirut - Beirut Rafic Hariri International Airport',
    label: 'Beirut - Beirut Rafic Hariri International Airport',
  },

  // Pakistan
  {
    value: 'Karachi - Jinnah International Airport',
    label: 'Karachi - Jinnah International Airport',
  },
  {
    value: 'Lahore - Allama Iqbal International Airport',
    label: 'Lahore - Allama Iqbal International Airport',
  },
  {
    value: 'Islamabad - Islamabad International Airport',
    label: 'Islamabad - Islamabad International Airport',
  },

  // Bangladesh
  {
    value: 'Dhaka - Hazrat Shahjalal International Airport',
    label: 'Dhaka - Hazrat Shahjalal International Airport',
  },

  // India
  {
    value: 'Mumbai - Chhatrapati Shivaji Maharaj International Airport',
    label: 'Mumbai - Chhatrapati Shivaji Maharaj International Airport',
  },
  {
    value: 'Delhi - Indira Gandhi International Airport',
    label: 'Delhi - Indira Gandhi International Airport',
  },

  // Indonesia
  {
    value: 'Jakarta - Soekarno-Hatta International Airport',
    label: 'Jakarta - Soekarno-Hatta International Airport',
  },

  // Malaysia
  {
    value: 'Kuala Lumpur - Kuala Lumpur International Airport',
    label: 'Kuala Lumpur - Kuala Lumpur International Airport',
  },

  // Singapore
  { value: 'Singapore - Singapore Changi Airport', label: 'Singapore - Singapore Changi Airport' },

  // Thailand
  { value: 'Bangkok - Suvarnabhumi Airport', label: 'Bangkok - Suvarnabhumi Airport' },

  // Philippines
  {
    value: 'Manila - Ninoy Aquino International Airport',
    label: 'Manila - Ninoy Aquino International Airport',
  },

  // Nigeria
  {
    value: 'Lagos - Murtala Muhammed International Airport',
    label: 'Lagos - Murtala Muhammed International Airport',
  },

  // Ghana
  { value: 'Accra - Kotoka International Airport', label: 'Accra - Kotoka International Airport' },

  // Kenya
  {
    value: 'Nairobi - Jomo Kenyatta International Airport',
    label: 'Nairobi - Jomo Kenyatta International Airport',
  },

  // South Africa
  {
    value: 'Johannesburg - O.R. Tambo International Airport',
    label: 'Johannesburg - O.R. Tambo International Airport',
  },
  {
    value: 'Cape Town - Cape Town International Airport',
    label: 'Cape Town - Cape Town International Airport',
  },

  // Canada
  {
    value: 'Toronto - Toronto Pearson International Airport',
    label: 'Toronto - Toronto Pearson International Airport',
  },
  {
    value: 'Vancouver - Vancouver International Airport',
    label: 'Vancouver - Vancouver International Airport',
  },

  // United States
  {
    value: 'New York - John F. Kennedy International Airport',
    label: 'New York - John F. Kennedy International Airport',
  },
  {
    value: 'Los Angeles - Los Angeles International Airport',
    label: 'Los Angeles - Los Angeles International Airport',
  },
  {
    value: "Chicago - O'Hare International Airport",
    label: "Chicago - O'Hare International Airport",
  },
  { value: 'Miami - Miami International Airport', label: 'Miami - Miami International Airport' },

  // Brazil
  {
    value: 'São Paulo - São Paulo/Guarulhos International Airport',
    label: 'São Paulo - São Paulo/Guarulhos International Airport',
  },

  // Argentina
  {
    value: 'Buenos Aires - Ministro Pistarini International Airport',
    label: 'Buenos Aires - Ministro Pistarini International Airport',
  },

  // Australia
  {
    value: 'Sydney - Sydney Kingsford Smith Airport',
    label: 'Sydney - Sydney Kingsford Smith Airport',
  },
  { value: 'Melbourne - Melbourne Airport', label: 'Melbourne - Melbourne Airport' },
];

// Airlines list
export const airlines = [
  { value: 'Saudia', label: 'Saudia' },
  { value: 'KLM Royal Dutch Airlines', label: 'KLM Royal Dutch Airlines' },
  { value: 'Turkish Airlines', label: 'Turkish Airlines' },
  { value: 'Emirates', label: 'Emirates' },
  { value: 'Qatar Airways', label: 'Qatar Airways' },
  { value: 'Etihad Airways', label: 'Etihad Airways' },
  { value: 'Pegasus Airlines', label: 'Pegasus Airlines' },
  { value: 'Corendon Airlines', label: 'Corendon Airlines' },
  { value: 'Transavia', label: 'Transavia' },
  { value: 'EasyJet', label: 'EasyJet' },
  { value: 'Ryanair', label: 'Ryanair' },
  { value: 'Lufthansa', label: 'Lufthansa' },
  { value: 'British Airways', label: 'British Airways' },
  { value: 'Air France', label: 'Air France' },
  { value: 'Swiss International Air Lines', label: 'Swiss International Air Lines' },
  { value: 'Austrian Airlines', label: 'Austrian Airlines' },
  { value: 'Brussels Airlines', label: 'Brussels Airlines' },
  { value: 'TAP Air Portugal', label: 'TAP Air Portugal' },
  { value: 'Iberia', label: 'Iberia' },
  { value: 'Alitalia', label: 'Alitalia' },
  { value: 'Kuwait Airways', label: 'Kuwait Airways' },
  { value: 'Gulf Air', label: 'Gulf Air' },
  { value: 'Oman Air', label: 'Oman Air' },
  { value: 'EgyptAir', label: 'EgyptAir' },
  { value: 'Royal Air Maroc', label: 'Royal Air Maroc' },
  { value: 'Royal Jordanian', label: 'Royal Jordanian' },
  { value: 'Middle East Airlines', label: 'Middle East Airlines' },
  { value: 'Pakistan International Airlines', label: 'Pakistan International Airlines' },
  { value: 'Biman Bangladesh Airlines', label: 'Biman Bangladesh Airlines' },
  { value: 'Air India', label: 'Air India' },
  { value: 'Garuda Indonesia', label: 'Garuda Indonesia' },
  { value: 'Malaysia Airlines', label: 'Malaysia Airlines' },
  { value: 'Singapore Airlines', label: 'Singapore Airlines' },
  { value: 'Thai Airways', label: 'Thai Airways' },
  { value: 'Philippine Airlines', label: 'Philippine Airlines' },
  { value: 'Arik Air', label: 'Arik Air' },
  { value: 'Ghana Airways', label: 'Ghana Airways' },
  { value: 'Kenya Airways', label: 'Kenya Airways' },
  { value: 'South African Airways', label: 'South African Airways' },
  { value: 'Air Canada', label: 'Air Canada' },
  { value: 'American Airlines', label: 'American Airlines' },
  { value: 'Delta Air Lines', label: 'Delta Air Lines' },
  { value: 'United Airlines', label: 'United Airlines' },
  { value: 'LATAM Airlines', label: 'LATAM Airlines' },
  { value: 'Aerolíneas Argentinas', label: 'Aerolíneas Argentinas' },
  { value: 'Qantas', label: 'Qantas' },
  { value: 'Vueling', label: 'Vueling' },
];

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
