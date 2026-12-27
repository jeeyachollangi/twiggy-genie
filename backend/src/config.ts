import dotenv from 'dotenv';
import path from 'node:path';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

const resolvedPort = Number(process.env.PORT || 4000);

export const config = {
  port: resolvedPort,
  mcpPort: Number(process.env.MCP_PORT || 4001),
  frontendUrl: process.env.FRONTEND_URL || 'http://localhost:5173',
  apiBaseUrl: process.env.API_BASE_URL || `http://127.0.0.1:${resolvedPort}`,
  mcpServerUrl: process.env.MCP_SERVER_URL || `http://127.0.0.1:${resolvedPort}/mcp`,
  jwtSecret: process.env.JWT_SECRET || 'twiggy-genie-dev-secret-change-in-production',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  geminiApiKey: process.env.GEMINI_API_KEY || '',
  geminiModel: process.env.GEMINI_MODEL || 'gemini-2.5-flash',
  confirmationTtlSeconds: Number(process.env.CONFIRMATION_TTL_SECONDS || 600),
  highValueThreshold: Number(process.env.HIGH_VALUE_THRESHOLD || 2000),
  orderSimulatorIntervalMs: Number(process.env.ORDER_SIMULATOR_INTERVAL_MS || 15000),
  enableOrderSimulator: process.env.ENABLE_ORDER_SIMULATOR !== 'false',
  deliveryFeeFlat: 35,
  freeDeliveryThreshold: 499,
};

export const CITY_COORDS: Record<string, { lat: number; lng: number; defaultArea: string }> = {
  Bengaluru: { lat: 12.9716, lng: 77.5946, defaultArea: 'Indiranagar, Bengaluru' },
  Mumbai: { lat: 19.076, lng: 72.8777, defaultArea: 'Bandra West, Mumbai' },
  Delhi: { lat: 28.6139, lng: 77.209, defaultArea: 'Connaught Place, New Delhi' },
  Hyderabad: { lat: 17.385, lng: 78.4867, defaultArea: 'Banjara Hills, Hyderabad' },
  Chennai: { lat: 13.0827, lng: 80.2707, defaultArea: 'T. Nagar, Chennai' },
  Pune: { lat: 18.5204, lng: 73.8567, defaultArea: 'Koregaon Park, Pune' },
};

export const SUPPORTED_CITIES = Object.keys(CITY_COORDS);
export const SUPPORTED_DIETS = ['veg', 'nonveg', 'jain', 'eggetarian'] as const;
export type SupportedDiet = (typeof SUPPORTED_DIETS)[number];
