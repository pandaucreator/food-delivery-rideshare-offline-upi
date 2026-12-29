export const INITIAL_VENDORS = [
  {
    id: 'v1',
    name: 'Udupi Darshini Express',
    ownerEmail: 'udupi@localmove.in',
    category: 'South Indian',
    eta: '18–25 min',
    rating: '4.8',
    upiId: 'udupidarshini@okaxis',
    whatsapp: '919845011122',
    approved: true,
    items: [
      { id: 'f1', name: 'Masala Dosa + Filter Coffee', desc: 'Crispy ghee roast with coconut chutney & sambar', price: 110 },
      { id: 'f2', name: 'Idli Vada Combo (3 pcs)', desc: 'Steamed mallige idli with medu vada', price: 85 },
      { id: 'f3', name: 'Bisi Bele Bath Bowl', desc: 'Hot spiced lentil rice with boondi', price: 130 }
    ]
  },
  {
    id: 'v2',
    name: 'DilliTandoor Kitchen',
    ownerEmail: 'dilli@localmove.in',
    category: 'North Indian',
    eta: '25–35 min',
    rating: '4.6',
    upiId: 'dillitandoor@ybl',
    whatsapp: '919811022233',
    approved: true,
    items: [
      { id: 'f4', name: 'Paneer Tikka Thali', desc: '2 butter naan, dal makhani, paneer tikka & raita', price: 240 },
      { id: 'f5', name: 'Chole Bhature (2 pcs)', desc: 'Amritsari chole with pickled onions', price: 150 },
      { id: 'f6', name: 'Hyderabadi Veg Biryani', desc: 'Slow-cooked basmati with mirchi ka salan', price: 210 }
    ]
  },
  {
    id: 'v3',
    name: 'Chai & Chaat Corner',
    ownerEmail: 'chai@localmove.in',
    category: 'Street Food',
    eta: '12–18 min',
    rating: '4.9',
    upiId: 'chaichaat@paytm',
    whatsapp: '919820033344',
    approved: true,
    items: [
      { id: 'f7', name: 'Pani Puri Box (12 pcs)', desc: 'Mint-tamarind water packed separately', price: 70 },
      { id: 'f8', name: 'Bun Maska + Irani Chai', desc: 'Warm toasted bun with cardamom chai', price: 65 },
      { id: 'f9', name: 'Pav Bhaji Double Butter', desc: 'Mumbai style bhaji with 2 soft pav', price: 135 }
    ]
  }
];

export const VEHICLES = [
  { type: 'Auto', label: 'Auto Rickshaw', eta: '3 min away · Direct UPI / Cash', base: 30, perKm: 14, driverPhone: '919845099887' },
  { type: 'Moto', label: 'Bike / Moto', eta: '2 min away · Fastest', base: 20, perKm: 9, driverPhone: '919845099887' },
  { type: 'Cab', label: 'Mini Cab', eta: '5 min away · AC', base: 50, perKm: 18, driverPhone: '919845099887' }
];

export const DEMO_USERS = [
  { id: 'u-cust', email: 'customer@localmove.in', name: 'Aarav (Customer)', role: 'customer' },
  { id: 'u-rider', email: 'rider@localmove.in', name: 'Ravi Kumar (Rider)', role: 'driver' },
  { id: 'u-admin', email: 'admin@localmove.in', name: 'City Operator (Admin)', role: 'admin' }
];

export const PAYMENT_METHODS = [
  { id: 'upi', label: 'UPI Direct-Pay (0% Fee · ≤ ₹2,000 UPI Lite)' },
  { id: 'cash', label: 'Cash on Delivery / Arrival (International / No UPI)' },
  { id: 'upi_one_world', label: 'UPI One World (Tourist Wallet)' }
];
