import { NextResponse } from 'next/server';

import { sendBookingConfirmation } from '@/lib/email';

import type { NextRequest} from 'next/server';

export async function GET(request: NextRequest) {
  try {
    // Hardcoded testdata
    const testData = {
      to: 'anass@rihlaah.com',
      bookingDetails: {
        customerName: 'Test Klant',
        bookingNumber: 'TEST-2025-001',
        tripName: 'Test Reis - Umrah',
        startDate: '15 maart 2025',
        endDate: '25 maart 2025',
        pilgrimCount: 2,
        totalAmount: 5000,
        depositAmount: 1500,
        outstandingAmount: 3500,
      },
      organisation: {
        name: 'Barakah Travel Test',
        email: 'info@barakahtraveltest.nl',
        phone: '020-1234567',
      },
    };

    console.log('📧 Sending test email to:', testData.to);

    const result = await sendBookingConfirmation(testData);

    if (result.success) {
      return NextResponse.json(
        {
          success: true,
          message: 'Test email sent successfully',
          data: result.data,
        },
        { status: 200 },
      );
    } else {
      return NextResponse.json(
        {
          success: false,
          message: 'Failed to send test email',
          error: result.error,
        },
        { status: 500 },
      );
    }
  } catch (error) {
    console.error('Error in test-email route:', error);
    return NextResponse.json(
      {
        success: false,
        message: 'Internal server error',
        error: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 },
    );
  }
}
