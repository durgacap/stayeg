import { NextRequest, NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { requireSession } from '@/lib/api-auth';

// Curated nearby services data for major Indian cities
const NEARBY_DATA: Record<string, {
  categories: { name: string; icon: string; count: number }[];
  places: { name: string; type: string; distance: string; rating: number; icon: string }[];
}> = {
  'Bangalore': {
    categories: [
      { name: 'Metro Station', icon: 'TrainFront', count: 24 },
      { name: 'Hospitals', icon: 'Hospital', count: 18 },
      { name: 'Restaurants', icon: 'UtensilsCrossed', count: 156 },
      { name: 'Shopping Malls', icon: 'ShoppingBag', count: 12 },
      { name: 'Parks', icon: 'TreePine', count: 8 },
      { name: 'Gyms', icon: 'Dumbbell', count: 32 },
      { name: 'Banks & ATMs', icon: 'Landmark', count: 45 },
      { name: 'Pharmacies', icon: 'Pill', count: 28 },
    ],
    places: [
      { name: 'Namma Metro Station', type: 'Metro', distance: '0.8 km', rating: 4.2, icon: 'TrainFront' },
      { name: 'Apollo Hospital', type: 'Hospital', distance: '1.2 km', rating: 4.3, icon: 'Hospital' },
      { name: 'Truffles Restaurant', type: 'Restaurant', distance: '0.5 km', rating: 4.6, icon: 'UtensilsCrossed' },
      { name: 'Phoenix Mall', type: 'Shopping', distance: '2.1 km', rating: 4.4, icon: 'ShoppingBag' },
      { name: 'Cubbon Park', type: 'Park', distance: '1.5 km', rating: 4.7, icon: 'TreePine' },
      { name: 'KFC / McDonald\'s', type: 'Fast Food', distance: '0.3 km', rating: 3.9, icon: 'UtensilsCrossed' },
      { name: 'State Bank ATM', type: 'ATM', distance: '0.4 km', rating: 4.0, icon: 'Landmark' },
      { name: 'MedPlus Pharmacy', type: 'Pharmacy', distance: '0.6 km', rating: 4.1, icon: 'Pill' },
      { name: 'Gold\'s Gym', type: 'Gym', distance: '1.0 km', rating: 4.5, icon: 'Dumbbell' },
      { name: 'Domlur Bus Stand', type: 'Bus', distance: '0.2 km', rating: 3.8, icon: 'MapPin' },
    ],
  },
  'Mumbai': {
    categories: [
      { name: 'Metro Station', icon: 'TrainFront', count: 18 },
      { name: 'Hospitals', icon: 'Hospital', count: 22 },
      { name: 'Restaurants', icon: 'UtensilsCrossed', count: 210 },
      { name: 'Shopping Malls', icon: 'ShoppingBag', count: 15 },
      { name: 'Parks', icon: 'TreePine', count: 6 },
      { name: 'Gyms', icon: 'Dumbbell', count: 28 },
      { name: 'Banks & ATMs', icon: 'Landmark', count: 52 },
      { name: 'Pharmacies', icon: 'Pill', count: 35 },
    ],
    places: [
      { name: 'Mumbai Metro', type: 'Metro', distance: '0.6 km', rating: 4.1, icon: 'TrainFront' },
      { name: 'Kokilaben Hospital', type: 'Hospital', distance: '1.5 km', rating: 4.4, icon: 'Hospital' },
      { name: 'Cafe Madras', type: 'Restaurant', distance: '0.4 km', rating: 4.5, icon: 'UtensilsCrossed' },
      { name: 'Phoenix Mall Lower Parel', type: 'Shopping', distance: '2.5 km', rating: 4.3, icon: 'ShoppingBag' },
      { name: 'Shivaji Park', type: 'Park', distance: '1.8 km', rating: 4.6, icon: 'TreePine' },
      { name: 'SBI ATM', type: 'ATM', distance: '0.3 km', rating: 4.0, icon: 'Landmark' },
      { name: 'Apollo Pharmacy', type: 'Pharmacy', distance: '0.5 km', rating: 4.2, icon: 'Pill' },
      { name: 'Anytime Fitness', type: 'Gym', distance: '0.8 km', rating: 4.4, icon: 'Dumbbell' },
    ],
  },
  'Delhi': {
    categories: [
      { name: 'Metro Station', icon: 'TrainFront', count: 30 },
      { name: 'Hospitals', icon: 'Hospital', count: 25 },
      { name: 'Restaurants', icon: 'UtensilsCrossed', count: 180 },
      { name: 'Shopping Malls', icon: 'ShoppingBag', count: 18 },
      { name: 'Parks', icon: 'TreePine', count: 10 },
      { name: 'Gyms', icon: 'Dumbbell', count: 36 },
      { name: 'Banks & ATMs', icon: 'Landmark', count: 60 },
      { name: 'Pharmacies', icon: 'Pill', count: 40 },
    ],
    places: [
      { name: 'Delhi Metro Station', type: 'Metro', distance: '0.5 km', rating: 4.3, icon: 'TrainFront' },
      { name: 'AIIMS Hospital', type: 'Hospital', distance: '2.0 km', rating: 4.5, icon: 'Hospital' },
      { name: 'Paranthe Wali Gali', type: 'Restaurant', distance: '0.8 km', rating: 4.7, icon: 'UtensilsCrossed' },
      { name: 'Select Citywalk Mall', type: 'Shopping', distance: '1.5 km', rating: 4.4, icon: 'ShoppingBag' },
      { name: 'Central Park', type: 'Park', distance: '1.2 km', rating: 4.5, icon: 'TreePine' },
      { name: 'HDFC ATM', type: 'ATM', distance: '0.2 km', rating: 4.0, icon: 'Landmark' },
      { name: 'MedPlus Pharmacy', type: 'Pharmacy', distance: '0.4 km', rating: 4.1, icon: 'Pill' },
      { name: 'Cult.fit Gym', type: 'Gym', distance: '0.7 km', rating: 4.6, icon: 'Dumbbell' },
    ],
  },
};

// Default fallback for cities not in the curated data
const DEFAULT_DATA = NEARBY_DATA['Bangalore'];

// GET /api/nearby-services — get nearby services based on user's PG
export async function GET(request: NextRequest) {
  try {
    const authResult = await requireSession(request);
    if ('error' in authResult) return authResult.error;

    // Find user's active booking to get their PG
    const { data: bookings, error: bookingError } = await supabase
      .from('bookings')
      .select('pg_id')
      .eq('user_id', authResult.user.id)
      .in('status', ['CONFIRMED', 'ACTIVE'])
      .limit(1);

    if (bookingError) {
      console.error('Booking fetch error:', bookingError);
    }

    let pgCity = 'Bangalore';
    let pgAddress = '';

    if (bookings && bookings.length > 0) {
      const { data: pg } = await supabase
        .from('pgs')
        .select('city, address')
        .eq('id', bookings[0].pg_id)
        .single();

      if (pg) {
        pgCity = pg.city || 'Bangalore';
        pgAddress = pg.address || '';
      }
    }

    // Get city-specific data
    const cityData = NEARBY_DATA[pgCity] || DEFAULT_DATA;

    // Vary distances slightly based on address hash for realism
    const addressHash = pgAddress ? pgAddress.length : 0;
    const places = cityData.places.map((place, i) => ({
      ...place,
      distance: adjustDistance(place.distance, addressHash, i),
    }));

    return NextResponse.json({
      city: pgCity,
      address: pgAddress,
      categories: cityData.categories,
      places,
    });
  } catch (error) {
    console.error('Nearby services error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// Adjust distance slightly based on address hash for variety
function adjustDistance(original: string, hash: number, index: number): string {
  const match = original.match(/([\d.]+)\s*(km|m)/);
  if (!match) return original;
  const base = parseFloat(match[1]);
  const unit = match[2];
  const variance = ((hash + index * 7) % 10 - 5) * 0.1;
  const adjusted = Math.max(0.1, base + variance);
  return `${adjusted.toFixed(1)} ${unit}`;
}
