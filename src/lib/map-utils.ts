// ================================================================
// MAP UTILITIES — Static nearby places data for major Indian cities
// ================================================================

export interface NearbyPlace {
  name: string;
  type: string;
  lat: number;
  lng: number;
  address: string;
  phone?: string;
  rating: number;
  distance: string;
}

// ================================================================
// STATIC NEARBY PLACES DATA PER CITY
// ================================================================
const NEARBY_PLACES: Record<string, NearbyPlace[]> = {
  Bangalore: [
    // Hospitals
    { name: 'Apollo Hospital', type: 'Hospital', lat: 12.9680, lng: 77.6220, address: 'Sarjapur Road, Bangalore', phone: '+918029878787', rating: 4.3, distance: '1.2 km' },
    { name: 'Manipal Hospital', type: 'Hospital', lat: 12.9580, lng: 77.6450, address: 'Old Airport Road, Bangalore', phone: '+918025024444', rating: 4.5, distance: '2.5 km' },
    // Malls
    { name: 'Phoenix Mall of Asia', type: 'Mall', lat: 12.9698, lng: 77.7500, address: 'Whitefield, Bangalore', phone: '+918049272000', rating: 4.4, distance: '2.1 km' },
    { name: 'Forum Mall', type: 'Mall', lat: 12.9350, lng: 77.6100, address: 'Koramangala, Bangalore', rating: 4.3, distance: '3.0 km' },
    // Parks
    { name: 'Cubbon Park', type: 'Park', lat: 12.9764, lng: 77.5929, address: 'Cubbon Park, Bangalore', rating: 4.7, distance: '1.5 km' },
    { name: 'Lalbagh Botanical Garden', type: 'Park', lat: 12.9507, lng: 77.5848, address: 'Lalbagh, Bangalore', rating: 4.8, distance: '4.2 km' },
    // Metro Stations
    { name: 'MG Road Metro Station', type: 'Metro Station', lat: 12.9757, lng: 77.6063, address: 'MG Road, Bangalore', phone: '+918022554444', rating: 4.5, distance: '0.8 km' },
    { name: 'Namma Metro - Indiranagar', type: 'Metro Station', lat: 12.9784, lng: 77.6290, address: 'Indiranagar, Bangalore', rating: 4.4, distance: '0.7 km' },
    // Restaurants
    { name: 'Truffles Restaurant', type: 'Restaurant', lat: 12.9715, lng: 77.6000, address: 'Church Street, Bangalore', phone: '+918041244444', rating: 4.6, distance: '0.5 km' },
    // ATMs
    { name: 'HDFC Bank ATM', type: 'ATM', lat: 12.9810, lng: 77.6380, address: '100 Feet Road, Indiranagar', rating: 4.0, distance: '0.3 km' },
  ],
  Delhi: [
    // Hospitals
    { name: 'AIIMS Hospital', type: 'Hospital', lat: 28.5672, lng: 77.2100, address: 'Ansari Nagar, New Delhi', phone: '+911126586500', rating: 4.7, distance: '2.0 km' },
    { name: 'Fortis Hospital', type: 'Hospital', lat: 28.5310, lng: 77.1550, address: 'Vasant Kunj, New Delhi', phone: '+911142788888', rating: 4.4, distance: '5.0 km' },
    // Malls
    { name: 'Connaught Place', type: 'Mall', lat: 28.6313, lng: 77.2167, address: 'Connaught Place, New Delhi', rating: 4.5, distance: '0.5 km' },
    { name: 'Select Citywalk Mall', type: 'Mall', lat: 28.5280, lng: 77.2200, address: 'Saket, New Delhi', rating: 4.5, distance: '3.5 km' },
    // Parks
    { name: 'Central Park', type: 'Park', lat: 28.6329, lng: 77.2200, address: 'Connaught Place, New Delhi', rating: 4.3, distance: '1.5 km' },
    { name: 'Garden of Five Senses', type: 'Park', lat: 28.4997, lng: 77.1850, address: 'Saidul Ajaib, New Delhi', rating: 4.6, distance: '4.0 km' },
    // Metro Stations
    { name: 'Rajiv Chowk Metro', type: 'Metro Station', lat: 28.6315, lng: 77.2167, address: 'Connaught Place, New Delhi', phone: '+911123369090', rating: 4.6, distance: '0.5 km' },
    { name: 'Saket Metro Station', type: 'Metro Station', lat: 28.5244, lng: 77.2066, address: 'Saket, New Delhi', rating: 4.4, distance: '3.5 km' },
    // Restaurants
    { name: 'Paranthe Wali Gali', type: 'Restaurant', lat: 28.6506, lng: 77.2330, address: 'Chandni Chowk, Old Delhi', rating: 4.8, distance: '0.8 km' },
    // ATMs
    { name: 'Punjab National Bank ATM', type: 'ATM', lat: 28.6300, lng: 77.2180, address: 'Connaught Place, New Delhi', rating: 4.0, distance: '0.3 km' },
  ],
  Mumbai: [
    // Hospitals
    { name: 'Kokilaben Hospital', type: 'Hospital', lat: 19.1080, lng: 72.8280, address: 'Andheri West, Mumbai', phone: '+912230999999', rating: 4.4, distance: '1.5 km' },
    { name: 'Lilavati Hospital', type: 'Hospital', lat: 19.0596, lng: 72.8295, address: 'Bandra West, Mumbai', phone: '+912226407777', rating: 4.6, distance: '3.0 km' },
    // Malls
    { name: 'Infiniti Mall', type: 'Mall', lat: 19.1360, lng: 72.8350, address: 'Malad West, Mumbai', phone: '+912240012345', rating: 4.1, distance: '1.8 km' },
    { name: 'Phoenix Palladium', type: 'Mall', lat: 19.0095, lng: 72.8360, address: 'Lower Parel, Mumbai', rating: 4.6, distance: '6.0 km' },
    // Parks
    { name: 'Versova Beach Park', type: 'Park', lat: 19.1278, lng: 72.8100, address: 'Versova, Andheri', rating: 4.5, distance: '2.0 km' },
    { name: 'Shivaji Park', type: 'Park', lat: 19.0230, lng: 72.8400, address: 'Dadar, Mumbai', rating: 4.7, distance: '5.0 km' },
    // Metro Stations
    { name: 'Andheri Metro Station', type: 'Metro Station', lat: 19.1197, lng: 72.8464, address: 'Andheri West, Mumbai', phone: '+912226581010', rating: 4.3, distance: '1.0 km' },
    { name: 'Dadar Metro Station', type: 'Metro Station', lat: 19.0183, lng: 72.8438, address: 'Dadar, Mumbai', rating: 4.3, distance: '5.0 km' },
    // Restaurants
    { name: 'Asha Dining', type: 'Restaurant', lat: 19.1360, lng: 72.8280, address: 'Lokhandwala, Andheri', phone: '+912226281234', rating: 4.2, distance: '0.3 km' },
    // ATMs
    { name: 'SBI ATM Lokhandwala', type: 'ATM', lat: 19.1340, lng: 72.8270, address: 'Lokhandwala, Andheri', rating: 4.0, distance: '0.2 km' },
  ],
  Pune: [
    // Hospitals
    { name: 'Ruby Hall Clinic', type: 'Hospital', lat: 18.5180, lng: 73.8770, address: 'Sassoon Road, Pune', phone: '+912026612222', rating: 4.5, distance: '1.5 km' },
    { name: 'Sahyadri Hospital', type: 'Hospital', lat: 18.5160, lng: 73.8390, address: 'Deccan, Pune', phone: '+912025444555', rating: 4.4, distance: '1.8 km' },
    // Malls
    { name: 'Phoenix Marketcity', type: 'Mall', lat: 18.5630, lng: 73.9120, address: 'Viman Nagar, Pune', phone: '+912067721234', rating: 4.3, distance: '3.0 km' },
    // Parks
    { name: 'Pu. La. Deshpande Garden', type: 'Park', lat: 18.5370, lng: 73.8270, address: 'Bhamburda, Pune', rating: 4.6, distance: '2.5 km' },
    // Metro Stations
    { name: 'Shivajinagar Metro', type: 'Metro Station', lat: 18.5308, lng: 73.8474, address: 'Shivajinagar, Pune', rating: 4.3, distance: '1.2 km' },
    { name: 'Swargate Metro', type: 'Metro Station', lat: 18.5018, lng: 73.8620, address: 'Swargate, Pune', rating: 4.2, distance: '3.0 km' },
    // Restaurants
    { name: 'Bedekar Misal', type: 'Restaurant', lat: 18.5200, lng: 73.8680, address: 'Tulshibaug, Pune', phone: '+912024412345', rating: 4.7, distance: '0.8 km' },
    // ATMs
    { name: 'ICICI Bank ATM', type: 'ATM', lat: 18.5195, lng: 73.8410, address: 'FC Road, Pune', rating: 4.0, distance: '0.4 km' },
  ],
  Hyderabad: [
    // Hospitals
    { name: 'Yashoda Hospital', type: 'Hospital', lat: 17.4220, lng: 78.4670, address: 'Somajiguda, Hyderabad', phone: '+914045671234', rating: 4.3, distance: '1.0 km' },
    { name: 'KIMS Hospital', type: 'Hospital', lat: 17.4450, lng: 78.4850, address: 'Secunderabad, Hyderabad', phone: '+914027891234', rating: 4.5, distance: '3.5 km' },
    // Malls
    { name: 'Inorbit Mall', type: 'Mall', lat: 17.4435, lng: 78.3780, address: 'Madhapur, Hyderabad', phone: '+914044551234', rating: 4.2, distance: '2.5 km' },
    { name: 'GVK One Mall', type: 'Mall', lat: 17.4150, lng: 78.4500, address: 'Banjara Hills, Hyderabad', rating: 4.4, distance: '2.0 km' },
    // Parks
    { name: 'KBR National Park', type: 'Park', lat: 17.4166, lng: 78.4550, address: 'Jubilee Hills, Hyderabad', rating: 4.6, distance: '3.0 km' },
    { name: 'Lumbini Park', type: 'Park', lat: 17.4138, lng: 78.4730, address: 'Necklace Road, Hyderabad', rating: 4.5, distance: '2.5 km' },
    // Metro Stations
    { name: 'Ameerpet Metro', type: 'Metro Station', lat: 17.4370, lng: 78.4480, address: 'Ameerpet, Hyderabad', phone: '+914023311000', rating: 4.4, distance: '0.6 km' },
    { name: 'Hitech City Metro', type: 'Metro Station', lat: 17.4435, lng: 78.3772, address: 'Hitech City, Hyderabad', rating: 4.4, distance: '4.0 km' },
    // Restaurants
    { name: 'Paradise Biryani', type: 'Restaurant', lat: 17.4390, lng: 78.4920, address: 'Secunderabad, Hyderabad', phone: '+914027812345', rating: 4.7, distance: '0.4 km' },
    // ATMs
    { name: 'ICICI Bank ATM', type: 'ATM', lat: 17.4380, lng: 78.4500, address: 'Ameerpet, Hyderabad', rating: 4.0, distance: '0.2 km' },
  ],
  Chennai: [
    // Hospitals
    { name: 'Apollo Hospital', type: 'Hospital', lat: 13.0550, lng: 80.2520, address: 'Greams Road, Chennai', phone: '+914428291234', rating: 4.6, distance: '1.0 km' },
    { name: 'Fortis Malar Hospital', type: 'Hospital', lat: 13.0067, lng: 80.2572, address: 'Adyar, Chennai', phone: '+914424461234', rating: 4.4, distance: '3.5 km' },
    // Malls
    { name: 'Express Avenue Mall', type: 'Mall', lat: 13.0480, lng: 80.2620, address: 'Royapettah, Chennai', phone: '+914442221234', rating: 4.4, distance: '2.0 km' },
    { name: 'Phoenix MarketCity', type: 'Mall', lat: 12.9910, lng: 80.2200, address: 'Velachery, Chennai', rating: 4.3, distance: '5.0 km' },
    // Parks
    { name: 'Guindy National Park', type: 'Park', lat: 13.0070, lng: 80.2200, address: 'Guindy, Chennai', rating: 4.5, distance: '5.0 km' },
    { name: 'Marina Beach', type: 'Park', lat: 13.0500, lng: 80.2820, address: 'Marina Beach, Chennai', rating: 4.8, distance: '3.0 km' },
    // Metro Stations
    { name: 'Nungambakkam Metro', type: 'Metro Station', lat: 13.0569, lng: 80.2447, address: 'Nungambakkam, Chennai', rating: 4.3, distance: '0.8 km' },
    { name: 'Chennai Central Metro', type: 'Metro Station', lat: 13.0827, lng: 80.2707, address: 'Chennai Central', rating: 4.5, distance: '3.0 km' },
    // Restaurants
    { name: 'Murugan Idli Shop', type: 'Restaurant', lat: 13.0418, lng: 80.2341, address: 'T. Nagar, Chennai', phone: '+914424341234', rating: 4.7, distance: '0.5 km' },
    // ATMs
    { name: 'HDFC Bank ATM', type: 'ATM', lat: 13.0850, lng: 80.2070, address: 'Anna Nagar, Chennai', rating: 4.0, distance: '0.3 km' },
  ],
};

export function getNearbyPlaces(city: string): NearbyPlace[] {
  return NEARBY_PLACES[city] || NEARBY_PLACES['Bangalore'] || [];
}
