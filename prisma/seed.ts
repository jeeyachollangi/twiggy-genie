import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { PrismaClient, VegType, Diet } from '@prisma/client';

const prisma = new PrismaClient();

interface RawRestaurant {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  description: string;
  lat: number;
  lng: number;
  rating: number;
  open_hours: string;
  is_open: boolean;
  price_band: number;
}

interface RawDish {
  id: string;
  restaurant_id: string;
  name: string;
  veg_type: 'veg' | 'egg' | 'nonveg';
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  price: number;
  prep_minutes: number;
  rating: number;
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

async function seed() {
  const existingR = await prisma.restaurant.count();
  const existingD = await prisma.dish.count();
  if (existingR === 120 && existingD === 3000 && process.env.FORCE_SEED !== 'true') {
    console.log('[seed] Dataset already present (120 restaurants, 3000 dishes). Skipping re-seed.');
    return;
  }

  const datasetDir = path.resolve(process.cwd(), 'dataset', 'twiggy_genie_v1');
  const restaurantsPath = path.join(datasetDir, 'restaurants.json');
  const dishesPath = path.join(datasetDir, 'dishes.json');

  const restaurants: RawRestaurant[] = JSON.parse(fs.readFileSync(restaurantsPath, 'utf-8'));
  const dishes: RawDish[] = JSON.parse(fs.readFileSync(dishesPath, 'utf-8'));

  console.log(`[seed] Loading ${restaurants.length} restaurants and ${dishes.length} dishes...`);

  for (const r of restaurants) {
    await prisma.restaurant.upsert({
      where: { id: r.id },
      update: {
        name: r.name,
        city: r.city,
        cuisine: r.cuisine,
        description: r.description,
        lat: r.lat,
        lng: r.lng,
        rating: r.rating,
        openHours: r.open_hours,
        isOpen: r.is_open,
        priceBand: r.price_band,
      },
      create: {
        id: r.id,
        name: r.name,
        city: r.city,
        cuisine: r.cuisine,
        description: r.description,
        lat: r.lat,
        lng: r.lng,
        rating: r.rating,
        openHours: r.open_hours,
        isOpen: r.is_open,
        priceBand: r.price_band,
      },
    });
  }

  // Upsert dishes in gentle batches so Render free-tier Postgres never runs out of connections
  const batchSize = 20;
  for (let i = 0; i < dishes.length; i += batchSize) {
    const batch = dishes.slice(i, i + batchSize);
    await Promise.all(
      batch.map((d) =>
        prisma.dish.upsert({
          where: { id: d.id },
          update: {
            restaurantId: d.restaurant_id,
            name: d.name,
            vegType: d.veg_type as VegType,
            jainFriendly: d.jain_friendly,
            spiceLevel: d.spice_level,
            allergens: d.allergens,
            price: d.price,
            prepMinutes: d.prep_minutes,
            rating: d.rating,
          },
          create: {
            id: d.id,
            restaurantId: d.restaurant_id,
            name: d.name,
            vegType: d.veg_type as VegType,
            jainFriendly: d.jain_friendly,
            spiceLevel: d.spice_level,
            allergens: d.allergens,
            price: d.price,
            prepMinutes: d.prep_minutes,
            rating: d.rating,
          },
        })
      )
    );
    if ((i + batchSize) % 500 === 0 || i + batchSize >= dishes.length) {
      console.log(`[seed] Upserted ${Math.min(i + batchSize, dishes.length)}/${dishes.length} dishes`);
    }
  }

  // Seed demo user for immediate interactive exploration (password: Demo@1234)
  const demoUsers = [
    {
      email: 'arjun@twiggy.app',
      name: 'Arjun Mehta',
      diet: Diet.veg,
      allergens: ['peanut'],
      city: 'Bengaluru',
      budget: 500,
      lat: 12.9716,
      lng: 77.5946,
      line1: '100 Feet Road, Indiranagar',
    },
    {
      email: 'priya@twiggy.app',
      name: 'Priya Shah',
      diet: Diet.jain,
      allergens: [],
      city: 'Mumbai',
      budget: 600,
      lat: 19.076,
      lng: 72.8777,
      line1: 'Linking Road, Bandra West',
    },
    {
      email: 'rohan@twiggy.app',
      name: 'Rohan Reddy',
      diet: Diet.nonveg,
      allergens: ['shellfish'],
      city: 'Hyderabad',
      budget: 800,
      lat: 17.385,
      lng: 78.4867,
      line1: 'Road No 12, Banjara Hills',
    },
  ];

  for (const u of demoUsers) {
    const existing = await prisma.user.findUnique({ where: { email: u.email } });
    if (!existing) {
      await prisma.user.create({
        data: {
          email: u.email,
          name: u.name,
          passwordHash: hashPassword('Demo@1234'),
          diet: u.diet,
          allergens: u.allergens,
          city: u.city,
          budget: u.budget,
          defaultLat: u.lat,
          defaultLng: u.lng,
          addresses: {
            create: {
              label: 'Home',
              line1: u.line1,
              city: u.city,
              lat: u.lat,
              lng: u.lng,
              isDefault: true,
            },
          },
        },
      });
    }
  }

  const rCount = await prisma.restaurant.count();
  const dCount = await prisma.dish.count();
  console.log(`[seed] Done! Database has ${rCount} restaurants and ${dCount} dishes.`);
}

seed()
  .catch((err) => {
    console.error('[seed] Error:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
