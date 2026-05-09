import { NextRequest, NextResponse } from 'next/server';

/**
 * Geocoding API — Uses OpenStreetMap Nominatim (free, no API key needed)
 *
 * GET /api/geocode?q=Koramangala Bangalore   → forward geocode (address → lat/lng)
 * GET /api/geocode?lat=12.97&lng=77.59        → reverse geocode (lat/lng → address)
 */

const NOMINATIM_BASE = 'https://nominatim.openstreetmap.org';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const query = searchParams.get('q') || '';
    const lat = searchParams.get('lat');
    const lng = searchParams.get('lng');

    // ── Reverse Geocode: lat/lng → address ──
    if (lat && lng) {
      const latNum = parseFloat(lat);
      const lngNum = parseFloat(lng);

      if (isNaN(latNum) || isNaN(lngNum) || latNum < -90 || latNum > 90 || lngNum < -180 || lngNum > 180) {
        return NextResponse.json({ success: false, error: 'Invalid coordinates' }, { status: 400 });
      }

      const res = await fetch(
        `${NOMINATIM_BASE}/reverse?lat=${latNum}&lon=${lngNum}&format=json&zoom=18&addressdetails=1`,
        { headers: { 'User-Agent': 'StayEg-App/1.0' } }
      );

      if (!res.ok) {
        return NextResponse.json({ success: false, error: 'Geocoding service unavailable' }, { status: 503 });
      }

      const data = await res.json();

      return NextResponse.json({
        success: true,
        data: {
          display_name: data.display_name || '',
          address: {
            road: data.address?.road || '',
            neighbourhood: data.address?.neighbourhood || data.address?.suburb || '',
            city: data.address?.city || data.address?.town || data.address?.village || '',
            state: data.address?.state || '',
            postcode: data.address?.postcode || '',
            country: data.address?.country || '',
          },
          lat: parseFloat(data.lat),
          lng: parseFloat(data.lon),
        },
      });
    }

    // ── Forward Geocode: address → lat/lng ──
    if (!query.trim()) {
      return NextResponse.json({ success: false, error: 'Query parameter "q" is required' }, { status: 400 });
    }

    const countryBias = 'India';
    const searchQuery = query.includes('India') || query.includes('india') ? query : `${query}, ${countryBias}`;

    const res = await fetch(
      `${NOMINATIM_BASE}/search?q=${encodeURIComponent(searchQuery)}&format=json&limit=5&addressdetails=1&countrycodes=in`,
      { headers: { 'User-Agent': 'StayEg-App/1.0' } }
    );

    if (!res.ok) {
      return NextResponse.json({ success: false, error: 'Geocoding service unavailable' }, { status: 503 });
    }

    const results = await res.json();

    const formatted = (results || []).map((item: any) => ({
      display_name: item.display_name || '',
      lat: parseFloat(item.lat),
      lng: parseFloat(item.lon),
      type: item.type || '',
      class: item.class || '',
      address: {
        road: item.address?.road || '',
        neighbourhood: item.address?.neighbourhood || item.address?.suburb || '',
        city: item.address?.city || item.address?.town || item.address?.village || '',
        state: item.address?.state || '',
        postcode: item.address?.postcode || '',
        country: item.address?.country || '',
      },
    }));

    return NextResponse.json({ success: true, data: formatted });
  } catch (error) {
    console.error('Geocoding error:', error);
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 });
  }
}
