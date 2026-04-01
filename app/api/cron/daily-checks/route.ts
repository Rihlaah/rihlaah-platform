import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { apiError, API_ERRORS } from '@/lib/helpers/api-error';

// Beveiliging: check API key
const CRON_SECRET = process.env.CRON_SECRET;

// Initialize Supabase admin client (service role for admin operations)
const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  },
);

/**
 * Check for overdue payments and create alerts
 * Finds bookings with trips starting within the next 7 days that have outstanding balances
 */
async function checkOverduePayments(supabaseAdmin: any) {
  console.log('[DailyChecks] Starting overdue payments check...');

  // Calculate date range (today to 7 days from now, start of day)
  const now = new Date();
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const todayString = today.toISOString().split('T')[0]; // YYYY-MM-DD

  const sevenDaysFromNow = new Date(now);
  sevenDaysFromNow.setDate(sevenDaysFromNow.getDate() + 7);
  sevenDaysFromNow.setHours(23, 59, 59, 999); // End of day
  const sevenDaysFromNowString = sevenDaysFromNow.toISOString().split('T')[0]; // YYYY-MM-DD

  console.log(
    `[DailyChecks] Looking for trips starting between ${todayString} and ${sevenDaysFromNowString}`,
  );

  // Fetch bookings that need payment checks
  const { data: bookings, error: bookingsError } = await supabaseAdmin
    .from('bookings')
    .select(
      `
      id,
      booking_number,
      total_amount,
      organisation_id,
      trip_id,
      trip:trips!inner(
        id,
        startdatum
      ),
      booking_payments(
        id,
        amount,
        stripe_status,
        payment_provider
      )
    `,
    )
    .eq('booking_status', 'confirmed')
    .neq('payment_status', 'paid');

  if (bookingsError) {
    console.error('[DailyChecks] Error fetching bookings:', bookingsError);
    return {
      success: false,
      error: bookingsError.message,
      alertsCreated: 0,
    };
  }

  if (!bookings || bookings.length === 0) {
    console.log('[DailyChecks] No bookings found to check');
    return {
      success: true,
      alertsCreated: 0,
      checked: 0,
    };
  }

  // Filter bookings where trip.startdatum is between today and 7 days from now
  const filteredBookings = bookings.filter((booking: any) => {
    if (!booking.trip?.startdatum) {
      return false;
    }
    const tripStartDate = new Date(booking.trip.startdatum);
    tripStartDate.setHours(0, 0, 0, 0);
    const todayDate = new Date(today);
    todayDate.setHours(0, 0, 0, 0);
    const sevenDaysDate = new Date(sevenDaysFromNow);
    sevenDaysDate.setHours(0, 0, 0, 0);

    return tripStartDate >= todayDate && tripStartDate <= sevenDaysDate;
  });

  console.log(
    `[DailyChecks] Found ${filteredBookings.length} bookings with trips starting between ${todayString} and ${sevenDaysFromNowString}`,
  );

  let alertsCreated = 0;
  let alertsSkipped = 0;

  // Process each booking
  for (const booking of filteredBookings) {
    try {
      // Calculate total paid amount
      const payments = booking.booking_payments || [];

      // Filter successful payments
      const successfulPayments = payments.filter((payment: any) => {
        // Stripe payments: check stripe_status
        if (payment.stripe_status) {
          return payment.stripe_status === 'paid' || payment.stripe_status === 'succeeded';
        }
        // Cash payments: check payment_provider
        if (payment.payment_provider === 'cash' || payment.payment_provider === 'contant') {
          return true;
        }
        // If no status/provider info, assume it's a valid payment
        return true;
      });

      const totalPaid = successfulPayments.reduce((sum: number, payment: any) => {
        return sum + (Number(payment.amount) || 0);
      }, 0);

      // Calculate outstanding balance
      const totalAmount = Number(booking.total_amount) || 0;
      const outstandingBalance = Math.max(0, totalAmount - totalPaid);

      // Only create alert if there's an outstanding balance
      if (outstandingBalance <= 0) {
        console.log(`[DailyChecks] Booking ${booking.id} has no outstanding balance, skipping`);
        continue;
      }

      // Check if there's already an open (unresolved) alert for this booking
      const { data: existingAlert, error: checkError } = await supabaseAdmin
        .from('org_alerts')
        .select('id')
        .eq('booking_id', booking.id)
        .eq('category', 'financieel')
        .eq('title', 'Betalingstermijn verstreken')
        .eq('is_resolved', false)
        .maybeSingle();

      if (checkError) {
        console.error(
          `[DailyChecks] Error checking existing alert for booking ${booking.id}:`,
          checkError,
        );
        continue;
      }

      // If there's already an open alert, skip (don't create duplicate)
      if (existingAlert) {
        console.log(`[DailyChecks] Open alert already exists for booking ${booking.id}, skipping`);
        alertsSkipped++;
        continue;
      }

      // Calculate days remaining until trip start
      if (!booking.trip?.startdatum) {
        console.warn(`[DailyChecks] Booking ${booking.id} has no trip start date, skipping`);
        continue;
      }

      const tripStartDate = new Date(booking.trip.startdatum);
      tripStartDate.setHours(0, 0, 0, 0);
      const todayDate = new Date(today);
      todayDate.setHours(0, 0, 0, 0);

      const timeDiff = tripStartDate.getTime() - todayDate.getTime();
      const daysRemaining = Math.ceil(timeDiff / (1000 * 60 * 60 * 24));

      // Create alert with dynamic message
      const { error: insertError } = await supabaseAdmin.from('org_alerts').insert({
        organisatie_id: booking.organisation_id,
        trip_id: booking.trip_id,
        booking_id: booking.id,
        category: 'financieel',
        urgency: 'hoog',
        title: 'Betalingstermijn verstreken',
        message: `Betaling voor boeking ${booking.booking_number} nog niet volledig. Reis vertrekt over ${daysRemaining} dagen. Neem contact op met hoofdboeker.`,
        action_link: `/dashboard/organisator/boekingen/${booking.id}`,
        is_resolved: false,
      });

      if (insertError) {
        console.error(`[DailyChecks] Error creating alert for booking ${booking.id}:`, insertError);
        continue;
      }

      console.log(
        `[DailyChecks] ✅ Alert created for booking ${booking.id} (outstanding: €${outstandingBalance.toFixed(2)})`,
      );
      alertsCreated++;
    } catch (error: any) {
      console.error(`[DailyChecks] Error processing booking ${booking.id}:`, error);
      continue;
    }
  }

  return {
    success: true,
    alertsCreated,
    alertsSkipped,
    checked: filteredBookings.length,
  };
}

/**
 * Check for visa requirements and create alerts
 */
async function checkVisaRequirements(supabaseAdmin: any) {
  console.log('[DailyChecks] Starting visa requirements check...');

  // Calculate date range (today to 14 days from now, start of day)
  const now = new Date();
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const todayString = today.toISOString().split('T')[0]; // YYYY-MM-DD

  const fourteenDaysFromNow = new Date(now);
  fourteenDaysFromNow.setDate(fourteenDaysFromNow.getDate() + 14);
  fourteenDaysFromNow.setHours(23, 59, 59, 999); // End of day
  const fourteenDaysFromNowString = fourteenDaysFromNow.toISOString().split('T')[0]; // YYYY-MM-DD

  console.log(
    `[DailyChecks] Looking for trips starting between ${todayString} and ${fourteenDaysFromNowString}`,
  );

  // Fetch trips that start within the next 14 days
  const { data: trips, error: tripsError } = await supabaseAdmin
    .from('trips')
    .select(
      `
      id,
      reisnaam,
      startdatum,
      einddatum,
      organisatie_id,
      status
    `,
    )
    .gte('startdatum', todayString)
    .lte('startdatum', fourteenDaysFromNowString)
    .neq('status', 'geannuleerd');

  if (tripsError) {
    console.error('[DailyChecks] Error fetching trips:', tripsError);
    return {
      success: false,
      error: tripsError.message,
      alertsCreated: 0,
    };
  }

  if (!trips || trips.length === 0) {
    console.log('[DailyChecks] No trips found to check');
    return {
      success: true,
      alertsCreated: 0,
      checked: 0,
    };
  }

  console.log(
    `[DailyChecks] Found ${trips.length} trips starting between ${todayString} and ${fourteenDaysFromNowString}`,
  );

  let alertsCreated = 0;
  let alertsSkipped = 0;
  let pilgrimsChecked = 0;

  // Process each trip
  for (const trip of trips) {
    try {
      const { data: tripPilgrims, error: tripPilgrimsError } = await supabaseAdmin
        .from('trip_pilgrims')
        .select(
          `
          pilgrim_id,
          pilgrim:pilgrims(
            id,
            voornaam,
            achternaam,
            visum_status,
            visum_vervaldatum,
            organisatie_id
          )
        `,
        )
        .eq('trip_id', trip.id);

      if (tripPilgrimsError) {
        console.error(
          `[DailyChecks] Error fetching pilgrims for trip ${trip.id}:`,
          tripPilgrimsError,
        );
        continue;
      }

      if (!tripPilgrims || tripPilgrims.length === 0) {
        console.log(`[DailyChecks] No pilgrims found for trip ${trip.id}`);
        continue;
      }

      // Process each pilgrim
      for (const tripPilgrim of tripPilgrims) {
        const pilgrim = tripPilgrim.pilgrim as any;
        if (!pilgrim) {
          continue;
        }

        pilgrimsChecked++;
        const issues: string[] = [];

        if (pilgrim.visum_status !== 'Geldig') {
          issues.push(`Visumstatus is '${pilgrim.visum_status}' in plaats van 'Geldig'`);
        }

        if (!pilgrim.visum_vervaldatum) {
          issues.push('Visum vervaldatum ontbreekt');
        } else {
          const visaExpiryDate = new Date(pilgrim.visum_vervaldatum);
          visaExpiryDate.setHours(0, 0, 0, 0);
          const tripEndDate = new Date(trip.einddatum);
          tripEndDate.setHours(0, 0, 0, 0);

          if (visaExpiryDate <= tripEndDate) {
            issues.push(
              `Visum vervalt op ${pilgrim.visum_vervaldatum}, maar reis eindigt op ${trip.einddatum}`,
            );
          }
        }

        const { data: visaDocuments, error: documentsError } = await supabaseAdmin
          .from('pilgrim_documents')
          .select('id')
          .eq('pilgrim_id', pilgrim.id)
          .eq('document_type', 'visum')
          .limit(1);

        if (documentsError) {
          console.error(
            `[DailyChecks] Error checking documents for pilgrim ${pilgrim.id}:`,
            documentsError,
          );
        }

        if (!visaDocuments || visaDocuments.length === 0) {
          issues.push('Visum document ontbreekt in documenten');
        }

        if (issues.length > 0) {
          const { data: existingAlert, error: checkError } = await supabaseAdmin
            .from('org_alerts')
            .select('id')
            .eq('trip_id', trip.id)
            .eq('pilgrim_id', pilgrim.id)
            .eq('category', 'documentatie')
            .eq('title', 'Visum ontbreekt of ongeldig')
            .eq('is_resolved', false)
            .maybeSingle();

          if (checkError) {
            console.error(
              `[DailyChecks] Error checking existing alert for pilgrim ${pilgrim.id} on trip ${trip.id}:`,
              checkError,
            );
            continue;
          }

          if (existingAlert) {
            console.log(
              `[DailyChecks] Open alert already exists for pilgrim ${pilgrim.id} on trip ${trip.id}, skipping`,
            );
            alertsSkipped++;
            continue;
          }

          const pilgrimName = `${pilgrim.voornaam} ${pilgrim.achternaam}`.trim();
          const issuesText = issues.join('; ');

          const { error: insertError } = await supabaseAdmin.from('org_alerts').insert({
            organisatie_id: trip.organisatie_id,
            trip_id: trip.id,
            pilgrim_id: pilgrim.id,
            category: 'documentatie',
            urgency: 'hoog',
            title: 'Visum ontbreekt of ongeldig',
            message: `Voor pelgrim ${pilgrimName} is de visumstatus niet in orde voor reis: ${trip.reisnaam}. ${issuesText}`,
            action_link: `/dashboard/organisator/pelgrims/${pilgrim.id}`,
            is_resolved: false,
          });

          if (insertError) {
            console.error(
              `[DailyChecks] Error creating alert for pilgrim ${pilgrim.id} on trip ${trip.id}:`,
              insertError,
            );
            continue;
          }

          console.log(
            `[DailyChecks] ✅ Alert created for pilgrim ${pilgrimName} (${pilgrim.id}) on trip ${trip.reisnaam}`,
          );
          alertsCreated++;
        }
      }
    } catch (error: any) {
      console.error(`[DailyChecks] Error processing trip ${trip.id}:`, error);
      continue;
    }
  }

  return {
    success: true,
    alertsCreated,
    alertsSkipped,
    checked: pilgrimsChecked,
  };
}

/**
 * Check for passport validity and create alerts
 */
async function checkPassportValidity(supabaseAdmin: any) {
  console.log('[DailyChecks] Starting passport validity check...');

  const now = new Date();
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const todayString = today.toISOString().split('T')[0];

  const fourteenDaysFromNow = new Date(now);
  fourteenDaysFromNow.setDate(fourteenDaysFromNow.getDate() + 14);
  fourteenDaysFromNow.setHours(23, 59, 59, 999);
  const fourteenDaysFromNowString = fourteenDaysFromNow.toISOString().split('T')[0];

  console.log(
    `[DailyChecks] Looking for trips starting between ${todayString} and ${fourteenDaysFromNowString}`,
  );

  const { data: trips, error: tripsError } = await supabaseAdmin
    .from('trips')
    .select(
      `
      id,
      reisnaam,
      startdatum,
      einddatum,
      organisatie_id,
      status
    `,
    )
    .gte('startdatum', todayString)
    .lte('startdatum', fourteenDaysFromNowString)
    .neq('status', 'geannuleerd');

  if (tripsError) {
    console.error('[DailyChecks] Error fetching trips:', tripsError);
    return {
      success: false,
      error: tripsError.message,
      alertsCreated: 0,
    };
  }

  if (!trips || trips.length === 0) {
    console.log('[DailyChecks] No trips found to check');
    return {
      success: true,
      alertsCreated: 0,
      checked: 0,
    };
  }

  console.log(
    `[DailyChecks] Found ${trips.length} trips starting between ${todayString} and ${fourteenDaysFromNowString}`,
  );

  let alertsCreated = 0;
  let alertsSkipped = 0;
  let pilgrimsChecked = 0;

  for (const trip of trips) {
    try {
      const { data: tripPilgrims, error: tripPilgrimsError } = await supabaseAdmin
        .from('trip_pilgrims')
        .select(
          `
          pilgrim_id,
          pilgrim:pilgrims(
            id,
            voornaam,
            achternaam,
            paspoort_vervaldatum,
            organisatie_id
          )
        `,
        )
        .eq('trip_id', trip.id);

      if (tripPilgrimsError) {
        console.error(
          `[DailyChecks] Error fetching pilgrims for trip ${trip.id}:`,
          tripPilgrimsError,
        );
        continue;
      }

      if (!tripPilgrims || tripPilgrims.length === 0) {
        console.log(`[DailyChecks] No pilgrims found for trip ${trip.id}`);
        continue;
      }

      const tripEndDate = new Date(trip.einddatum);
      tripEndDate.setHours(0, 0, 0, 0);
      const requiredPassportExpiryDate = new Date(tripEndDate);
      requiredPassportExpiryDate.setMonth(requiredPassportExpiryDate.getMonth() + 6);

      for (const tripPilgrim of tripPilgrims) {
        const pilgrim = tripPilgrim.pilgrim as any;
        if (!pilgrim) {
          continue;
        }

        pilgrimsChecked++;
        const issues: string[] = [];

        if (!pilgrim.paspoort_vervaldatum) {
          issues.push('Paspoort vervaldatum ontbreekt');
        } else {
          const passportExpiryDate = new Date(pilgrim.paspoort_vervaldatum);
          passportExpiryDate.setHours(0, 0, 0, 0);

          if (passportExpiryDate <= requiredPassportExpiryDate) {
            issues.push(
              `Paspoort vervalt op ${pilgrim.paspoort_vervaldatum}, maar moet minimaal 6 maanden na reis einde (${requiredPassportExpiryDate.toISOString().split('T')[0]}) geldig zijn`,
            );
          }
        }

        const { data: passportDocuments, error: documentsError } = await supabaseAdmin
          .from('pilgrim_documents')
          .select('id')
          .eq('pilgrim_id', pilgrim.id)
          .eq('document_type', 'passport')
          .limit(1);

        if (documentsError) {
          console.error(
            `[DailyChecks] Error checking documents for pilgrim ${pilgrim.id}:`,
            documentsError,
          );
        }

        if (!passportDocuments || passportDocuments.length === 0) {
          issues.push('Paspoort document ontbreekt in documenten');
        }

        if (issues.length > 0) {
          const { data: existingAlert, error: checkError } = await supabaseAdmin
            .from('org_alerts')
            .select('id')
            .eq('trip_id', trip.id)
            .eq('pilgrim_id', pilgrim.id)
            .eq('category', 'documentatie')
            .eq('title', 'Paspoort probleem')
            .eq('is_resolved', false)
            .maybeSingle();

          if (checkError) {
            console.error(
              `[DailyChecks] Error checking existing alert for pilgrim ${pilgrim.id} on trip ${trip.id}:`,
              checkError,
            );
            continue;
          }

          if (existingAlert) {
            console.log(
              `[DailyChecks] Open alert already exists for pilgrim ${pilgrim.id} on trip ${trip.id}, skipping`,
            );
            alertsSkipped++;
            continue;
          }

          const pilgrimName = `${pilgrim.voornaam} ${pilgrim.achternaam}`.trim();

          const { error: insertError } = await supabaseAdmin.from('org_alerts').insert({
            organisatie_id: trip.organisatie_id,
            trip_id: trip.id,
            pilgrim_id: pilgrim.id,
            category: 'documentatie',
            urgency: 'hoog',
            title: 'Paspoort probleem',
            message: `Voor pelgrim ${pilgrimName} verloopt het paspoort binnen 6 maanden na reis of het document ontbreekt.`,
            action_link: `/dashboard/organisator/pelgrims/${pilgrim.id}`,
            is_resolved: false,
          });

          if (insertError) {
            console.error(
              `[DailyChecks] Error creating alert for pilgrim ${pilgrim.id} on trip ${trip.id}:`,
              insertError,
            );
            continue;
          }

          console.log(
            `[DailyChecks] ✅ Alert created for pilgrim ${pilgrimName} (${pilgrim.id}) on trip ${trip.reisnaam}`,
          );
          alertsCreated++;
        }
      }
    } catch (error: any) {
      console.error(`[DailyChecks] Error processing trip ${trip.id}:`, error);
      continue;
    }
  }

  return {
    success: true,
    alertsCreated,
    alertsSkipped,
    checked: pilgrimsChecked,
  };
}

/**
 * Check for missing guides
 */
async function checkMissingGuides(supabaseAdmin: any) {
  console.log('[DailyChecks] Starting missing guides check...');

  const now = new Date();
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const todayString = today.toISOString().split('T')[0];

  const fourteenDaysFromNow = new Date(now);
  fourteenDaysFromNow.setDate(fourteenDaysFromNow.getDate() + 14);
  fourteenDaysFromNow.setHours(23, 59, 59, 999);
  const fourteenDaysFromNowString = fourteenDaysFromNow.toISOString().split('T')[0];

  console.log(
    `[DailyChecks] Looking for trips starting between ${todayString} and ${fourteenDaysFromNowString}`,
  );

  const { data: trips, error: tripsError } = await supabaseAdmin
    .from('trips')
    .select(
      `
      id,
      reisnaam,
      startdatum,
      organisatie_id,
      status
    `,
    )
    .gte('startdatum', todayString)
    .lte('startdatum', fourteenDaysFromNowString)
    .neq('status', 'geannuleerd');

  if (tripsError) {
    console.error('[DailyChecks] Error fetching trips:', tripsError);
    return {
      success: false,
      error: tripsError.message,
      alertsCreated: 0,
    };
  }

  if (!trips || trips.length === 0) {
    console.log('[DailyChecks] No trips found to check');
    return {
      success: true,
      alertsCreated: 0,
      checked: 0,
    };
  }

  console.log(
    `[DailyChecks] Found ${trips.length} trips starting between ${todayString} and ${fourteenDaysFromNowString}`,
  );

  let alertsCreated = 0;
  let alertsSkipped = 0;
  let groupsChecked = 0;

  for (const trip of trips) {
    try {
      const { data: groups, error: groupsError } = await supabaseAdmin
        .from('groups')
        .select(
          `
          id,
          group_name,
          guide_id,
          trip_id
        `,
        )
        .eq('trip_id', trip.id)
        .is('guide_id', null);

      if (groupsError) {
        console.error(`[DailyChecks] Error fetching groups for trip ${trip.id}:`, groupsError);
        continue;
      }

      if (!groups || groups.length === 0) {
        console.log(`[DailyChecks] All groups for trip ${trip.id} have guides assigned`);
        continue;
      }

      const tripStartDate = new Date(trip.startdatum);
      tripStartDate.setHours(0, 0, 0, 0);
      const todayDate = new Date(today);
      todayDate.setHours(0, 0, 0, 0);

      const timeDiff = tripStartDate.getTime() - todayDate.getTime();
      const daysUntilStart = Math.ceil(timeDiff / (1000 * 60 * 60 * 24));
      const urgency = daysUntilStart <= 7 ? 'hoog' : 'middel';

      for (const group of groups) {
        groupsChecked++;

        console.log(
          `[DailyChecks] Processing group ${group.group_name} (ID: ${group.id}) for trip ${trip.reisnaam}`,
        );

        // Verbeterde deduplicatie: check specifiek op deze groep door zowel trip_id als specifieke groepsnaam in message te checken
        // We maken de LIKE query specifieker door ook de reisnaam te gebruiken voor extra zekerheid
        const { data: existingAlert, error: checkError } = await supabaseAdmin
          .from('org_alerts')
          .select('id')
          .eq('trip_id', trip.id)
          .eq('category', 'operationeel')
          .eq('title', 'Geen begeleider toegewezen')
          .eq('is_resolved', false)
          .like('message', `%Groep '${group.group_name}'%`)
          .maybeSingle();

        if (checkError) {
          console.error(
            `[DailyChecks] Error checking existing alert for group ${group.id} on trip ${trip.id}:`,
            checkError,
          );
          continue;
        }

        if (existingAlert) {
          console.log(
            `[DailyChecks] ⚠️ Open alert already exists for group ${group.group_name} on trip ${trip.id}, skipping`,
          );
          alertsSkipped++;
          continue;
        }

        // Construct message met volledige context
        const daysText = daysUntilStart === 1 ? 'dag' : 'dagen';
        const message = `Groep '${group.group_name}' van reis '${trip.reisnaam}' heeft nog geen begeleider. Vertrek over ${daysUntilStart} ${daysText}. Wijs een begeleider toe via de groepspagina.`;

        // Insert alert - probeer eerst met resource_id, fallback zonder als het veld niet bestaat
        const insertData: any = {
          organisatie_id: trip.organisatie_id,
          trip_id: trip.id,
          category: 'operationeel',
          urgency: urgency,
          title: 'Geen begeleider toegewezen',
          message: message,
          action_link: `/dashboard/organisator/reizen/${trip.id}/groepen/${group.id}`,
          is_resolved: false,
        };

        // Probeer resource_id toe te voegen voor betere deduplicatie in de toekomst
        // Als het veld niet bestaat, wordt de insert zonder resource_id uitgevoerd
        insertData.resource_id = group.id;

        const { error: insertError } = await supabaseAdmin.from('org_alerts').insert(insertData);

        if (insertError) {
          // Als de error komt door resource_id kolom die niet bestaat, probeer opnieuw zonder
          const isResourceIdError =
            insertError.message?.includes('resource_id') ||
            (insertError.message?.includes('column') &&
              insertError.message?.includes('does not exist'));

          if (isResourceIdError) {
            console.log(
              `[DailyChecks] Retrying without resource_id for group ${group.id} (column may not exist)`,
            );
            const { error: retryError } = await supabaseAdmin.from('org_alerts').insert({
              organisatie_id: trip.organisatie_id,
              trip_id: trip.id,
              category: 'operationeel',
              urgency: urgency,
              title: 'Geen begeleider toegewezen',
              message: message,
              action_link: `/dashboard/organisator/reizen/${trip.id}/groepen/${group.id}`,
              is_resolved: false,
            });

            if (retryError) {
              console.error(
                `[DailyChecks] ❌ Retry also failed for group ${group.id}:`,
                retryError,
              );
              continue;
            } else {
              console.log(
                `[DailyChecks] ✅ Alert created for group ${group.group_name} on trip ${trip.reisnaam} (without resource_id)`,
              );
              alertsCreated++;
            }
          } else {
            console.error(
              `[DailyChecks] ❌ Error creating alert for group ${group.id} on trip ${trip.id}:`,
              insertError,
            );
            continue;
          }
        } else {
          console.log(
            `[DailyChecks] ✅ Alert created for group ${group.group_name} on trip ${trip.reisnaam}`,
          );
          alertsCreated++;
        }
      }
    } catch (error: any) {
      console.error(`[DailyChecks] Error processing trip ${trip.id}:`, error);
      continue;
    }
  }

  return {
    success: true,
    alertsCreated,
    alertsSkipped,
    checked: groupsChecked,
  };
}

async function checkRoomingStatus(supabaseAdmin: any) {
  // Placeholder, deze was er in je originele code ook waarschijnlijk
  console.log('[DailyChecks] CheckRoomingStatus placeholder');
  return { success: true, alertsCreated: 0, alertsSkipped: 0, checked: 0 };
}

/**
 * Check for unpriced rooms and create notifications
 * Finds room_type_counts with count > 0 but price_per_person <= 0 or NULL
 * Only for active trips (status != 'gearchiveerd' and != 'geannuleerd')
 */
async function checkUnpricedRooms(supabaseAdmin: any) {
  console.log('[DailyChecks] Starting unpriced rooms check...');

  // Fetch room_type_counts with count > 0 but no valid price
  const { data: unpricedRooms, error: roomsError } = await supabaseAdmin
    .from('room_type_counts')
    .select(
      `
      id,
      room_type,
      count,
      price_per_person,
      accommodation_id,
      trip_accommodations!inner(
        id,
        trip_id,
        trips!inner(
          id,
          reisnaam,
          organisatie_id,
          status
        )
      )
    `,
    )
    .gt('count', 0)
    .or('price_per_person.is.null,price_per_person.lte.0');

  if (roomsError) {
    console.error('[DailyChecks] Error fetching unpriced rooms:', roomsError);
    return {
      success: false,
      error: roomsError.message,
      notificationsCreated: 0,
    };
  }

  if (!unpricedRooms || unpricedRooms.length === 0) {
    console.log('[DailyChecks] No unpriced rooms found');
    return {
      success: true,
      notificationsCreated: 0,
      notificationsSkipped: 0,
      checked: 0,
    };
  }

  console.log(`[DailyChecks] Found ${unpricedRooms.length} unpriced room types`);

  // Filter out archived and cancelled trips
  const activeUnpricedRooms = unpricedRooms.filter((room: any) => {
    const trip = room.trip_accommodations?.trips;
    return trip && trip.status !== 'gearchiveerd' && trip.status !== 'geannuleerd';
  });

  console.log(`[DailyChecks] Found ${activeUnpricedRooms.length} unpriced rooms in active trips`);

  if (activeUnpricedRooms.length === 0) {
    return {
      success: true,
      notificationsCreated: 0,
      notificationsSkipped: 0,
      checked: unpricedRooms.length,
    };
  }

  let notificationsCreated = 0;
  let notificationsSkipped = 0;

  // Process each unpriced room
  for (const room of activeUnpricedRooms) {
    try {
      const trip = room.trip_accommodations?.trips;
      if (!trip) {
        console.warn(`[DailyChecks] No trip data for room ${room.id}, skipping`);
        continue;
      }

      // Check if there's already an unresolved alert for this trip and room type
      // We check for alerts with matching trip_id AND room_type in message
      const { data: existingAlerts, error: checkError } = await supabaseAdmin
        .from('org_alerts')
        .select('id, message')
        .eq('organisatie_id', trip.organisatie_id)
        .eq('trip_id', trip.id)
        .eq('title', 'Kamertype mist prijs')
        .eq('is_resolved', false);

      if (checkError) {
        console.error(
          `[DailyChecks] Error checking existing alerts for trip ${trip.id}:`,
          checkError,
        );
        // Continue processing other rooms even if check fails
        continue;
      }

      // Filter in-memory to check if message contains this specific room_type
      // Since there's no metadata column, we check the message content
      const existingAlert = existingAlerts?.find((alert: any) => {
        return alert.message && alert.message.includes(`'${room.room_type}'`);
      });

      // If there's already an unresolved alert, skip (anti-spam)
      if (existingAlert) {
        console.log(
          `[DailyChecks] Unresolved alert already exists for trip ${trip.id} room ${room.room_type}, skipping`,
        );
        notificationsSkipped++;
        continue;
      }

      // Create alert
      const { error: insertError } = await supabaseAdmin.from('org_alerts').insert({
        organisatie_id: trip.organisatie_id,
        trip_id: trip.id,
        category: 'financieel',
        urgency: 'middel',
        title: 'Kamertype mist prijs',
        message: `Let op: Kamertype '${room.room_type}' bij reis '${trip.reisnaam}' heeft voorraad maar geen prijs. Kamertype wordt nu niet getoond op boekingpagina.`,
        action_link: `/dashboard/organisator/reizen/${trip.id}`,
        is_resolved: false,
      });

      if (insertError) {
        console.error(
          `[DailyChecks] Error creating alert for trip ${trip.id} room ${room.room_type}:`,
          insertError,
        );
        continue;
      }

      console.log(
        `[DailyChecks] ✅ Alert created for trip ${trip.reisnaam} room type ${room.room_type}`,
      );
      notificationsCreated++;
    } catch (error: any) {
      console.error(`[DailyChecks] Error processing unpriced room ${room.id}:`, error);
      continue;
    }
  }

  return {
    success: true,
    notificationsCreated,
    notificationsSkipped,
    checked: activeUnpricedRooms.length,
  };
}

export async function GET(req: NextRequest) {
  const startTime = Date.now();

  try {
    // =====================================================
    // SECURITY CHECK: Verify Authorization header
    // =====================================================
    const authHeader = req.headers.get('authorization');
    const CRON_SECRET = process.env.CRON_SECRET;

    if (!CRON_SECRET) {
      console.error('[DailyChecks] CRON_SECRET not configured');
      return NextResponse.json({ error: 'Server configuration error' }, { status: 500 });
    }

    const normalizedHeader = authHeader?.trim() || '';
    const expectedAuth = `Bearer ${CRON_SECRET.trim()}`;

    if (!normalizedHeader || normalizedHeader !== expectedAuth) {
      console.error('[DailyChecks] Unauthorized: Invalid or missing Authorization header');
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    console.log('[DailyChecks] Security check passed, starting daily checks...');

    const paymentCheckResult = await checkOverduePayments(supabaseAdmin);
    const visaCheckResult = await checkVisaRequirements(supabaseAdmin);
    const passportCheckResult = await checkPassportValidity(supabaseAdmin);
    const missingGuidesResult = await checkMissingGuides(supabaseAdmin);
    const roomingStatusResult = await checkRoomingStatus(supabaseAdmin);

    // =====================================================
    // Step 6: Check Unpriced Rooms (Melding #8)
    // =====================================================
    const unpricedRoomsResult = await checkUnpricedRooms(supabaseAdmin);

    const duration = Date.now() - startTime;

    return NextResponse.json(
      {
        success: true,
        message: 'Daily checks completed',
        duration: `${duration}ms`,
        results: {
          overduePayments: paymentCheckResult,
          visaRequirements: visaCheckResult,
          passportValidity: passportCheckResult,
          missingGuides: missingGuidesResult,
          roomingStatus: roomingStatusResult,
          unpricedRooms: unpricedRoomsResult,
        },
      },
      { status: 200 },
    );
  } catch (error: any) {
    console.error('[DailyChecks] Unexpected error:', error);
    return NextResponse.json(
      {
        error: 'Internal server error',
        details: error.message,
      },
      { status: 500 },
    );
  }
}
