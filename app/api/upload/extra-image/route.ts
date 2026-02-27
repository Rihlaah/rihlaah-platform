import { NextResponse } from 'next/server';

import { createClient } from '@supabase/supabase-js';

import type { NextRequest} from 'next/server';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL as string;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY as string;
const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY as string;

const supabase = createClient(supabaseUrl, supabaseAnonKey);
const supabaseAdmin = createClient(supabaseUrl, supabaseServiceRoleKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
  },
});

export async function POST(request: NextRequest) {
  try {
    console.log('Extra image upload API called');

    const formData = await request.formData();
    const file = formData.get('file') as File;
    const organisationId = formData.get('organisationId') as string;
    const extraName = formData.get('extraName') as string;
    const tripId = formData.get('tripId') as string | null; // Optional, for trip-specific uploads

    console.log('Form data received:', {
      hasFile: !!file,
      fileName: file?.name,
      fileSize: file?.size,
      organisationId,
      extraName,
      tripId,
    });

    if (!file) {
      console.error('No file provided');
      return NextResponse.json({ error: 'Geen bestand geüpload' }, { status: 400 });
    }

    if (!organisationId) {
      console.error('No organisation ID provided');
      return NextResponse.json({ error: 'Organisatie ID is vereist' }, { status: 400 });
    }

    if (!extraName) {
      console.error('No extra name provided');
      return NextResponse.json({ error: 'Extra naam is vereist' }, { status: 400 });
    }

    // Validate file type
    const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/svg+xml'];
    if (!allowedTypes.includes(file.type)) {
      return NextResponse.json(
        {
          error: 'Alleen JPEG, PNG, WebP en SVG bestanden zijn toegestaan',
        },
        { status: 400 },
      );
    }

    // Validate file size (max 5MB)
    const maxSize = 5 * 1024 * 1024; // 5MB
    if (file.size > maxSize) {
      return NextResponse.json(
        {
          error: 'Bestand is te groot. Maximum grootte is 5MB',
        },
        { status: 400 },
      );
    }

    // Helper function to extract file path from URL
    const extractFilePathFromUrl = (url: string, bucketName: string): string | null => {
      if (!url) {return null;}
      try {
        const publicPath = `/public/${bucketName}/`;
        const publicIndex = url.indexOf(publicPath);
        if (publicIndex !== -1) {
          return url.substring(publicIndex + publicPath.length);
        }
        const bucketPath = `${bucketName}/`;
        const bucketIndex = url.indexOf(bucketPath);
        if (bucketIndex !== -1) {
          const pathAfterBucket = url.substring(bucketIndex + bucketPath.length);
          const queryIndex = pathAfterBucket.indexOf('?');
          return queryIndex !== -1 ? pathAfterBucket.substring(0, queryIndex) : pathAfterBucket;
        }
        const queryIndex = url.indexOf('?');
        return queryIndex !== -1 ? url.substring(0, queryIndex) : url;
      } catch (error) {
        console.error('Error extracting file path from URL:', error);
        return null;
      }
    };

    // If tripId is provided, check for existing image in trip settings
    if (tripId) {
      try {
        const { data: tripSettings } = await supabaseAdmin
          .from('trip_booking_settings')
          .select('extras_config_override')
          .eq('trip_id', tripId)
          .maybeSingle();

        if (tripSettings?.extras_config_override) {
          const config = tripSettings.extras_config_override as any[];
          const extraConfig = Array.isArray(config)
            ? config.find((c: any) => c.name === extraName)
            : null;

          if (extraConfig?.image_url) {
            const oldImagePath = extractFilePathFromUrl(
              extraConfig.image_url,
              'organization-logos',
            );
            if (oldImagePath) {
              console.log('Deleting old trip extra image from storage:', oldImagePath);
              const { error: deleteError } = await supabaseAdmin.storage
                .from('organization-logos')
                .remove([oldImagePath]);

              if (deleteError) {
                console.error('Error deleting old trip extra image:', deleteError);
              } else {
                console.log('Successfully deleted old trip extra image from storage');
              }
            }
          }
        }
      } catch (error) {
        console.error('Error during old image cleanup (trip):', error);
      }
    } else {
      // Check for existing image in organization settings
      try {
        const { data: orgSettings } = await supabaseAdmin
          .from('organization_booking_settings')
          .select('extras_config')
          .eq('organisatie_id', organisationId)
          .maybeSingle();

        if (orgSettings?.extras_config) {
          const config = orgSettings.extras_config as any[];
          const extraConfig = Array.isArray(config)
            ? config.find((c: any) => c.name === extraName)
            : null;

          if (extraConfig?.image_url) {
            const oldImagePath = extractFilePathFromUrl(
              extraConfig.image_url,
              'organization-logos',
            );
            if (oldImagePath) {
              console.log('Deleting old organization extra image from storage:', oldImagePath);
              const { error: deleteError } = await supabaseAdmin.storage
                .from('organization-logos')
                .remove([oldImagePath]);

              if (deleteError) {
                console.error('Error deleting old organization extra image:', deleteError);
              } else {
                console.log('Successfully deleted old organization extra image from storage');
              }
            }
          }
        }
      } catch (error) {
        console.error('Error during old image cleanup (organization):', error);
      }
    }

    // Generate unique filename
    const fileExt = file.name.split('.').pop();
    const sanitizedExtraName = extraName.replace(/[^a-zA-Z0-9]/g, '_');
    const prefix = tripId
      ? `trip_${tripId}_extra_${sanitizedExtraName}`
      : `org_${organisationId}_extra_${sanitizedExtraName}`;
    const fileName = `${prefix}_${Date.now()}.${fileExt}`;
    const filePath = `extra-images/${fileName}`;

    // Convert file to buffer
    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);

    // Upload to Supabase Storage using admin client
    console.log('Attempting to upload to Supabase Storage:', { filePath, contentType: file.type });

    const { data: uploadData, error: uploadError } = await supabaseAdmin.storage
      .from('organization-logos')
      .upload(filePath, buffer, {
        contentType: file.type,
        upsert: false,
      });

    console.log('Upload response:', { uploadData, uploadError });

    if (uploadError) {
      console.error('Upload error:', uploadError);
      return NextResponse.json(
        {
          error: `Fout bij het uploaden van de extra foto: ${uploadError.message}`,
        },
        { status: 500 },
      );
    }

    // Get public URL
    const { data: urlData } = supabaseAdmin.storage
      .from('organization-logos')
      .getPublicUrl(filePath);

    const publicUrl = urlData.publicUrl;

    // If tripId is provided, update the database directly
    if (tripId) {
      try {
        const { data: tripSettings } = await supabaseAdmin
          .from('trip_booking_settings')
          .select('extras_config_override')
          .eq('trip_id', tripId)
          .maybeSingle();

        if (tripSettings) {
          const config = (tripSettings.extras_config_override as any[]) || [];
          const updatedConfig = config.map((c: any) =>
            c.name === extraName ? { ...c, image_url: publicUrl } : c,
          );

          const { error: updateError } = await supabaseAdmin
            .from('trip_booking_settings')
            .update({
              extras_config_override: updatedConfig,
              updated_at: new Date().toISOString(),
            })
            .eq('trip_id', tripId);

          if (updateError) {
            console.error('Error updating trip booking settings with image URL:', updateError);
            // Don't fail the request, just log the error
          } else {
            console.log('Successfully updated trip booking settings with image URL');
          }
        }
      } catch (error) {
        console.error('Error updating database (trip):', error);
        // Don't fail the request, just log the error
      }
    } else {
      // For organization-level uploads, update the database directly
      try {
        const { data: orgSettings } = await supabaseAdmin
          .from('organization_booking_settings')
          .select('extras_config')
          .eq('organisatie_id', organisationId)
          .maybeSingle();

        if (orgSettings) {
          const config = (orgSettings.extras_config as any[]) || [];
          const updatedConfig = config.map((c: any) =>
            c.name === extraName ? { ...c, image_url: publicUrl } : c,
          );

          const { error: updateError } = await supabaseAdmin
            .from('organization_booking_settings')
            .update({
              extras_config: updatedConfig,
              updated_at: new Date().toISOString(),
            })
            .eq('organisatie_id', organisationId);

          if (updateError) {
            console.error(
              'Error updating organization booking settings with image URL:',
              updateError,
            );
            // Don't fail the request, just log the error
          } else {
            console.log('Successfully updated organization booking settings with image URL');
          }
        }
      } catch (error) {
        console.error('Error updating database (organization):', error);
        // Don't fail the request, just log the error
      }
    }

    return NextResponse.json({
      success: true,
      url: publicUrl,
      fileName: fileName,
    });
  } catch (error) {
    console.error('Upload error:', error);
    return NextResponse.json(
      {
        error: 'Er is een fout opgetreden bij het uploaden',
      },
      { status: 500 },
    );
  }
}
