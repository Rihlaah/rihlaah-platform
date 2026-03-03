// Supabase Edge Function: Update Pilgrim Status Daily
// Deze functie wordt aangeroepen via cronjob om dagelijks pelgrim statussen te updaten

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    // Get environment variables
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

    if (!supabaseUrl || !supabaseServiceKey) {
      throw new Error('Missing Supabase environment variables');
    }

    // Create Supabase admin client
    const supabase = createClient(supabaseUrl, supabaseServiceKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });

    // Gebruik Europe/Amsterdam tijdzone
    const now = new Date();
    const currentDateLocal = new Date(
      now.toLocaleString('en-US', { timeZone: 'Europe/Amsterdam' }),
    );
    const currentDateString = currentDateLocal.toISOString().split('T')[0];

    console.log(`[Edge Function] Starting pilgrim status update for date: ${currentDateString}`);

    // Haal alle actieve organisaties op
    const { data: organisaties, error: orgError } = await supabase
      .from('organisaties')
      .select('id')
      .eq('status', 'actief');

    if (orgError) {
      throw new Error(`Error fetching organisations: ${orgError.message}`);
    }

    if (!organisaties || organisaties.length === 0) {
      console.log('[Edge Function] No active organisations found');
      return new Response(
        JSON.stringify({
          success: true,
          message: 'No active organisations found',
          processed: 0,
        }),
        {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          status: 200,
        },
      );
    }

    let totalProcessed = 0;
    let totalUpdated = 0;
    const errors: string[] = [];

    // Verwerk elke organisatie
    for (const org of organisaties) {
      try {
        console.log(`[Edge Function] Processing organisation: ${org.id}`);

        // Roep database functie aan om pelgrims te vinden die geupdate moeten worden
        const { data: pilgrimsToUpdate, error: functionError } = await supabase.rpc(
          'get_pilgrims_with_trip_windows',
          {
            p_organisatie_id: org.id,
            p_current_date: currentDateString,
          },
        );

        if (functionError) {
          console.error(
            `[Edge Function] Error calling get_pilgrims_with_trip_windows for org ${org.id}:`,
            functionError,
          );
          errors.push(`Org ${org.id}: ${functionError.message}`);
          continue;
        }

        if (!pilgrimsToUpdate || pilgrimsToUpdate.length === 0) {
          console.log(`[Edge Function] No pilgrims to update for organisation: ${org.id}`);
          continue;
        }

        // Update status voor elke pelgrim
        for (const pilgrim of pilgrimsToUpdate) {
          try {
            const { error: updateError } = await supabase
              .from('users')
              .update({
                status: pilgrim.moet_actief_zijn_status,
                updated_at: new Date().toISOString(),
              })
              .eq('id', pilgrim.user_id)
              .eq('organisatie_id', org.id);

            if (updateError) {
              console.error(`[Edge Function] Error updating user ${pilgrim.user_id}:`, updateError);
              errors.push(`User ${pilgrim.user_id}: ${updateError.message}`);
              continue;
            }

            // Log de update
            const { error: logError } = await supabase.from('pilgrim_status_updates_log').insert({
              user_id: pilgrim.user_id,
              organisatie_id: org.id,
              oude_status: pilgrim.huidige_status,
              nieuwe_status: pilgrim.moet_actief_zijn_status,
              reden: `Cronjob update (current_date: ${currentDateString})`,
              update_type: 'cronjob',
            });

            if (logError) {
              console.error(
                `[Edge Function] Error logging update for user ${pilgrim.user_id}:`,
                logError,
              );
            } else {
              totalUpdated++;
              console.log(
                `[Edge Function] Updated user ${pilgrim.user_id} from ${pilgrim.huidige_status} to ${pilgrim.moet_actief_zijn_status}`,
              );
            }

            totalProcessed++;
          } catch (error) {
            console.error(`[Edge Function] Error processing pilgrim ${pilgrim.user_id}:`, error);
            errors.push(`Pilgrim ${pilgrim.user_id}: ${error.message}`);
          }
        }
      } catch (error) {
        console.error(`[Edge Function] Error processing organisation ${org.id}:`, error);
        errors.push(`Org ${org.id}: ${error.message}`);
      }
    }

    const result = {
      success: true,
      message: 'Pilgrim status update completed',
      date: currentDateString,
      organisations_processed: organisaties.length,
      pilgrims_processed: totalProcessed,
      pilgrims_updated: totalUpdated,
      errors: errors.length > 0 ? errors : undefined,
    };

    console.log('[Edge Function] Completed:', result);

    return new Response(JSON.stringify(result), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 200,
    });
  } catch (error) {
    console.error('[Edge Function] Fatal error:', error);
    return new Response(
      JSON.stringify({
        success: false,
        error: error.message,
      }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 500,
      },
    );
  }
});
