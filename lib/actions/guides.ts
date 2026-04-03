'use server';

import { cookies } from 'next/headers';

import { createServerClient } from '@supabase/ssr';
import { createClient } from '@supabase/supabase-js';

import { getOrganizationBranding } from '@/lib/actions/branding';
import { sendBrandedGuideActivationEmail, sendBrandedGuideAddedEmail } from '@/lib/email';
import { hasRole } from '@/lib/helpers/role-utils';

// Admin client voor het aanmaken van users (Service Role)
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

interface CreateGuideResult {
  success: boolean;
  message: string;
  guideId?: string;
}

export async function createGuide(
  organisatieId: string,
  formData: any,
): Promise<CreateGuideResult> {
  try {
    console.log('[createGuide] Starting guide creation:', { organisatieId, email: formData.email });

    // 1. Security: Check if the caller is logged in
    const cookieStore = await cookies(); // FIX: Await cookies() voor Next.js 15

    // Client om te checken WIE het verzoek doet (leest cookies)
    const supabaseAuth = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookies: {
          getAll() {
            return cookieStore.getAll();
          },
          setAll(cookiesToSet) {
            try {
              cookiesToSet.forEach(({ name, value, options }) => {
                cookieStore.set(name, value, options);
              });
            } catch {
              // Server Actions kunnen niet altijd cookies zetten, dat is oké hier
            }
          },
        },
      },
    );

    const {
      data: { user: authUser },
      error: authError,
    } = await supabaseAuth.auth.getUser();

    if (authError || !authUser) {
      console.error('[createGuide] Auth error:', authError);
      return { success: false, message: 'Niet geautoriseerd. Log opnieuw in.' };
    }

    // 2. Fetch user data directly with Admin client to avoid RLS issues
    // We trust authUser.id because it came from the verified session above
    const { data: dbUser, error: dbError } = await supabaseAdmin
      .from('users')
      .select('*')
      .eq('auth_user_id', authUser.id)
      .single();

    if (dbError || !dbUser) {
      console.error('[createGuide] User not found in database:', dbError);
      return { success: false, message: 'Je gebruikersprofiel kon niet worden gevonden.' };
    }

    // Check if user is organisator or admin
    if (!hasRole(dbUser.role, 'organisator') && !hasRole(dbUser.role, 'admin')) {
      console.error('[createGuide] User is not an organisator or admin:', dbUser.role);
      return { success: false, message: 'Alleen organisatoren kunnen begeleiders toevoegen.' };
    }

    // Verify organisatie_id matches (unless admin)
    if (!hasRole(dbUser.role, 'admin') && dbUser.organisatie_id !== organisatieId) {
      console.error('[createGuide] Organisatie mismatch:', {
        userOrg: dbUser.organisatie_id,
        requestedOrg: organisatieId,
      });
      return {
        success: false,
        message: 'Je kunt alleen begeleiders toevoegen voor je eigen organisatie.',
      };
    }

    // 3. Auth User Check: Search for existing user by email
    let isNewUser = true;
    let shouldSendActivation = true; // Default: stuur activatie
    let authUserId: string | null = null;

    console.log('[createGuide] Checking for existing auth user with email:', formData.email);

    // Search through auth.users with pagination
    let page = 0;
    const perPage = 1000;

    while (true) {
      const { data: existingUsers, error: listError } = await supabaseAdmin.auth.admin.listUsers({
        page,
        perPage,
      });

      if (listError) {
        console.error('[createGuide] Error listing users:', listError);
        break;
      }

      const existingUser = existingUsers.users.find(
        (user) => user.email?.toLowerCase() === formData.email.toLowerCase(),
      );

      if (existingUser) {
        console.log('[createGuide] Existing auth user found:', existingUser.id);
        isNewUser = false;
        authUserId = existingUser.id;

        // CRUCIALE CHECK: Heeft deze user ooit ingelogd?
        // Als last_sign_in_at null is, is het een 'slapende' of 'mislukte' user die nog geactiveerd moet worden.
        if (existingUser.last_sign_in_at) {
          console.log('[createGuide] User has logged in before. Sending standard notification.');
          shouldSendActivation = false;
        } else {
          console.log(
            '[createGuide] User exists (Zombie/New) but never logged in. Sending activation email.',
          );
          shouldSendActivation = true;
        }
        break;
      }

      if (existingUsers.users.length < perPage) {
        break;
      }

      page++;
    }

    // 4. Auth User Create (if needed)
    if (isNewUser) {
      console.log('[createGuide] Creating new auth user');
      const randomPassword = crypto.randomUUID();

      const { data: newAuthUser, error: createError } = await supabaseAdmin.auth.admin.createUser({
        email: formData.email,
        password: randomPassword,
        email_confirm: true,
      });

      if (createError) {
        console.error('[createGuide] Error creating auth user:', createError);
        // Fallback logic for race conditions (user created just now)
        if (createError.message.includes('already exists')) {
          // ... (Bestaande fallback logica behouden indien gewenst, of simpelweg error returnen)
          return {
            success: false,
            message: 'Er bestaat al een gebruiker met dit e-mailadres (auth sync error).',
          };
        }
        return {
          success: false,
          message: `Fout bij het aanmaken van gebruiker: ${createError.message}`,
        };
      }

      if (newAuthUser?.user?.id) {
        authUserId = newAuthUser.user.id;
      } else {
        return { success: false, message: 'Geen user ID ontvangen na aanmaken van auth user.' };
      }
    }

    if (!authUserId) {
      return { success: false, message: 'Kon geen auth user ID verkrijgen.' };
    }

    // 5. DB Insert (Replaced guideService with supabaseAdmin calls)
    console.log('[createGuide] Creating/Updating user and guide in database');

    // A. Handle public.users table
    let userId = null;

    const { data: existingUser, error: fetchUserError } = await supabaseAdmin
      .from('users')
      .select('*')
      .eq('auth_user_id', authUserId)
      .eq('organisatie_id', organisatieId)
      .maybeSingle();

    if (fetchUserError) {
      throw new Error(`Fout bij controleren gebruiker: ${fetchUserError.message}`);
    }

    if (existingUser) {
      console.log('[createGuide] Updating existing user roles');
      userId = existingUser.id;
      // Voeg 'guide' role toe als die er nog niet is
      const currentRoles = existingUser.role || [];
      if (!currentRoles.includes('guide')) {
        const { error: updateError } = await supabaseAdmin
          .from('users')
          .update({ role: [...currentRoles, 'guide'] })
          .eq('id', existingUser.id);

        if (updateError) {throw new Error(`Fout bij updaten rollen: ${updateError.message}`);}
      }
    } else {
      console.log('[createGuide] Inserting new user record');
      const { data: newUser, error: insertError } = await supabaseAdmin
        .from('users')
        .insert({
          auth_user_id: authUserId,
          organisatie_id: organisatieId,
          email: formData.email,
          voornaam: formData.voornaam,
          achternaam: formData.achternaam,
          mobiel: formData.mobiel,
          role: ['guide'],
          status: 'actief',
          created_by: dbUser.id,
        })
        .select()
        .single();

      if (insertError) {throw new Error(`Fout bij aanmaken gebruiker: ${insertError.message}`);}
      userId = newUser.id;
    }

    // B. Handle public.guides table
    let guideId = null;

    const { data: existingGuide, error: fetchGuideError } = await supabaseAdmin
      .from('guides')
      .select('id')
      .eq('auth_user_id', authUserId)
      .eq('organisatie_id', organisatieId)
      .maybeSingle();

    if (fetchGuideError) {
      throw new Error(`Fout bij controleren gids: ${fetchGuideError.message}`);
    }

    const guideData: any = {
      ...formData, // Spread alle form fields (adres, etc)
      organisatie_id: organisatieId,
      auth_user_id: authUserId,
      documenten_verificatiestatus: 'pending',
      created_by: dbUser.id,
    };
    // FIX: Converteer lege strings naar null (PostgreSQL date velden accepteren geen lege strings)
    for (const key in guideData) {
      if (guideData[key] === '') {
        guideData[key] = null;
      }
    }
    // FIX: Verwijder status veld want dat hoort in users tabel, niet in guides
    if ('status' in guideData) {
      delete guideData.status;
    }
    // Verwijder profielfoto_url als die leeg is om DB defaults/nulls te respecteren
    if (!guideData.profielfoto_url) {delete guideData.profielfoto_url;}

    if (existingGuide) {
      console.log('[createGuide] Updating existing guide');
      const { error: updateGuideError } = await supabaseAdmin
        .from('guides')
        .update(guideData)
        .eq('id', existingGuide.id);

      if (updateGuideError) {throw new Error(`Fout bij updaten gids: ${updateGuideError.message}`);}
      guideId = existingGuide.id;
    } else {
      console.log('[createGuide] Inserting new guide');
      const { data: newGuide, error: insertGuideError } = await supabaseAdmin
        .from('guides')
        .insert(guideData)
        .select()
        .single();

      if (insertGuideError) {throw new Error(`Fout bij aanmaken gids: ${insertGuideError.message}`);}
      guideId = newGuide.id;
    }

    console.log('[createGuide] Database operations completed successfully');

    // Mock guideResult object voor de rest van de functie
    const guideResult = { guide: { id: guideId } };

    // 6. Branding & Emails
    const { branding } = await getOrganizationBranding(organisatieId);

    // Ophalen bedrijfsnaam
    const { data: organisatie } = await supabaseAdmin
      .from('organisaties')
      .select('bedrijfsnaam')
      .eq('id', organisatieId)
      .single();
    const organizationName = organisatie?.bedrijfsnaam || 'de organisatie';

    // 7. Email Flow (AANGEPAST)
    // Gebruik shouldSendActivation in plaats van isNewUser
    if (shouldSendActivation) {
      // Scenario A: Nieuwe of Nooit Ingelogde User -> Activatie Link
      console.log('[createGuide] Sending activation email (User is new or never logged in)');

      const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';
      // FIX: Direct naar de pagina wijzen. De client-side code daar handelt de #access_token hash af.
      // We slaan /auth/callback over omdat de server geen hashes kan lezen.
      const redirectTo = `${siteUrl}/reset-password`;

      const { data: linkData, error: linkError } = await supabaseAdmin.auth.admin.generateLink({
        type: 'recovery',
        email: formData.email,
        options: { redirectTo },
      });

      if (linkError || !linkData?.properties?.action_link) {
        console.error('[createGuide] Error generating activation link:', linkError);
        return {
          success: true,
          message: 'Begeleider aangemaakt, maar activatiemail kon niet verstuurd worden.',
          guideId: guideResult.guide.id,
        };
      }

      await sendBrandedGuideActivationEmail({
        to: formData.email,
        firstName: formData.voornaam,
        activationLink: linkData.properties.action_link,
        branding,
      });

      return {
        success: true,
        message: `Begeleider aangemaakt en activatiemail verstuurd.`,
        guideId: guideResult.guide.id,
      };
    } else {
      // Scenario B: Bestaande & Actieve Gebruiker -> Notificatie
      console.log('[createGuide] Sending notification email (User has logged in before)');

      await sendBrandedGuideAddedEmail({
        to: formData.email,
        firstName: formData.voornaam,
        organizationName,
        branding,
      });

      return {
        success: true,
        message: `Begeleider toegevoegd en geïnformeerd per e-mail.`,
        guideId: guideResult.guide.id,
      };
    }
  } catch (error: any) {
    console.error('[createGuide] Unexpected error:', error);
    return { success: false, message: error.message || 'Er is een onverwachte fout opgetreden.' };
  }
}
