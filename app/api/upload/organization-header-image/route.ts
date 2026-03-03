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
    console.log('Organization header image upload API called');

    const formData = await request.formData();
    const file = formData.get('file') as File;
    const organisationId = formData.get('organisationId') as string;

    console.log('Form data received:', {
      hasFile: !!file,
      fileName: file?.name,
      fileSize: file?.size,
      organisationId,
    });

    if (!file) {
      console.error('No file provided');
      return NextResponse.json({ error: 'Geen bestand geüpload' }, { status: 400 });
    }

    if (!organisationId) {
      console.error('No organisation ID provided');
      return NextResponse.json({ error: 'Organisatie ID is vereist' }, { status: 400 });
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

    // First, get the current organization booking settings to check for existing header image
    const { data: orgSettings, error: orgSettingsFetchError } = await supabaseAdmin
      .from('organization_booking_settings')
      .select('branding_header_image_url')
      .eq('organisatie_id', organisationId)
      .maybeSingle();

    if (orgSettingsFetchError && orgSettingsFetchError.code !== 'PGRST116') {
      console.error('Error fetching organization settings:', orgSettingsFetchError);
      return NextResponse.json(
        {
          error: `Fout bij het ophalen van organisatie instellingen: ${orgSettingsFetchError.message}`,
        },
        { status: 500 },
      );
    }

    // Delete old header image from storage if it exists
    if (orgSettings?.branding_header_image_url) {
      try {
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

        const oldImagePath = extractFilePathFromUrl(
          orgSettings.branding_header_image_url,
          'organization-logos',
        );
        if (oldImagePath) {
          console.log('Deleting old organization header image from storage:', oldImagePath);
          const { error: deleteError } = await supabaseAdmin.storage
            .from('organization-logos')
            .remove([oldImagePath]);

          if (deleteError) {
            console.error('Error deleting old organization header image:', deleteError);
            // Log but continue - we'll still upload the new image
          } else {
            console.log('Successfully deleted old organization header image from storage');
          }
        }
      } catch (error) {
        console.error('Error during old image cleanup:', error);
        // Log but continue - we'll still upload the new image
      }
    }

    // Generate unique filename
    const fileExt = file.name.split('.').pop();
    const fileName = `${organisationId}_header_${Date.now()}.${fileExt}`;
    const filePath = `header-images/${fileName}`;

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
          error: `Fout bij het uploaden van de omslagfoto: ${uploadError.message}`,
        },
        { status: 500 },
      );
    }

    // Get public URL
    const { data: urlData } = supabaseAdmin.storage
      .from('organization-logos')
      .getPublicUrl(filePath);

    const publicUrl = urlData.publicUrl;

    // Update or create organization_booking_settings record with header image URL using admin client
    console.log('Updating organization booking settings with header image URL:', {
      organisationId,
      publicUrl,
    });

    const { error: upsertError } = await supabaseAdmin.from('organization_booking_settings').upsert(
      {
        organisatie_id: organisationId,
        branding_header_image_url: publicUrl,
        updated_at: new Date().toISOString(),
      },
      {
        onConflict: 'organisatie_id',
      },
    );

    console.log('Database upsert response:', { upsertError });

    if (upsertError) {
      console.error('Upsert error:', upsertError);
      // Try to clean up uploaded file
      await supabaseAdmin.storage.from('organization-logos').remove([filePath]);

      return NextResponse.json(
        {
          error: `Fout bij het opslaan van de omslagfoto URL: ${upsertError.message}`,
        },
        { status: 500 },
      );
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
