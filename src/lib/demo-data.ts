// ============================================================================
// Demo Data — Used as fallback when Supabase tables don't exist
// ============================================================================

// ---------------------------------------------------------------------------
// Helper: Check if an error indicates a missing Supabase table
// ---------------------------------------------------------------------------
export function isTableNotFoundError(error: unknown): boolean {
  const e = error as Record<string, unknown> | null;
  const code = e?.code as string | undefined;
  const message = String(e?.message || e || '');
  return (
    code === '42P01' ||
    message.includes('does not exist') ||
    message.includes('Could not find') ||
    message.includes('relation') && message.includes('does not exist')
  );
}

// ---------------------------------------------------------------------------
// Demo Users
// ---------------------------------------------------------------------------
export const DEMO_USERS = [
  { id: 'owner-1', name: 'Rajesh Kumar', email: 'rajesh@stayeg.in', phone: '+919876543210', role: 'OWNER', gender: 'MALE', is_verified: true, avatar: 'https://api.dicebear.com/9.x/avataaars/svg?seed=Rajesh' },
  { id: 'owner-2', name: 'Priya Sharma', email: 'priya@stayeg.in', phone: '+919876543211', role: 'OWNER', gender: 'FEMALE', is_verified: true, avatar: 'https://api.dicebear.com/9.x/avataaars/svg?seed=Priya' },
  { id: 'owner-3', name: 'Amit Patel', email: 'amit@stayeg.in', phone: '+919876543212', role: 'OWNER', gender: 'MALE', is_verified: true, avatar: 'https://api.dicebear.com/9.x/avataaars/svg?seed=Amit' },
  { id: 'tenant-1', name: 'Vikram Singh', email: 'vikram@email.com', phone: '+919123456789', role: 'TENANT', gender: 'MALE', is_verified: true, avatar: 'https://api.dicebear.com/9.x/avataaars/svg?seed=Vikram' },
  { id: 'tenant-2', name: 'Ananya Reddy', email: 'ananya@email.com', phone: '+919123456790', role: 'TENANT', gender: 'FEMALE', is_verified: true, avatar: 'https://api.dicebear.com/9.x/avataaars/svg?seed=Ananya' },
  { id: 'tenant-3', name: 'Rohan Mehta', email: 'rohan@email.com', phone: '+919123456791', role: 'TENANT', gender: 'MALE', is_verified: true, avatar: 'https://api.dicebear.com/9.x/avataaars/svg?seed=Rohan' },
  { id: 'tenant-4', name: 'Sneha Joshi', email: 'sneha@email.com', phone: '+919123456792', role: 'TENANT', gender: 'FEMALE', is_verified: true, avatar: 'https://api.dicebear.com/9.x/avataaars/svg?seed=Sneha' },
  { id: 'tenant-5', name: 'Karthik Nair', email: 'karthik@email.com', phone: '+919123456793', role: 'TENANT', gender: 'MALE', is_verified: true, avatar: 'https://api.dicebear.com/9.x/avataaars/svg?seed=Karthik' },
  { id: 'tenant-6', name: 'Divya Gupta', email: 'divya@email.com', phone: '+919123456794', role: 'TENANT', gender: 'FEMALE', is_verified: true, avatar: 'https://api.dicebear.com/9.x/avataaars/svg?seed=Divya' },
  { id: 'admin-1', name: 'Admin User', email: 'admin@stayeg.in', phone: '+919999999999', role: 'ADMIN', gender: 'MALE', is_verified: true, avatar: 'https://api.dicebear.com/9.x/avataaars/svg?seed=Admin' },
];

// ---------------------------------------------------------------------------
// Demo Rooms
// ---------------------------------------------------------------------------
export const DEMO_ROOMS: Record<string, any[]> = {
  'pg-1': [
    { id: 'room-pg1-1', pg_id: 'pg-1', room_code: 'A101', room_type: 'DOUBLE', floor: 1, has_ac: true, has_attached_bath: true, beds: [
      { id: 'bed-1', room_id: 'room-pg1-1', bed_number: 1, status: 'OCCUPIED', price: 12000 },
      { id: 'bed-2', room_id: 'room-pg1-1', bed_number: 2, status: 'OCCUPIED', price: 12000 },
    ]},
    { id: 'room-pg1-2', pg_id: 'pg-1', room_code: 'A102', room_type: 'DOUBLE', floor: 1, has_ac: true, has_attached_bath: true, beds: [
      { id: 'bed-3', room_id: 'room-pg1-2', bed_number: 1, status: 'OCCUPIED', price: 12000 },
      { id: 'bed-4', room_id: 'room-pg1-2', bed_number: 2, status: 'AVAILABLE', price: 12000 },
    ]},
    { id: 'room-pg1-3', pg_id: 'pg-1', room_code: 'A201', room_type: 'TRIPLE', floor: 2, has_ac: false, has_attached_bath: false, beds: [
      { id: 'bed-5', room_id: 'room-pg1-3', bed_number: 1, status: 'AVAILABLE', price: 12000 },
      { id: 'bed-6', room_id: 'room-pg1-3', bed_number: 2, status: 'AVAILABLE', price: 12000 },
      { id: 'bed-7', room_id: 'room-pg1-3', bed_number: 3, status: 'AVAILABLE', price: 12000 },
    ]},
    { id: 'room-pg1-4', pg_id: 'pg-1', room_code: 'A202', room_type: 'SINGLE', floor: 2, has_ac: true, has_attached_bath: true, beds: [
      { id: 'bed-8', room_id: 'room-pg1-4', bed_number: 1, status: 'AVAILABLE', price: 12000 },
    ]},
    { id: 'room-pg1-5', pg_id: 'pg-1', room_code: 'A301', room_type: 'DORMITORY', floor: 3, has_ac: false, has_attached_bath: false, beds: [
      { id: 'bed-9', room_id: 'room-pg1-5', bed_number: 1, status: 'AVAILABLE', price: 12000 },
      { id: 'bed-10', room_id: 'room-pg1-5', bed_number: 2, status: 'AVAILABLE', price: 12000 },
      { id: 'bed-11', room_id: 'room-pg1-5', bed_number: 3, status: 'AVAILABLE', price: 12000 },
      { id: 'bed-12', room_id: 'room-pg1-5', bed_number: 4, status: 'AVAILABLE', price: 12000 },
      { id: 'bed-13', room_id: 'room-pg1-5', bed_number: 5, status: 'AVAILABLE', price: 12000 },
      { id: 'bed-14', room_id: 'room-pg1-5', bed_number: 6, status: 'AVAILABLE', price: 12000 },
    ]},
  ],
  'pg-2': [
    { id: 'room-pg2-1', pg_id: 'pg-2', room_code: 'B101', room_type: 'TRIPLE', floor: 1, has_ac: false, has_attached_bath: false, beds: [
      { id: 'bed-15', room_id: 'room-pg2-1', bed_number: 1, status: 'OCCUPIED', price: 8500 },
      { id: 'bed-16', room_id: 'room-pg2-1', bed_number: 2, status: 'AVAILABLE', price: 8500 },
      { id: 'bed-17', room_id: 'room-pg2-1', bed_number: 3, status: 'AVAILABLE', price: 8500 },
    ]},
    { id: 'room-pg2-2', pg_id: 'pg-2', room_code: 'B102', room_type: 'DOUBLE', floor: 1, has_ac: false, has_attached_bath: true, beds: [
      { id: 'bed-18', room_id: 'room-pg2-2', bed_number: 1, status: 'AVAILABLE', price: 8500 },
      { id: 'bed-19', room_id: 'room-pg2-2', bed_number: 2, status: 'AVAILABLE', price: 8500 },
    ]},
    { id: 'room-pg2-3', pg_id: 'pg-2', room_code: 'B201', room_type: 'DOUBLE', floor: 2, has_ac: true, has_attached_bath: true, beds: [
      { id: 'bed-20', room_id: 'room-pg2-3', bed_number: 1, status: 'AVAILABLE', price: 8500 },
      { id: 'bed-21', room_id: 'room-pg2-3', bed_number: 2, status: 'AVAILABLE', price: 8500 },
    ]},
  ],
  'pg-3': [
    { id: 'room-pg3-1', pg_id: 'pg-3', room_code: 'C101', room_type: 'DOUBLE', floor: 1, has_ac: true, has_attached_bath: true, beds: [
      { id: 'bed-22', room_id: 'room-pg3-1', bed_number: 1, status: 'OCCUPIED', price: 14000 },
      { id: 'bed-23', room_id: 'room-pg3-1', bed_number: 2, status: 'OCCUPIED', price: 14000 },
    ]},
    { id: 'room-pg3-2', pg_id: 'pg-3', room_code: 'C102', room_type: 'SINGLE', floor: 1, has_ac: true, has_attached_bath: true, beds: [
      { id: 'bed-24', room_id: 'room-pg3-2', bed_number: 1, status: 'AVAILABLE', price: 14000 },
    ]},
    { id: 'room-pg3-3', pg_id: 'pg-3', room_code: 'C201', room_type: 'DOUBLE', floor: 2, has_ac: true, has_attached_bath: true, beds: [
      { id: 'bed-25', room_id: 'room-pg3-3', bed_number: 1, status: 'AVAILABLE', price: 14000 },
      { id: 'bed-26', room_id: 'room-pg3-3', bed_number: 2, status: 'AVAILABLE', price: 14000 },
    ]},
    { id: 'room-pg3-4', pg_id: 'pg-3', room_code: 'C202', room_type: 'DOUBLE', floor: 2, has_ac: false, has_attached_bath: false, beds: [
      { id: 'bed-27', room_id: 'room-pg3-4', bed_number: 1, status: 'AVAILABLE', price: 14000 },
      { id: 'bed-28', room_id: 'room-pg3-4', bed_number: 2, status: 'AVAILABLE', price: 14000 },
    ]},
  ],
  'pg-4': [
    { id: 'room-pg4-1', pg_id: 'pg-4', room_code: 'D101', room_type: 'DOUBLE', floor: 1, has_ac: true, has_attached_bath: true, beds: [
      { id: 'bed-29', room_id: 'room-pg4-1', bed_number: 1, status: 'OCCUPIED', price: 11000 },
      { id: 'bed-30', room_id: 'room-pg4-1', bed_number: 2, status: 'AVAILABLE', price: 11000 },
    ]},
    { id: 'room-pg4-2', pg_id: 'pg-4', room_code: 'D102', room_type: 'TRIPLE', floor: 1, has_ac: false, has_attached_bath: false, beds: [
      { id: 'bed-31', room_id: 'room-pg4-2', bed_number: 1, status: 'AVAILABLE', price: 11000 },
      { id: 'bed-32', room_id: 'room-pg4-2', bed_number: 2, status: 'AVAILABLE', price: 11000 },
      { id: 'bed-33', room_id: 'room-pg4-2', bed_number: 3, status: 'AVAILABLE', price: 11000 },
    ]},
    { id: 'room-pg4-3', pg_id: 'pg-4', room_code: 'D201', room_type: 'DOUBLE', floor: 2, has_ac: true, has_attached_bath: true, beds: [
      { id: 'bed-34', room_id: 'room-pg4-3', bed_number: 1, status: 'AVAILABLE', price: 11000 },
      { id: 'bed-35', room_id: 'room-pg4-3', bed_number: 2, status: 'AVAILABLE', price: 11000 },
    ]},
    { id: 'room-pg4-4', pg_id: 'pg-4', room_code: 'D202', room_type: 'SINGLE', floor: 2, has_ac: true, has_attached_bath: true, beds: [
      { id: 'bed-36', room_id: 'room-pg4-4', bed_number: 1, status: 'AVAILABLE', price: 11000 },
    ]},
  ],
  'pg-5': [
    { id: 'room-pg5-1', pg_id: 'pg-5', room_code: 'E101', room_type: 'DORMITORY', floor: 1, has_ac: false, has_attached_bath: false, beds: [
      { id: 'bed-37', room_id: 'room-pg5-1', bed_number: 1, status: 'AVAILABLE', price: 6500 },
      { id: 'bed-38', room_id: 'room-pg5-1', bed_number: 2, status: 'AVAILABLE', price: 6500 },
      { id: 'bed-39', room_id: 'room-pg5-1', bed_number: 3, status: 'AVAILABLE', price: 6500 },
      { id: 'bed-40', room_id: 'room-pg5-1', bed_number: 4, status: 'AVAILABLE', price: 6500 },
      { id: 'bed-41', room_id: 'room-pg5-1', bed_number: 5, status: 'AVAILABLE', price: 6500 },
      { id: 'bed-42', room_id: 'room-pg5-1', bed_number: 6, status: 'AVAILABLE', price: 6500 },
    ]},
    { id: 'room-pg5-2', pg_id: 'pg-5', room_code: 'E102', room_type: 'TRIPLE', floor: 1, has_ac: false, has_attached_bath: false, beds: [
      { id: 'bed-43', room_id: 'room-pg5-2', bed_number: 1, status: 'AVAILABLE', price: 6500 },
      { id: 'bed-44', room_id: 'room-pg5-2', bed_number: 2, status: 'AVAILABLE', price: 6500 },
      { id: 'bed-45', room_id: 'room-pg5-2', bed_number: 3, status: 'AVAILABLE', price: 6500 },
    ]},
    { id: 'room-pg5-3', pg_id: 'pg-5', room_code: 'E201', room_type: 'DOUBLE', floor: 2, has_ac: false, has_attached_bath: false, beds: [
      { id: 'bed-46', room_id: 'room-pg5-3', bed_number: 1, status: 'AVAILABLE', price: 6500 },
      { id: 'bed-47', room_id: 'room-pg5-3', bed_number: 2, status: 'AVAILABLE', price: 6500 },
    ]},
    { id: 'room-pg5-4', pg_id: 'pg-5', room_code: 'E202', room_type: 'TRIPLE', floor: 2, has_ac: false, has_attached_bath: false, beds: [
      { id: 'bed-48', room_id: 'room-pg5-4', bed_number: 1, status: 'AVAILABLE', price: 6500 },
      { id: 'bed-49', room_id: 'room-pg5-4', bed_number: 2, status: 'AVAILABLE', price: 6500 },
      { id: 'bed-50', room_id: 'room-pg5-4', bed_number: 3, status: 'AVAILABLE', price: 6500 },
    ]},
  ],
  'pg-6': [
    { id: 'room-pg6-1', pg_id: 'pg-6', room_code: 'F101', room_type: 'SINGLE', floor: 1, has_ac: true, has_attached_bath: true, beds: [
      { id: 'bed-51', room_id: 'room-pg6-1', bed_number: 1, status: 'AVAILABLE', price: 15000 },
    ]},
    { id: 'room-pg6-2', pg_id: 'pg-6', room_code: 'F102', room_type: 'SINGLE', floor: 1, has_ac: true, has_attached_bath: true, beds: [
      { id: 'bed-52', room_id: 'room-pg6-2', bed_number: 1, status: 'AVAILABLE', price: 15000 },
    ]},
    { id: 'room-pg6-3', pg_id: 'pg-6', room_code: 'F201', room_type: 'DOUBLE', floor: 2, has_ac: true, has_attached_bath: true, beds: [
      { id: 'bed-53', room_id: 'room-pg6-3', bed_number: 1, status: 'AVAILABLE', price: 15000 },
      { id: 'bed-54', room_id: 'room-pg6-3', bed_number: 2, status: 'AVAILABLE', price: 15000 },
    ]},
    { id: 'room-pg6-4', pg_id: 'pg-6', room_code: 'F202', room_type: 'DOUBLE', floor: 2, has_ac: true, has_attached_bath: true, beds: [
      { id: 'bed-55', room_id: 'room-pg6-4', bed_number: 1, status: 'AVAILABLE', price: 15000 },
      { id: 'bed-56', room_id: 'room-pg6-4', bed_number: 2, status: 'AVAILABLE', price: 15000 },
    ]},
    { id: 'room-pg6-5', pg_id: 'pg-6', room_code: 'F301', room_type: 'DORMITORY', floor: 3, has_ac: false, has_attached_bath: false, beds: [
      { id: 'bed-57', room_id: 'room-pg6-5', bed_number: 1, status: 'AVAILABLE', price: 15000 },
      { id: 'bed-58', room_id: 'room-pg6-5', bed_number: 2, status: 'AVAILABLE', price: 15000 },
      { id: 'bed-59', room_id: 'room-pg6-5', bed_number: 3, status: 'AVAILABLE', price: 15000 },
      { id: 'bed-60', room_id: 'room-pg6-5', bed_number: 4, status: 'AVAILABLE', price: 15000 },
      { id: 'bed-61', room_id: 'room-pg6-5', bed_number: 5, status: 'AVAILABLE', price: 15000 },
      { id: 'bed-62', room_id: 'room-pg6-5', bed_number: 6, status: 'AVAILABLE', price: 15000 },
    ]},
    { id: 'room-pg6-6', pg_id: 'pg-6', room_code: 'F302', room_type: 'SINGLE', floor: 3, has_ac: true, has_attached_bath: true, beds: [
      { id: 'bed-63', room_id: 'room-pg6-6', bed_number: 1, status: 'AVAILABLE', price: 15000 },
    ]},
  ],
};

// ---------------------------------------------------------------------------
// Demo PGs — pre-formatted the way the GET /api/pgs endpoint returns them
// ---------------------------------------------------------------------------
export function getDemoPGs(options?: { ownerId?: string; gender?: string; query?: string; minPrice?: number; maxPrice?: number; city?: string; amenities?: string[] }) {
  const opts = { gender: '', query: '', minPrice: 0, maxPrice: 999999, city: 'Bangalore', amenities: [] as string[], ...options };

  const ownerMap: Record<string, any> = {
    'owner-1': { id: 'owner-1', name: 'Rajesh Kumar', phone: '+919876543210', avatar: 'https://api.dicebear.com/9.x/avataaars/svg?seed=Rajesh' },
    'owner-2': { id: 'owner-2', name: 'Priya Sharma', phone: '+919876543211', avatar: 'https://api.dicebear.com/9.x/avataaars/svg?seed=Priya' },
    'owner-3': { id: 'owner-3', name: 'Amit Patel', phone: '+919876543212', avatar: 'https://api.dicebear.com/9.x/avataaars/svg?seed=Amit' },
  };

  const rawPGs = [
    { id: 'pg-1', name: 'Sunrise PG - Koramangala', owner_id: 'owner-1', description: 'Premium PG accommodation in the heart of Koramangala with modern amenities. Walking distance to major IT parks, restaurants, and metro station. Fully furnished rooms with 24/7 security and high-speed WiFi.', address: '123, 4th Cross, Koramangala 4th Block', city: 'Bangalore', lat: 12.9352, lng: 77.6245, gender: 'UNISEX', price: 12000, security_deposit: 24000, amenities: 'wifi,ac,food,laundry,parking,cctv,power_backup,water_heater,study_table,housekeeping', images: 'https://images.unsplash.com/photo-1522771739844-6a9f6d5f14af?w=600&h=400&fit=crop,https://images.unsplash.com/photo-1560448204-e02f11c3d0e2?w=600&h=400&fit=crop,https://images.unsplash.com/photo-1555854877-bab0e564b8d5?w=600&h=400&fit=crop', rating: 4.5, total_reviews: 128, status: 'APPROVED', is_verified: true, created_at: '2025-06-15T10:00:00Z' },
    { id: 'pg-2', name: 'Green Valley PG - HSR Layout', owner_id: 'owner-1', description: 'Peaceful PG surrounded by greenery in HSR Layout. Homely food, clean rooms, and friendly atmosphere. Perfect for students and working professionals.', address: '45, 27th Main, HSR Layout Sector 2', city: 'Bangalore', lat: 12.9116, lng: 77.6389, gender: 'MALE', price: 8500, security_deposit: 17000, amenities: 'wifi,food,laundry,cctv,power_backup,study_table,common_room,tv', images: 'https://images.unsplash.com/photo-1505693416388-ac5ce068fe85?w=600&h=400&fit=crop,https://images.unsplash.com/photo-1578683010236-d716f9a3f461?w=600&h=400&fit=crop', rating: 4.2, total_reviews: 89, status: 'APPROVED', is_verified: true, created_at: '2025-07-01T10:00:00Z' },
    { id: 'pg-3', name: 'Ladies Paradise PG - Indiranagar', owner_id: 'owner-2', description: 'Safe and secure PG exclusively for women in Indiranagar. Close to metro and shopping areas. Includes meals, laundry, and 24/7 CCTV surveillance.', address: '78, 100 Feet Road, Indiranagar', city: 'Bangalore', lat: 12.9784, lng: 77.6408, gender: 'FEMALE', price: 14000, security_deposit: 28000, amenities: 'wifi,ac,food,laundry,cctv,power_backup,water_heater,wardrobe,housekeeping,gym', images: 'https://images.unsplash.com/photo-1554995207-c18c203602cb?w=600&h=400&fit=crop,https://images.unsplash.com/photo-1631049307264-da0ec9d70304?w=600&h=400&fit=crop', rating: 4.8, total_reviews: 156, status: 'APPROVED', is_verified: true, created_at: '2025-07-15T10:00:00Z' },
    { id: 'pg-4', name: 'Tech Hub PG - Whitefield', owner_id: 'owner-2', description: 'Modern co-living space near ITPL Whitefield. Ideal for tech professionals. Fully equipped with gym, common room, and high-speed internet.', address: '56, ITPL Main Road, Whitefield', city: 'Bangalore', lat: 12.9698, lng: 77.7500, gender: 'UNISEX', price: 11000, security_deposit: 22000, amenities: 'wifi,ac,food,laundry,parking,gym,cctv,power_backup,common_room,tv,refrigerator', images: 'https://images.unsplash.com/photo-1560185127-6ed189bf02f4?w=600&h=400&fit=crop,https://images.unsplash.com/photo-1522771739844-6a9f6d5f14af?w=600&h=400&fit=crop', rating: 4.3, total_reviews: 95, status: 'APPROVED', is_verified: true, created_at: '2025-08-01T10:00:00Z' },
    { id: 'pg-5', name: 'Budget Bliss PG - Marathahalli', owner_id: 'owner-3', description: 'Affordable PG with all basic amenities. Located on the Marathahalli-Sarjapur road with excellent connectivity to IT hubs.', address: '23, Marathahalli Main Road', city: 'Bangalore', lat: 12.9591, lng: 77.6974, gender: 'MALE', price: 6500, security_deposit: 13000, amenities: 'wifi,food,laundry,power_backup,study_table', images: 'https://images.unsplash.com/photo-1555854877-bab0e564b8d5?w=600&h=400&fit=crop,https://images.unsplash.com/photo-1560448204-e02f11c3d0e2?w=600&h=400&fit=crop', rating: 3.9, total_reviews: 67, status: 'APPROVED', is_verified: true, created_at: '2025-08-15T10:00:00Z' },
    { id: 'pg-6', name: 'Royal Residency PG - Electronic City', owner_id: 'owner-3', description: 'Premium gated PG community in Electronic City. Resort-like amenities with swimming pool, gym, and landscaped gardens.', address: '89, Phase 1, Electronic City', city: 'Bangalore', lat: 12.8440, lng: 77.6730, gender: 'UNISEX', price: 15000, security_deposit: 30000, amenities: 'wifi,ac,food,laundry,parking,gym,cctv,power_backup,water_heater,study_table,wardrobe,housekeeping,common_room,tv,refrigerator', images: 'https://images.unsplash.com/photo-1578683010236-d716f9a3f461?w=600&h=400&fit=crop,https://images.unsplash.com/photo-1631049307264-da0ec9d70304?w=600&h=400&fit=crop', rating: 4.7, total_reviews: 210, status: 'APPROVED', is_verified: true, created_at: '2025-09-01T10:00:00Z' },
  ];

  let filtered = rawPGs;

  if (opts.ownerId) {
    filtered = filtered.filter(pg => pg.owner_id === opts.ownerId);
  } else {
    filtered = filtered.filter(pg => pg.status === 'APPROVED' && pg.city === opts.city);
  }

  if (opts.gender && opts.gender !== 'ALL') {
    filtered = filtered.filter(pg => pg.gender === opts.gender);
  }

  if (opts.query) {
    const q = opts.query.toLowerCase();
    filtered = filtered.filter(pg => pg.name.toLowerCase().includes(q) || pg.address.toLowerCase().includes(q));
  }

  if (opts.minPrice > 0) {
    filtered = filtered.filter(pg => pg.price >= opts.minPrice!);
  }
  if (opts.maxPrice < 999999) {
    filtered = filtered.filter(pg => pg.price <= opts.maxPrice!);
  }

  for (const a of opts.amenities) {
    filtered = filtered.filter(pg => pg.amenities.includes(a));
  }

  return filtered.map((pg: any) => ({
    ...pg,
    owner: ownerMap[pg.owner_id] || null,
    images: pg.images ? pg.images.split(',').filter(Boolean) : [],
    amenities: pg.amenities ? pg.amenities.split(',').filter(Boolean) : [],
    rooms: DEMO_ROOMS[pg.id] || [],
  }));
}

// ---------------------------------------------------------------------------
// Demo Bookings
// ---------------------------------------------------------------------------
export function getDemoBookings(options?: { userId?: string; pgId?: string }) {
  const bookings = [
    { id: 'booking-1', user_id: 'tenant-1', pg_id: 'pg-1', bed_id: 'bed-1', check_in_date: '2025-10-15T00:00:00Z', status: 'ACTIVE', advance_paid: 12000, created_at: '2025-10-14T10:00:00Z', pg: { id: 'pg-1', name: 'Sunrise PG - Koramangala', address: '123, 4th Cross, Koramangala 4th Block', city: 'Bangalore', images: 'https://images.unsplash.com/photo-1522771739844-6a9f6d5f14af?w=600&h=400&fit=crop,https://images.unsplash.com/photo-1560448204-e02f11c3d0e2?w=600&h=400&fit=crop,https://images.unsplash.com/photo-1555854877-bab0e564b8d5?w=600&h=400&fit=crop' }, bed: { id: 'bed-1', room_id: 'room-pg1-1', bed_number: 1, status: 'OCCUPIED', price: 12000, room: { room_code: 'A101', room_type: 'DOUBLE', floor: 1 } }, user: { id: 'tenant-1', name: 'Vikram Singh', email: 'vikram@email.com', phone: '+919123456789', avatar: 'https://api.dicebear.com/9.x/avataaars/svg?seed=Vikram' }, payments: [] },
    { id: 'booking-2', user_id: 'tenant-2', pg_id: 'pg-3', bed_id: 'bed-22', check_in_date: '2025-11-01T00:00:00Z', status: 'ACTIVE', advance_paid: 14000, created_at: '2025-10-31T10:00:00Z', pg: { id: 'pg-3', name: 'Ladies Paradise PG - Indiranagar', address: '78, 100 Feet Road, Indiranagar', city: 'Bangalore', images: 'https://images.unsplash.com/photo-1554995207-c18c203602cb?w=600&h=400&fit=crop,https://images.unsplash.com/photo-1631049307264-da0ec9d70304?w=600&h=400&fit=crop' }, bed: { id: 'bed-22', room_id: 'room-pg3-1', bed_number: 1, status: 'OCCUPIED', price: 14000, room: { room_code: 'C101', room_type: 'DOUBLE', floor: 1 } }, user: { id: 'tenant-2', name: 'Ananya Reddy', email: 'ananya@email.com', phone: '+919123456790', avatar: 'https://api.dicebear.com/9.x/avataaars/svg?seed=Ananya' }, payments: [] },
    { id: 'booking-3', user_id: 'tenant-3', pg_id: 'pg-2', bed_id: 'bed-15', check_in_date: '2025-09-20T00:00:00Z', status: 'ACTIVE', advance_paid: 8500, created_at: '2025-09-19T10:00:00Z', pg: { id: 'pg-2', name: 'Green Valley PG - HSR Layout', address: '45, 27th Main, HSR Layout Sector 2', city: 'Bangalore', images: 'https://images.unsplash.com/photo-1505693416388-ac5ce068fe85?w=600&h=400&fit=crop,https://images.unsplash.com/photo-1578683010236-d716f9a3f461?w=600&h=400&fit=crop' }, bed: { id: 'bed-15', room_id: 'room-pg2-1', bed_number: 1, status: 'OCCUPIED', price: 8500, room: { room_code: 'B101', room_type: 'TRIPLE', floor: 1 } }, user: { id: 'tenant-3', name: 'Rohan Mehta', email: 'rohan@email.com', phone: '+919123456791', avatar: 'https://api.dicebear.com/9.x/avataaars/svg?seed=Rohan' }, payments: [] },
    { id: 'booking-4', user_id: 'tenant-4', pg_id: 'pg-3', bed_id: 'bed-23', check_in_date: '2025-12-01T00:00:00Z', status: 'ACTIVE', advance_paid: 14000, created_at: '2025-11-30T10:00:00Z', pg: { id: 'pg-3', name: 'Ladies Paradise PG - Indiranagar', address: '78, 100 Feet Road, Indiranagar', city: 'Bangalore', images: 'https://images.unsplash.com/photo-1554995207-c18c203602cb?w=600&h=400&fit=crop,https://images.unsplash.com/photo-1631049307264-da0ec9d70304?w=600&h=400&fit=crop' }, bed: { id: 'bed-23', room_id: 'room-pg3-1', bed_number: 2, status: 'OCCUPIED', price: 14000, room: { room_code: 'C101', room_type: 'DOUBLE', floor: 1 } }, user: { id: 'tenant-4', name: 'Sneha Joshi', email: 'sneha@email.com', phone: '+919123456792', avatar: 'https://api.dicebear.com/9.x/avataaars/svg?seed=Sneha' }, payments: [] },
    { id: 'booking-5', user_id: 'tenant-5', pg_id: 'pg-4', bed_id: 'bed-29', check_in_date: '2025-11-15T00:00:00Z', status: 'ACTIVE', advance_paid: 11000, created_at: '2025-11-14T10:00:00Z', pg: { id: 'pg-4', name: 'Tech Hub PG - Whitefield', address: '56, ITPL Main Road, Whitefield', city: 'Bangalore', images: 'https://images.unsplash.com/photo-1560185127-6ed189bf02f4?w=600&h=400&fit=crop,https://images.unsplash.com/photo-1522771739844-6a9f6d5f14af?w=600&h=400&fit=crop' }, bed: { id: 'bed-29', room_id: 'room-pg4-1', bed_number: 1, status: 'OCCUPIED', price: 11000, room: { room_code: 'D101', room_type: 'DOUBLE', floor: 1 } }, user: { id: 'tenant-5', name: 'Karthik Nair', email: 'karthik@email.com', phone: '+919123456793', avatar: 'https://api.dicebear.com/9.x/avataaars/svg?seed=Karthik' }, payments: [] },
    { id: 'booking-6', user_id: 'tenant-6', pg_id: 'pg-1', bed_id: 'bed-2', check_in_date: '2025-12-10T00:00:00Z', status: 'ACTIVE', advance_paid: 12000, created_at: '2025-12-09T10:00:00Z', pg: { id: 'pg-1', name: 'Sunrise PG - Koramangala', address: '123, 4th Cross, Koramangala 4th Block', city: 'Bangalore', images: 'https://images.unsplash.com/photo-1522771739844-6a9f6d5f14af?w=600&h=400&fit=crop,https://images.unsplash.com/photo-1560448204-e02f11c3d0e2?w=600&h=400&fit=crop,https://images.unsplash.com/photo-1555854877-bab0e564b8d5?w=600&h=400&fit=crop' }, bed: { id: 'bed-2', room_id: 'room-pg1-1', bed_number: 2, status: 'OCCUPIED', price: 12000, room: { room_code: 'A101', room_type: 'DOUBLE', floor: 1 } }, user: { id: 'tenant-6', name: 'Divya Gupta', email: 'divya@email.com', phone: '+919123456794', avatar: 'https://api.dicebear.com/9.x/avataaars/svg?seed=Divya' }, payments: [] },
  ];

  let result = bookings;
  if (options?.userId) result = result.filter(b => b.user_id === options.userId);
  if (options?.pgId) result = result.filter(b => b.pg_id === options.pgId);

  return result.map((b: any) => ({
    ...b,
    pg: b.pg ? { ...b.pg, images: b.pg.images ? b.pg.images.split(',').filter(Boolean) : [] } : undefined,
  }));
}

// ---------------------------------------------------------------------------
// Demo Payments
// ---------------------------------------------------------------------------
export function getDemoPayments(options?: { userId?: string; pgId?: string }) {
  const months = ['2025-08-01', '2025-09-01', '2025-10-01', '2025-11-01', '2025-12-01'];
  const methods = ['UPI', 'CARD', 'NET_BANKING', 'CASH'];
  const payments: any[] = [];

  const bookingData = [
    { user_id: 'tenant-1', pg_id: 'pg-1', booking_id: 'booking-1', price: 12000, deposit: 24000 },
    { user_id: 'tenant-2', pg_id: 'pg-3', booking_id: 'booking-2', price: 14000, deposit: 28000 },
    { user_id: 'tenant-3', pg_id: 'pg-2', booking_id: 'booking-3', price: 8500, deposit: 17000 },
    { user_id: 'tenant-4', pg_id: 'pg-3', booking_id: 'booking-4', price: 14000, deposit: 28000 },
    { user_id: 'tenant-5', pg_id: 'pg-4', booking_id: 'booking-5', price: 11000, deposit: 22000 },
    { user_id: 'tenant-6', pg_id: 'pg-1', booking_id: 'booking-6', price: 12000, deposit: 24000 },
  ];

  const userMap: Record<string, any> = {
    'tenant-1': { id: 'tenant-1', name: 'Vikram Singh', avatar: 'https://api.dicebear.com/9.x/avataaars/svg?seed=Vikram' },
    'tenant-2': { id: 'tenant-2', name: 'Ananya Reddy', avatar: 'https://api.dicebear.com/9.x/avataaars/svg?seed=Ananya' },
    'tenant-3': { id: 'tenant-3', name: 'Rohan Mehta', avatar: 'https://api.dicebear.com/9.x/avataaars/svg?seed=Rohan' },
    'tenant-4': { id: 'tenant-4', name: 'Sneha Joshi', avatar: 'https://api.dicebear.com/9.x/avataaars/svg?seed=Sneha' },
    'tenant-5': { id: 'tenant-5', name: 'Karthik Nair', avatar: 'https://api.dicebear.com/9.x/avataaars/svg?seed=Karthik' },
    'tenant-6': { id: 'tenant-6', name: 'Divya Gupta', avatar: 'https://api.dicebear.com/9.x/avataaars/svg?seed=Divya' },
  };

  const pgMap: Record<string, any> = {
    'pg-1': { id: 'pg-1', name: 'Sunrise PG - Koramangala', address: '123, 4th Cross, Koramangala 4th Block', city: 'Bangalore' },
    'pg-2': { id: 'pg-2', name: 'Green Valley PG - HSR Layout', address: '45, 27th Main, HSR Layout Sector 2', city: 'Bangalore' },
    'pg-3': { id: 'pg-3', name: 'Ladies Paradise PG - Indiranagar', address: '78, 100 Feet Road, Indiranagar', city: 'Bangalore' },
    'pg-4': { id: 'pg-4', name: 'Tech Hub PG - Whitefield', address: '56, ITPL Main Road, Whitefield', city: 'Bangalore' },
  };

  let idx = 0;
  for (const bd of bookingData) {
    payments.push({
      id: `pay-${++idx}`, user_id: bd.user_id, pg_id: bd.pg_id, booking_id: bd.booking_id,
      amount: bd.deposit, type: 'DEPOSIT', status: 'COMPLETED',
      due_date: '2025-10-01T00:00:00Z', paid_date: '2025-10-01T10:30:00Z', method: 'UPI',
      user: userMap[bd.user_id], pg: pgMap[bd.pg_id], created_at: '2025-10-01T00:00:00Z',
    });
    for (let m = 0; m < months.length; m++) {
      const isPaid = m < months.length - 1;
      payments.push({
        id: `pay-${++idx}`, user_id: bd.user_id, pg_id: bd.pg_id, booking_id: bd.booking_id,
        amount: bd.price, type: 'RENT', status: isPaid ? 'COMPLETED' : 'PENDING',
        due_date: `${months[m]}T00:00:00Z`, paid_date: isPaid ? `${months[m]}T10:30:00Z` : null,
        method: isPaid ? methods[m % methods.length] : null,
        user: userMap[bd.user_id], pg: pgMap[bd.pg_id], created_at: `${months[m]}T00:00:00Z`,
      });
    }
  }

  let result = payments;
  if (options?.userId) result = result.filter(p => p.user_id === options.userId);
  if (options?.pgId) result = result.filter(p => p.pg_id === options.pgId);
  return result;
}

// ---------------------------------------------------------------------------
// Demo Complaints
// ---------------------------------------------------------------------------
export function getDemoComplaints(options?: { userId?: string; pgId?: string }) {
  const complaints = [
    { id: 'complaint-1', user_id: 'tenant-1', pg_id: 'pg-1', title: 'WiFi not working in Room A101', description: 'The WiFi has been down for 3 days in Room A101. Multiple complaints raised but no action taken.', category: 'MAINTENANCE', priority: 'HIGH', status: 'IN_PROGRESS', created_at: '2025-11-20T10:00:00Z', user: { id: 'tenant-1', name: 'Vikram Singh', avatar: 'https://api.dicebear.com/9.x/avataaars/svg?seed=Vikram' }, pg: { id: 'pg-1', name: 'Sunrise PG - Koramangala', address: '123, 4th Cross, Koramangala 4th Block', city: 'Bangalore' } },
    { id: 'complaint-2', user_id: 'tenant-2', pg_id: 'pg-3', title: 'Water heater not functioning', description: 'The geyser in the shared bathroom on 1st floor is not working since last week.', category: 'MAINTENANCE', priority: 'MEDIUM', status: 'OPEN', created_at: '2025-11-22T10:00:00Z', user: { id: 'tenant-2', name: 'Ananya Reddy', avatar: 'https://api.dicebear.com/9.x/avataaars/svg?seed=Ananya' }, pg: { id: 'pg-3', name: 'Ladies Paradise PG - Indiranagar', address: '78, 100 Feet Road, Indiranagar', city: 'Bangalore' } },
    { id: 'complaint-3', user_id: 'tenant-3', pg_id: 'pg-2', title: 'Excessive noise from construction nearby', description: 'There is a construction site adjacent to the PG that starts work at 6 AM every day.', category: 'NOISE', priority: 'LOW', status: 'OPEN', created_at: '2025-11-25T10:00:00Z', user: { id: 'tenant-3', name: 'Rohan Mehta', avatar: 'https://api.dicebear.com/9.x/avataaars/svg?seed=Rohan' }, pg: { id: 'pg-2', name: 'Green Valley PG - HSR Layout', address: '45, 27th Main, HSR Layout Sector 2', city: 'Bangalore' } },
    { id: 'complaint-4', user_id: 'tenant-4', pg_id: 'pg-3', title: 'Common bathroom cleanliness issue', description: 'The common bathroom on 2nd floor is not being cleaned properly.', category: 'CLEANLINESS', priority: 'MEDIUM', status: 'RESOLVED', resolution: 'Hired additional cleaning staff. Bathroom is now cleaned twice daily.', created_at: '2025-11-18T10:00:00Z', user: { id: 'tenant-4', name: 'Sneha Joshi', avatar: 'https://api.dicebear.com/9.x/avataaars/svg?seed=Sneha' }, pg: { id: 'pg-3', name: 'Ladies Paradise PG - Indiranagar', address: '78, 100 Feet Road, Indiranagar', city: 'Bangalore' } },
    { id: 'complaint-5', user_id: 'tenant-5', pg_id: 'pg-4', title: 'AC remote missing from Room D101', description: 'The AC remote went missing last week.', category: 'MAINTENANCE', priority: 'LOW', status: 'RESOLVED', resolution: 'Replacement remote provided.', created_at: '2025-11-15T10:00:00Z', user: { id: 'tenant-5', name: 'Karthik Nair', avatar: 'https://api.dicebear.com/9.x/avataaars/svg?seed=Karthik' }, pg: { id: 'pg-4', name: 'Tech Hub PG - Whitefield', address: '56, ITPL Main Road, Whitefield', city: 'Bangalore' } },
    { id: 'complaint-6', user_id: 'tenant-6', pg_id: 'pg-1', title: 'Security gate malfunction', description: 'The main entrance gate electronic lock is not working properly.', category: 'SAFETY', priority: 'URGENT', status: 'IN_PROGRESS', created_at: '2025-11-28T10:00:00Z', user: { id: 'tenant-6', name: 'Divya Gupta', avatar: 'https://api.dicebear.com/9.x/avataaars/svg?seed=Divya' }, pg: { id: 'pg-1', name: 'Sunrise PG - Koramangala', address: '123, 4th Cross, Koramangala 4th Block', city: 'Bangalore' } },
  ];

  let result = complaints;
  if (options?.userId) result = result.filter(c => c.user_id === options.userId);
  if (options?.pgId) result = result.filter(c => c.pg_id === options.pgId);
  return result;
}

// ---------------------------------------------------------------------------
// Demo Vendors
// ---------------------------------------------------------------------------
export function getDemoVendors(options?: { type?: string; city?: string }) {
  const vendors = [
    { id: 'vendor-1', name: 'QuickFix Plumbing', type: 'PLUMBER', phone: '+919876540001', email: 'quickfix@email.com', city: 'Bangalore', area: 'Koramangala', rating: 4.5, description: 'Fast and reliable plumbing services for PGs and apartments.', status: 'ACTIVE', created_at: '2025-07-01T10:00:00Z' },
    { id: 'vendor-2', name: 'Spark Electric', type: 'ELECTRICIAN', phone: '+919876540002', email: 'spark@email.com', city: 'Bangalore', area: 'HSR Layout', rating: 4.2, description: 'Licensed electricians with 10+ years experience.', status: 'ACTIVE', created_at: '2025-07-05T10:00:00Z' },
    { id: 'vendor-3', name: 'CleanPro Services', type: 'CLEANER', phone: '+919876540003', email: 'cleanpro@email.com', city: 'Bangalore', area: 'Indiranagar', rating: 4.8, description: 'Professional deep cleaning and regular housekeeping services.', status: 'ACTIVE', created_at: '2025-07-10T10:00:00Z' },
    { id: 'vendor-4', name: 'Fresh Paint Co', type: 'PAINTER', phone: '+919876540004', email: 'freshpaint@email.com', city: 'Bangalore', area: 'Whitefield', rating: 4.0, description: 'Interior and exterior painting with premium materials.', status: 'ACTIVE', created_at: '2025-07-15T10:00:00Z' },
    { id: 'vendor-5', name: 'WoodCraft Works', type: 'CARPENTER', phone: '+919876540005', email: 'woodcraft@email.com', city: 'Bangalore', area: 'Marathahalli', rating: 4.3, description: 'Custom furniture and repair work for PGs.', status: 'ACTIVE', created_at: '2025-07-20T10:00:00Z' },
    { id: 'vendor-6', name: 'NetConnect WiFi', type: 'WIFI', phone: '+919876540006', email: 'netconnect@email.com', city: 'Bangalore', area: 'Electronic City', rating: 4.6, description: 'High-speed broadband installation and maintenance for PGs.', status: 'ACTIVE', created_at: '2025-07-25T10:00:00Z' },
    { id: 'vendor-7', name: 'Mr. Right Services', type: 'GENERAL', phone: '+919876540007', email: 'mrright@email.com', city: 'Bangalore', area: 'JP Nagar', rating: 3.9, description: 'Multi-service handyman for all general maintenance.', status: 'ACTIVE', created_at: '2025-08-01T10:00:00Z' },
    { id: 'vendor-8', name: 'PowerGrid Electric', type: 'ELECTRICIAN', phone: '+919876540008', email: 'powergrid@email.com', city: 'Bangalore', area: 'BTM Layout', rating: 4.1, description: 'Specialized in power backup systems and electrical maintenance.', status: 'ACTIVE', created_at: '2025-08-05T10:00:00Z' },
  ];

  let result = vendors;
  if (options?.type) result = result.filter(v => v.type === options.type);
  if (options?.city) result = result.filter(v => v.city === options.city);
  return result;
}

// ---------------------------------------------------------------------------
// Demo Workers
// ---------------------------------------------------------------------------
export function getDemoWorkers(pgId?: string) {
  const workers = [
    { id: 'worker-1', name: 'Ramesh', role: 'SECURITY', phone: '+919876550001', pg_id: 'pg-1', shift: 'NIGHT', status: 'ACTIVE', created_at: '2025-07-01T10:00:00Z' },
    { id: 'worker-2', name: 'Geeta', role: 'CLEANER', phone: '+919876550002', pg_id: 'pg-1', shift: 'MORNING', status: 'ACTIVE', created_at: '2025-07-02T10:00:00Z' },
    { id: 'worker-3', name: 'Suresh', role: 'COOK', phone: '+919876550003', pg_id: 'pg-2', shift: 'MORNING', status: 'ACTIVE', created_at: '2025-07-03T10:00:00Z' },
    { id: 'worker-4', name: 'Lakshmi', role: 'CLEANER', phone: '+919876550004', pg_id: 'pg-3', shift: 'EVENING', status: 'ACTIVE', created_at: '2025-07-04T10:00:00Z' },
    { id: 'worker-5', name: 'Mohan', role: 'MANAGER', phone: '+919876550005', pg_id: 'pg-1', shift: 'MORNING', status: 'ACTIVE', created_at: '2025-07-05T10:00:00Z' },
    { id: 'worker-6', name: 'Kavitha', role: 'COOK', phone: '+919876550006', pg_id: 'pg-3', shift: 'MORNING', status: 'ACTIVE', created_at: '2025-07-06T10:00:00Z' },
    { id: 'worker-7', name: 'Arjun', role: 'MAINTENANCE', phone: '+919876550007', pg_id: 'pg-4', shift: 'MORNING', status: 'ACTIVE', created_at: '2025-07-07T10:00:00Z' },
    { id: 'worker-8', name: 'Padma', role: 'SECURITY', phone: '+919876550008', pg_id: 'pg-3', shift: 'MORNING', status: 'ACTIVE', created_at: '2025-07-08T10:00:00Z' },
  ];

  if (pgId) return workers.filter(w => w.pg_id === pgId);
  return workers;
}

// ---------------------------------------------------------------------------
// Demo Analytics
// ---------------------------------------------------------------------------
export function getDemoAnalytics(ownerId?: string) {
  const pgIds = ownerId === 'owner-1' ? ['pg-1', 'pg-2'] : ownerId === 'owner-2' ? ['pg-3', 'pg-4'] : ownerId === 'owner-3' ? ['pg-5', 'pg-6'] : ['pg-1', 'pg-2', 'pg-3', 'pg-4', 'pg-5', 'pg-6'];

  const allRooms = pgIds.flatMap(id => DEMO_ROOMS[id] || []);
  const allBeds = allRooms.flatMap(r => r.beds || []);
  const occupiedBeds = allBeds.filter(b => b.status === 'OCCUPIED').length;
  const totalBeds = allBeds.length;
  const occupancyRate = totalBeds > 0 ? Math.round((occupiedBeds / totalBeds) * 100) : 0;

  const now = new Date();
  const revenueTrend: { month: string; revenue: number }[] = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const monthStr = d.toLocaleString('default', { month: 'short', timeZone: 'UTC' });
    revenueTrend.push({ month: monthStr, revenue: Math.floor(Math.random() * 80000) + 40000 });
  }

  const occupancyTrend = revenueTrend.map(entry => ({
    month: entry.month,
    rate: Math.min(100, Math.max(20, occupancyRate + Math.floor(Math.random() * 10 - 5))),
  }));

  const genderDistribution = { male: pgIds.filter(id => id === 'pg-2' || id === 'pg-5').length, female: pgIds.filter(id => id === 'pg-3').length, unisex: pgIds.filter(id => id === 'pg-1' || id === 'pg-4' || id === 'pg-6').length };

  return {
    totalPGs: pgIds.length,
    totalRooms: allRooms.length,
    totalBeds,
    occupiedBeds,
    occupancyRate,
    monthlyRevenue: 258000,
    pendingPayments: 71500,
    totalTenants: 6,
    activeBookings: 6,
    revenueTrend,
    occupancyTrend,
    genderDistribution,
  };
}

// ---------------------------------------------------------------------------
// Demo PG for QR endpoint
// ---------------------------------------------------------------------------
export function getDemoPGById(pgId: string) {
  const pgs = getDemoPGs({ ownerId: pgId ? undefined : '' });
  // Search all PGs (including non-APPROVED) for QR
  const allPGs = [
    { id: 'pg-1', name: 'Sunrise PG - Koramangala', description: 'Premium PG accommodation in the heart of Koramangala with modern amenities.', address: '123, 4th Cross, Koramangala 4th Block', city: 'Bangalore', gender: 'UNISEX', price: 12000, security_deposit: 24000, amenities: 'wifi,ac,food,laundry,parking,cctv,power_backup,water_heater,study_table,housekeeping', images: 'https://images.unsplash.com/photo-1522771739844-6a9f6d5f14af?w=600&h=400&fit=crop,https://images.unsplash.com/photo-1560448204-e02f11c3d0e2?w=600&h=400&fit=crop,https://images.unsplash.com/photo-1555854877-bab0e564b8d5?w=600&h=400&fit=crop', rating: 4.5, total_reviews: 128, status: 'APPROVED', is_verified: true, lat: 12.9352, lng: 77.6245 },
    { id: 'pg-2', name: 'Green Valley PG - HSR Layout', description: 'Peaceful PG surrounded by greenery in HSR Layout.', address: '45, 27th Main, HSR Layout Sector 2', city: 'Bangalore', gender: 'MALE', price: 8500, security_deposit: 17000, amenities: 'wifi,food,laundry,cctv,power_backup,study_table,common_room,tv', images: 'https://images.unsplash.com/photo-1505693416388-ac5ce068fe85?w=600&h=400&fit=crop,https://images.unsplash.com/photo-1578683010236-d716f9a3f461?w=600&h=400&fit=crop', rating: 4.2, total_reviews: 89, status: 'APPROVED', is_verified: true, lat: 12.9116, lng: 77.6389 },
    { id: 'pg-3', name: 'Ladies Paradise PG - Indiranagar', description: 'Safe and secure PG exclusively for women in Indiranagar.', address: '78, 100 Feet Road, Indiranagar', city: 'Bangalore', gender: 'FEMALE', price: 14000, security_deposit: 28000, amenities: 'wifi,ac,food,laundry,cctv,power_backup,water_heater,wardrobe,housekeeping,gym', images: 'https://images.unsplash.com/photo-1554995207-c18c203602cb?w=600&h=400&fit=crop,https://images.unsplash.com/photo-1631049307264-da0ec9d70304?w=600&h=400&fit=crop', rating: 4.8, total_reviews: 156, status: 'APPROVED', is_verified: true, lat: 12.9784, lng: 77.6408 },
    { id: 'pg-4', name: 'Tech Hub PG - Whitefield', description: 'Modern co-living space near ITPL Whitefield.', address: '56, ITPL Main Road, Whitefield', city: 'Bangalore', gender: 'UNISEX', price: 11000, security_deposit: 22000, amenities: 'wifi,ac,food,laundry,parking,gym,cctv,power_backup,common_room,tv,refrigerator', images: 'https://images.unsplash.com/photo-1560185127-6ed189bf02f4?w=600&h=400&fit=crop,https://images.unsplash.com/photo-1522771739844-6a9f6d5f14af?w=600&h=400&fit=crop', rating: 4.3, total_reviews: 95, status: 'APPROVED', is_verified: true, lat: 12.9698, lng: 77.7500 },
    { id: 'pg-5', name: 'Budget Bliss PG - Marathahalli', description: 'Affordable PG with all basic amenities.', address: '23, Marathahalli Main Road', city: 'Bangalore', gender: 'MALE', price: 6500, security_deposit: 13000, amenities: 'wifi,food,laundry,power_backup,study_table', images: 'https://images.unsplash.com/photo-1555854877-bab0e564b8d5?w=600&h=400&fit=crop,https://images.unsplash.com/photo-1560448204-e02f11c3d0e2?w=600&h=400&fit=crop', rating: 3.9, total_reviews: 67, status: 'APPROVED', is_verified: true, lat: 12.9591, lng: 77.6974 },
    { id: 'pg-6', name: 'Royal Residency PG - Electronic City', description: 'Premium gated PG community in Electronic City.', address: '89, Phase 1, Electronic City', city: 'Bangalore', gender: 'UNISEX', price: 15000, security_deposit: 30000, amenities: 'wifi,ac,food,laundry,parking,gym,cctv,power_backup,water_heater,study_table,wardrobe,housekeeping,common_room,tv,refrigerator', images: 'https://images.unsplash.com/photo-1578683010236-d716f9a3f461?w=600&h=400&fit=crop,https://images.unsplash.com/photo-1631049307264-da0ec9d70304?w=600&h=400&fit=crop', rating: 4.7, total_reviews: 210, status: 'APPROVED', is_verified: true, lat: 12.8440, lng: 77.6730 },
  ];

  const pg = allPGs.find(p => p.id === pgId);
  if (!pg) return null;

  const rooms = DEMO_ROOMS[pgId] || [];
  const allBeds = rooms.flatMap(r => r.beds || []);
  const availableBeds = allBeds.filter(b => b.status === 'AVAILABLE').length;
  const totalBeds = allBeds.length;
  const amenitiesStr = typeof pg.amenities === 'string' ? pg.amenities : '';
  const imagesStr = typeof pg.images === 'string' ? pg.images : '';
  const amenitiesList = amenitiesStr ? amenitiesStr.split(',').filter(Boolean) : [];
  const imagesList = imagesStr ? imagesStr.split(',').filter(Boolean) : [];

  return {
    id: pg.id,
    name: pg.name,
    description: pg.description,
    address: pg.address,
    city: pg.city,
    gender: pg.gender,
    price: pg.price,
    securityDeposit: pg.security_deposit,
    amenities: pg.amenities,
    images: pg.images,
    rating: pg.rating || 0,
    totalReviews: pg.total_reviews || 0,
    status: pg.status,
    isVerified: pg.is_verified,
    lat: pg.lat,
    lng: pg.lng,
    rooms,
    totalBeds,
    availableBeds,
    amenitiesList,
    imagesList,
  };
}
