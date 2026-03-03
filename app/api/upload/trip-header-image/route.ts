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
    console.log('Trip header image upload API called');

    const formData = await request.formData();
    const file = formData.get('file') as File;
    const tripId = formData.get('tripId') as string;

    console.log('Form data received:', {
      hasFile: !!file,
      fileName: file?.name,
      fileSize: file?.size,
      tripId,
    });

    if (!file) {
      console.error('No file provided');
      return NextResponse.json({ error: 'Geen bestand geüpload' }, { status: 400 });
    }

    if (!tripId) {
      console.error('No trip ID provided');
      return NextResponse.json({ error: 'Reis ID is vereist' }, { status: 400 });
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

    // First, get the current trip booking settings to check for existing header image
    const { data: tripSettings, error: tripSettingsFetchError } = await supabaseAdmin
      .from('trip_booking_settings')
      .select('modal_config_override')
      .eq('trip_id', tripId)
      .maybeSingle();

    if (tripSettingsFetchError && tripSettingsFetchError.code !== 'PGRST116') {
      console.error('Error fetching trip settings:', tripSettingsFetchError);
      return NextResponse.json(
        {
          error: `Fout bij het ophalen van reis instellingen: ${tripSettingsFetchError.message}`,
        },
        { status: 500 },
      );
    }

    // Delete old header image from storage if it exists
    const modalConfig = tripSettings?.modal_config_override as any;
    if (modalConfig?.header_image_url) {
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
          modalConfig.header_image_url,
          'organization-logos',
        );
        if (oldImagePath) {
          console.log('Deleting old trip header image from storage:', oldImagePath);
          const { error: deleteError } = await supabaseAdmin.storage
            .from('organization-logos')
            .remove([oldImagePath]);

          if (deleteError) {
            console.error('Error deleting old trip header image:', deleteError);
            // Log but continue - we'll still upload the new image
          } else {
            console.log('Successfully deleted old trip header image from storage');
          }
        }
      } catch (error) {
        console.error('Error during old image cleanup:', error);
        // Log but continue - we'll still upload the new image
      }
    }

    // Generate unique filename
    const fileExt = file.name.split('.').pop();
    const fileName = `${tripId}_header_${Date.now()}.${fileExt}`;
    const filePath = `trip-header-images/${fileName}`;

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
