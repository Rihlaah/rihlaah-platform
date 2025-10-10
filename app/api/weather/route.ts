import { NextResponse } from 'next/server'

// Coordinates for Mekka and Medina
const LOCATIONS = {
  mekka: {
    name: 'Mekka',
    latitude: 21.3891,
    longitude: 39.8579
  },
  medina: {
    name: 'Medina', 
    latitude: 24.5247,
    longitude: 39.5692
  }
}

export async function GET() {
  try {
    // Fetch weather data and Hijri date in parallel
    const [weatherData, hijriData] = await Promise.all([
      // Weather data
      Promise.all(
        Object.entries(LOCATIONS).map(async ([key, location]) => {
          try {
            const response = await fetch(
              `https://api.open-meteo.com/v1/forecast?latitude=${location.latitude}&longitude=${location.longitude}&current=temperature_2m&timezone=auto`
            )
            
            if (!response.ok) {
              throw new Error(`HTTP error! status: ${response.status}`)
            }
            
            const data = await response.json()
            
            return {
              city: location.name,
              temperature: Math.round(data.current.temperature_2m),
              time: data.current.time
            }
          } catch (error) {
            console.error(`Error fetching weather for ${location.name}:`, error)
            return {
              city: location.name,
              temperature: null,
              error: error instanceof Error ? error.message : 'Unknown error'
            }
          }
        })
      ),
      // Hijri date
      fetch('https://api.aladhan.com/v1/gToH')
        .then(response => {
          if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`)
          }
          return response.json()
        })
        .then(data => {
          const hijri = data.data.hijri
          // Extract day from date (format: "17-04-1447")
          const day = hijri.date.split('-')[0]
          return {
            date: hijri.date,
            day: day,
            weekday: hijri.weekday.en,
            month: hijri.month.en,
            year: hijri.year,
            fullDate: `${day} ${hijri.month.en} ${hijri.year} AH`
          }
        })
        .catch(error => {
          console.error('Error fetching Hijri date:', error)
          return {
            date: null,
            weekday: null,
            month: null,
            year: null,
            fullDate: null, // No fallback - let frontend handle with localStorage
            error: error instanceof Error ? error.message : 'Unknown error'
          }
        })
    ])
    
    return NextResponse.json({
      success: true,
      data: {
        weather: weatherData,
        hijri: hijriData
      }
    })
    
  } catch (error) {
    console.error('API error:', error)
    return NextResponse.json(
      { 
        success: false, 
        error: 'Failed to fetch data' 
      },
      { status: 500 }
    )
  }
}
